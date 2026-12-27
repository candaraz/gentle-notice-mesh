// GentleNotice Mesh page wiring: the deterministic demo (no model, no
// key): form -> minimised situation -> consent card per organisation ->
// cross-origin rules fetch -> checklist -> packet. The agent conversation
// runs the published network via the reference runtime (site.js); both
// paths share state.js and the same deterministic core.

import {
  extractSituation, buildChecklist, buildConsentPayload,
  buildPreparationPacket, appendReceipt, verifyChain, sanitizeOrgRules,
} from "./lib/gentle-notice-core.js";
import { ORGANISATIONS, state, hooks } from "./state.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

// Human labels: the page never shows raw JSON or internal enum values.
const RELATIONSHIP_LABELS = { spouse: "Spouse / partner", child: "Child",
  parent: "Parent", sibling: "Sibling", executor: "Executor", other: "Other" };
const CATEGORY_LABELS = { bank: "Bank accounts / loans", telco: "Phone / internet",
  utility: "Electricity / water / gas", insurance: "Insurance",
  digital: "Email / online accounts", pension: "Pension",
  subscriptions: "Subscriptions", government: "Government documents" };
const TIMEFRAME_LABELS = { "within-a-week": "Within the last week",
  "within-a-month": "Within the last month",
  "one-to-three-months": "1–3 months ago",
  "over-three-months": "Over 3 months ago" };
const YES_NO_LABELS = { yes: "Yes", no: "No", unknown: "Not sure yet" };
const STATUS_LABELS = { prepare: "Prepare", ready: "Ready",
  "to-obtain-first": "Obtain this first", "to-locate": "Locate if it exists",
  "blocked-until-death-certificate": "Waiting for the death certificate" };
const CONDITION_LABELS = { always: null, if_has_will: "Needed because there is a will",
  if_no_will: "Needed because there is no will",
  if_will_unknown: "Needed while it is not yet known whether there is a will",
  if_spouse: "Needed for a spouse / partner",
  if_not_spouse: "Needed because you are not the spouse / partner",
  if_executor: "Needed for the executor" };
const label = (map, v) => map[v] ?? String(v ?? "—").replaceAll("-", " ");

// The complete, exact field set an organisation may receive, as rows.
const FIELD_ROWS = {
  relationship: (f) => ["Your relationship", label(RELATIONSHIP_LABELS, f.relationship)],
  categories: (f) => ["Held in their name",
    (f.categories ?? []).map((c) => label(CATEGORY_LABELS, c)).join(", ") || "Nothing selected"],
  country: (f) => ["Country", f.country
    ? f.country.replace(/\b\w/g, (c) => c.toUpperCase()) : "Not stated"],
  hasWill: (f) => ["Will exists", label(YES_NO_LABELS, f.hasWill)],
  hasDeathCertificate: (f) => ["Death certificate available", label(YES_NO_LABELS, f.hasDeathCertificate)],
  timeframe: (f) => ["When they died", f.timeframe ? label(TIMEFRAME_LABELS, f.timeframe) : "Not stated"],
};
const FIELD_NAMES = { relationship: "relationship", categories: "other account categories",
  country: "country", hasWill: "whether a will exists",
  hasDeathCertificate: "death certificate status", timeframe: "timeframe" };
function situationRows(fields) {
  return Object.keys(FIELD_ROWS).filter((k) => k in fields)
    .map((k) => FIELD_ROWS[k](fields));
}
const rowsHtml = (rows) => `<dl class="field-list">${rows.map(([k, v]) =>
  `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;


// --- Audit -------------------------------------------------------------------
function audit(type, detail) {
  state.audit = appendReceipt(state.audit, { type, detail });
  renderAudit();
}
const AUDIT_LABELS = { "situation-minimised": "Situation minimised to categories",
  "peer-consent": "Consent decision", "checklist-built": "Checklist built",
  "packet-confirmation": "Packet confirmation", "packet-prepared": "Packet prepared",
  "peer-rules-flagged": "Desk rules flagged as instruction-like (withheld)" };
