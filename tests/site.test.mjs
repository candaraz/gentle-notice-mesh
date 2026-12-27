import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateSite, checkNetwork } from "../tools/validate.mjs";
import { generateOrgSite, validateOrgInput } from "../tools/org-kit.mjs";
import { buildChecklist, extractSituation } from "../docs/lib/gentle-notice-core.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const docs = path.join(root, "docs");

test("published site passes the structural validator (main + 3 peers)", async () => {
  const { problems, checked } = await validateSite(docs);
  assert.deepEqual(problems, []);
  assert.deepEqual(checked, ["main site", "peer bank", "peer telco", "peer utility"]);
});

test("main network: front agent, specialists, peer links, explicit sly_data", async () => {
  const manifest = JSON.parse(await readFile(path.join(docs, "agent-manifest.json"), "utf8"));
  const network = JSON.parse(await readFile(path.join(docs, "gentle_notice_mesh.network.json"), "utf8"));
  const links = JSON.parse(await readFile(path.join(docs, "links.json"), "utf8"));
  assert.equal(manifest.networks[0].front_man, "gentle_notice_guide");
  const front = network.tools.find((t) => t.name === "gentle_notice_guide");
  for (const ref of ["situation_analyst", "organisation_scout", "packet_guardian",
                     "website_build_checklist", "website_prepare_packet",
                     "website_get_state"]) {
    assert.ok(front.tools.includes(ref), `front agent missing ${ref}`);
  }
  for (const url of Object.values(links.networks.gentle_notice_mesh)) {
    assert.ok(front.tools.includes(url), `front agent missing peer ${url}`);
  }
  assert.ok(!("link_slots" in network), "partners are URLs in tools, not link slots");
  // Peers live on three different free CDN origins (cross-origin proof).
  const peerUrls = Object.values(links.networks.gentle_notice_mesh);
  assert.equal(new Set(peerUrls.map((u) => new URL(u).origin)).size, 3);
  for (const url of peerUrls) {
    assert.ok(manifest.allowed_peers.includes(new URL(url).origin), url);
  }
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
    path.join(docs, "lib/gentle-notice-core.js"), "utf8");
  const files = generateOrgSite(org, { coreSource });
  for (const name of ["agent-manifest.json", "insurance_desk.network.json",
                      "rules.json", "links.json", "index.html", "site.js",
                      "rules-view.js", "bridge/action-bridge.html",
                      "bridge/agent-manifest.json", "bridge/bridge-actions.js",
                      "site-actions.js", "gentle-notice-core.js"]) {
    assert.ok(files[name], `missing ${name}`);
  }
  const manifest = JSON.parse(files["agent-manifest.json"]);
  const network = JSON.parse(files["insurance_desk.network.json"]);
  const problems = [];
  checkNetwork(manifest, network, JSON.parse(files["links.json"]), "kit", problems);
  assert.deepEqual(problems, []);
  assert.match(files["site-actions.js"], /from "\.\/gentle-notice-core\.js"/);
});

test("org kit rejects incomplete input", () => {
  assert.ok(validateOrgInput({ organisation: "X" }).length >= 3);
  assert.throws(() => generateOrgSite({ organisation: "X" }), /Invalid organisation/);
});

test("reference runtime integrated; minified LangChain bundle removed", async () => {
  for (const dir of [docs, ...["bank", "telco", "utility"].map(
      (o) => path.join(docs, "peers", o))]) {
    const index = await readFile(path.join(dir, "runtime/index.js"), "utf8");
    assert.match(index, /export async function boot/);
    await readFile(path.join(dir, "runtime/LICENSE.txt"), "utf8");
    const bundle = await readFile(
      path.join(dir, "runtime/generated/agent-runner.bundle.js"), "utf8");
    assert.ok(bundle.length < 4096, "bundle stub only");
    assert.match(bundle, /removed from this static deployment/);
  }
});

test("site actions expose the runtime registerActions contract", async () => {
  const main = await import("../docs/site-actions.js");
  assert.equal(typeof main.registerActions, "function");
  const registered = [];
  main.registerActions({ register: (d) => registered.push(d) });
  assert.deepEqual(registered.map((d) => [d.name, d.effect]), [
    ["build_checklist", "read"],
    ["fetch_checklist", "read"],
    ["prepare_packet", "irreversible"],
    ["get_state", "read"],
  ]);
  const built = registered[0].execute({
    relationship: "spouse", categories: ["bank"], country: "Indonesia",
    has_will: "unknown", has_death_certificate: "yes",
    description: "mail me at a@b.example, account 123456789012",
  });
  assert.equal(built.ok, true);
  assert.ok(!JSON.stringify(built.situation).includes("a@b.example"));
  const refused = registered[2].execute({ organisation: "bank_desk" });
  assert.equal(refused.ok, false); // no checklist yet: refuses, changes nothing
});

test("desk instructions embed their published rules (grounded without bridge)", async () => {
  for (const peer of ["bank", "telco", "utility"]) {
    const rules = JSON.parse(
      await readFile(path.join(docs, "peers", peer, "rules.json"), "utf8"));
    const net = JSON.parse(await readFile(
      path.join(docs, "peers", peer, `${peer}_desk.network.json`), "utf8"));
    const instructions = net.tools[0].instructions;
    for (const d of rules.documents) assert.ok(instructions.includes(d.label), peer);
    assert.ok(instructions.includes(rules.officialChannel), peer);
  }
});
