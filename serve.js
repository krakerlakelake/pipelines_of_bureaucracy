#!/usr/bin/env node
/*
 * Minimal local web server (no install needed):   node serve.js
 * then open http://localhost:8080
 * Opening index.html directly also works, but some tile servers refuse map
 * tiles to pages opened from a file, so a local server is the reliable way.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = +process.env.PORT || 8080;
const ROOT = __dirname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff": "font/woff", ".json": "application/json" };

http
  .createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = path.join(ROOT, path.normalize(p).replace(/^(\.\.[/\\])+/, ""));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end("Not found"); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      res.end(buf);
    });
  })
  .listen(PORT, "127.0.0.1", () => console.log(`Time map running at http://localhost:${PORT}  (Ctrl+C to stop)`));