function auditDetailText(r) {
  const d = r.detail ?? {};
  const parts = [];
  if (d.organisation) parts.push(String(d.organisation));
  if (d.origin) parts.push(`origin ${d.origin}`);
  if (typeof d.approved === "boolean") parts.push(d.approved ? "approved" : "denied — nothing sent");
  if (d.documents != null) parts.push(`${d.documents} documents`);
  if (d.steps != null) parts.push(`${d.steps} steps`);
  if (d.summary) parts.push(d.summary);
  if (d.piiRemoved?.length) parts.push(`removed from notes: ${d.piiRemoved.join(", ")}`);
  if (d.adversarialFlags?.length) parts.push(`flagged instruction-like text: ${d.adversarialFlags.join(", ")}`);
  return parts.join(" · ");
}
function renderAudit() {
  $("audit-log").innerHTML = state.audit.map((r) =>
    `<li><strong>${esc(label(AUDIT_LABELS, r.type))}</strong>${auditDetailText(r) ? ` — ${esc(auditDetailText(r))}` : ""}<br>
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
    const previouslyFocused = document.activeElement;
    backdrop.hidden = false;
    backdrop.querySelector(".modal-body-scroll").scrollTop = 0;
    deny.focus({ preventScroll: true });
    const done = (value) => {
      backdrop.hidden = true;
      allow.onclick = deny.onclick = null;
      document.removeEventListener("keydown", onKey);
      previouslyFocused?.focus?.({ preventScroll: true });
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === "Escape") done(false);
      if (e.key === "Tab") { // keep focus inside the dialog
        const focusables = [deny, allow];
        const idx = focusables.indexOf(document.activeElement);
        e.preventDefault();
        focusables[(idx + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length].focus();
      }
    };
    document.addEventListener("keydown", onKey);
    allow.onclick = () => done(true);
    deny.onclick = () => done(false);
  });
}

async function consentCard(payload) {
  return askModal({
    title: `Contact ${payload.organisation}?`,
    bodyHtml: `
      <p><strong>${esc(payload.organisation)}</strong> will be contacted at
      <strong>${esc(payload.origin)}</strong>. This is the complete payload —
      every field, nothing hidden. No names, no document or account numbers:</p>
      ${rowsHtml(situationRows(payload.fields))}
      ${payload.excludedFields?.length ? `<p class="hint"><strong>Not shared with this desk</strong>
      (not relevant to its rules): ${esc(payload.excludedFields.map((f) => FIELD_NAMES[f] ?? f).join(", "))}.
      The categories field names only this desk's own category.</p>` : ""}
      <p class="hint">Request summary shown to the desk: “${esc(payload.summary)}”</p>
      <p class="hint">In this deterministic demo the page only downloads the desk's
      published rules and builds your checklist here; the fields above are what the
      desk's agent receives in the assistant conversation, and nothing else is sent.
      If you deny, nothing is sent and the desk is not contacted at all.</p>`,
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
    <strong>Minimised situation (categories only) — this is all any organisation can receive:</strong>
    ${rowsHtml(situationRows(situation))}${removed}${flagged}</div>`;
}

function renderChecklists() {
  if (!state.checklists.size) return;
  $("checklists").innerHTML = [...state.checklists.values()].map((entry) => {
    const c = entry.checklist;
    return `<article class="checklist">
      <h3>${esc(c.organisation)}</h3>
      ${c.peerWarning ? `<p class="disclaimer" role="alert">${esc(c.peerWarning)}</p>` : ""}
      <p class="first-action">First: ${esc(c.firstAction)}</p>
      <h4>Documents to prepare</h4>
      <ul>${c.documents.map((d) =>
        `<li>${esc(d.label)} <span class="status ${esc(d.status)}">${esc(label(STATUS_LABELS, d.status))}</span>
         ${CONDITION_LABELS[d.condition] ? `<br><span class="deadline">${esc(CONDITION_LABELS[d.condition])}.</span>` : ""}
         ${d.note ? `<br><span class="deadline">${esc(d.note)}</span>` : ""}</li>`).join("")}</ul>
      <h4>Steps, in order</h4>
      <ol>${c.steps.map((s) => {
        const deps = (s.dependsOn ?? []).map((id) =>
          c.documents.find((d) => d.id === id)?.label ??
          c.steps.find((x) => x.id === id)?.label ?? id.replaceAll("-", " "));
        return `<li>${esc(s.label)} <span class="status ${esc(s.status)}">${esc(label(STATUS_LABELS, s.status))}</span>
         ${deps.length ? `<br><span class="deadline">After: ${esc(deps.join(", "))}.</span>` : ""}
         ${CONDITION_LABELS[s.condition] ? `<br><span class="deadline">${esc(CONDITION_LABELS[s.condition])}.</span>` : ""}
         ${s.channel ? `<br><span class="deadline">Channel: ${esc(s.channel)}</span>` : ""}
         ${s.deadlineText ? `<br><span class="deadline">${esc(s.deadlineText)}</span>` : ""}
         ${s.note ? `<br><span class="deadline">${esc(s.note)}</span>` : ""}</li>`;
      }).join("")}</ol>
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
  const c = packet.checklist;
  $("packet").innerHTML = `
    <p><strong>Prepared, not submitted.</strong> Show or use this packet when you contact
    ${esc(packet.organisation.name)} through its official channel. Identity details are
    entered only there.</p>
    <h3>Your situation, in categories</h3>
    ${rowsHtml(situationRows(packet.situation))}
    <h3>Documents to prepare</h3>
    <ul>${c.documents.map((d) =>
      `<li>${esc(d.label)} <span class="status ${esc(d.status)}">${esc(label(STATUS_LABELS, d.status))}</span></li>`).join("")}</ul>
    <h3>Steps, in order</h3>
    <ol>${c.steps.map((s) =>
      `<li>${esc(s.label)} <span class="status ${esc(s.status)}">${esc(label(STATUS_LABELS, s.status))}</span>
       ${s.deadlineText ? `<br><span class="deadline">${esc(s.deadlineText)}</span>` : ""}</li>`).join("")}</ol>
    <p class="hint">${esc(packet.identityDetails)}</p>
    <p class="hint">${esc(packet.nextStep)}</p>
    <p class="hint">${esc(packet.disclaimer)}</p>
    <button type="button" id="packet-download">Download packet (JSON file)</button>`;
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
  $("packet").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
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
        { name: org.name, origin: new URL(peerUrl).origin, category: org.category }, situation);
      const approved = await consentCard(payload);
      state.consent.set(org.link, approved ? "allowed" : "denied");
      audit("peer-consent", {
        organisation: org.link, origin: payload.origin, approved,
        summary: payload.summary,
      });
      renderOrgs();
      if (!approved) continue; // deny = no fetch at all

      const base = peerUrl.slice(0, peerUrl.lastIndexOf("/") + 1);
      const rawRules = await fetch(new URL("rules.json", base), { credentials: "omit" })
        .then((r) => { if (!r.ok) throw new Error(`rules fetch ${r.status}`); return r.json(); });
      const { rules, adversarialFlags } = sanitizeOrgRules(rawRules);
      if (adversarialFlags.length) audit("peer-rules-flagged", {
        organisation: org.link, adversarialFlags });
      const checklist = buildChecklist(situation, rules);
      checklist.peerWarning = adversarialFlags.length
        ? "This desk's published rules contained instruction-like text. It was treated as data, withheld, and not followed; the checklist below uses only the desk's document/step list."
        : null;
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
      $("checklists").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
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
    // production links point at three separate Cloudflare Pages origins.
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
