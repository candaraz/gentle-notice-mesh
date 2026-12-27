// AfterLoss Mesh browser runtime, written for this project from the
// Open Agentic Web MVP Profile 0.3 data model.
//
// It loads a published manifest + network definition, validates them,
// runs the front agent against an OpenAI-compatible router with the
// visitor's own key (BYOK, sessionStorage only), dispatches grounded
// website_* site actions, and contacts peer organisation networks only
// after the visitor approves a consent card showing the origin and the
// exact category-only payload. Deny means no fetch happens at all.

import {
  extractSituation, stripPII, buildChecklist, buildConsentPayload,
} from "./lib/afterloss-core.js";

export const LIMITS = {
  maxSteps: 12,
  maxToolCalls: 24,
  maxDepth: 3,
  timeoutMs: 120000,
};

const SETTINGS_KEY = "afterloss.byok.v1";

// --- BYOK settings: sessionStorage only, key sent only to chosen router --
export function loadSettings(defaults = {}) {
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(SETTINGS_KEY) ?? "{}"); }
  catch { saved = {}; }
  return {
    baseUrl: saved.baseUrl || defaults.baseUrl || "https://api.otari.ai/api/v1",
    model: saved.model || defaults.model || "alibaba/qwen3.8-flash",
    key: saved.key || "",
  };
}

export function saveSettings(settings) {
  sessionStorage.setItem(SETTINGS_KEY, JSON.stringify({
    baseUrl: settings.baseUrl, model: settings.model, key: settings.key,
  }));
}

export function clearSettings() {
  sessionStorage.removeItem(SETTINGS_KEY);
}

// --- Validation ------------------------------------------------------------
export function validateNetwork(manifest, network, links) {
  const errors = [];
  const entry = manifest?.networks?.[0];
  if (!entry?.name || !entry?.front_man || !entry?.hocon) {
    errors.push("Manifest network entry needs name, front_man and hocon.");
  }
  const tools = network?.tools ?? [];
  const names = new Set();
  for (const tool of tools) {
    if (!tool.name) errors.push("A tool entry has no name.");
    else if (names.has(tool.name)) errors.push(`Duplicate agent/tool name: ${tool.name}`);
    names.add(tool.name);
  }
  const agents = tools.filter((t) => !t.toolbox && !t.class);
  if (!agents.some((a) => a.name === entry?.front_man)) {
    errors.push(`Front agent ${entry?.front_man} is not an agent in the network.`);
  }
  const bound = new Set(Object.keys(links?.networks?.[entry?.name] ?? {}));
  for (const agent of agents) {
    for (const ref of agent.tools ?? []) {
      if (typeof ref !== "string") {
        errors.push(`${agent.name}: tool reference is not a string.`);
      } else if (!names.has(ref) && !ref.startsWith("website_") && !bound.has(ref)
                 && !/^https:\/\//.test(ref)) {
        errors.push(`${agent.name}: unresolved tool reference "${ref}".`);
      }
    }
    // Private context: allow rules must name fields, never true / "*".
    for (const [direction, rule] of Object.entries(agent.allow ?? {})) {
      const sly = rule?.sly_data;
      if (sly === true || sly === "*") {
        errors.push(`${agent.name}: allow.${direction}.sly_data must name fields, not pass everything.`);
      } else if (Array.isArray(sly) && sly.includes("*")) {
        errors.push(`${agent.name}: allow.${direction}.sly_data contains "*".`);
      } else if (sly !== undefined && sly !== false && !Array.isArray(sly)
                 && typeof sly !== "object") {
        errors.push(`${agent.name}: allow.${direction}.sly_data has an unsupported form.`);
      }
    }
  }
  return errors;
}

