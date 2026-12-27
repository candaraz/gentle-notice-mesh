// AfterLoss Mesh page wiring. Two honest paths share the same code:
//  1. Deterministic demo (no model, no key): form -> minimised situation
//     -> consent card per organisation -> rules -> checklist -> packet.
//  2. Agent conversation (BYOK): the published network runs in-browser
//     via runtime.js; the model coordinates, code decides.

import {
  extractSituation, buildChecklist, buildConsentPayload,
  buildPreparationPacket, appendReceipt, verifyChain,
} from "./lib/afterloss-core.js";
import {
  loadSite, loadSettings, saveSettings, clearSettings, runAgent, peerBaseUrl,
} from "./runtime.js";
import { ORGANISATIONS, createSiteActions } from "./site-actions.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

const state = {
  situation: null,
  checklists: new Map(), // link -> {link, organisation, origin, checklist}
  consent: new Map(),    // link -> "not-asked" | "allowed" | "denied"
  audit: [],
  links: null,
  packet: null,
};
for (const org of ORGANISATIONS) state.consent.set(org.link, "not-asked");

let site = null; // {manifest, network, links, entry}

// --- Audit -------------------------------------------------------------------
function audit(type, detail) {
  state.audit = appendReceipt(state.audit, { type, detail });
  renderAudit();
}
function renderAudit() {
  $("audit-log").innerHTML = state.audit.map((r) =>
    `<li><strong>${esc(r.type)}</strong> — ${esc(JSON.stringify(r.detail))}<br>
     <code>receipt ${r.seq} · sha256 ${r.hash.slice(0, 16)}…</code></li>`).join("");
  $("audit-status").textContent = state.audit.length
    ? `Hash chain ${verifyChain(state.audit) ? "verified" : "BROKEN"} · ${state.audit.length} receipt(s).`
    : "No receipts yet.";
}

// --- Modal (consent / confirmation) -------------------------------------------
function askModal({ title, bodyHtml, allowLabel = "Allow contact", denyLabel = "Deny" }) {
  return new Promise((resolve) => {
    const backdrop = $("modal-backdrop");
    $("modal-title").textContent = title;
    $("modal-body").innerHTML = bodyHtml;
    const allow = $("modal-allow");
    const deny = $("modal-deny");
    allow.textContent = allowLabel;
    deny.textContent = denyLabel;
    backdrop.hidden = false;
    allow.focus();
    const done = (value) => {
      backdrop.hidden = true;
      allow.onclick = deny.onclick = null;
      document.removeEventListener("keydown", onKey);
      resolve(value);
    };
    const onKey = (e) => { if (e.key === "Escape") done(false); };
    document.addEventListener("keydown", onKey);
    allow.onclick = () => done(true);
    deny.onclick = () => done(false);
  });
}

async function consentCard(payload) {
  return askModal({
    title: `Contact ${payload.organisation}?`,
    bodyHtml: `
      <p>This organisation will be contacted at <strong>${esc(payload.origin)}</strong>.
      Exactly these category fields will be shared — no names, no document or account numbers:</p>
      <pre>${esc(JSON.stringify(payload.fields, null, 2))}</pre>
      <p class="hint">${esc(payload.summary)}</p>
      <p>If you deny, nothing is sent.</p>`,
    allowLabel: "Allow contact",
    denyLabel: "Deny",
  });
}

async function confirmCard({ text }) {
  return askModal({
    title: "Please confirm",
    bodyHtml: `<p>${esc(text)}</p>`,
    allowLabel: "Yes, prepare it",
    denyLabel: "No",
  });
}

// --- Rendering ------------------------------------------------------------------
function renderOrgs() {
  $("org-cards").innerHTML = ORGANISATIONS.map((org) => {
    const origin = state.links
      ? new URL(state.links.networks.afterloss_mesh[org.link]).origin : "";
    const consent = state.consent.get(org.link);
    const label = { "not-asked": "Not contacted yet", allowed: "Contact approved",
                    denied: "Contact denied — nothing was sent" }[consent];
    return `<article class="org-card">
      <h3>${esc(org.name)}</h3>
      <p class="origin">Agent network: <code>${esc(org.link)}</code> · origin ${esc(origin)} ·
      <a href="./peers/${org.folder}/">desk page</a></p>
      <p class="consent-state ${consent}">${label}</p>
    </article>`;
  }).join("");
}

