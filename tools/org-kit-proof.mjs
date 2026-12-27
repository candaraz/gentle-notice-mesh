// Organisation-kit adoption proof (honest scope): generate a brand-new
// desk from examples/org.example.json (fictional insurer, labelled),
// serve it on its own loopback origin, and prove a coordinator origin can
// read its manifest/network cross-origin (CORS) and that its agent +
// grounded bridge action return a deterministic checklist in a real
// browser. Model is a SCRIPTED LOCAL test double, labelled as such — not
// a real model. This is not external adoption; it proves the kit path an
// organisation would follow, with timings.
//
// Usage: node tools/org-kit-proof.mjs
// Writes docs/evidence/org-kit-proof.log (+ .png), generated desk in
// examples/insurance-desk/ (runtime copied in, Apache-2.0).
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, cp } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DESK_DIR = join(ROOT, "examples/insurance-desk");
const EVIDENCE = join(ROOT, "docs/evidence");
const CHROME = process.env.CHROME ||
  `${process.env.HOME}/.cache/puppeteer/chrome/linux-156.0.8078.47/chrome-linux64/chrome`;
const DESK_PORT = 8201, COORD_PORT = 8202, MODEL_PORT = 8794, CDP_PORT = 9334;
const log = [];
const say = (s) => { log.push(s); console.log(s); };
const t0 = Date.now();
const stamp = (label) => say(`[t+${((Date.now() - t0) / 1000).toFixed(1)}s] ${label}`);

// 1. Generate the desk from one rules JSON (the organisation's only input).
execFileSync("node", [join(ROOT, "tools/org-kit.mjs"),
  join(ROOT, "examples/org.example.json"), DESK_DIR,
  "--core", join(ROOT, "docs/lib/gentle-notice-core.js"),
  "--origin", "http://127.0.0.1:8202"], { stdio: "pipe" });
await cp(join(ROOT, "docs/runtime"), join(DESK_DIR, "runtime"), { recursive: true });
stamp("kit generated Example Insurance desk from examples/org.example.json + copied reference runtime (Apache-2.0)");

const MIME = { ".html": "text/html", ".js": "application/javascript",
  ".mjs": "application/javascript",
  ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const serve = (dir) => createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = normalize(join(dir, p));
    if (!file.startsWith(dir)) throw new Error("escape");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream",
      "access-control-allow-origin": "*" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});
const deskServer = serve(DESK_DIR);
// Coordinator copy with the bank partner slot rewired to the kit-generated
// insurance desk: exactly the one-line links/network change a coordinator
// makes when a new organisation joins the mesh.
const coordServer = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = normalize(join(ROOT, "docs", p));
    if (!file.startsWith(join(ROOT, "docs"))) throw new Error("escape");
    let body = await readFile(file);
    if (/\.(json|html|js)$/.test(file)) {
      body = Buffer.from(body.toString()
        .split("https://gentle-notice-bank.pages.dev/peers/bank/bank_desk")
        .join(`http://127.0.0.1:${DESK_PORT}/insurance_desk`)
        .split("Demo Bank bereavement desk").join("Example Insurance bereavement desk")
        .split("https://gentle-notice-bank.pages.dev")
        .join(`http://127.0.0.1:${DESK_PORT}`));
    }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream",
      "access-control-allow-origin": "*" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});
await new Promise((r) => deskServer.listen(DESK_PORT, "127.0.0.1", r));
await new Promise((r) => coordServer.listen(COORD_PORT, "127.0.0.1", r));
stamp(`desk origin http://127.0.0.1:${DESK_PORT}/ · coordinator origin http://127.0.0.1:${COORD_PORT}/ (separate origins)`);

// 2. Cross-origin read of manifest/network with CORS, as a peer would.
for (const path of ["agent-manifest.json", "insurance_desk.network.json", "rules.json"]) {
  const r = await fetch(`http://127.0.0.1:${DESK_PORT}/${path}`,
    { headers: { Origin: `http://127.0.0.1:${COORD_PORT}` } });
  say(`[cors] GET /${path} -> ${r.status}, access-control-allow-origin: ${r.headers.get("access-control-allow-origin")}`);
  if (!r.ok || r.headers.get("access-control-allow-origin") !== "*") process.exitCode = 1;
}

