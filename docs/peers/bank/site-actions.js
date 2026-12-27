// Organisation desk actions for the reference agent runtime. Grounded in
// this desk's published rules.json; the checklist is deterministic code,
// no model decides documents. The same definitions serve the desk page
// (actions.module) and the action bridge other sites call, so they
// cannot drift. Reads only: this desk accepts no identity details and
// submits nothing.
import { extractSituation, buildChecklist } from "../../lib/gentle-notice-core.js";

// Sites allowed to call these reads through the bridge: the GentleNotice
// Mesh coordinator origin, plus loopback for local development. Exact
// origins only, never "*".
const CALLERS = [
  "https://candaraz.github.io",
  "http://localhost:8080",
  "http://127.0.0.1:8080",
];

let rulesPromise = null;
const rules = () => (rulesPromise ??= fetch(new URL("./rules.json", import.meta.url))
  .then((r) => { if (!r.ok) throw new Error(`rules fetch ${r.status}`); return r.json(); }));

class DeskActions {
  static registerActions(actions) {
    actions.register({
      name: "get_bereavement_rules",
      description: "Build this organisation's deterministic bereavement " +
        "checklist for a category-only situation (relationship, account " +
        "categories, country, will/death-certificate existence). Returns " +
        "documents, ordered steps, deadlines and the official channel. " +
        "Never send names or document/account numbers.",
      effect: "read",
      availability: "shared",
      callerOrigins: CALLERS,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          relationship: { type: "string" },
          categories: { type: "array", items: { type: "string" } },
          country: { type: "string" },
          has_will: { type: "string", enum: ["yes", "no", "unknown"] },
          has_death_certificate: { type: "string", enum: ["yes", "no", "unknown"] },
          timeframe: { type: "string" },
          description: { type: "string",
            description: "Category-only summary, under 140 characters." },
        },
      },
      execute: DeskActions.getRules,
    });
    actions.register({
      name: "get_org_state",
      description: "Read this organisation's name, category, official " +
        "channel and demo status.",
      effect: "read",
      availability: "shared",
      callerOrigins: CALLERS,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: DeskActions.getOrgState,
    });
  }

  static async getRules(args = {}) {
    const published = await rules();
    const situation = extractSituation({
      relationship: args.relationship,
      categories: args.categories,
      country: args.country,
      hasWill: args.has_will,
      hasDeathCertificate: args.has_death_certificate,
      timeframe: args.timeframe,
      notes: args.description ?? "",
    });
    return {
      ok: true,
      organisation: published.organisation,
      demo: Boolean(published.demo),
      situation,
      checklist: buildChecklist(situation, published),
    };
  }

  static async getOrgState() {
    const published = await rules();
    return {
      ok: true,
      organisation: published.organisation,
      category: published.category,
      officialChannel: published.officialChannel,
      demo: Boolean(published.demo),
    };
  }
}

export const registerActions = DeskActions.registerActions;
