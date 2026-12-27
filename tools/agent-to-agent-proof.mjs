// Agent-to-agent interoperability proof for GentleNotice Mesh.
//
// Drives the REAL site (coordinator served locally on :8080 so the desks'
// callerOrigins allowlist matches, desks served from their production
// cross-origin hosts) in headless Chrome, with a LOCAL SCRIPTED model
// endpoint standing in for the visitor's BYOK router. The scripted model
// is labelled as such in every log line: it is not a real model. What is
// being proved is the runtime path: front agent -> partner consent card ->
// peer network fetched cross-origin -> peer agent runs in the caller's
// browser -> peer agent calls its grounded website_* action through the
// action bridge iframe on the desk origin -> result returns to the guide.
//
// Usage: node tools/agent-to-agent-proof.mjs [allow|decline]
// Writes docs/evidence/agent-to-agent-<mode>.log (+ .png for allow).
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { connect as netConnect } from "node:net";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const MODE = process.argv[2] === "decline" ? "decline" : "allow";
// DESK=bank|telco|utility selects which production desk to prove;
// VIEWPORT=mobile uses a 390x844 window (default desktop 1280x900).
const DESKS = {
  bank: { key: "bank", name: "Demo Bank", category: "bank",
    host: "gentle-notice-bank.pages.dev", tool: "peers_bank_bank_desk" },
  telco: { key: "telco", name: "Demo Telco & ISP", category: "telco",
    host: "gentle-notice-telco.pages.dev", tool: "peers_telco_telco_desk" },
  utility: { key: "utility", name: "Demo Utility", category: "utility",
    host: "gentle-notice-utility.pages.dev", tool: "peers_utility_utility_desk" },
};
const DESK = DESKS[process.env.DESK] || DESKS.bank;
const MOBILE = process.env.VIEWPORT === "mobile";
// LOCAL_DESKS=1: serve the three desks from three separate loopback origins
// (8101/8102/8103) and rewrite the coordinator's peer URLs to them. This
// proves the runtime mechanism end-to-end (consent, cross-origin network
// load, bridge grounded action) while production desk hosting that serves
// HTML without an interstitial/CSP-sandbox is still being arranged; the
// production URLs are the default and are labelled as such in the log.
const LOCAL_DESKS = process.env.LOCAL_DESKS === "1";
// PRODUCTION=1: drive the public deployment (coordinator on GitHub Pages,
// desks on their Cloudflare Pages origins) instead of the local copy.
const PRODUCTION = process.env.PRODUCTION === "1";
const COORDINATOR_URL = PRODUCTION
  ? "https://candaraz.github.io/gentle-notice-mesh/"
  : `http://127.0.0.1:${8080}/`;
const PEER_REWRITE = [
  ["https://gentle-notice-bank.pages.dev/peers/bank/bank_desk",
   "http://127.0.0.1:8101/peers/bank/bank_desk"],
  ["https://gentle-notice-telco.pages.dev/peers/telco/telco_desk",
   "http://127.0.0.1:8102/peers/telco/telco_desk"],
  ["https://gentle-notice-utility.pages.dev/peers/utility/utility_desk",
   "http://127.0.0.1:8103/peers/utility/utility_desk"],
  ["https://gentle-notice-bank.pages.dev", "http://127.0.0.1:8101"],
  ["https://gentle-notice-telco.pages.dev", "http://127.0.0.1:8102"],
  ["https://gentle-notice-utility.pages.dev", "http://127.0.0.1:8103"],
];
const ROOT = fileURLToPath(new URL("../docs/", import.meta.url));
const EVIDENCE = fileURLToPath(new URL("../docs/evidence/", import.meta.url));
const CHROME = process.env.CHROME ||
  `${process.env.HOME}/.cache/puppeteer/chrome/linux-156.0.8078.47/chrome-linux64/chrome`;
const SITE_PORT = 8080, MODEL_PORT = 8792, CDP_PORT = 9333;
const log = [];
const say = (s) => { log.push(s); console.log(s); };

// ---------- static site server (coordinator only; desks stay remote) ----
const MIME = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json",
  ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".md": "text/plain", ".txt": "text/plain" };
const site = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT)) throw new Error("escape");
    let body = await readFile(file);
    if (LOCAL_DESKS && /\.(json|html|js)$/.test(file)) {
      let s = body.toString();
      for (const [a, b] of PEER_REWRITE) s = s.split(a).join(b);
      body = Buffer.from(s);
    }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream",
      "access-control-allow-origin": "*" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});