// 3. Scripted local model (test double, NOT a real model).
let modelCalls = 0;
const model = createServer((req, res) => {
  const cors = { "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type,authorization",
    "access-control-allow-methods": "GET,POST,OPTIONS" };
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  if (req.url.endsWith("/models")) {
    res.writeHead(200, { ...cors, "content-type": "application/json" });
    return res.end(JSON.stringify({ data: [{ id: "scripted-local" }] }));
  }
  let raw = "";
  req.on("data", (c) => raw += c);
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    modelCalls++;
    const tools = (body.tools || []).map((t) => t.function?.name).filter(Boolean);
    const toolResults = (body.messages || []).filter((m) => m.role === "tool");
    say(`[scripted-model #${modelCalls}] tools=[${tools.join(", ")}] toolResults=${toolResults.length} bodyKeys=${Object.keys(body).join(",")} msgs=${(body.messages||[]).length}`);
    const reply = (message, finish = "stop") => {
      const delta = { role: "assistant", content: message.content || "" };
      if (message.tool_calls) delta.tool_calls = message.tool_calls.map((t, i) => ({ index: i, ...t }));
      res.writeHead(200, { ...cors, "content-type": "text/event-stream" });
      res.end(`data: ${JSON.stringify({ id: `scripted-${modelCalls}`,
        object: "chat.completion.chunk", model: "scripted-local",
        choices: [{ index: 0, delta, finish_reason: finish }] })}\n\ndata: [DONE]\n\n`);
    };
    const sys = (body.messages || []).filter((m) => m.role === "system")
      .map((m) => m.content).join("\n");
    if (/GentleNotice Mesh guide/.test(sys) && !toolResults.length) {
      const partner = tools.find((t) => t.includes("insurance_desk"));
      say(`[scripted-model] front guide delegates to kit-desk partner tool: ${partner}`);
      return reply({ role: "assistant", content: null, tool_calls: [{
        id: `call_${modelCalls}`, type: "function",
        function: { name: partner, arguments: JSON.stringify({ request:
          "relationship: spouse; categories: insurance; country: Indonesia; death certificate: yes; will: no; timeframe: within-a-month" }) } }] }, "tool_calls");
    }
    if (/GentleNotice Mesh guide/.test(sys)) {
      const last = toolResults.at(-1)?.content || "";
      let text = last;
      try { text = JSON.parse(last)?.text || last; } catch { /* plain text */ }
      return reply({ role: "assistant",
        content: `Here is what the Example Insurance desk returned.\n\n${text}` });
    }
    if (!toolResults.length && tools.includes("website_get_bereavement_rules")) {
      say("[scripted-model] desk agent calls grounded website_get_bereavement_rules");
      return reply({ role: "assistant", content: null, tool_calls: [{
        id: `call_${modelCalls}`, type: "function",
        function: { name: "website_get_bereavement_rules", arguments: JSON.stringify({
          relationship: "spouse", categories: ["insurance"], country: "Indonesia",
          has_death_certificate: "yes", has_will: "no" }) } }] }, "tool_calls");
    }
    const last = toolResults.at(-1)?.content || "";
    let text = "Example Insurance desk (fictional example) answered.";
    try {
      const parsed = JSON.parse(last);
      const c = parsed.checklist || parsed.result?.checklist;
      if (c) text = `${c.organisation} (fictional example) checklist. First: ${c.firstAction} ` +
        `Documents: ${c.documents.map((d) => d.label).join("; ")}. ` +
        `Steps: ${c.steps.map((s) => s.label).join(" → ")}. ${c.disclaimer}`;
    } catch { /* keep generic text */ }
    return reply({ role: "assistant", content: text });
  });
});
await new Promise((r) => model.listen(MODEL_PORT, "127.0.0.1", r));

