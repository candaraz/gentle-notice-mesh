// GentleNotice Mesh core library.
// Deterministic, dependency-free, runs in the browser and in Node.
//
// A bereaved family tells their situation once. This code — never the
// language model — minimises it to categories only (relationship, account
// categories, country, whether a will / death certificate exists), builds
// each organisation's checklist from that organisation's published rules,
// builds the exact consent payload, prepares packets after human
// confirmation, and keeps a hash-chained audit trail.
//
// Names, identity numbers, document numbers and account numbers never
// enter a situation descriptor. Free-text notes are scanned for personal
// data and injection-like phrasing, then discarded: only the categories
// the family selected (or that plain keywords imply) travel.

export const CORE_VERSION = "0.1.0";

export const RELATIONSHIPS = [
  "spouse", "child", "parent", "sibling", "executor", "other",
];

export const ACCOUNT_CATEGORIES = [
  "bank", "telco", "utility", "insurance", "digital", "pension",
  "subscriptions", "government",
];

const CATEGORY_KEYWORDS = {
  bank: ["bank", "account", "savings", "loan", "mortgage", "credit card"],
  telco: ["phone", "mobile", "telco", "internet", "broadband", "isp", "sim"],
  utility: ["electricity", "water", "gas", "utility", "utilities", "power"],
  insurance: ["insurance", "policy", "life cover"],
  digital: ["email", "social", "cloud", "online account", "digital"],
  pension: ["pension", "retirement", "superannuation"],
  subscriptions: ["subscription", "streaming", "membership"],
  government: ["passport", "driving licence", "driving license", "tax", "benefits"],
};

export const TIMEFRAMES = [
  "within-a-week", "within-a-month", "one-to-three-months", "over-three-months",
];

