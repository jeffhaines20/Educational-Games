#!/usr/bin/env node
/*
 * Food Truck Tycoon — a tiny static server for development and the browser tests.
 * It serves the game folder (food-truck-tycoon/) on 127.0.0.1 only, and webR from
 * tools/.cache/webr (fetched by tools/fetch_webr.sh) at /webr/, so the game runs R offline
 * with ?localWebR=1 (honoured on localhost only; see js/config.js).
 *
 *   node tools/dev_server.js [port]          (default 8000; 0 picks a free port)
 *   then open http://localhost:8000/?localWebR=1   (or /dist/food-truck-tycoon.html after a build)
 *
 * From a test:
 *   const { start } = require("./dev_server.js");
 *   const { server, port, url } = await start();      // url = "http://127.0.0.1:<port>/"
 *   …  page.goto(url + "index.html?localWebR=1")
 *   server.close();
 *
 * Every response is sent with Cache-Control: no-store (a reload always picks up edits),
 * except /webr/ files, which may be cached (64 MB that never change). All responses allow
 * any origin (Access-Control-Allow-Origin: *), so pages on other ports or file:// can load
 * webR from here too. .mjs/.js are served as JavaScript, .wasm as application/wasm (needed
 * for streaming compilation), .data as application/octet-stream. Paths outside the served
 * folders are refused (403); a directory serves its index.html.
 */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");

const GAME = path.resolve(__dirname, "..");
const WEBR_DIR = path.join(__dirname, ".cache", "webr");
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".cjs": "text/javascript; charset=utf-8", ".map": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".csv": "text/csv; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff",
  ".ttf": "font/ttf", ".otf": "font/otf", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav",
  ".zip": "application/zip", ".wasm": "application/wasm", ".data": "application/octet-stream",
  ".so": "application/octet-stream", ".gz": "application/gzip", ".rds": "application/octet-stream",
  ".rdb": "application/octet-stream", ".rdx": "application/octet-stream", ".metadata": "application/json; charset=utf-8",
};

function send(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type || "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(body);
}

/** The file for a URL path, or a status code: 400 (bad), 403 (outside the folders). */
function resolveFile(base, webrDir, url) {
  if (url.includes("\0")) return 400;
  let root = base;
  let rel = url;
  if (url === "/webr" || url.startsWith("/webr/")) {
    root = webrDir;
    rel = url.slice("/webr".length) || "/";
  }
  const file = path.normalize(path.join(root, rel));
  if (file !== root && !file.startsWith(root + path.sep)) return 403;
  return { file, webr: root === webrDir };
}

function createServer(root, webrDir) {
  const base = path.resolve(root || GAME);
  const webr = path.resolve(webrDir || WEBR_DIR);
  return http.createServer((req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "*",
      });
      return res.end();
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "method not allowed");
    let url;
    try {
      url = decodeURIComponent(String(req.url || "/").split(/[?#]/)[0]);
    } catch (e) {
      return send(res, 400, "bad request");
    }
    const found = resolveFile(base, webr, url);
    if (found === 400) return send(res, 400, "bad request");
    if (found === 403) return send(res, 403, "forbidden");
    let file = found.file;
    fs.stat(file, (statErr, stat) => {
      if (!statErr && stat.isDirectory()) file = path.join(file, "index.html");
      fs.readFile(file, (err, data) => {
        if (err) {
          const hint = found.webr ? " (run: bash tools/fetch_webr.sh)" : "";
          return send(res, 404, "not found: " + url + hint);
        }
        res.writeHead(200, {
          "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
          "Content-Length": data.length,
          "Access-Control-Allow-Origin": "*",
          "Cross-Origin-Resource-Policy": "cross-origin",
          "Cache-Control": found.webr ? "public, max-age=3600" : "no-store",
        });
        res.end(req.method === "HEAD" ? undefined : data);
      });
    });
  });
}

/**
 * Start the server; resolves to { server, port, url }. Port 0 (the default) picks a free
 * port. `root` is the folder to serve (default: the game folder); webR is always served
 * from tools/.cache/webr at /webr/.
 */
function start(port = 0, root = GAME) {
  return new Promise((resolve, reject) => {
    const server = createServer(root, WEBR_DIR);
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const actual = server.address().port;
      resolve({ server, port: actual, url: "http://127.0.0.1:" + actual + "/" });
    });
  });
}

module.exports = { start, createServer, GAME, WEBR_DIR, TYPES };

if (require.main === module) {
  const port = Number(process.argv[2] || 8000);
  start(port).then(({ port: actual }) => {
    console.log("Food Truck Tycoon dev server on http://localhost:" + actual + "/");
    console.log("  R offline (webR from tools/.cache/webr): http://localhost:" + actual + "/?localWebR=1" +
      (fs.existsSync(path.join(WEBR_DIR, "webr.mjs")) ? "" : "   — run bash tools/fetch_webr.sh first"));
  }, (err) => {
    console.error("dev_server.js: " + err.message);
    process.exit(1);
  });
}
