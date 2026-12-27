// Local static server for development and conformance testing.
// Serves docs/ on loopback with the headers production hosting must send:
// CORS for public agent artifacts and the sandbox-worker CSP.
// Usage: node tools/serve.mjs [port] [dir]
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const port = Number(process.argv[2] ?? 8080);
const root = path.resolve(process.argv[3] ?? "docs");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

createServer(async (req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (urlPath.endsWith("/")) urlPath += "index.html";
    const file = path.join(root, urlPath);
    if (!file.startsWith(root)) throw new Error("traversal");
    if ((await stat(file)).isDirectory()) throw new Error("directory");
    const body = await readFile(file);
    const headers = {
      "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    };
    if (file.endsWith("sandbox-worker.js")) {
      headers["Content-Security-Policy"] =
        "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";
    }
    res.writeHead(200, headers);
    res.end(body);
  } catch {
    res.writeHead(404, { "Access-Control-Allow-Origin": "*" });
    res.end("not found");
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`serving ${root} at http://127.0.0.1:${port}/`));