function renderSituation(situation) {
  const removed = situation.piiRemoved.length
    ? `<p>Removed from your notes before anything else: ${esc(situation.piiRemoved.join(", "))}. Notes themselves never leave this page.</p>` : "";
  const flagged = situation.adversarialFlags.length
    ? `<p>Instruction-like text in the notes was treated as data and flagged (${esc(situation.adversarialFlags.join(", "))}); it was not followed.</p>` : "";
  $("situation-preview").innerHTML = `<div class="box">
    <strong>Minimised situation (categories only):</strong>
    <pre>${esc(JSON.stringify({
      relationship: situation.relationship, categories: situation.categories,
      country: situation.country, hasWill: situation.hasWill,
      hasDeathCertificate: situation.hasDeathCertificate, timeframe: situation.timeframe,
    }, null, 2))}</pre>${removed}${flagged}</div>`;
}

function renderChecklists() {
  if (!state.checklists.size) return;
  $("checklists").innerHTML = [...state.checklists.values()].map((entry) => {
    const c = entry.checklist;
    return `<article class="checklist">
      <h3>${esc(c.organisation)}</h3>
      <p class="first-action">First: ${esc(c.firstAction)}</p>
      <h4>Documents to prepare</h4>
      <ul>${c.documents.map((d) =>
        `<li>${esc(d.label)} <span class="status ${esc(d.status)}">${esc(d.status.replaceAll("-", " "))}</span>
         ${d.note ? `<br><span class="deadline">${esc(d.note)}</span>` : ""}</li>`).join("")}</ul>
      <h4>Steps, in order</h4>
      <ol>${c.steps.map((s) =>
        `<li>${esc(s.label)} <span class="status ${esc(s.status)}">${esc(s.status.replaceAll("-", " "))}</span>
         ${s.channel ? `<br><span class="deadline">Channel: ${esc(s.channel)}</span>` : ""}
         ${s.deadlineText ? `<br><span class="deadline">${esc(s.deadlineText)}</span>` : ""}</li>`).join("")}</ol>
      <p class="deadline">Official channel: ${esc(c.officialChannel ?? "")}</p>
      <p class="deadline">${esc(c.deadlineNote ?? "")}</p>
      <p class="hint">${esc(c.disclaimer)}</p>
      <button type="button" data-packet="${esc(entry.link)}">
        Prepare packet for this organisation</button>
    </article>`;
  }).join("");
  for (const btn of document.querySelectorAll("[data-packet]")) {
    btn.onclick = () => preparePacket(btn.dataset.packet);
  }
}

