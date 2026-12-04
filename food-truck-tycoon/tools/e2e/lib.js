/*
 * Shared helpers for the browser tests (Playwright + headless Chromium).
 *
 *   const L = require("./lib");
 *   const game = await L.openGame();                                  // http://127.0.0.1:<port>/?localWebR=1
 *   const game = await L.openGame({ file: true });                    // file:///…/index.html
 *   const game = await L.openGame({ query: "?hints=off", viewport: { width: 390, height: 844 } });
 *   await L.newGame(game.page, "Sam");                                // title → name → setup → intro → lot
 *   await L.openShift(game.page, "2.3");
 *   await L.solveItem(game.page, item);                               // answers derived from the content
 *   await game.close();
 *
 * Answers come from the content itself (tools/validate_content.js → loadContent()), so the
 * tests follow whatever shifts exist. game.errors collects console errors and page errors
 * (a content file that isn't on disk yet is expected to 404 and is left out).
 * R runs offline from tools/.cache/webr (tools/fetch_webr.sh) through tools/dev_server.js.
 */
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");

const GAME = path.resolve(__dirname, "..", "..");
const WEBR_CACHE = path.join(GAME, "tools", ".cache", "webr");
let serverModule = null;
try { serverModule = require("../dev_server.js"); } catch (e) { serverModule = null; }