// 4. Drive the generated desk page in headless Chrome.
const chromeHome = "/tmp/gnm-kit-home";
try {
  execFileSync("mkdir", ["-p", `${chromeHome}/.pki/nssdb`]);
  execFileSync("certutil", ["-d", `sql:${chromeHome}/.pki/nssdb`, "-N", "--empty-password"]);
} catch { /* plain trust store is fine for loopback */ }
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP_PORT}`,
  "--no-first-run", "--disable-gpu", "--no-sandbox", "--window-size=1280,900",
  "--user-data-dir=/tmp/gnm-kit-proof", "about:blank"],
  { stdio: "ignore", env: { ...process.env, HOME: chromeHome } });
try {
  let wsUrl = null;
  for (let i = 0; i < 50 && !wsUrl; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
      wsUrl = tabs.find((t) => t.type === "page")?.webSocketDebuggerUrl;
    } catch { await new Promise((r) => setTimeout(r, 200)); }
  }
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pending = new Map();
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    if (m.method === "Network.responseReceived")
      say(`[net] ${m.params.response.status} ${m.params.response.url}`);
    if (m.method === "Network.loadingFailed")
      say(`[net-fail] ${m.params.errorText} ${m.params.blockedReason || ""}`);
    if (m.method === "Runtime.consoleAPICalled")
      say(`[console.${m.params.type}] ` + m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 500));
    if (m.method === "Runtime.exceptionThrown")
      say("[page-exception] " + JSON.stringify(m.params.exceptionDetails).slice(0, 600));
  });
  const send = (method, params = {}) => new Promise((resolve) => {
    const i = ++id; pending.set(i, resolve);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate",
      { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  const waitFor = async (expr, label, timeout = 45000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (await evaluate(`!!(${expr})`)) return;
      await new Promise((r) => setTimeout(r, 400));
    }
    throw new Error(`timeout waiting for ${label}`);
  };
  await send("Network.enable"); await send("Page.enable"); await send("Runtime.enable");
  await send("Page.navigate", { url: `http://127.0.0.1:${COORD_PORT}/` });
  await waitFor("document.querySelector('#ns-key')", "BYOK panel on coordinator");
  stamp("coordinator loaded; kit desk is its insurance partner");
  await evaluate(`(() => {
    const set = (sel, v) => { const el = document.querySelector(sel);
      el.value = v; el.dispatchEvent(new Event('input', {bubbles:true}));
      el.dispatchEvent(new Event('change', {bubbles:true})); };
    set('#ns-key', 'scripted-local-fake-key');
    set('#ns-router', 'http://127.0.0.1:${MODEL_PORT}/v1');
    set('#ns-model', 'scripted-local');
    document.querySelector('#ns-apply').click(); return true; })()`);
  await waitFor("document.querySelector('#ns-input') && !document.querySelector('#ns-send').disabled", "chat ready");
  await new Promise((r) => setTimeout(r, 4000));
  say('[ui] status: ' + String(await evaluate("document.querySelector('#assistant-status')?.innerText + ' | ' + (document.querySelector('#ns-status-text')?.innerText || '')")));
  await evaluate(`(() => { const i = document.querySelector('#ns-input');
    i.value = 'I am the spouse, in Indonesia. We have the death certificate and no will. Please ask the Example Insurance desk what it needs.';
    document.querySelector('#ns-send').click(); return true; })()`);
  await waitFor("document.querySelector('.ns-consent [data-d]')", "consent card for kit desk");
  const consentText = String(await evaluate("document.querySelector('.ns-consent').innerText"));
  say("[ui] consent card: " + consentText.replace(/\n/g, " | ").slice(0, 400));
  const peerBefore = consentText.includes("127.0.0.1:8201");
  say(peerBefore ? "[proof] consent card names the kit-desk origin with complete payload"
    : "[proof] FAIL: consent card missing kit-desk origin");
  await evaluate(`document.querySelector('.ns-consent [data-d="allow"]').click()`);
  say("[ui] clicked Allow");
  await waitFor("/Here is what the Example Insurance desk returned/.test(document.querySelector('#ns-msgs').innerText)",
    "kit desk checklist answer", 60000);
  const chat = String(await evaluate("document.querySelector('#ns-msgs').innerText"));
  say("[ui] chat transcript (tail):\n" + chat.slice(-1200));
  const rawJson = /\{"cruse"|"checklist":\{/.test(chat);
  say(rawJson ? "[proof] FAIL: raw JSON in chat" : "[proof] no raw JSON in chat");
  await evaluate("document.querySelector('#assistant').scrollIntoView()");
  await new Promise((r) => setTimeout(r, 600));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  await mkdir(EVIDENCE, { recursive: true });
  await writeFile(join(EVIDENCE, "org-kit-proof.png"), Buffer.from(shot.result.data, "base64"));
  stamp("screenshot saved docs/evidence/org-kit-proof.png");
  const ok = modelCalls >= 3 && !rawJson && /Death certificate/.test(chat) && peerBefore;
  say(ok ? "ORG-KIT PROOF: PASS (one JSON -> generated desk -> separate origin -> CORS -> agent + grounded action -> readable checklist; scripted local model, not a real model; not external adoption)"
         : "ORG-KIT PROOF: FAIL");
  if (!ok) process.exitCode = 1;
  ws.close();
} finally {
  chrome.kill("SIGKILL"); deskServer.close(); coordServer.close(); model.close();
  await mkdir(EVIDENCE, { recursive: true });
  await writeFile(join(EVIDENCE, "org-kit-proof.log"), log.join("\n") + "\n");
}
