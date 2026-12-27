// Registers GentleNotice Mesh's page operations with the reference agent
// runtime. agent-manifest.json loads this module through "actions.module";
// only the names in "actions.agentTools" become model tools (website_<name>).
// Deterministic code from lib/gentle-notice-core.js does the work; the model
// only proposes calls. The runtime validates arguments against inputSchema
// and asks the visitor to confirm the irreversible action before it runs.

import {
  extractSituation, buildPreparationPacket, buildChecklist, buildConsentPayload,
  sanitizeOrgRules,
} from "./lib/gentle-notice-core.js";
import { ORGANISATIONS, state, hooks } from "./state.js";

const SITUATION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    relationship: {
      type: "string",
      enum: ["spouse", "partner", "parent", "child", "sibling", "executor", "other"],
      description: "The visitor's relationship to the person who died.",
    },
    categories: {
      type: "array",
      items: { type: "string",
        enum: ["bank", "telco", "utility", "insurance", "subscriptions", "digital"] },
      description: "Categories of accounts/services in the deceased's name.",
    },
    country: { type: "string", description: "Country, e.g. Indonesia." },
    has_will: { type: "string", enum: ["yes", "no", "unknown"] },
    has_death_certificate: { type: "string", enum: ["yes", "no", "unknown"] },
    timeframe: { type: "string", enum: ["days", "weeks", "months", "unknown"] },
    description: {
      type: "string",
      description: "Category-only summary. Never include names, identity, " +
        "document or account numbers; code strips them if present.",
    },
  },
};

function organisationViews() {
  return ORGANISATIONS.map((o) => {
    const url = state.links?.networks?.gentle_notice_mesh?.[o.link];
    return {
      link: o.link, name: o.name, category: o.category,
      origin: url ? new URL(url).origin : null,
      relevant: state.situation
        ? state.situation.categories.includes(o.category) : null,
    };
  });
}

