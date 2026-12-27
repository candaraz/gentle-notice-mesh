// Organisation desk site actions: grounded in this desk's published
// rules.json. The checklist is deterministic; no model decides documents.
import { extractSituation, buildChecklist } from "../../lib/afterloss-core.js";

let rulesPromise = null;
const rules = () => (rulesPromise ??= fetch("./rules.json").then((r) => r.json()));

export const actions = {
  async website_get_bereavement_rules(args) {
    const published = await rules();
    const situation = extractSituation({
      relationship: args.relationship,
      categories: args.categories,
      country: args.country,
      hasWill: args.has_will,
      hasDeathCertificate: args.has_death_certificate,
      timeframe: args.timeframe,
      notes: args.description ?? args.request ?? "",
    });
    return {
      status: "succeeded",
      organisation: published.organisation,
      demo: Boolean(published.demo),
      situation,
      checklist: buildChecklist(situation, published),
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