/** A minimal static server (game folder + /webr/), used only if tools/dev_server.js is missing. */
function fallbackStart() {
  const http = require("http");
  const TYPES = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json",
    ".wasm": "application/wasm", ".data": "application/octet-stream", ".csv": "text/csv; charset=utf-8"
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let url = decodeURIComponent(String(req.url || "/").split(/[?#]/)[0]);
      let root = GAME;
      if (url.startsWith("/webr/")) { root = WEBR_CACHE; url = url.slice(5); }
      let file = path.normalize(path.join(root, url));
      if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end("not found"); }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

async function startServer() {
  if (serverModule && serverModule.start) return serverModule.start(0);
  return fallbackStart();
}

let contentCache = null;
/** The registered content, loaded in index.html's order (exactly as the browser does). */
function content() {
  if (contentCache) return contentCache;
  const { loadContent } = require("../validate_content.js");
  contentCache = loadContent().content;
  return contentCache;
}

/** True when webR has been fetched into tools/.cache/webr. */
function hasLocalWebR() {
  return fs.existsSync(path.join(WEBR_CACHE, "webr.mjs"));
}

const SCREENS = ".screen-title, .screen-lot, .screen-fatal, .screen-shift, .screen-setup, .screen-story, .screen-garage, .screen-round";

/**
 * Open the game. options: { file, query, viewport, config (window.FTT_CONFIG), init (init script),
 * goto: false, blockStorage, reducedMotion, path, routes: [{ url, handler }], localWebR: false,
 * expectFailures: [RegExp] (blocked requests that may fail), ignoreErrors: [RegExp],
 * contextOptions (more Playwright context options, e.g. { isMobile: true, hasTouch: true }) }
 * The query gets ?localWebR=1 added (unless localWebR: false or file: true).
 */
async function openGame(options = {}) {
  const { server, port } = await startServer();
  const browser = await chromium.launch();
  const context = await browser.newContext(Object.assign({
    viewport: options.viewport || { width: 1440, height: 900 },
    reducedMotion: options.reducedMotion ? "reduce" : "no-preference",
    acceptDownloads: true
  }, options.contextOptions || {}));
  const page = await context.newPage();
  const errors = [];
  const allErrors = [];
  const requests = [];
  page.on("pageerror", (err) => { const t = "pageerror: " + String((err && err.stack) || err); errors.push(t); allErrors.push(t); });
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const loc = (msg.location && msg.location()) || {};
    const t = "console: " + msg.text() + (loc.url ? " [" + loc.url + "]" : "");
    allErrors.push(t);
    // A content file that isn't on disk yet is reported quietly by the game itself; its 404 is
    // expected. So is a request a test blocked on purpose (options.expectFailures). Anything
    // else is a real error.
    if (/Failed to load resource|ERR_FILE_NOT_FOUND|ERR_FAILED|ERR_CONNECTION|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/.test(msg.text())) {
      if (isMissingOptionalFile(loc.url)) return;
      if ((options.expectFailures || []).some((re) => re.test(String(loc.url || "") + " " + msg.text()))) return;
    }
    if ((options.ignoreErrors || []).some((re) => re.test(msg.text()))) return;
    errors.push(t);
  });
  page.on("request", (req) => requests.push(req.url()));
  if (options.config) await page.addInitScript((cfg) => { window.FTT_CONFIG = Object.assign({}, cfg, window.FTT_CONFIG || {}); }, options.config);
  if (options.blockStorage) {
    await page.addInitScript(() => {
      const thrower = { get() { throw new DOMException("The operation is insecure.", "SecurityError"); } };
      try { Object.defineProperty(window, "localStorage", thrower); } catch (e) { /* ignore */ }
      try { Object.defineProperty(window, "sessionStorage", thrower); } catch (e) { /* ignore */ }
    });
  }
  if (options.init) await page.addInitScript(options.init);
  for (const r of options.routes || []) await page.route(r.url, r.handler);
  let query = options.query || "";
  if (!options.file && options.localWebR !== false && !/localWebR=/.test(query)) query += (query ? "&" : "?") + "localWebR=1";
  const url = options.file
    ? "file://" + path.join(GAME, options.path || "index.html") + query
    : "http://127.0.0.1:" + port + "/" + (options.path || "") + query;
  if (options.goto !== false) {
    await page.goto(url);
    await page.waitForSelector(SCREENS, { timeout: 15000 });
  }
  async function close() {
    await browser.close().catch(() => {});
    server.close();
  }
  return { browser, context, page, port, url, errors, allErrors, requests, close };
}

/** True for a js/content/*.js URL whose file doesn't exist on disk. */
function isMissingOptionalFile(url) {
  const m = /\/(js\/content\/[^/?#]+\.js)(?:[?#].*)?$/.exec(String(url || ""));
  if (!m) return false;
  return !fs.existsSync(path.join(GAME, m[1]));
}

/** Content files index.html loads that aren't on disk (the game must cope without them). */
function missingContentFiles() {
  const html = fs.readFileSync(path.join(GAME, "index.html"), "utf8");
  const out = [];
  const re = /<script\b[^>]*\bsrc\s*=\s*["'](js\/content\/[^"']+)["']/g;
  let m;
  while ((m = re.exec(html))) if (!fs.existsSync(path.join(GAME, m[1]))) out.push(m[1]);
  return out;
}

// ------------------------------------------------------------------------------------------
// Flows
// ------------------------------------------------------------------------------------------

async function waitForModalGone(page) {
  await page.waitForFunction(() => !document.querySelector(".modal-overlay"), null, { timeout: 5000 });
}

/** Title → "Start a new game" → (slot) → name → setup (standard or customise) → intro → lot. */
async function newGame(page, name, opts = {}) {
  await page.waitForSelector(".screen-title");
  await page.click(".btn-new");
  await page.waitForSelector(".screen-slots, .modal-prompt input");
  if (await page.$(".screen-slots")) {
    const empty = await page.$(".slot-card.is-empty .btn-slot-use, .slot-card.is-empty button");
    if (!empty) throw new Error("no empty save slot");
    await empty.click();
    await page.waitForSelector(".modal-prompt input");
  }
  if (name !== null) await page.fill(".modal-prompt input", name);
  await page.keyboard.press("Enter");
  await page.waitForSelector(".screen-setup");
  if (opts.customise) {
    await page.click(".choice-custom");
    await page.waitForSelector(".customiser");
    if (typeof opts.customise === "function") await opts.customise(page);
    await page.click(".btn-open-business");
  } else {
    await page.click(".choice-standard");
  }
  await page.waitForSelector(".screen-story, .screen-lot");
  if (await page.$(".screen-story")) {
    if (opts.readIntro) {
      for (let i = 0; i < 30 && (await page.$(".screen-story")); i++) {
        await page.click(".dlg-next");
        await page.waitForTimeout(40);
      }
    } else {
      await page.click(".dlg-skip");
    }
  }
  await page.waitForSelector(".screen-lot");
}

/** Open a shift straight from the app (the lot's cards are tested separately). */
async function openShift(page, id, params = {}) {
  await page.evaluate(({ sid, p }) => FTT.UI.app.go("shift", Object.assign({ id: sid }, p)), { sid: id, p: params });
  await page.waitForSelector('.screen-shift[data-shift="' + id + '"]');
}

/** From the shift's idea board to the first (or saved) item. */
async function startShift(page) {
  await page.click(".btn-start-shift");
  await page.waitForSelector(".item[data-item]");
}

/** The item on screen: { id, type }. */
async function currentItem(page) {
  return page.evaluate(() => {
    const el = document.querySelector(".item-stage .item[data-item]");
    return el ? { id: el.getAttribute("data-item"), type: el.getAttribute("data-type") } : null;
  });
}

/** Click the option for this value (choice: the option's value; truefalse: "true"/"false"). */
async function pick(page, value) {
  await page.click('.item-stage .option[data-value="' + String(value).replace(/"/g, '\\"') + '"]');
}

/** A wrong option that is still enabled, or null. */
async function freshWrongValue(page) {
  return page.evaluate(() => {
    const opts = Array.from(document.querySelectorAll(".item-stage .options:not(.options-fix) .option:not([data-correct])"))
      .concat(Array.from(document.querySelectorAll(".item-stage .option:not([data-correct])")));
    for (const o of opts) if (o.getAttribute("aria-disabled") !== "true" && !o.classList.contains("is-off") && !o.disabled) return o.getAttribute("data-value");
    return null;
  });
}

async function pickCorrect(page, scope) {
  const sel = (scope || ".item-stage") + " .option[data-correct=\"1\"]";
  const all = await page.$$(sel);
  for (const el of all) {
    if (await el.isVisible()) { await el.click(); return; }
  }
  throw new Error("no visible correct option in " + (scope || ".item-stage"));
}

/** Put code into the till's editor (CodeMirror or the plain text area). */
async function setCode(page, code) {
  await page.evaluate((src) => {
    const cm = document.querySelector(".item-stage .CodeMirror");
    if (cm && cm.CodeMirror) { cm.CodeMirror.setValue(src); return; }
    const ta = document.querySelector(".item-stage textarea.plain-input");
    if (!ta) throw new Error("no editor");
    ta.value = src;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }, code);
}

async function getCode(page) {
  return page.evaluate(() => {
    const cm = document.querySelector(".item-stage .CodeMirror");
    if (cm && cm.CodeMirror) return cm.CodeMirror.getValue();
    const ta = document.querySelector(".item-stage textarea.plain-input");
    return ta ? ta.value : null;
  });
}

/** Wait until R is ready (the status chip says so); false on failure or timeout. R starts when
 *  a shift opens; on any other screen this starts it. */
async function waitForR(page, timeout = 180000) {
  await page.evaluate(() => { const st = FTT.UI.rconsole.status; if (st.get() === "idle") st.start(); });
  try {
    await page.waitForFunction(() => {
      const s = window.FTT && FTT.UI && FTT.UI.rconsole && FTT.UI.rconsole.status.get();
      return s === "ready" || s === "failed";
    }, null, { timeout, polling: 250 });
  } catch (e) { return false; }
  return page.evaluate(() => FTT.UI.rconsole.status.get() === "ready");
}

/** Wait for the till's last Run/Check to finish (buttons enabled again). */
async function waitIdle(page, timeout = 60000) {
  await page.waitForFunction(() => {
    const item = document.querySelector(".item-stage .item-till");
    return item && !item.classList.contains("is-busy");
  }, null, { timeout, polling: 100 });
}

/** Solve the item on screen the quickest way (right first time). */
async function solveItem(page, item) {
  if (item.type === "choice" || item.type === "truefalse") {
    await pickCorrect(page);
  } else if (item.type === "bug") {
    await page.click('.item-stage .code-line-pick[data-line="' + item.broken + '"]');
    await page.waitForSelector(".item-stage .bug-step .option");
    await pickCorrect(page, ".item-stage .bug-step");
  } else if (item.type === "till") {
    await setCode(page, item.solution);
    await page.click(".item-stage .btn-check");
    await waitIdle(page);
  }
  await page.waitForSelector(".item-stage .item.is-solved", { timeout: 60000 });
}

/** Next item (or the close) after an item is solved. */
async function next(page) {
  await page.click(".btn-next-item");
}

/** Play a whole shift right first time; ends on the close screen. */
async function playShift(page, id) {
  const shift = content().shift(id);
  await openShift(page, id);
  if (await page.$(".btn-start-shift")) await startShift(page);
  for (let i = 0; i < 40; i++) {
    const cur = await currentItem(page);
    if (!cur) break;
    const item = shift.items.find((x) => x.id === cur.id);
    await solveItem(page, item);
    await next(page);
    await page.waitForSelector(".shift-close, .item-stage .item[data-item]:not(.is-solved)");
    if (await page.$(".shift-close")) return;
  }
  await page.waitForSelector(".shift-close");
}

/** Mark shifts as done straight through the save (to build up a profile quickly). */
async function recordShifts(page, ids, stars = 3) {
  return page.evaluate(({ list, st }) => {
    const out = [];
    for (const sid of list) {
      const s = FTT.content.shift(sid);
      if (!s) continue;
      const strikes = st >= 3 ? 0 : st === 2 ? 1 : 4;
      out.push(FTT.Save.recordShift(sid, { strikes, hints: 0, takings: 150, itemCount: s.items.length }));
    }
    return out;
  }, { list: ids, st: stars });
}

/** Jump straight to item `index` of a shift (through the save, as if the player had got there). */
async function openAtItem(page, shiftId, index, salt = 7) {
  const s = content().shift(shiftId);
  await page.evaluate(({ id, i, k }) => FTT.Save.saveShiftProgress(id, { v: 1, phase: "items", item: i, strikes: 0, hints: 0, takings: 0, salt: k, answers: [] }), { id: shiftId, i: index, k: salt });
  await page.evaluate((id) => FTT.UI.app.go("shift", { id }), shiftId);
  await page.waitForSelector('.item-stage .item[data-item="' + s.items[index].id + '"]', { timeout: 10000 });
  return s.items[index];
}

/** URLs R is loaded from (dev server and the CDNs), and the CDN the code editor comes from. */
const WEBR_URLS = /\/webr\/|cdn\.jsdelivr\.net\/npm\/webr@|webr\.r-wasm\.org/;
const EDITOR_URLS = /cdnjs\.cloudflare\.com/;

/** openGame() routes that make these URLs unreachable (as if the network were down). */
function blockRoutes(...patterns) {
  return patterns.map((re) => ({ url: re, handler: (route) => route.abort("internetdisconnected") }));
}

/**
 * An init script that puts a SCORM 1.2 LMS API on the page (window.API), with its data in
 * window.__lms ({ data, commits, finished }) and kept in sessionStorage across reloads.
 */
function scormMockScript(learner = { id: "learner-001", name: "Okafor, Ada" }) {
  return `(() => {
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem("__mockLMS") || "null"); } catch (e) { saved = null; }
    const lms = saved || { data: {
      "cmi.core.student_id": ${JSON.stringify(learner.id)},
      "cmi.core.student_name": ${JSON.stringify(learner.name)},
      "cmi.core.lesson_status": "not attempted", "cmi.core.entry": "ab-initio", "cmi.suspend_data": ""
    }, commits: 0, finished: false, launches: 0 };
    if (saved && lms.data["cmi.core.exit"] === "suspend") lms.data["cmi.core.entry"] = "resume";
    lms.launches += 1;
    lms.finished = false;
    const keep = () => { try { sessionStorage.setItem("__mockLMS", JSON.stringify(lms)); } catch (e) { /* ignore */ } };
    keep();
    window.__lms = lms;
    window.API = {
      LMSInitialize: () => "true",
      LMSGetValue: (k) => (Object.prototype.hasOwnProperty.call(lms.data, k) ? lms.data[k] : ""),
      LMSSetValue: (k, v) => { lms.data[k] = String(v); keep(); return "true"; },
      LMSCommit: () => { lms.commits += 1; keep(); return "true"; },
      LMSFinish: () => { lms.finished = true; keep(); return "true"; },
      LMSGetLastError: () => "0",
      LMSGetErrorString: () => "No error",
      LMSGetDiagnostic: () => ""
    };
  })();`;
}

/**
 * Text on the page (inside `scope`) whose colour contrast with what is behind it is below
 * WCAG AA: 4.5:1, or 3:1 for large text (24 px, or 18.66 px bold). Backgrounds are worked out
 * by blending each ancestor's background colour (a gradient counts as its first colour stop).
 * Skipped: hidden and screen-reader-only text, aria-hidden parts, disabled controls and SVG.
 * → [{ text, ratio, need, fg, bg, where }] (at most `max`).
 */
async function contrastProblems(page, scope = "body", max = 12) {
  return page.evaluate(({ scope, max }) => {
    const parse = (s) => {
      const m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?\s*\)/.exec(String(s || ""));
      if (!m) return null;
      let a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      return { r: +m[1], g: +m[2], b: +m[3], a };
    };
    const over = (top, under) => {
      const a = top.a + under.a * (1 - top.a);
      if (!a) return { r: 255, g: 255, b: 255, a: 1 };
      const mix = (k) => (top[k] * top.a + under[k] * under.a * (1 - top.a)) / a;
      return { r: mix("r"), g: mix("g"), b: mix("b"), a };
    };
    const lum = (c) => {
      const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const bgOf = (el) => {
      const layers = [];
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        const cs = getComputedStyle(e);
        const c = parse(cs.backgroundColor);
        if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
        if (cs.backgroundImage && cs.backgroundImage !== "none") {
          const m = /rgba?\([^)]*\)/.exec(cs.backgroundImage);
          const g = m && parse(m[0]);
          if (g && g.a > 0) { layers.push(g); if (g.a >= 1) break; }
        }
      }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
      return bg;
    };
    const hex = (c) => "#" + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
    const out = [];
    const root = document.querySelector(scope);
    if (!root) return out;
    const seen = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n && out.length < max; n = walker.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      const el = n.parentElement;
      if (!el || seen.has(el)) continue;
      seen.add(el);
      if (el.closest("svg, [aria-hidden='true'], .sr-only, [disabled], [aria-disabled='true'], script, style, noscript, option")) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
      let hiddenUp = false;
      for (let e = el; e; e = e.parentElement) { const s2 = getComputedStyle(e); if (s2.display === "none" || parseFloat(s2.opacity) < 0.2) { hiddenUp = true; break; } }
      if (hiddenUp) continue;
      const bg = bgOf(el);
      const fg0 = parse(cs.color);
      if (!fg0) continue;
      const fg = over(fg0, bg);
      const size = parseFloat(cs.fontSize);
      const bold = parseInt(cs.fontWeight, 10) >= 700;
      const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
      const r = ratio(fg, bg);
      if (r + 0.01 < need) {
        const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
        out.push({ text: n.nodeValue.trim().slice(0, 40), ratio: Math.round(r * 100) / 100, need, fg: hex(fg), bg: hex(bg), where: el.tagName.toLowerCase() + (cls ? "." + cls : "") });
      }
    }
    return out;
  }, { scope, max });
}

/** Horizontal overflow of the page (0 = none). */
async function horizontalOverflow(page) {
  return page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
}

module.exports = {
  GAME, content, hasLocalWebR, openGame, startServer, missingContentFiles, isMissingOptionalFile,
  waitForModalGone, newGame, openShift, startShift, currentItem, pick, pickCorrect, freshWrongValue,
  setCode, getCode, waitForR, waitIdle, solveItem, next, playShift, recordShifts, horizontalOverflow, SCREENS,
  openAtItem, WEBR_URLS, EDITOR_URLS, blockRoutes, scormMockScript, contrastProblems
};