function renderPacket(packet) {
  $("packet").innerHTML = `
    <p><strong>Prepared, not submitted.</strong> Show or use this packet when you contact
    ${esc(packet.organisation.name)} through its official channel. Identity details are
    entered only there.</p>
    <pre class="packet">${esc(JSON.stringify(packet, null, 2))}</pre>
    <button type="button" id="packet-download">Download packet (JSON)</button>`;
  $("packet-download").onclick = () => {
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "afterloss-preparation-packet.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };
}

async function preparePacket(link) {
  const entry = state.checklists.get(link);
  if (!entry || !state.situation) return;
  const approved = await confirmCard({
    text: `Prepare a preparation packet for ${entry.organisation}? ` +
          "Nothing is submitted, and no identity details are included.",
  });
  audit("packet-confirmation", { organisation: entry.organisation, approved });
  if (!approved) return;
  const packet = buildPreparationPacket({
    situation: state.situation,
    organisation: { name: entry.organisation, origin: entry.origin },
    checklist: entry.checklist,
  });
  state.packet = packet;
  audit("packet-prepared", {
    organisation: packet.organisation.name,
    documents: packet.checklist.documents.length,
  });
  renderPacket(packet);
  $("packet").scrollIntoView({ behavior: "smooth", block: "start" });
}

// --- Deterministic demo flow ------------------------------------------------------
function readForm() {
  return {
    relationship: $("relationship").value,
    categories: [...document.querySelectorAll("input[name=category]:checked")]
      .map((i) => i.value),
    country: $("country").value,
    timeframe: $("timeframe").value,
    hasDeathCertificate: $("has-death-certificate").value,
    hasWill: $("has-will").value,
    notes: $("notes").value,
  };
}

async function runDemo(event) {
  event.preventDefault();
  const button = $("demo-run");
  button.disabled = true;
  try {
    const situation = extractSituation(readForm());
    state.situation = situation;
    renderSituation(situation);
    audit("situation-minimised", {
      summary: situation.summary,
      piiRemoved: situation.piiRemoved,
      adversarialFlags: situation.adversarialFlags,
    });

    const relevant = ORGANISATIONS.filter((o) => situation.categories.includes(o.category));
    const toAsk = relevant.length ? relevant : ORGANISATIONS;
    for (const org of toAsk) {
      const peerUrl = state.links.networks.afterloss_mesh[org.link];
      const payload = buildConsentPayload(
        { name: org.name, origin: new URL(peerUrl).origin }, situation);
      const approved = await consentCard(payload);
      state.consent.set(org.link, approved ? "allowed" : "denied");
      audit("peer-consent", {
        organisation: org.link, origin: payload.origin, approved,
        summary: payload.summary,
      });
      renderOrgs();
      if (!approved) continue; // deny = no fetch at all

      const { base } = peerBaseUrl(peerUrl);
      const rules = await fetch(new URL("rules.json", base), { credentials: "omit" })
        .then((r) => { if (!r.ok) throw new Error(`rules fetch ${r.status}`); return r.json(); });
      const checklist = buildChecklist(situation, rules);
      state.checklists.set(org.link, {
        link: org.link, organisation: rules.organisation,
        origin: payload.origin, checklist,
      });
      audit("checklist-built", {
        organisation: rules.organisation,
        documents: checklist.documents.length,
        steps: checklist.steps.length,
      });
      renderChecklists();
    }
    if (state.checklists.size) {
      $("checklists").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } catch (err) {
    $("checklists").innerHTML =
      `<p class="hint">Something went wrong: ${esc(err.message)}. Nothing was submitted anywhere.</p>`;
  } finally {
    button.disabled = false;
  }
}

// --- Agent conversation --------------------------------------------------------------
function chatLine(who, text, kind = "") {
  const div = document.createElement("div");
  div.className = `chat-msg ${kind}`;
  div.innerHTML = `<div class="who">${esc(who)}</div><div>${esc(text)}</div>`;
  $("chat-log").appendChild(div);
  div.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return div;
}

async function runChat() {
  const input = $("chat-input");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
  chatLine("You", text, "user");
  const settings = loadSettings({
    baseUrl: $("router-url").value, model: $("model-name").value,
  });
  settings.baseUrl = $("router-url").value;
  settings.model = $("model-name").value;
  if (!settings.key) {
    chatLine("Guide", "No API key saved yet. Open Model settings, paste your own key " +
      "(it stays in this tab and goes only to your router), save, then send again. " +
      "Or use the deterministic demo above — it needs no key and calls no model.");
    return;
  }
  const send = $("chat-send");
  send.disabled = true;
  try {
    const hooks = {
      onConsent: async (payload) => {
        const approved = await consentCard(payload);
        const org = ORGANISATIONS.find((o) => o.link === payload.organisation);
        if (org) { state.consent.set(org.link, approved ? "allowed" : "denied"); renderOrgs(); }
        return approved;
      },
      onConfirm: confirmCard,
      onAudit: audit,
      onEvent: (t) => chatLine("Activity", t, "event"),
      onPeerChecklist: (link, organisation, origin, checklist) => {
        state.checklists.set(link, { link, organisation, origin, checklist });
        renderChecklists();
      },
    };
    const actions = createSiteActions(state, {
      onAudit: audit,
      onSituation: renderSituation,
      onPacket: renderPacket,
    });
    const answer = await runAgent(
      { ...site, settings, actions, hooks, state },
      site.entry.front_man, text);
    chatLine("Guide", answer);
  } catch (err) {
    chatLine("Guide", `I could not complete that: ${err.message}`);
  } finally {
    send.disabled = false;
  }
}

// --- Settings ---------------------------------------------------------------------------
function initSettings() {
  const settings = loadSettings();
  $("router-url").value = settings.baseUrl;
  $("model-name").value = settings.model;
  if (settings.key) $("api-key").value = settings.key;
  $("settings-status").textContent = settings.key
    ? "A key is saved for this tab session."
    : "No key saved. The deterministic demo needs none.";
  $("key-save").onclick = () => {
    saveSettings({
      baseUrl: $("router-url").value.trim(),
      model: $("model-name").value.trim(),
      key: $("api-key").value.trim(),
    });
    $("settings-status").textContent =
      "Saved for this tab session. The key is sent only to the router above.";
  };
  $("key-clear").onclick = () => {
    clearSettings();
    $("api-key").value = "";
    $("settings-status").textContent = "Key forgotten.";
  };
}

// --- Boot ---------------------------------------------------------------------------------
$("situation-form").addEventListener("submit", runDemo);
$("chat-send").addEventListener("click", runChat);
$("chat-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); runChat(); }
});
initSettings();
renderAudit();

loadSite("./")
  .then((loaded) => {
    site = loaded;
    state.links = loaded.links;
    renderOrgs();
  })
  .catch((err) => {
    $("org-cards").innerHTML =
      `<p class="hint">Could not load the agent manifest: ${esc(err.message)}</p>`;
  });
