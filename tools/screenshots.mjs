// Final screenshot set from the LIVE demo (deterministic demo flow, no
// model, no key — labelled as such in the UI). Desktop 1280x900 and
// mobile 390x844: home/situation, minimised situation, consent card with
// complete payload, three checklists, preparation packet, audit trail,
// assistant panel, and a demo desk page.
// Usage: node tools/screenshots.mjs  -> docs/evidence/screenshots/*.png
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { connect as netConnect } from "node:net";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../docs/evidence/screenshots/", import.meta.url));
const CHROME = process.env.CHROME ||
  `${process.env.HOME}/.cache/puppeteer/chrome/linux-156.0.8078.47/chrome-linux64/chrome`;
const SITE = "https://candaraz.github.io/gentle-notice-mesh/";
const log = [];
const say = (s) => { log.push(s); console.log(s); };

// VM egress proxy forwarder (same approach as agent-to-agent-proof.mjs):
// credentials stay in this process, never reach Chrome or the log.
const upstream = process.env.https_proxy || process.env.HTTPS_PROXY;
let fwd = null;
if (upstream) {
  const u = new URL(upstream);
  const auth = "Basic " + Buffer.from(
    `${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString("base64");
  fwd = createServer((req, res) => { res.writeHead(405); res.end(); });
  fwd.on("connect", (req, client, head) => {
    const sock = netConnect(Number(u.port || 3128), u.hostname, () => {
      sock.write(`CONNECT ${req.url} HTTP/1.1\r\nHost: ${req.url}\r\nProxy-Authorization: ${auth}\r\n\r\n`);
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
  await new Promise((r) => fwd.listen(8795, "127.0.0.1", r));
}
const chromeHome = "/tmp/gnm-shots-home";
try {
  execFileSync("mkdir", ["-p", `${chromeHome}/.pki/nssdb`]);
  execFileSync("certutil", ["-d", `sql:${chromeHome}/.pki/nssdb`, "-N", "--empty-password"]);
  execFileSync("certutil", ["-d", `sql:${chromeHome}/.pki/nssdb`, "-A", "-t", "C,,",
    "-n", "hatch-egress", "-i", "/usr/local/share/ca-certificates/hatch-egress-ca.crt"]);
} catch { /* plain trust store */ }

async function runViewport(name, width, height, port) {
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`,
    "--no-first-run", "--disable-gpu", "--no-sandbox", `--window-size=${width},${height}`,
    ...(fwd ? ["--proxy-server=http://127.0.0.1:8795", "--proxy-bypass-list=127.0.0.1;localhost"] : []),
    `--user-data-dir=/tmp/gnm-shots-${name}`, "about:blank"],
    { stdio: "ignore", env: { ...process.env, HOME: chromeHome } });
  try {
    let wsUrl = null;
    for (let i = 0; i < 50 && !wsUrl; i++) {
      try {
        const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        wsUrl = tabs.find((t) => t.type === "page")?.webSocketDebuggerUrl;
      } catch { await new Promise((r) => setTimeout(r, 200)); }
    }
    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener("open", r, { once: true }));
    let id = 0; const pending = new Map();
    ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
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
        await new Promise((r) => setTimeout(r, 300));
      }
      throw new Error(`timeout: ${label}`);
    };
    const shot = async (label) => {
      await new Promise((r) => setTimeout(r, 500));
      const s = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(join(OUT, `${name}-${label}.png`), Buffer.from(s.result.data, "base64"));
      say(`[shot] ${name}-${label}.png`);
    };
    const scrollTo = (sel) => evaluate(
      `document.querySelector('${sel}').scrollIntoView({block:'start'}); window.scrollBy(0,-10); true`);

    await send("Page.enable"); await send("Runtime.enable");
    await send("Page.navigate", { url: SITE });
    await waitFor("document.querySelector('#org-cards .org-card')", "org cards");
    await waitFor("/Assistant (connected|needs your)/.test(document.querySelector('#assistant-status').innerText)", "assistant ready");
    await shot("01-home-situation");
    await evaluate("document.querySelector('#demo-run').click(); true");
    await waitFor("!document.querySelector('#modal-backdrop').hidden", "consent card");
    await shot("02-consent-complete-payload");
    // Allow all three consent cards in sequence.
    for (let i = 0; i < 3; i++) {
      await evaluate("document.querySelector('#modal-allow').click(); true");
      await new Promise((r) => setTimeout(r, 1200));
    }
    await waitFor("document.querySelectorAll('#checklists .checklist').length === 3", "3 checklists");
    await scrollTo("#situation-preview");
    await shot("03-minimised-situation");
    await scrollTo("#checklists-heading");
    await shot("04-checklists");
    await evaluate("document.querySelector('[data-packet]').click(); true");
    await waitFor("!document.querySelector('#modal-backdrop').hidden", "packet confirm");
    await evaluate("document.querySelector('#modal-allow').click(); true");
    await waitFor("document.querySelector('#packet-download')", "packet rendered");
    await scrollTo("#packet-heading");
    await shot("05-preparation-packet");
    await scrollTo("#audit-heading");
    await shot("06-audit-trail");
    await scrollTo("#assistant-heading");
    await shot("07-assistant-byok");
    const bodyText = String(await evaluate("document.body.innerText"));
    const rawJson = /\{"cruse"|"checklist":\{|"relationship":/.test(bodyText);
    say(rawJson ? `[check] ${name}: FAIL raw JSON visible` : `[check] ${name}: no raw JSON visible`);
    if (rawJson) process.exitCode = 1;
    ws.close();
  } finally { chrome.kill("SIGKILL"); }
}

await mkdir(OUT, { recursive: true });
await runViewport("desktop", 1280, 900, 9335);
await runViewport("mobile", 390, 844, 9336);
fwd?.close();
say("SCREENSHOTS: done");