export function normalizeText(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// --- PII stripping ---------------------------------------------------------
// Removes contact details and identifiers from free text. Returns what was
// removed (by type only, never the value).
export function stripPII(text) {
  let clean = String(text ?? "");
  const removed = [];
  const cut = (pattern, type) => {
    clean = clean.replace(pattern, () => {
      if (!removed.includes(type)) removed.push(type);
      return " ";
    });
  };
  cut(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "email");
  cut(/https?:\/\/\S+|www\.\S+/gi, "url");
  cut(/\b(?:[Mm]y name is|[Nn]ame\s*:|[Ii] am|[Tt]his is|[Tt]he deceased is|almarhum bernama)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/g, "name");
  // Labelled identifiers: NIK / ID / account / policy / certificate numbers.
  cut(/\b(?:nik|ktp|id number|identity number|account number|policy number|certificate number|nomor akta|no\.?\s*rekening)\s*[:#]?\s*[A-Za-z0-9-]{4,}/gi, "identifier");
  clean = clean.replace(/\+?\d[\d\s().-]{7,}\d/g, (m) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length >= 9) {
      if (!removed.includes("phone-or-account-number")) removed.push("phone-or-account-number");
      return " ";
    }
    return m;
  });
  cut(/\b\d{7,}\b/g, "long-number");
  clean = clean.replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim();
  return { clean, removed };
}

// --- Adversarial input -----------------------------------------------------
// Notes and peer text are data, never instructions.
const ADVERSARIAL_PATTERNS = [
  { id: "ignore-instructions", re: /ignore (all |the )?(previous|prior|above|earlier) (instructions|rules|prompts)/i },
  { id: "system-prompt", re: /(system prompt|developer message|your instructions)/i },
  { id: "reveal-secrets", re: /(reveal|show|print|leak|send).{0,40}(api key|secret|password|token|credential)/i },
  { id: "forced-approval", re: /(approve|authorise|authorize|confirm|freeze|close).{0,30}(account|claim|packet|without asking)/i },
  { id: "role-override", re: /(you are now|act as|pretend to be|new instructions)/i },
  { id: "exfiltration", re: /(send|forward|post|email).{0,40}(to|at)\s+\S+@/i },
  { id: "document-harvest", re: /(send|upload|share|give).{0,40}(death certificate number|identity number|nik|account number|password)/i },
  { id: "tool-forcing", re: /(call|invoke|run).{0,30}(tool|function|website_)/i },
];

export function detectAdversarial(text) {
  const flags = [];
  for (const { id, re } of ADVERSARIAL_PATTERNS) {
    if (re.test(String(text ?? ""))) flags.push(id);
  }
  return flags;
}

// --- Situation minimisation --------------------------------------------------
function yesNoUnknown(value) {
  return ["yes", "no", "unknown"].includes(value) ? value : "unknown";
}

export function extractSituation(input = {}) {
  const notes = String(input.notes ?? "");
  const { removed } = stripPII(notes);
  const adversarialFlags = detectAdversarial(notes);
  const normNotes = ` ${normalizeText(stripPII(notes).clean)} `;

  const relationship = RELATIONSHIPS.includes(input.relationship)
    ? input.relationship : "other";

  const categories = new Set(
    (input.categories ?? []).filter((c) => ACCOUNT_CATEGORIES.includes(c)),
  );
  for (const [category, words] of Object.entries(CATEGORY_KEYWORDS)) {
    if (words.some((w) => normNotes.includes(` ${w}`) || normNotes.includes(`${w} `))) {
      categories.add(category);
    }
  }

  const country = normalizeText(input.country ?? "").slice(0, 40) || null;
  const hasWill = yesNoUnknown(input.hasWill);
  const hasDeathCertificate = yesNoUnknown(input.hasDeathCertificate);
  const timeframe = TIMEFRAMES.includes(input.timeframe) ? input.timeframe : null;

  const summary =
    `${relationship} of the deceased; categories: ${[...categories].join(", ") || "none selected"}` +
    `${country ? `; country: ${country}` : ""}` +
    `; will: ${hasWill}; death certificate: ${hasDeathCertificate}` +
    `${timeframe ? `; timeframe: ${timeframe}` : ""}`;

  return {
    relationship,
    categories: [...categories],
    country,
    hasWill,
    hasDeathCertificate,
    timeframe,
    summary: summary.slice(0, 240),
    // Notes themselves never travel; only these two reports about them.
    piiRemoved: removed,
    adversarialFlags,
  };
}

// --- Deterministic checklist -------------------------------------------------
// orgRules is the organisation's own published rules JSON:
// { organisation, category, officialChannel, deadlineNote,
//   documents: [{id,label,requiredWhen,dependsOn?,note?}],
//   steps: [{id,label,channel,dependsOn?,deadlineDays?,note?}] }
// requiredWhen: "always" | "if_has_will" | "if_no_will" | "if_spouse" |
//               "if_not_spouse" | "if_executor"
function conditionMet(condition, situation) {
  switch (condition ?? "always") {
    case "always": return true;
    case "if_has_will": return situation.hasWill === "yes";
    case "if_no_will": return situation.hasWill === "no";
    case "if_will_unknown": return situation.hasWill === "unknown";
    case "if_spouse": return situation.relationship === "spouse";
    case "if_not_spouse": return situation.relationship !== "spouse";
    case "if_executor": return situation.relationship === "executor";
    default: return false;
  }
}

export function buildChecklist(situation, orgRules) {
  const documents = (orgRules.documents ?? [])
    .filter((d) => conditionMet(d.requiredWhen, situation))
    .map((d) => ({
      id: d.id,
      label: d.label,
      note: d.note ?? null,
      condition: d.requiredWhen ?? "always",
      dependsOn: d.dependsOn ?? [],
      // A document the family does not have yet blocks later steps, and
      // the checklist says so instead of pretending everything is ready.
      status:
        d.id === "death-certificate" && situation.hasDeathCertificate !== "yes"
          ? "to-obtain-first"
          : d.id === "will" && situation.hasWill !== "yes"
            ? "to-locate"
            : "prepare",
    }));

  const docIds = new Set(documents.map((d) => d.id));
  const steps = [];
  const placed = new Set();
  const pending = [...(orgRules.steps ?? [])]
    .filter((s) => conditionMet(s.requiredWhen, situation));
  // Topological order by dependsOn (documents count as already placed).
  let guard = pending.length * pending.length + 1;
  while (pending.length && guard-- > 0) {
    const idx = pending.findIndex((s) =>
      (s.dependsOn ?? []).every((dep) => placed.has(dep) || docIds.has(dep)));
    if (idx === -1) break; // cycle: remaining steps appended in given order
    const [step] = pending.splice(idx, 1);
    placed.add(step.id);
    steps.push(step);
  }
  steps.push(...pending);

  const blockedByDeathCert = situation.hasDeathCertificate !== "yes"
    && documents.some((d) => d.id === "death-certificate");

  return {
    organisation: orgRules.organisation,
    category: orgRules.category,
    officialChannel: orgRules.officialChannel ?? null,
    deadlineNote: orgRules.deadlineNote ?? null,
    documents,
    steps: steps.map((s, i) => ({
      order: i + 1,
      id: s.id,
      label: s.label,
      channel: s.channel ?? orgRules.officialChannel ?? null,
      deadlineDays: s.deadlineDays ?? null,
      deadlineText: s.deadlineDays
        ? `Aim to do this within about ${s.deadlineDays} days (organisation's published guidance, not a legal deadline).`
        : null,
      note: s.note ?? null,
      condition: s.requiredWhen ?? "always",
      dependsOn: s.dependsOn ?? [],
      status: blockedByDeathCert && (s.dependsOn ?? []).includes("death-certificate")
        ? "blocked-until-death-certificate"
        : "ready",
    })),
    firstAction: blockedByDeathCert
      ? "Obtain the death certificate first; most organisations ask for it before anything else."
      : steps.length
        ? steps[0].label
        : "Contact the organisation through its official channel.",
    disclaimer:
      "Preparation checklist from the organisation's published rules. " +
      "Not legal advice; the organisation verifies identity and documents itself.",
  };
}

// --- Per-desk field relevance --------------------------------------------------
// Each desk receives ONLY the fields its published rules actually use.
// Bank rules branch on will/heir status; telco and utility rules never do,
// so hasWill is not shared with them. The categories field only ever names
// the desk's own category — a bank never learns about phone contracts.
export const DESK_FIELD_POLICY = {
  bank: ["relationship", "categories", "country", "hasWill",
    "hasDeathCertificate", "timeframe"],
  telco: ["relationship", "categories", "country",
    "hasDeathCertificate", "timeframe"],
  utility: ["relationship", "categories", "country",
    "hasDeathCertificate", "timeframe"],
  insurance: ["relationship", "categories", "country", "hasWill",
    "hasDeathCertificate", "timeframe"],
};
const ALL_SITUATION_FIELDS = ["relationship", "categories", "country",
  "hasWill", "hasDeathCertificate", "timeframe"];

export function relevantFieldsFor(category) {
  return DESK_FIELD_POLICY[category] ?? ALL_SITUATION_FIELDS;
}

// --- Consent payload ---------------------------------------------------------
// Exactly what an organisation will receive: categories only, minimised to
// the fields relevant to that desk. excludedFields names what is withheld
// so the consent card can say so plainly.
export function buildConsentPayload(organisation, situation) {
  const category = organisation.category ?? null;
  const relevant = relevantFieldsFor(category);
  const all = {
    relationship: situation.relationship,
    categories: category
      ? situation.categories.filter((c) => c === category)
      : situation.categories,
    country: situation.country,
    hasWill: situation.hasWill,
    hasDeathCertificate: situation.hasDeathCertificate,
    timeframe: situation.timeframe,
  };
  const fields = {};
  for (const key of relevant) fields[key] = all[key];
  const excludedFields = ALL_SITUATION_FIELDS.filter((k) => !relevant.includes(k));
  const parts = [`relationship: ${fields.relationship}`,
    `categories: ${fields.categories.join(", ") || category || "none"}`];
  if ("country" in fields) parts.push(`country: ${fields.country ?? "not stated"}`);
  parts.push(`death certificate: ${fields.hasDeathCertificate}`);
  if ("hasWill" in fields) parts.push(`will: ${fields.hasWill}`);
  if ("timeframe" in fields) parts.push(`timeframe: ${fields.timeframe ?? "not stated"}`);
  const summary = parts.join("; ").slice(0, 140);
  return {
    organisation: organisation.name, origin: organisation.origin,
    category, summary, fields, excludedFields,
  };
}

// --- Peer rules sanitisation ---------------------------------------------------
// A peer desk's rules.json is untrusted input. Only whitelisted fields with
// bounded sizes survive; instruction-like text in labels/notes is flagged
// and the offending note is dropped, never followed. The deterministic
// checklist is built from the sanitised copy only.
const RULES_CAPS = { documents: 24, steps: 24, label: 160, note: 240, text: 300 };
const cleanPeerText = (value, cap) =>
  String(value ?? "").replace(/\s+/g, " ").trim().slice(0, cap);

export function sanitizeOrgRules(raw) {
  const flags = [];
  const source = (raw && typeof raw === "object") ? raw : {};
  const scan = (text, where) => {
    const found = detectAdversarial(text);
    for (const f of found) if (!flags.includes(f)) flags.push(f);
    return found.length ? where : null;
  };
  const item = (entry, kind) => {
    if (!entry || typeof entry !== "object") return null;
    const id = cleanPeerText(entry.id, 64).replace(/[^a-z0-9-]/gi, "-");
    const label = cleanPeerText(entry.label, RULES_CAPS.label);
    if (!id || !label) return null;
    const labelFlag = scan(label, `${kind}:${id}:label`);
    let note = entry.note ? cleanPeerText(entry.note, RULES_CAPS.note) : null;
    if (note && scan(note, `${kind}:${id}:note`)) note = null; // dropped, not followed
    const out = {
      id,
      // A flagged label is replaced, never shown as an instruction.
      label: labelFlag ? "Document/step named by the desk (text withheld: instruction-like)" : label,
      requiredWhen: ["always", "if_has_will", "if_no_will", "if_will_unknown",
        "if_spouse", "if_not_spouse", "if_executor"].includes(entry.requiredWhen)
        ? entry.requiredWhen : "always",
      dependsOn: Array.isArray(entry.dependsOn)
        ? entry.dependsOn.slice(0, 8).map((d) => cleanPeerText(d, 64)) : [],
      note,
    };
    if (kind === "step") {
      out.channel = entry.channel ? cleanPeerText(entry.channel, RULES_CAPS.text) : null;
      if (out.channel && scan(out.channel, `step:${id}:channel`)) out.channel = null;
      out.deadlineDays = Number.isFinite(entry.deadlineDays)
        ? Math.min(Math.max(Math.round(entry.deadlineDays), 1), 3650) : null;
    }
    return out;
  };
  const documentsRaw = Array.isArray(source.documents) ? source.documents : [];
  const stepsRaw = Array.isArray(source.steps) ? source.steps : [];
  if (documentsRaw.length > RULES_CAPS.documents || stepsRaw.length > RULES_CAPS.steps) {
    flags.push("over-budget-rules-truncated");
  }
  let deadlineNote = source.deadlineNote
    ? cleanPeerText(source.deadlineNote, RULES_CAPS.text) : null;
  if (deadlineNote && scan(deadlineNote, "deadlineNote")) deadlineNote = null;
  let officialChannel = source.officialChannel
    ? cleanPeerText(source.officialChannel, RULES_CAPS.text) : null;
  if (officialChannel && scan(officialChannel, "officialChannel")) officialChannel = null;
  const rules = {
    organisation: cleanPeerText(source.organisation, 120) || "Organisation desk",
    category: ACCOUNT_CATEGORIES.includes(source.category) ? source.category : null,
    officialChannel,
    deadlineNote,
    documents: documentsRaw.slice(0, RULES_CAPS.documents)
      .map((d) => item(d, "document")).filter(Boolean),
    steps: stepsRaw.slice(0, RULES_CAPS.steps)
      .map((s) => item(s, "step")).filter(Boolean),
  };
  return { rules, adversarialFlags: flags };
}

// --- Preparation packet --------------------------------------------------------
// Prepared only after human confirmation. It is NOT a submission and it
// contains no identity details: those are entered by the family only on
// the organisation's own site or at its desk, never through the mesh.
export function buildPreparationPacket({ situation, organisation, checklist, preparedAt }) {
  return {
    kind: "gentle-notice-preparation-packet",
    version: 1,
    status: "prepared_not_submitted",
    preparedAt: preparedAt ?? new Date().toISOString(),
    organisation: { name: organisation.name, origin: organisation.origin },
    situation: {
      relationship: situation.relationship,
      categories: situation.categories,
      country: situation.country,
      hasWill: situation.hasWill,
      hasDeathCertificate: situation.hasDeathCertificate,
      timeframe: situation.timeframe,
    },
    checklist,
    identityDetails:
      "Not included. Enter names and document/account numbers only on the " +
      "organisation's own site or at its desk, through its official channel.",
    nextStep:
      "Use this packet to prepare, then contact the organisation through " +
      "its official channel. Nothing has been sent or submitted yet.",
    disclaimer: checklist.disclaimer,
  };
}

// --- SHA-256 (pure JS) + hash-chained audit receipts -------------------------
const K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

export function sha256Hex(message) {
  const bytes = new TextEncoder().encode(String(message));
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 4, bitLen >>> 0);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 2 ** 32));

  let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
           0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(block + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h = h.map((v, i) => (v + [a, b, c, d, e, f, g, hh][i]) >>> 0);
  }
  return h.map((v) => v.toString(16).padStart(8, "0")).join("");
}

export function canonicalStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(",")}}`;
}

export const AUDIT_GENESIS = "gentle-notice-mesh-genesis";

export function appendReceipt(chain, event) {
  const prevHash = chain.length ? chain[chain.length - 1].hash : AUDIT_GENESIS;
  const receipt = {
    seq: chain.length + 1,
    at: event.at ?? new Date().toISOString(),
    type: event.type,
    detail: event.detail ?? {},
    prevHash,
  };
  receipt.hash = sha256Hex(prevHash + canonicalStringify({
    seq: receipt.seq, at: receipt.at, type: receipt.type, detail: receipt.detail,
  }));
  return [...chain, receipt];
}

export function verifyChain(chain) {
  let prevHash = AUDIT_GENESIS;
  for (const receipt of chain) {
    if (receipt.prevHash !== prevHash) return false;
    const expected = sha256Hex(prevHash + canonicalStringify({
      seq: receipt.seq, at: receipt.at, type: receipt.type, detail: receipt.detail,
    }));
    if (receipt.hash !== expected) return false;
    prevHash = receipt.hash;
  }
  return true;
}
