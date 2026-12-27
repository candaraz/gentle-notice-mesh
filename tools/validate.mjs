// GentleNotice Mesh structural validator (our own, written from the spec
// text). It checks the published artifacts the way a peer runtime would
// read them. It is NOT the official conformance checker and passing it
// does not claim official conformance.
//
// Usage: node tools/validate.mjs [docs-dir]

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{16,}/, /sk-proj-[A-Za-z0-9_-]{10,}/,
  /otk_[A-Za-z0-9_-]{10,}/, /AIza[A-Za-z0-9_-]{20,}/,
  /gsk_[A-Za-z0-9_-]{16,}/, /hf_[A-Za-z0-9_-]{16,}/,
  /"authorization"\s*:\s*"Bearer\s+[A-Za-z0-9._-]{12,}"/i,
];

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

export function checkNetwork(manifest, network, links, label, problems) {
  const fail = (msg) => problems.push(`${label}: ${msg}`);
  if (!Array.isArray(manifest.networks) || !manifest.networks.length) {
    fail("manifest.networks must list at least one network");
    return;
  }
  if (manifest.networks.length > 20) fail("more than 20 networks");
  const names = new Set();
  for (const entry of manifest.networks) {
    for (const field of ["name", "front_man", "hocon"]) {
      if (!entry[field] || typeof entry[field] !== "string") {
        fail(`network entry missing string field ${field}`);
      }
    }
    if (names.has(entry.name)) fail(`duplicate network name ${entry.name}`);
    names.add(entry.name);
  }
  const router = manifest.llm_router ?? {};
  if (!/^https:\/\//.test(router.base_url ?? "")) fail("llm_router.base_url must be https");
  if (router.mock !== false) fail("llm_router.mock must be false");
  if (!/^https:\/\//.test(router.byok_router ?? "")) fail("llm_router.byok_router must be https");
  if (!Array.isArray(manifest.allowed_peers)) {
    fail("allowed_peers must be a list of peer origins (empty for a desk that calls nobody)");
  }
  for (const [slot, url] of Object.entries(links?.networks?.[manifest.networks[0].name] ?? {})) {
    const origin = new URL(url).origin;
    if (!(manifest.allowed_peers ?? []).includes(origin)) {
      fail(`links binding ${slot} origin ${origin} is not in allowed_peers`);
    }
  }
  for (const origin of manifest.allowed_peers ?? []) {
    if (!/^https:\/\/[^/]+$/.test(origin)) fail(`allowed_peers entry is not an https origin: ${origin}`);
  }
  if (manifest.peer_policy?.mode !== "closed") fail("peer_policy.mode must be closed");
  const agentTools = manifest.actions?.agentTools ?? [];
  if (!agentTools.length || agentTools.some((t) => typeof t !== "string")) {
    fail("actions.agentTools must be a list of strings");
  }

  const entry = manifest.networks[0];
  const tools = network.tools ?? [];
  const toolNames = new Set();
  for (const tool of tools) {
    if (!tool.name) fail("tool entry without name");
    if (toolNames.has(tool.name)) fail(`duplicate agent/tool name ${tool.name}`);
    toolNames.add(tool.name);
  }
  const agents = tools.filter((t) => !t.toolbox && !t.class);
  if (!agents.length) fail("network has no agents");
  if (!agents.some((a) => a.name === entry.front_man)) {
    fail(`front_man ${entry.front_man} is not an agent`);
  }
  if (!agents.some((a) => a.instructions)) fail("no agent has instructions");
  if (!network.llm_config?.model_name && !network.llm_config?.model) {
    fail("llm_config model missing");
  }
  const bound = links?.networks?.[entry.name] ?? {};
  for (const [slot, url] of Object.entries(bound)) {
    if (!/^https:\/\//.test(url)) fail(`links binding ${slot} is not https`);
    if (url.endsWith("/") || /\.(json|hocon)$/.test(url)) {
      fail(`links binding ${slot} must end in the network name: ${url}`);
    }
  }
  let grounded = false;
  for (const agent of agents) {
    if (!agent.function?.description) fail(`agent ${agent.name} has no function description`);
    for (const ref of agent.tools ?? []) {
      if (typeof ref !== "string") { fail(`${agent.name}: non-string tool ref`); continue; }
      if (ref.startsWith("website_")) grounded = true;
      if (!toolNames.has(ref) && !ref.startsWith("website_") && !(ref in bound)
          && !/^https:\/\//.test(ref)) {
        fail(`${agent.name}: unresolved tool reference "${ref}"`);
      }
      if (/\$\{/.test(ref)) fail(`${agent.name}: unresolved substitution in "${ref}"`);
    }
    for (const [direction, rule] of Object.entries(agent.allow ?? {})) {
      const sly = rule?.sly_data;
      if (sly === true || sly === "*") {
        fail(`${agent.name}: allow.${direction}.sly_data passes everything`);
      } else if (Array.isArray(sly)) {
        if (sly.includes("*")) fail(`${agent.name}: allow.${direction}.sly_data contains "*"`);
        if (sly.some((f) => typeof f !== "string")) {
          fail(`${agent.name}: allow.${direction}.sly_data has non-string field`);
        }
      } else if (sly !== undefined && sly !== false && typeof sly !== "object") {
        fail(`${agent.name}: allow.${direction}.sly_data unsupported form`);
      }
    }
  }
  if (!grounded && !agentTools.length) fail("no grounded website_* capability");
}

export async function validateSite(docsDir) {
  const problems = [];
  const checked = [];

  const checkDir = async (dir, label) => {
    const manifest = await readJson(path.join(dir, "agent-manifest.json"));
    const entry = manifest.networks[0];
    const network = await readJson(path.join(dir, entry.hocon.replace(/^\.\//, "")));
    let links = { version: 1, networks: {} };
    try { links = await readJson(path.join(dir, "links.json")); } catch { /* optional */ }
    checkNetwork(manifest, network, links, label, problems);
    for (const rel of ["runtime/index.js", "runtime/LICENSE.txt",
                       "bridge/action-bridge.html", "bridge/agent-manifest.json",
                       "bridge/bridge-actions.js", "site.js", "site-actions.js"]) {
      try { await readFile(path.join(dir, rel), "utf8"); }
      catch { problems.push(`${label}: missing ${rel}`); }
    }
    try {
      const bundle = await readFile(
        path.join(dir, "runtime/generated/agent-runner.bundle.js"), "utf8");
      if (bundle.length > 4096) {
        problems.push(`${label}: minified LangChain bundle present (must stay removed)`);
      }
    } catch { /* absent is also fine */ }
    checked.push(label);
    return { manifest, entry };
  };

  await checkDir(docsDir, "main site");

  const peersDir = path.join(docsDir, "peers");
  let peerNames = [];
  try { peerNames = await readdir(peersDir); } catch { /* no peers */ }
  for (const peer of peerNames.sort()) {
    const dir = path.join(peersDir, peer);
    await checkDir(dir, `peer ${peer}`);
    const rules = await readJson(path.join(dir, "rules.json"));
    if (!rules.organisation || !rules.category || !rules.officialChannel) {
      problems.push(`peer ${peer}: rules.json needs organisation, category, officialChannel`);
    }
    if (!Array.isArray(rules.documents) || !rules.documents.length) {
      problems.push(`peer ${peer}: rules.json documents missing`);
    }
    if (!Array.isArray(rules.steps) || !rules.steps.length) {
      problems.push(`peer ${peer}: rules.json steps missing`);
    }
    if (rules.demo !== true) {
      problems.push(`peer ${peer}: demo rules must be labelled demo:true`);
    }
  }

  // Secret scan over published JSON/HTML/JS.
  const scan = async (dir) => {
    for (const name of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, name.name);
      if (name.isDirectory()) { await scan(full); continue; }
      if (!/\.(json|html|js|css|md)$/.test(name.name)) continue;
      const text = await readFile(full, "utf8");
      for (const pattern of SECRET_PATTERNS) {
        if (pattern.test(text)) problems.push(`possible secret in ${full}`);
      }
    }
  };
  await scan(docsDir);

  return { problems, checked };
}

async function main() {
  const docsDir = process.argv[2] ?? "docs";
  const { problems, checked } = await validateSite(docsDir);
  for (const label of checked) console.log(`checked: ${label}`);
  if (problems.length) {
    for (const p of problems) console.log(`FAIL ${p}`);
    console.log(`Result: FAIL (${problems.length} problem(s)) — structural self-check only, not official conformance.`);
    process.exit(1);
  }
  console.log("Result: PASS (structural self-check only — official conformance checker not run).");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(err.message); process.exit(1); });
}