export async function loadSite(base = "./") {
  const manifest = await fetchJson(new URL("agent-manifest.json", abs(base)));
  const entry = manifest.networks[0];
  const network = await fetchJson(new URL(entry.hocon, abs(base)));
  let links = { version: 1, networks: {} };
  try { links = await fetchJson(new URL("links.json", abs(base))); }
  catch { /* links.json is optional; unbound names fail validation */ }
  const errors = validateNetwork(manifest, network, links);
  if (errors.length) throw new Error(`Network validation failed: ${errors.join(" ")}`);
  return { manifest, network, links, entry };
}

function abs(base) {
  return new URL(base, window.location.href);
}

async function fetchJson(url) {
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok) throw new Error(`Fetch failed (${res.status}) for ${url}`);
  return res.json();
}

// --- Tool schemas offered to the model -------------------------------------
const SITUATION_PROPS = {
  relationship: { type: "string", enum: ["spouse", "child", "parent", "sibling", "executor", "other"] },
  categories: { type: "array", items: { type: "string",
    enum: ["bank", "telco", "utility", "insurance", "digital", "pension", "subscriptions", "government"] } },
  country: { type: "string" },
  has_will: { type: "string", enum: ["yes", "no", "unknown"] },
  has_death_certificate: { type: "string", enum: ["yes", "no", "unknown"] },
  timeframe: { type: "string",
    enum: ["within-a-week", "within-a-month", "one-to-three-months", "over-three-months"] },
  notes: { type: "string", description: "Free-text notes. Personal data is stripped by code and notes never leave this page." },
};

const ACTION_SCHEMAS = {
  website_build_checklist: {
    description: "Minimise the family's situation to categories only (strips names/numbers) and list organisations that can be asked. Contacts nobody.",
    parameters: { type: "object", properties: SITUATION_PROPS, required: ["relationship", "categories"] },
  },
  website_prepare_packet: {
    description: "Prepare a preparation packet for one organisation whose checklist exists. The visitor confirms first in a browser dialog. Nothing is submitted; no identity details are included.",
    parameters: { type: "object", properties: {
      organisation: { type: "string" },
    }, required: ["organisation"] },
  },
  website_get_state: {
    description: "Read current page state: organisations, minimised situation, checklists, audit count.",
    parameters: { type: "object", properties: {} },
  },
  website_get_bereavement_rules: {
    description: "Build this organisation's deterministic bereavement checklist for a category-only situation.",
    parameters: { type: "object", properties: SITUATION_PROPS, required: ["relationship"] },
  },
  website_get_org_state: {
    description: "Read this organisation's name, category and official channel.",
    parameters: { type: "object", properties: {} },
  },
};

function toolDefinitions(agent, ctx) {
  return (agent.tools ?? []).map((ref) => {
    const target = ctx.network.tools.find((t) => t.name === ref);
    const isPeer = Boolean(ctx.links?.networks?.[ctx.entry.name]?.[ref]);
    const schema = ACTION_SCHEMAS[ref];
    return {
      type: "function",
      function: {
        name: ref,
        description: schema?.description
          ?? target?.function?.description
          ?? (isPeer
            ? `Ask the ${ref} bereavement desk. Keep the request under 140 characters with only the minimised situation; the visitor approves a consent card before contact.`
            : `Ask the ${ref} agent.`),
        parameters: schema?.parameters
          ?? target?.function?.parameters
          ?? { type: "object", properties: { request: { type: "string" } },
               required: ["request"] },
      },
    };
  });
}

