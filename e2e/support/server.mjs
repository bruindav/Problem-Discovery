// fix-33: eenvoudige statische server voor de tests; serveert de repo-map (één niveau hoger).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, normalize, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".jsx": "text/babel", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };

createServer(async (req, res) => {
  const pad = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  if (pad.includes("..")) { res.writeHead(403); return res.end(); }
  try {
    const data = await readFile(join(ROOT, pad || "index.html"));
    res.writeHead(200, { "Content-Type": TYPES[extname(pad)] || "application/octet-stream" });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(8765);