// ---------- scripted model endpoint (NOT a real model) ------------------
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
    const msgs = body.messages || [];
    const sys = msgs.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const tools = (body.tools || []).map((t) => t.function?.name).filter(Boolean);
    const toolResults = msgs.filter((m) => m.role === "tool");
    const agent = /bereavement desk agent for Demo/.test(sys) ? `${DESK.key}_desk_agent (PEER)`
      : /GentleNotice Mesh guide/.test(sys) ? "gentle_notice_guide (FRONT)" : "other";
    say(`[scripted-model #${modelCalls}] agent=${agent} tools=[${tools.join(", ")}] toolResults=${toolResults.length}`);
    const reply = (message, finish = "stop") => {
      // The reference runtime reads SSE; answer as a one-chunk stream.
      const delta = { role: "assistant", content: message.content || "" };
      if (message.tool_calls) delta.tool_calls = message.tool_calls.map((t, i) => ({ index: i, ...t }));
      const chunk = { id: `scripted-${modelCalls}`, object: "chat.completion.chunk",
        model: "scripted-local",
        choices: [{ index: 0, delta, finish_reason: finish }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } };
      res.writeHead(200, { ...cors, "content-type": "text/event-stream" });
      res.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`);
    };
    const call = (name, args) => reply({ role: "assistant", content: null,
      tool_calls: [{ id: `call_${modelCalls}`, type: "function",
        function: { name, arguments: JSON.stringify(args) } }] }, "tool_calls");

    if (agent.endsWith("_desk_agent (PEER)")) {
      if (!toolResults.length && tools.includes("website_get_bereavement_rules")) {
        say("[scripted-model] peer agent calls its grounded action website_get_bereavement_rules via bridge");
        return call("website_get_bereavement_rules", {
          relationship: "spouse", categories: [DESK.category], country: "Indonesia",
          has_death_certificate: "yes", has_will: "no" });
      }
      const last = toolResults.at(-1)?.content || "";
      say(`[scripted-model] peer agent received grounded result (${last.length} chars), answering`);
      return reply({ role: "assistant", content: formatDeskAnswer(last) });
    }
    if (agent.startsWith("gentle_notice_guide")) {
      if (!toolResults.length) {
        const known = ["situation_analyst", "organisation_scout", "packet_guardian",
          "website_build_checklist", "website_fetch_checklist",
          "website_prepare_packet", "website_get_state"];
        const partner = tools.find((t) => t === DESK.tool) ||
          tools.find((t) => !known.includes(t));
        say(`[scripted-model] front guide delegates to partner tool: ${partner}`);
        // Short enough that the runtime consent card shows the COMPLETE
        // payload without truncating the quote.
        return call(partner, { request: DESK.category === "bank"
          ? `relationship: spouse; categories: bank; country: Indonesia; death certificate: yes; will: no; timeframe: within-a-month`
          : `relationship: spouse; categories: ${DESK.category}; country: Indonesia; death certificate: yes; timeframe: within-a-month` });
      }
      const last = toolResults.at(-1)?.content || "";
      say(`[scripted-model] front guide received partner result (${last.length} chars), answering`);
      return reply({ role: "assistant",
        content: `Here is what the ${DESK.name} desk returned for your category-only situation.\n\n${extractDeskText(last)}` });
    }
    return reply({ role: "assistant", content: "Scripted local model: no rule for this agent." });
  });
});

// Render a grounded checklist result as readable text. The scripted model
// must never echo raw JSON into the chat (a real model summarises; this
// test double formats deterministically and says so).
function parseMaybeJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}
function findChecklist(value, depth = 0) {
  if (!value || depth > 6) return null;
  if (typeof value === "string") return findChecklist(parseMaybeJson(value), depth + 1);
  if (typeof value !== "object") return null;
  if (value.checklist?.documents) return value.checklist;
  for (const v of Object.values(value)) {
    const found = findChecklist(v, depth + 1);
    if (found) return found;
  }
  return null;
}
const STATUS_TEXT = { prepare: "prepare", ready: "ready",
  "to-obtain-first": "obtain this first", "to-locate": "locate if it exists",
  "blocked-until-death-certificate": "waiting for the death certificate" };
function formatDeskAnswer(toolResultText) {
  const c = findChecklist(toolResultText);
  if (!c) return `${DESK.name} bereavement desk (fictional demo): the desk answered, but no checklist could be read from its reply.`;
  const docs = c.documents.map((d) => `- ${d.label} (${STATUS_TEXT[d.status] || d.status})`).join("\n");
  const steps = c.steps.map((s, i) =>
    `${i + 1}. ${s.label} (${STATUS_TEXT[s.status] || s.status})` +
    (s.deadlineText ? ` ${s.deadlineText}` : "")).join("\n");
  return `${c.organisation} (fictional demo) — bereavement checklist, built by deterministic code from the desk's published rules.\n` +
    `First: ${c.firstAction}\n\nDocuments to prepare:\n${docs}\n\nSteps, in order:\n${steps}\n\n` +
    `Official channel: ${c.officialChannel || "see the organisation"}. ${c.disclaimer}`;
}
function extractDeskText(partnerResultText) {
  const parsed = parseMaybeJson(partnerResultText);
  const text = parsed?.text || partnerResultText;
  return String(text).replace(/\{"cruse"[\s\S]*$/, "").trim() ||
    "The desk answered; see the checklist panel on this page.";
}

// ---------- CDP driver ---------------------------------------------------
async function cdpClient() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const tabs = await r.json();
      const tab = tabs.find((t) => t.type === "page");
      if (tab) return tab.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Chrome CDP not reachable");
}

