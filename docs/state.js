// Shared page state for GentleNotice Mesh. The deterministic UI (app.js)
// and the agent site actions (site-actions.js, loaded by the reference
// runtime) import this same module URL, so both see one state.

export const ORGANISATIONS = [
  { link: "bank_desk", name: "Demo Bank — Bereavement Desk",
    category: "bank", folder: "bank" },
  { link: "telco_desk", name: "Demo Telco & ISP — Bereavement Desk",
    category: "telco", folder: "telco" },
  { link: "utility_desk", name: "Demo Utility — Bereavement Desk",
    category: "utility", folder: "utility" },
];

export const state = {
  situation: null,
  checklists: new Map(), // link -> {link, organisation, origin, checklist}
  consent: new Map(),    // link -> "not-asked" | "allowed" | "denied"
  audit: [],
  links: null,
  packet: null,
};
for (const org of ORGANISATIONS) state.consent.set(org.link, "not-asked");

// Render/audit callbacks registered by app.js; actions call them if present.
export const hooks = {
  onSituation: null,
  onPacket: null,
  onAudit: null,
  onChecklist: null,
  onConsentRequest: null, // async (payload) -> bool, registered by app.js
};
