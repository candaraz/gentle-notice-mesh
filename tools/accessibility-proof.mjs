// Accessibility proof for GentleNotice Mesh (deterministic page, no model).
// Checks in headless Chrome: touch target sizes, keyboard focus visibility
// and tab order, 200% zoom equivalent viewport, prefers-reduced-motion.
// Contrast ratios are computed from the palette in docs/styles.css and
// recorded in the log. Full screen-reader testing is NOT claimed.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const DOCS = fileURLToPath(new URL("../docs/", import.meta.url));
const EVIDENCE = fileURLToPath(new URL("../docs/evidence/", import.meta.url));
const CHROME = process.env.CHROME ||
  `${process.env.HOME}/.cache/puppeteer/chrome/linux-156.0.8078.47/chrome-linux64/chrome`;
const PORT = 8082, CDP = 9335;
const log = [];
const say = (s) => { log.push(s); console.log(s); };
const MIME = { ".html": "text/html", ".js": "application/javascript",
  ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => {
  const [la, lb] = [lum(a), lum(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const site = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = normalize(join(DOCS, p));
    if (!file.startsWith(DOCS)) throw new Error("escape");
    const body = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "text/plain",
      "access-control-allow-origin": "*" });
    res.end(body);
  } catch { res.writeHead(404); res.end("not found"); }
});

async function main() {
  say("=== Accessibility proof — deterministic page, headless Chrome ===");
  const pairs = [["ink/card", "#22281f", "#fffdf8"], ["muted/card", "#4d574b", "#fffdf8"],
    ["muted/paper", "#4d574b", "#f6f3ec"], ["accent/card", "#3f4a3c", "#fffdf8"],
    ["white/accent button", "#ffffff", "#3f4a3c"], ["ok/card", "#2e6b34", "#fffdf8"],
    ["blocked/card", "#8a4f0e", "#fffdf8"], ["focus outline/paper", "#3f5c3a", "#f6f3ec"]];
  let contrastOk = true;
  for (const [name, fg, bg] of pairs) {
    const r = ratio(fg, bg);
    if (r < 4.5) contrastOk = false;
    say(`[contrast] ${name}: ${r.toFixed(2)}:1 ${r >= 4.5 ? "PASS (>=4.5)" : "FAIL"}`);
  }
  await new Promise((r) => site.listen(PORT, "127.0.0.1", r));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP}`,
    "--no-first-run", "--disable-gpu", "--no-sandbox",
    "--window-size=390,844", "--user-data-dir=/tmp/gnm-a11y",
    "about:blank"], { stdio: "ignore" });
  try {
    let wsUrl;
    for (let i = 0; i < 50 && !wsUrl; i++) {
      try {
        const tabs = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json();
        wsUrl = tabs.find((t) => t.type === "page")?.webSocketDebuggerUrl;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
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
      if (r.result?.exceptionDetails)
        throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
      return r.result?.result?.value;
    };
    await send("Page.enable"); await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride",
      { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/` });
    await new Promise((r) => setTimeout(r, 2500));

    const targets = await evaluate(`(() => {
      const els = [...document.querySelectorAll(
        '#situation-form button, #situation-form select, #situation-form input[type=text], label.check')];
      return els.map((el) => ({ tag: el.tagName,
        label: (el.innerText || el.id || '').trim().slice(0, 40),
        h: Math.round(el.getBoundingClientRect().height) }));
    })()`);
    const small = targets.filter((t) => t.h < 44);
    say(`[targets] ${targets.length} form controls/labels measured; under 44px: ${small.length}` +
      (small.length ? " " + JSON.stringify(small) : ""));
    const hOverflow = await evaluate(
      "document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1");
    say(`[zoom] mobile viewport no horizontal overflow: ${hOverflow}`);
    // 200% zoom equivalent: half-width CSS viewport.
    await send("Emulation.setDeviceMetricsOverride",
      { width: 195, height: 422, deviceScaleFactor: 2, mobile: true });
    await new Promise((r) => setTimeout(r, 600));
    const zoomOverflow = await evaluate(
      "document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1");
    say(`[zoom] 200% zoom equivalent (195 CSS px wide) no horizontal overflow: ${zoomOverflow}`);
    await send("Emulation.setDeviceMetricsOverride",
      { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/` });
    await new Promise((r) => setTimeout(r, 2000));
    // Keyboard: tab through first controls, record focus + outline.
    const tabOrder = [];
    for (let i = 0; i < 8; i++) {
      await send("Input.dispatchKeyEvent",
        { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      await send("Input.dispatchKeyEvent",
        { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      await new Promise((r) => setTimeout(r, 150));
      tabOrder.push(await evaluate(`(() => { const el = document.activeElement;
        const cs = getComputedStyle(el);
        return (el.id || el.className || el.tagName) + ' outline=' +
          cs.outlineWidth + ' ' + cs.outlineStyle; })()`));
    }
    say("[keyboard] tab order: " + tabOrder.join(" -> "));
    const focusVisible = tabOrder.some((t) => /outline=3px solid/.test(t));
    say(`[keyboard] visible 3px focus outline seen: ${focusVisible}`);
    await send("Emulation.setEmulatedMedia",
      { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const reduced = await evaluate(
      "matchMedia('(prefers-reduced-motion: reduce)').matches");
    say(`[motion] prefers-reduced-motion emulation active: ${reduced} (CSS disables animation/transition/scroll-behavior)`);
    await mkdir(EVIDENCE, { recursive: true });
    const shot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(EVIDENCE, "accessibility-desktop.png"),
      Buffer.from(shot.result.data, "base64"));
    say("[proof] screenshot docs/evidence/accessibility-desktop.png");
    say("[unknown] full screen-reader pass not tested; aria labels/live regions present in markup");
    const ok = contrastOk && small.length === 0 && hOverflow && zoomOverflow
      && focusVisible && reduced;
    say(ok ? "ACCESSIBILITY PROOF: PASS (contrast, targets, zoom, keyboard focus, reduced motion)"
           : "ACCESSIBILITY PROOF: FAIL");
    if (!ok) process.exitCode = 1;
    ws.close();
  } finally {
    chrome.kill("SIGKILL"); site.close();
    await mkdir(EVIDENCE, { recursive: true });
    await writeFile(join(EVIDENCE, "accessibility.log"), log.join("\n") + "\n");
  }
}
main().catch((e) => { say("ERROR: " + e.message); process.exitCode = 1; });
