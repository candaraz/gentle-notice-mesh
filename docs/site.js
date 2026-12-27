// Mounts the GentleNotice assistant (reference open-agentic-web runtime,
// Apache-2.0; see runtime/LICENSE.txt and the repo README for our edits)
// inside this page. Load with <script type="module" src="site.js"></script>.

const GREETING =
  "I can help you notify organisations after a death, without retelling " +
  "your story to each one. Tell me the situation in categories only — " +
  "your relationship, which kinds of accounts they had, and whether you " +
  "have the death certificate or a will. Never share names or document " +
  "or account numbers here. I ask each organisation's own desk only " +
  "after you approve a consent card, and deterministic code builds the " +
  "checklist. The demo organisations are fictional; this is preparation " +
  "help, not legal advice.";

async function start() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    const booted = await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    window.__gentleNoticeEngine = booted.engine;
    const needsKey = !booted.engine.mockLLM
      && !booted.engine.publisherFundedLLM
      && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
    if (status) {
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings " +
          "below, or use the deterministic demo above — it needs no key."
        : "Assistant connected to this page.";
    }
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) first.textContent = GREETING;
    return booted.engine;
  } catch (error) {
    if (status) {
      status.textContent =
        "The assistant could not load. The deterministic demo above still works.";
    }
    console.error("Assistant startup failed", error);
    return null;
  }
}

if (typeof window !== "undefined") {
  await start();
}
