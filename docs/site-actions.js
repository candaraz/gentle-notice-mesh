// Local site actions for the AfterLoss Mesh page: the grounded website_*
// capabilities the front agent can call. Deterministic code from
// lib/afterloss-core.js does the work; the model only proposes calls.

import {
  extractSituation, buildPreparationPacket,
} from "./lib/afterloss-core.js";

export const ORGANISATIONS = [
  { link: "bank_desk", name: "Demo Bank — Bereavement Desk",
    category: "bank", folder: "bank" },
  { link: "telco_desk", name: "Demo Telco & ISP — Bereavement Desk",
    category: "telco", folder: "telco" },
  { link: "utility_desk", name: "Demo Utility — Bereavement Desk",
    category: "utility", folder: "utility" },
];

// state: { situation, checklists: Map<link, {link, organisation, origin, checklist}>,
//          audit, links, packet } owned by app.js
export function createSiteActions(state, hooks) {
  return {
    async website_build_checklist(args) {
      const situation = extractSituation({
        relationship: args.relationship,
        categories: args.categories,
        country: args.country,
        hasWill: args.has_will,
        hasDeathCertificate: args.has_death_certificate,
        timeframe: args.timeframe,
        notes: args.notes ?? args.description ?? "",
      });
      state.situation = situation;
      hooks.onSituation?.(situation);
      hooks.onAudit?.("situation-minimised", {
        summary: situation.summary,
        piiRemoved: situation.piiRemoved,
        adversarialFlags: situation.adversarialFlags,
      });
      return {
        status: "succeeded",
        situation,
        organisations: ORGANISATIONS.map((o) => ({
          link: o.link, name: o.name, category: o.category,
          origin: new URL(state.links.networks.afterloss_mesh[o.link]).origin,
          relevant: situation.categories.includes(o.category),
        })),
        note: "No organisation has been contacted. Ask a desk tool; the visitor approves a consent card first.",
      };
    },

    async website_prepare_packet(args) {
      // Confirmation already happened in the runtime before dispatch.
      const entry = [...state.checklists.values()].find(
        (c) => c.organisation === args.organisation || c.link === args.organisation);
      if (!entry || !state.situation) {
        return {
          status: "succeeded",
          ok: false,
          reason: "No checklist for that organisation on this page yet. Ask the organisation first, then prepare a packet.",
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
      return { status: "succeeded", ok: true, packet };
    },

    async website_get_state() {
      return {
        status: "succeeded",
        organisations: ORGANISATIONS.map((o) => ({
          link: o.link, name: o.name, category: o.category,
        })),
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
    },
  };
}