// --- Model call --------------------------------------------------------------
async function callModel(settings, messages, tools, signal) {
  const url = `${settings.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const headers = { "Content-Type": "application/json" };
  if (settings.key) headers.Authorization = `Bearer ${settings.key}`;
  const res = await fetch(url, {
    method: "POST", headers, signal, credentials: "omit",
    body: JSON.stringify({
      model: settings.model, messages, tools, tool_choice: "auto",
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Model router answered ${res.status}. ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  const message = data.choices?.[0]?.message;
  if (!message) throw new Error("Model router returned no message.");
  return message;
}

// --- Agent loop ----------------------------------------------------------------
// ctx: { manifest, network, links, entry, settings, actions, hooks, state }
// hooks: { onConsent(payload) -> bool, onConfirm(action,args) -> bool,
//          onAudit(type, detail), onEvent(text),
//          onPeerChecklist(link, organisation, origin, checklist) }
export async function runAgent(ctx, agentName, userText, depth = 0, budget) {
  budget ??= { toolCalls: 0, deadline: Date.now() + LIMITS.timeoutMs };
  if (depth > LIMITS.maxDepth) throw new Error("Agent delegation too deep.");
  const agent = ctx.network.tools.find((t) => t.name === agentName);
  if (!agent?.instructions) throw new Error(`Agent ${agentName} has no instructions.`);

  // The published instructions go to the model verbatim as the system prompt.
  const messages = [
    { role: "system", content: agent.instructions },
    { role: "user", content: userText },
  ];
  const tools = toolDefinitions(agent, ctx);
  const maxSteps = Math.min(ctx.network.max_steps ?? LIMITS.maxSteps, LIMITS.maxSteps);

  for (let step = 0; step < maxSteps; step++) {
    if (Date.now() > budget.deadline) throw new Error("Execution time limit reached.");
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(), Math.max(1000, budget.deadline - Date.now()));
    let message;
    try {
      message = await callModel(ctx.settings, messages, tools, controller.signal);
    } finally { clearTimeout(timer); }

    const calls = message.tool_calls ?? [];
    if (!calls.length) return message.content ?? "";
    messages.push(message);

    for (const call of calls) {
      if (++budget.toolCalls > LIMITS.maxToolCalls) {
        throw new Error("Tool-call limit reached.");
      }
      const name = call.function?.name;
      let args = {};
      try { args = JSON.parse(call.function?.arguments ?? "{}"); }
      catch { args = {}; }
      ctx.hooks.onEvent?.(`${agentName} → ${name}`);
      let result;
      try {
        result = await dispatch(ctx, name, args, depth, budget);
      } catch (err) {
        result = { status: "error", error: String(err.message ?? err) };
      }
      messages.push({
        role: "tool", tool_call_id: call.id,
        content: typeof result === "string" ? result : JSON.stringify(result),
      });
    }
  }
  throw new Error(`Step limit (${maxSteps}) reached without a final answer.`);
}

async function dispatch(ctx, name, args, depth, budget) {
  // Peer organisation network: consent first, exact payload, deny = no fetch.
  const peerUrl = ctx.links?.networks?.[ctx.entry.name]?.[name];
  if (peerUrl) return contactPeer(ctx, name, peerUrl, args, depth, budget);

  // Internal agent delegation.
  const target = ctx.network.tools.find((t) => t.name === name && !t.toolbox);
  if (target) {
    return runAgent(ctx, name, String(args.request ?? ""), depth + 1, budget);
  }

  // Grounded local site action.
  if (name.startsWith("website_") && ctx.actions[name]) {
    if (name === "website_prepare_packet") {
      // The runtime, not the model, owns confirmation for writes.
      const approved = await ctx.hooks.onConfirm({
        action: name, args,
        text: `Prepare a preparation packet for ${args.organisation}? ` +
              "Nothing is submitted, and no identity details are included.",
      });
      ctx.hooks.onAudit?.("packet-confirmation", {
        organisation: args.organisation, approved,
      });
      if (!approved) return { status: "cancelled", reason: "The visitor declined. Nothing was prepared." };
    }
    return ctx.actions[name](args);
  }
  return { status: "error", error: `Unknown tool: ${name}` };
}

// Resolve a peer network URL to a fetchable base. In production each
// organisation hosts its desk on its own origin (organisation kit); in
// this demo repo the desks sit under ./peers/<org>/ on the same origin,
// and on localhost we use that relative copy so the demo works before
// deployment. The consent card always shows the production origin.
export function peerBaseUrl(peerUrl) {
  const url = new URL(peerUrl);
  const networkName = url.pathname.split("/").filter(Boolean).pop();
  const base = new URL(peerUrl.slice(0, peerUrl.length - networkName.length));
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  if (local && url.origin !== window.location.origin) {
    const org = networkName.replace(/_desk$/, "");
    return { base: new URL(`./peers/${org}/`, window.location.href), networkName, demoLocal: true };
  }
  return { base, networkName, demoLocal: false };
}

async function contactPeer(ctx, linkName, peerUrl, args, depth, budget) {
  // Minimise before consent so the card shows the exact fields that leave.
  // Prefer the situation already minimised on this page; otherwise derive
  // categories from the model's request text (notes never travel).
  const situation = ctx.state?.situation
    ?? extractSituation({ notes: String(args.request ?? "") });
  const { base, networkName } = peerBaseUrl(peerUrl);
  const organisation = { name: linkName, origin: new URL(peerUrl).origin };
  const payload = buildConsentPayload(organisation, situation);
  payload.requestText = situation.summary.slice(0, 140);

  const approved = await ctx.hooks.onConsent(payload);
  ctx.hooks.onAudit?.("peer-consent", {
    organisation: linkName, origin: organisation.origin, approved,
    summary: payload.summary,
  });
  if (!approved) {
    return { status: "cancelled", reason: `The visitor declined contact with ${linkName}. Nothing was sent.` };
  }

  // Fetch the peer manifest, select the exact named network, validate it,
  // then run its front agent locally with the caller's router. The
  // visitor's key goes only to that router, never to the peer origin.
  const manifest = await fetchJson(new URL("agent-manifest.json", base));
  const entry = manifest.networks.find((n) => n.name === networkName);
  if (!entry) throw new Error(`Peer manifest does not publish network ${networkName}.`);
  const network = await fetchJson(new URL(entry.hocon, base));
  let links = { version: 1, networks: {} };
  try { links = await fetchJson(new URL("links.json", base)); } catch { /* optional */ }
  const errors = validateNetwork(manifest, network, links);
  if (errors.length) throw new Error(`Peer network invalid: ${errors.join(" ")}`);

  const peerCtx = {
    ...ctx, manifest, network, links, entry,
    actions: peerActions(base, ctx, linkName, organisation.origin),
  };
  const answer = await runAgent(
    peerCtx, entry.front_man,
    `Category-only situation (no names or numbers): ${payload.requestText}`,
    depth + 1, budget);
  ctx.hooks.onAudit?.("peer-answer", { organisation: linkName });
  return { status: "succeeded", organisation: linkName, answer };
}

// Site actions for a peer desk, grounded in its published rules.json.
// The deterministic checklist is also handed to the page so the family
// sees the same checklist the model was given.
export function peerActions(base, ctx, linkName, origin) {
  let rulesPromise = null;
  const rules = () => (rulesPromise ??= fetchJson(new URL("rules.json", base)));
  return {
    async website_get_bereavement_rules(args) {
      const published = await rules();
      const situation = ctx?.state?.situation ?? extractSituation({
        relationship: args.relationship,
        categories: args.categories,
        country: args.country,
        hasWill: args.has_will,
        hasDeathCertificate: args.has_death_certificate,
        timeframe: args.timeframe,
        notes: args.notes ?? "",
      });
      const checklist = buildChecklist(situation, published);
      ctx?.hooks.onPeerChecklist?.(linkName, published.organisation, origin, checklist);
      return {
        status: "succeeded",
        organisation: published.organisation,
        demo: Boolean(published.demo),
        situation,
        checklist,
      };
    },
    async website_get_org_state() {
      const published = await rules();
      return {
        status: "succeeded",
        organisation: published.organisation,
        category: published.category,
        officialChannel: published.officialChannel,
        demo: Boolean(published.demo),
      };
    },
  };
}

export { stripPII };
