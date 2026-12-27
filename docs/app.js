// GentleNotice Mesh page wiring: the deterministic demo (no model, no
// key): form -> minimised situation -> consent card per organisation ->
// cross-origin rules fetch -> checklist -> packet. The agent conversation
// runs the published network via the reference runtime (site.js); both
// paths share state.js and the same deterministic core.

import {
  extractSituation, buildChecklist, buildConsentPayload,
  buildPreparationPacket, appendReceipt, verifyChain,
} from "./lib/gentle-notice-core.js";
import { ORGANISATIONS, state, hooks } from "./state.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));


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
      ? new URL(state.links.networks.gentle_notice_mesh[org.link]).origin : "";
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
    a.download = "gentle-notice-preparation-packet.json";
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
      const peerUrl = state.links.networks.gentle_notice_mesh[org.link];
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

      const base = peerUrl.slice(0, peerUrl.lastIndexOf("/") + 1);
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

// --- Boot ---------------------------------------------------------------------------------
hooks.onSituation = renderSituation;
hooks.onPacket = renderPacket;
hooks.onAudit = audit;
hooks.onChecklist = () => { renderChecklists(); renderOrgs(); };
hooks.onConsentRequest = async (payload) => {
  const approved = await consentCard(payload);
  renderOrgs();
  return approved;
};
$("situation-form").addEventListener("submit", runDemo);
renderAudit();

fetch("./links.json", { credentials: "omit" })
  .then((r) => { if (!r.ok) throw new Error(`links fetch ${r.status}`); return r.json(); })
  .then((links) => {
    // ?peer=local serves desks from this origin for offline development;
    // production links point at three different CDN origins.
    if (new URLSearchParams(location.search).get("peer") === "local") {
      for (const org of ORGANISATIONS) {
        links.networks.gentle_notice_mesh[org.link] =
          new URL(`./peers/${org.folder}/${org.link}`, location.href).href;
      }
    }
    state.links = links;
    renderOrgs();
  })
  .catch((err) => {
    $("org-cards").innerHTML =
      `<p class="hint">Could not load organisation links: ${esc(err.message)}</p>`;
  });
