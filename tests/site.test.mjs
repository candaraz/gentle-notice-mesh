import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateSite, checkNetwork } from "../tools/validate.mjs";
import { generateOrgSite, validateOrgInput } from "../tools/org-kit.mjs";
import { buildChecklist, extractSituation } from "../docs/lib/afterloss-core.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const docs = path.join(root, "docs");

test("published site passes the structural validator (main + 3 peers)", async () => {
  const { problems, checked } = await validateSite(docs);
  assert.deepEqual(problems, []);
  assert.deepEqual(checked, ["main site", "peer bank", "peer telco", "peer utility"]);
});

test("main network: front agent, specialists, peer links, explicit sly_data", async () => {
  const manifest = JSON.parse(await readFile(path.join(docs, "agent-manifest.json"), "utf8"));
  const network = JSON.parse(await readFile(path.join(docs, "afterloss_mesh.network.json"), "utf8"));
  const links = JSON.parse(await readFile(path.join(docs, "links.json"), "utf8"));
  assert.equal(manifest.networks[0].front_man, "afterloss_guide");
  const front = network.tools.find((t) => t.name === "afterloss_guide");
  for (const ref of ["situation_analyst", "organisation_scout", "packet_guardian",
                     "website_build_checklist", "website_prepare_packet",
                     "website_get_state", "bank_desk", "telco_desk", "utility_desk"]) {
    assert.ok(front.tools.includes(ref), `front agent missing ${ref}`);
  }
  assert.equal(
    links.networks.afterloss_mesh.bank_desk,
    "https://candaraz.github.io/afterloss-mesh/peers/bank/bank_desk");
  assert.ok(manifest.actions.effects.prepare_packet === "irreversible");
  const serialised = JSON.stringify(network);
  assert.ok(!serialised.includes('"sly_data":true'));
  assert.ok(!serialised.includes('"*"'));
});

test("validator rejects sly_data true and unresolved references", () => {
  const problems = [];
  checkNetwork(
    { networks: [{ name: "x", front_man: "a", hocon: "./x.network.json" }],
      llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false,
                    byok_router: "https://api.otari.ai/api/v1" },
      allowed_peers: ["https://example.org"], peer_policy: { mode: "closed" },
      actions: { agentTools: ["get_state"] } },
    { llm_config: { model_name: "m" }, tools: [
      { name: "a", function: { description: "d" }, instructions: "i",
        tools: ["missing_tool"], allow: { to_downstream: { sly_data: true } } },
    ] },
    { networks: { x: {} } },
    "fixture", problems);
  assert.ok(problems.some((p) => p.includes("passes everything")));
  assert.ok(problems.some((p) => p.includes("unresolved tool reference")));
});

test("peer rules build a checklist end-to-end (demo spouse scenario)", async () => {
  const situation = extractSituation({
    relationship: "spouse", categories: ["bank", "telco", "utility"],
    country: "Indonesia", hasWill: "unknown", hasDeathCertificate: "yes",
    timeframe: "within-a-month",
  });
  for (const peer of ["bank", "telco", "utility"]) {
    const rules = JSON.parse(
      await readFile(path.join(docs, "peers", peer, "rules.json"), "utf8"));
    assert.equal(rules.demo, true);
    const checklist = buildChecklist(situation, rules);
    assert.ok(checklist.documents.length >= 2, peer);
    assert.ok(checklist.steps.length >= 3, peer);
    assert.ok(checklist.officialChannel, peer);
  }
});

test("org kit generates a complete desk from one rules JSON", async () => {
  const org = JSON.parse(
    await readFile(path.join(root, "examples/org.example.json"), "utf8"));
  assert.deepEqual(validateOrgInput(org), []);
  const coreSource = await readFile(
    path.join(docs, "lib/afterloss-core.js"), "utf8");
  const files = generateOrgSite(org, { coreSource });
  for (const name of ["agent-manifest.json", "insurance_desk.network.json",
                      "rules.json", "links.json", "index.html",
                      "site-actions.js", "afterloss-core.js"]) {
    assert.ok(files[name], `missing ${name}`);
  }
  const manifest = JSON.parse(files["agent-manifest.json"]);
  const network = JSON.parse(files["insurance_desk.network.json"]);
  const problems = [];
  checkNetwork(manifest, network, JSON.parse(files["links.json"]), "kit", problems);
  assert.deepEqual(problems, []);
  assert.match(files["site-actions.js"], /from "\.\/afterloss-core\.js"/);
});

test("org kit rejects incomplete input", () => {
  assert.ok(validateOrgInput({ organisation: "X" }).length >= 3);
  assert.throws(() => generateOrgSite({ organisation: "X" }), /Invalid organisation/);
});