class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "build_checklist",
      description: "Minimise the family's situation to categories only with " +
        "deterministic code and list the organisations that can be asked. " +
        "Call this first. Contacts nobody; each organisation desk is asked " +
        "through its own tool after the visitor approves a consent card.",
      effect: "read",
      inputSchema: SITUATION_SCHEMA,
      execute: SiteActions.buildChecklist,
    });
    actions.register({
      name: "fetch_checklist",
      description: "After an organisation desk has answered (or instead of " +
        "asking it), record that organisation's deterministic checklist on " +
        "this page: the visitor approves a consent card with the exact " +
        "origin and category payload, then code fetches the desk's " +
        "published rules cross-origin and builds the checklist. Call " +
        "website_build_checklist first. Deny means nothing is fetched.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["organisation"],
        properties: {
          organisation: {
            type: "string",
            enum: ["bank_desk", "telco_desk", "utility_desk"],
            description: "Which organisation desk to fetch rules from.",
          },
        },
      },
      execute: SiteActions.fetchChecklist,
    });
    actions.register({
      name: "prepare_packet",
      description: "Prepare a preparation packet for one organisation whose " +
        "checklist is already on this page. The visitor confirms first. " +
        "Nothing is submitted and no identity details are included.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["organisation"],
        properties: {
          organisation: {
            type: "string",
            description: "Organisation name or link id, e.g. bank_desk.",
          },
        },
      },
      execute: SiteActions.preparePacket,
    });
    actions.register({
      name: "get_state",
      description: "Read the current page state: organisations and their " +
        "origins, the minimised situation, checklists already built, and " +
        "whether a packet was prepared. Call before answering about these.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.getState,
    });
  }

  static buildChecklist(args = {}) {
    const situation = extractSituation({
      relationship: args.relationship,
      categories: args.categories,
      country: args.country,
      hasWill: args.has_will,
      hasDeathCertificate: args.has_death_certificate,
      timeframe: args.timeframe,
      notes: args.description ?? "",
    });
    state.situation = situation;
    hooks.onSituation?.(situation);
    hooks.onAudit?.("situation-minimised", {
      summary: situation.summary,
      piiRemoved: situation.piiRemoved,
      adversarialFlags: situation.adversarialFlags,
    });
    return {
      ok: true,
      situation,
      organisations: organisationViews(),
      note: "No organisation has been contacted. Ask a desk tool " +
        "(bank_desk, telco_desk, utility_desk); the visitor approves a " +
        "consent card showing the origin and request first.",
    };
  }

  static async fetchChecklist(args = {}) {
    const org = ORGANISATIONS.find((o) => o.link === args.organisation);
    if (!org) return { ok: false, reason: "Unknown organisation desk." };
    if (!state.situation) {
      return { ok: false, reason: "Call website_build_checklist first so the situation is minimised." };
    }
    const peerUrl = state.links?.networks?.gentle_notice_mesh?.[org.link];
    if (!peerUrl) return { ok: false, reason: "Organisation links not loaded yet." };
    const payload = buildConsentPayload(
      { name: org.name, origin: new URL(peerUrl).origin, category: org.category }, state.situation);
    const approved = hooks.onConsentRequest
      ? await hooks.onConsentRequest(payload) : false;
    state.consent.set(org.link, approved ? "allowed" : "denied");
    hooks.onAudit?.("peer-consent", {
      organisation: org.link, origin: payload.origin, approved,
      summary: payload.summary,
    });
    if (!approved) {
      return { ok: false, reason: "The visitor denied contact; nothing was fetched." };
    }
    const base = peerUrl.slice(0, peerUrl.lastIndexOf("/") + 1);
    const rawRules = await fetch(new URL("rules.json", base), { credentials: "omit" })
      .then((r) => { if (!r.ok) throw new Error(`rules fetch ${r.status}`); return r.json(); });
    const { rules, adversarialFlags } = sanitizeOrgRules(rawRules);
    const checklist = buildChecklist(state.situation, rules);
    if (adversarialFlags.length) {
      checklist.peerWarning = "This desk's published rules contained instruction-like " +
        "text. It was treated as data, withheld, and not followed.";
      hooks.onAudit?.("peer-rules-flagged", { organisation: org.link, adversarialFlags });
    }
    state.checklists.set(org.link, {
      link: org.link, organisation: rules.organisation,
      origin: payload.origin, checklist,
    });
    hooks.onChecklist?.();
    hooks.onAudit?.("checklist-built", {
      organisation: rules.organisation,
      documents: checklist.documents.length,
      steps: checklist.steps.length,
    });
    return { ok: true, organisation: rules.organisation, checklist };
  }

  static preparePacket(args = {}) {
    // The runtime already asked the visitor to confirm (irreversible).
    const entry = [...state.checklists.values()].find(
      (c) => c.organisation === args.organisation || c.link === args.organisation);
    if (!entry || !state.situation) {
      return {
        ok: false,
        reason: "No checklist for that organisation on this page yet. Ask " +
          "the organisation desk first, then prepare a packet.",
      };
    }
    const packet = buildPreparationPacket({
      situation: state.situation,
      organisation: { name: entry.organisation, origin: entry.origin },
      checklist: entry.checklist,
    });
    state.packet = packet;
    hooks.onPacket?.(packet);
    hooks.onAudit?.("packet-prepared", {
      organisation: packet.organisation.name,
      documents: packet.checklist.documents.length,
    });
    return { ok: true, packet };
  }

  static getState() {
    return {
      ok: true,
      organisations: organisationViews(),
      situation: state.situation ?? null,
      checklists: [...state.checklists.values()].map((c) => ({
        organisation: c.organisation,
        documents: c.checklist.documents.map((d) => d.label),
        steps: c.checklist.steps.length,
        firstAction: c.checklist.firstAction,
      })),
      auditReceipts: state.audit.length,
      packetPrepared: Boolean(state.packet),
    };
  }
}

export const registerActions = SiteActions.registerActions;
