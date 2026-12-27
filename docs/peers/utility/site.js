// Mounts this desk's assistant (reference open-agentic-web runtime,
// Apache-2.0) so the desk also works standalone for a visitor with a key.
async function start() {
  const status = document.querySelector("#assistant-status");
  const siteBase = new URL("./", import.meta.url).href;
  try {
    const { boot } = await import("./runtime/index.js");
    await boot("#agent-app", {
      originUrl: siteBase,
      sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
    });
    if (status) status.textContent = "Desk assistant connected.";
  } catch (error) {
    if (status) status.textContent = "The desk assistant could not load; the published rules above still apply.";
    console.error("Desk assistant startup failed", error);
  }
}
if (typeof window !== "undefined") {
  await start();
}