async function main() {
  await new Promise((r) => site.listen(SITE_PORT, "127.0.0.1", r));
  const deskServers = [];
  if (LOCAL_DESKS) {
    for (const port of [8101, 8102, 8103]) {
      const s = createServer(site.listeners("request")[0]);
      await new Promise((r) => s.listen(port, "127.0.0.1", r));
      deskServers.push(s);
    }
    say("[proof] LOCAL_DESKS: desks on http://127.0.0.1:8101/8102/8103 (separate origins)");
  }
  await new Promise((r) => model.listen(MODEL_PORT, "127.0.0.1", r));
  say(`=== Agent-to-agent proof (${MODE}, desk=${DESK.key}, viewport=${MOBILE ? "mobile 390x844" : "desktop 1280x900"}) — SCRIPTED LOCAL MODEL (test double, NOT a real model; real-model check not run), real runtime, real cross-origin desks ===`);
  say(`coordinator: ${COORDINATOR_URL} (${PRODUCTION ? "PUBLIC deployment; desks on Cloudflare Pages origins" : "local copy of the deployed site; desks remote"})`);
  // --no-sandbox: this VM runs as root, Chrome refuses otherwise. This is
  // our own proof harness against our own site; the official checker is
  // run separately and its flag rules are never circumvented there.
  // VM egress needs an authenticated proxy; Chrome cannot take userinfo in
  // --proxy-server. A tiny local CONNECT forwarder injects the auth from
  // the environment; credentials never reach Chrome, the page, or the log.
  const upstream = process.env.https_proxy || process.env.HTTPS_PROXY;
  let fwd = null;
  if (upstream) {
    const u = new URL(upstream);
    const auth = "Basic " + Buffer.from(
      `${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString("base64");
    fwd = createServer((req, res) => { res.writeHead(405); res.end(); });
    fwd.on("connect", (req, client, head) => {
      const sock = netConnect(Number(u.port || 3128), u.hostname, () => {
        sock.write(`CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\n` +
          `Proxy-Authorization: ${auth}\r\n\r\n`);
        let buf = Buffer.alloc(0);
        sock.on("data", function onData(d) {
          buf = Buffer.concat([buf, d]);
          const end = buf.indexOf("\r\n\r\n");
          if (end === -1) return;
          sock.removeListener("data", onData);
          const status = buf.slice(0, end).toString().split("\r\n")[0];
          client.write(`HTTP/1.1 ${status.includes("200") ? "200 Connection Established" : status.split(" ").slice(1).join(" ")}\r\n\r\n`);
          const rest = buf.slice(end + 4);
          if (rest.length) client.write(rest);
          if (head?.length) sock.write(head);
          sock.pipe(client); client.pipe(sock);
        });
      });
      sock.on("error", () => client.destroy());
      client.on("error", () => sock.destroy());
    });
    await new Promise((r) => fwd.listen(8793, "127.0.0.1", r));
  }
  // Seed an NSS db with the VM egress CA (if present) so Chrome trusts the
  // intercepted TLS exactly like curl/node do. No cert checks are disabled.
  const chromeHome = `/tmp/gnm-home-${MODE}`;
  try {
    execFileSync("mkdir", ["-p", `${chromeHome}/.pki/nssdb`]);
    execFileSync("certutil", ["-d", `sql:${chromeHome}/.pki/nssdb`, "-N", "--empty-password"]);
    execFileSync("certutil", ["-d", `sql:${chromeHome}/.pki/nssdb`, "-A", "-t", "C,,",
      "-n", "hatch-egress", "-i", "/usr/local/share/ca-certificates/hatch-egress-ca.crt"]);
  } catch { /* no VM CA: plain Chrome trust store */ }
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP_PORT}`,
    "--no-first-run", "--disable-gpu", "--no-sandbox", "--disable-popup-blocking",
    `--window-size=${process.env.WINDOW_SIZE || (MOBILE ? "390,844" : "1280,900")}`,
    ...(fwd ? ["--proxy-server=http://127.0.0.1:8793", "--proxy-bypass-list=127.0.0.1;localhost"] : []),
    `--user-data-dir=/tmp/gnm-proof-${MODE}-${DESK.key}-${MOBILE ? 'mobile' : 'desktop'}`,
    "about:blank"], { stdio: "ignore", env: { ...process.env, HOME: chromeHome } });
  try {
    const ws = new WebSocket(await cdpClient());
    await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    let id = 0; const pending = new Map(); const requests = [];
    ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
      if (m.method === "Network.requestWillBeSent") requests.push(m.params.request.url);
      if (m.method === "Network.responseReceived")
        say(`[net] ${m.params.response.status} ${m.params.response.url}`);
      if (m.method === "Network.loadingFailed")
        say(`[net-fail] ${m.params.errorText} ${m.params.blockedReason || ""} ${requests.at(-1) || ""}`);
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
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) {
        if (await evaluate(`!!(${expr})`)) return;
        await new Promise((r) => setTimeout(r, 400));
      }
      throw new Error(`timeout waiting for ${label}; chat: ` +
        String(await evaluate("document.querySelector('#ns-msgs')?.innerText.slice(-1500)")) +
        "; status: " + String(await evaluate("document.querySelector('#ns-status-text')?.innerText")));
    };

    await send("Network.enable"); await send("Page.enable"); await send("Runtime.enable");
    await send("Page.navigate", { url: COORDINATOR_URL });
    await waitFor("document.querySelector('#ns-key')", "BYOK panel");
    say("[ui] runtime loaded; filling BYOK panel with scripted local router");
    await evaluate(`(() => {
      const set = (sel, v) => { const el = document.querySelector(sel);
        el.value = v; el.dispatchEvent(new Event('input', {bubbles:true}));
        el.dispatchEvent(new Event('change', {bubbles:true})); };
      set('#ns-key', 'scripted-local-fake-key');
      set('#ns-router', 'http://127.0.0.1:${MODEL_PORT}/v1');
      set('#ns-model', 'scripted-local');
      document.querySelector('#ns-apply').click();
      return true; })()`);
    await waitFor("document.querySelector('#ns-input') && !document.querySelector('#ns-send').disabled",
      "chat ready");
    await new Promise((r) => setTimeout(r, 1500));
    say("[ui] sending category-only request to front guide");
    await evaluate(`(() => { const i = document.querySelector('#ns-input');
      i.value = 'I am the spouse. My partner had ${DESK.category} accounts in Indonesia. We have the death certificate and no will. Please ask the ${DESK.name} desk what it needs.';
      document.querySelector('#ns-send').click(); return true; })()`);
    await waitFor("document.querySelector('.ns-consent [data-d]')", "partner consent card");
    const consentText = String(await evaluate(
      "document.querySelector('.ns-consent').innerText"));
    say("[ui] consent card shown: " + consentText.replace(/\n/g, " | ").slice(0, 500));
    const payloadFields = ["relationship: spouse", `categories: ${DESK.category}`,
      "country: Indonesia", "death certificate: yes",
      ...(DESK.category === "bank" ? ["will: no"] : []),
      "timeframe: within-a-month", DESK.host];
    const leakedWill = DESK.category !== "bank" && /will:/.test(consentText);
    say(leakedWill ? "[proof] FAIL: will status leaked to a desk whose rules do not use it"
      : `[proof] field relevance: ${DESK.key} desk receives only relevant fields` +
        (DESK.category === "bank" ? " (will status included: bank rules use it)"
          : " (will status withheld)"));
    const missing = payloadFields.filter((f) => !consentText.includes(f));
    say(missing.length
      ? `[proof] consent payload INCOMPLETE, missing: ${missing.join(", ")}`
      : "[proof] consent card shows the complete payload (all category fields + destination origin)");
    const peerReqBefore = requests.filter((u) => /pages\.dev|127\.0\.0\.1:810[123]/.test(u)).length;
    say(`[proof] peer-origin requests BEFORE consent decision: ${peerReqBefore}`);
    await evaluate(`document.querySelector('.ns-consent [data-d="${MODE === "allow" ? "allow" : "decline"}"]').click()`);
    say(`[ui] clicked ${MODE === "allow" ? "Allow" : "Decline"}`);
    if (MODE === "allow") {
      // The runtime may ask to open the partner's own window for its
      // grounded actions; approve that too (it is part of the consent flow).
      for (let i = 0; i < 40; i++) {
        const done = await evaluate(
          `/Here is what the ${DESK.name} desk returned/.test(document.querySelector('#ns-msgs').innerText)`);
        if (done) break;
        const opened = await evaluate(`(() => {
          const b = [...document.querySelectorAll('#ns-msgs button')]
            .find((x) => /^Open .*desk/.test(x.innerText));
          if (b) { b.click(); return b.innerText; } return null; })()`);
        if (opened) say(`[ui] clicked partner-window button: ${opened}`);
        await new Promise((r) => setTimeout(r, 1000));
      }
      await waitFor(`/Here is what the ${DESK.name} desk returned/.test(document.querySelector('#ns-msgs').innerText)`,
        "partner result in chat", 60000);
      await new Promise((r) => setTimeout(r, 2000));
    } else {
      await new Promise((r) => setTimeout(r, 6000));
    }
    const peerReqs = requests.filter((u) => /pages\.dev|127\.0\.0\.1:810[123]/.test(u));
    say(`[proof] peer-origin requests total: ${peerReqs.length}`);
    peerReqs.forEach((u) => say(`[proof]   ${u}`));
    const chat = String(await evaluate("document.querySelector('#ns-msgs').innerText"));
    say("[ui] chat transcript (tail):\n" + chat.slice(-1800));
    if (MODE === "allow") {
      await evaluate("document.querySelector('#assistant').scrollIntoView()");
      await new Promise((r) => setTimeout(r, 600));
      const shot = await send("Page.captureScreenshot", { format: "png" });
      await mkdir(EVIDENCE, { recursive: true });
      const shotName = `agent-to-agent-${PRODUCTION ? "production-" : ""}${DESK.key}-${MOBILE ? "mobile" : "desktop"}-allow.png`;
      await writeFile(join(EVIDENCE, shotName), Buffer.from(shot.result.data, "base64"));
      say(`[proof] screenshot saved docs/evidence/${shotName}`);
      const rawJsonInChat = /\{"cruse"|"checklist":\{|"organisation":/.test(chat);
      say(rawJsonInChat ? "[proof] FAIL: raw JSON visible in chat"
        : "[proof] no raw JSON visible in chat; checklist rendered as readable text");
      const deskReqs = peerReqs.filter((u) => u.includes(DESK.host) || /127\.0\.0\.1:810[123]/.test(u));
      const ok = peerReqBefore === 0 && deskReqs.length > 0 && modelCalls >= 3 &&
        !missing.length && !rawJsonInChat && !leakedWill;
      say(ok ? "AGENT-TO-AGENT ALLOW PROOF: PASS (consent gate, cross-origin peer network, peer grounded action, result returned)"
             : "AGENT-TO-AGENT ALLOW PROOF: FAIL");
      if (!ok) process.exitCode = 1;
    } else {
      const ok = peerReqs.length === 0 && !missing.length && !leakedWill;
      say(ok ? "AGENT-TO-AGENT DECLINE PROOF: PASS (peer never contacted)"
             : "AGENT-TO-AGENT DECLINE PROOF: FAIL (peer contacted after decline)");
      if (!ok) process.exitCode = 1;
    }
    ws.close();
  } finally {
    chrome.kill("SIGKILL"); site.close(); model.close(); fwd?.close(); deskServers.forEach((s) => s.close());
    await mkdir(EVIDENCE, { recursive: true });
    await writeFile(join(EVIDENCE,
      `agent-to-agent-${PRODUCTION ? "production-" : ""}${DESK.key}-${MOBILE ? "mobile" : "desktop"}-${MODE}.log`),
      log.join("\n") + "\n");
  }
}
main().catch((e) => { say("ERROR: " + e.message); process.exitCode = 1; });
