#!/usr/bin/env node
/*
 * Food Truck Tycoon — engine tests: FTT.config, FTT.Progress, FTT.Save, FTT.Scorm,
 * tools/build.py, tools/dev_server.js and scorm/imsmanifest.xml.
 *
 * Dependency-free. Every scenario loads the real engine files and the real content registry
 * into a fresh Node `vm` sandbox with a fake window, fake localStorage, fake timers and clock,
 * fake SCORM 1.2 / 2004 LMS APIs and a small generated set of shifts (registered through
 * FTT.defineShift, so they pass the registry's own checks).
 *
 *   node tools/test_engine.js            # all tests
 *   node tools/test_engine.js save       # only tests whose name contains "save"
 */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const http = require("http");
const assert = require("assert");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const SOURCES = {};
function source(rel) {
  if (!SOURCES[rel]) SOURCES[rel] = fs.readFileSync(path.join(ROOT, rel), "utf8");
  return SOURCES[rel];
}

const ENGINE_FILES = ["js/config.js", "js/engine/scorm.js", "js/engine/save.js", "js/engine/progress.js", "js/content/registry.js"];
const START = Date.UTC(2026, 10, 2, 12, 0, 0);   // 2 Nov 2026, 12:00 UTC
const SESSIONS = ["1.1", "1.2", "1.3", "1.4", "2.1", "2.2", "2.3", "2.4", "3.1", "3.2", "3.3", "3.4", "4.1", "4.2", "4.3", "4.4"];
const KEY = "food-truck-tycoon";

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

/** Fake timers and a fake clock (a Date subclass) that move together. */
function makeTimers(start) {
  let now = start;
  let nextId = 1;
  const queue = new Map();
  class FakeDate extends Date {
    constructor(...args) { if (args.length === 0) super(now); else super(...args); }
    static now() { return now; }
  }
  return {
    Date: FakeDate,
    setTimeout(fn, ms) { const id = nextId++; queue.set(id, { fn, at: now + (Number(ms) || 0) }); return id; },
    clearTimeout(id) { queue.delete(id); },
    /** Move the clock forward, running timers in time order (including ones they schedule). */
    advance(ms) {
      const target = now + ms;
      for (;;) {
        const next = [...queue.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next) break;
        queue.delete(next[0]);
        now = Math.max(now, next[1].at);
        next[1].fn();
      }
      now = target;
    },
    get now() { return now; },
  };
}

function makeLocalStorage() {
  const data = new Map();
  const ls = {
    failWrites: false,
    failWritesLongerThan: 0,      // like a nearly full storage: only big writes fail
    getItem(k) { k = String(k); return data.has(k) ? data.get(k) : null; },
    setItem(k, v) {
      if (ls.failWrites || (ls.failWritesLongerThan && String(v).length > ls.failWritesLongerThan)) {
        const e = new Error("The quota has been exceeded."); e.name = "QuotaExceededError"; throw e;
      }
      data.set(String(k), String(v));
    },
    removeItem(k) { data.delete(String(k)); },
    clear() { data.clear(); },
    key(i) { return [...data.keys()][i] ?? null; },
    get length() { return data.size; },
    _data: data,
  };
  return ls;
}

/** A fake SCORM 1.2 LMS. */
function makeScorm12(initial) {
  const data = Object.assign({
    "cmi.core.student_id": "learner-42",
    "cmi.core.student_name": "Doe, Jane",
    "cmi.core.lesson_status": "not attempted",
    "cmi.suspend_data": "",
  }, initial || {});
  const calls = [];
  let initialized = false;
  let lastError = "0";
  return {
    data, calls,
    LMSInitialize() { calls.push("init"); if (initialized) { lastError = "101"; return "false"; } initialized = true; lastError = "0"; return "true"; },
    LMSGetValue(k) { calls.push("get " + k); lastError = "0"; return data[k] === undefined ? "" : String(data[k]); },
    LMSSetValue(k, v) {
      calls.push("set " + k);
      if (k === "cmi.suspend_data" && String(v).length > 4096) { lastError = "405"; return "false"; }
      data[k] = String(v); lastError = "0"; return "true";
    },
    LMSCommit() { calls.push("commit"); return "true"; },
    LMSFinish() { calls.push("finish"); return "true"; },
    LMSGetLastError() { return lastError; },
    LMSGetErrorString() { return ""; },
    LMSGetDiagnostic() { return ""; },
    count(name) { return calls.filter((c) => c === name).length; },
    _setInitialized(v) { initialized = v; },
  };
}

function makeScorm2004(initial) {
  const data = Object.assign({
    "cmi.learner_id": "learner-2004",
    "cmi.learner_name": "Lovelace, Ada",
    "cmi.completion_status": "unknown",
    "cmi.suspend_data": "",
  }, initial || {});
  const calls = [];
  let initialized = false;
  return {
    data, calls,
    Initialize() { calls.push("init"); if (initialized) return "false"; initialized = true; return "true"; },
    GetValue(k) { calls.push("get " + k); return data[k] === undefined ? "" : String(data[k]); },
    SetValue(k, v) { calls.push("set " + k); data[k] = String(v); return "true"; },
    Commit() { calls.push("commit"); return "true"; },
    Terminate() { calls.push("finish"); return "true"; },
    GetLastError() { return initialized ? "103" : "0"; },
    GetErrorString() { return ""; },
    GetDiagnostic() { return ""; },
    count(name) { return calls.filter((c) => c === name).length; },
    _setInitialized(v) { initialized = v; },
  };
}

/** A window whose properties throw, like a cross-origin parent (but `parent` works). */
function crossOriginWindow(parent) {
  return new Proxy({}, {
    get(target, key) {
      if (key === "parent") return parent;
      throw new Error("SecurityError: Blocked a frame with origin from accessing a cross-origin frame.");
    },
  });
}

function topWindow(props) {
  const win = Object.assign({}, props || {});
  win.parent = win;
  win.top = win;
  return win;
}

// ---------------------------------------------------------------------------
// Generated content (valid for js/content/registry.js)
// ---------------------------------------------------------------------------

function options4(tag) {
  return [
    { text: "Right " + tag, correct: true, why: "Yes." },
    { text: "Wrong one " + tag, why: "No." },
    { text: "Wrong two " + tag, why: "No." },
    { text: "Wrong three " + tag, why: "No." },
  ];
}

/** A valid shift of n items: quick questions, one What breaks item and 1–2 till tasks. */
function shiftDef(id, n) {
  const tills = n >= 8 ? 2 : 1;
  const items = [];
  for (let i = 1; i <= n - 1 - tills; i++) {
    items.push(i % 2
      ? { id: "q" + i, type: "choice", kind: "concept", prompt: "Question " + i + "?", options: options4("q" + i), hints: ["Think it through."], explain: "Because it is." }
      : { id: "q" + i, type: "truefalse", statement: "Statement " + i + ".", answer: true, why: "It is.", hints: ["Think it through."], explain: "Because it is." });
  }
  items.push({ id: "bug-1", type: "bug", story: "Barry's script stops.", code: "prices <- c(4, 5)\nmean(price)", broken: 2, fixes: options4("fix"), hints: ["Read line 2."], explain: "A typo." });
  for (let t = 1; t <= tills; t++) {
    items.push({
      id: "till-" + t, type: "till", prompt: "Make `x` hold 5.", starter: "x <- ___", solution: "x <- 5",
      checks: [{ noError: true, fail: "R stopped with an error." }, { r: "identical(x, 5)", fail: "`x` isn't 5." }],
      hints: ["Use `<-`."], explain: "Assignment.",
    });
  }
  return {
    id, week: +id.charAt(0), order: +id.charAt(2), title: "Shift " + id, story: "A day on the truck.",
    idea: { title: "Today's idea", body: "Something new.", examples: [{ code: "1 + 1" }] },
    newToday: ["c()"], items, wrap: "Well done.",
  };
}

function contentScript(defs) {
  return defs.map((d) => "FTT.defineShift(" + JSON.stringify(d) + ");").join("\n");
}

// Six loaded shifts (1.1–2.2) of 6, 7, 9, 6, 8 and 6 items; 2.3–4.4 are not loaded.
const FAKE_SHIFTS = [shiftDef("1.1", 6), shiftDef("1.2", 7), shiftDef("1.3", 9), shiftDef("1.4", 6), shiftDef("2.1", 8), shiftDef("2.2", 6)];
const FAKE_CONTENT = contentScript(FAKE_SHIFTS);
const ALL_CONTENT = contentScript(SESSIONS.map((id) => shiftDef(id, 9)));

/**
 * A fresh engine in a vm sandbox.
 * options: { storage: fakeLocalStorage | "blocked" | "unreadable" | null, parent, opener, config,
 *            search, hostname, content: js string | false, files: [...] }
 */
const engines = [];
function makeEngine(options) {
  options = options || {};
  const timers = makeTimers(options.start || START);
  const listeners = {};
  const docListeners = {};
  const logs = [];
  const quietConsole = { log() {}, info() {}, warn: (...a) => logs.push(a.map(String).join(" ")), error: (...a) => logs.push(a.map(String).join(" ")) };
  const sb = {
    console: quietConsole,
    Date: timers.Date,
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
  };
  sb.window = sb;
  sb.self = sb;
  let top = sb;
  if (options.parent) { try { top = options.parent.top || options.parent; } catch (e) { top = options.parent; } }
  sb.top = top;
  sb.parent = options.parent || sb;
  if (options.opener) sb.opener = options.opener;
  if (options.search !== undefined || options.hostname !== undefined) {
    const host = options.hostname || "localhost";
    sb.location = { search: options.search || "", hostname: host, href: "http://" + host + "/" + (options.search || "") };
  }
  if (options.config !== undefined) sb.FTT_CONFIG = options.config;
  if (options.storage === "blocked") {
    Object.defineProperty(sb, "localStorage", { get() { throw new Error("SecurityError: The operation is insecure."); } });
  } else if (options.storage === "unreadable") {
    sb.localStorage = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); }, removeItem() {} };
  } else if (options.storage !== undefined) {
    sb.localStorage = options.storage;
  } else {
    sb.localStorage = makeLocalStorage();
  }
  sb.document = {
    visibilityState: "visible",
    addEventListener(type, fn) { (docListeners[type] = docListeners[type] || []).push(fn); },
  };
  vm.createContext(sb);
  const files = options.files || ENGINE_FILES;
  for (const rel of files) vm.runInContext(source(rel), sb, { filename: rel });
  if (options.content !== false && files.includes("js/content/registry.js")) {
    sb.__FTT_FILE__ = "fake-content.js";
    vm.runInContext(options.content || FAKE_CONTENT, sb, { filename: "fake-content.js" });
    const errors = sb.FTT.content.errors;
    if (errors.length) throw new Error("generated content is invalid: " + JSON.stringify(errors.slice(0, 3)));
  }
  const engine = {
    sb, FTT: sb.FTT, timers, logs,
    get S() { return sb.FTT.Save; },
    get P() { return sb.FTT.Progress; },
    fire(type, event) { (listeners[type] || []).forEach((fn) => fn(event || {})); },
    hide() { sb.document.visibilityState = "hidden"; (docListeners.visibilitychange || []).forEach((fn) => fn({})); },
    run(code) { return vm.runInContext(code, sb); },
  };
  engines.push(engine);
  return engine;
}

/** Objects from the sandbox have another realm's prototypes: compare plain copies. */
function plain(value) { return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); }
const iso = (ms) => new Date(ms).toISOString();
const at = (minutes) => iso(START + minutes * 60000);
const minute = (text) => (text ? new Date(Math.floor(Date.parse(text) / 60000) * 60000).toISOString() : text);
const slotJSON = (storage, n) => JSON.parse(storage.getItem(KEY + ":slot:" + n));
const codePayload = (code) => Buffer.from(code.split(".")[1], "base64url").toString("utf8");

// ---------------------------------------------------------------------------
// Tiny test runner
// ---------------------------------------------------------------------------

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// ---------------------------------------------------------------------------
// FTT.config
// ---------------------------------------------------------------------------

const DEFAULT_WEBR_URLS = ["https://webr.r-wasm.org/v0.3.3/", "https://cdn.jsdelivr.net/npm/webr@0.3.3/dist/"];

test("config: defaults match docs/DESIGN.md §5.1", () => {
  const { FTT } = makeEngine({ files: ["js/config.js"] });
  assert.deepStrictEqual(plain(FTT.config), {
    title: "Food Truck Tycoon", version: "1.0.0", storageKey: "food-truck-tycoon", saveSlots: 3, revealAfter: 2, hints: true,
    webr: { version: "0.3.3", urls: DEFAULT_WEBR_URLS, loadTimeoutMs: 120000 },
    runTimeoutMs: 15000, codeEditor: "auto",
    codeMirror: { version: "5.65.16", url: "https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/" },
    scorm: { enabled: true, completionThreshold: 1, allowImport: false }, scormRequired: false,
  });
  assert.deepStrictEqual(plain(FTT.webrUrls("0.4.1")), ["https://webr.r-wasm.org/v0.4.1/", "https://cdn.jsdelivr.net/npm/webr@0.4.1/dist/"]);
});

test("config: FTT_CONFIG overrides are validated; unknown keys are kept", () => {
  let { FTT } = makeEngine({
    files: ["js/config.js"],
    config: JSON.parse('{"saveSlots": 99, "revealAfter": "3", "hints": "maybe", "title": "", "storageKey": "ftt-test",' +
      '"version": "2.0.0", "runTimeoutMs": 50, "codeEditor": " PLAIN ", "webr": {"version": "0.4.0", "loadTimeoutMs": 1},' +
      '"scorm": {"enabled": false, "completionThreshold": 0.8, "allowImport": true}, "scormRequired": true,' +
      '"extra": 7, "__proto__": {"polluted": true}}'),
  });
  const c = plain(FTT.config);
  assert.deepStrictEqual([c.saveSlots, c.revealAfter, c.hints, c.title, c.storageKey, c.version, c.runTimeoutMs, c.codeEditor],
    [10, 3, true, "Food Truck Tycoon", "ftt-test", "2.0.0", 1000, "plain"]);
  assert.deepStrictEqual(c.webr, { version: "0.4.0", urls: ["https://webr.r-wasm.org/v0.4.0/", "https://cdn.jsdelivr.net/npm/webr@0.4.0/dist/"], loadTimeoutMs: 5000 },
    "another webR version brings its own CDN URLs");
  assert.deepStrictEqual(c.scorm, { enabled: false, completionThreshold: 0.8, allowImport: true });
  assert.deepStrictEqual([c.scormRequired, c.extra, FTT.config.polluted], [true, 7, undefined]);
  // Switches written as words (a teacher's wrapper page).
  ({ FTT } = makeEngine({ files: ["js/config.js"], config: { hints: "off", scormRequired: "yes", scorm: { enabled: "no", allowImport: 1, completionThreshold: 0 } } }));
  assert.deepStrictEqual([FTT.config.hints, FTT.config.scormRequired, FTT.config.scorm.enabled, FTT.config.scorm.allowImport, FTT.config.scorm.completionThreshold],
    [false, true, false, true, 1]);
  // webR from somewhere else (a school's own copy): one URL or a list; junk is ignored.
  ({ FTT } = makeEngine({ files: ["js/config.js"], config: { webr: { urls: "https://r.example.org/webr" } } }));
  assert.deepStrictEqual(plain(FTT.config.webr), { version: "0.3.3", urls: ["https://r.example.org/webr/"], loadTimeoutMs: 120000 });
  ({ FTT } = makeEngine({ files: ["js/config.js"], config: { webr: { urls: ["javascript:alert(1)", "  ", 5, "has space/"], version: "latest" } } }));
  assert.deepStrictEqual(plain(FTT.config.webr), { version: "0.3.3", urls: DEFAULT_WEBR_URLS, loadTimeoutMs: 120000 });
  ({ FTT } = makeEngine({ files: ["js/config.js"], config: { codeMirror: { version: "5.65.17", url: "https://cm.example.org/cm" } } }));
  assert.deepStrictEqual(plain(FTT.config.codeMirror), { version: "5.65.17", url: "https://cm.example.org/cm/" });
  ({ FTT } = makeEngine({ files: ["js/config.js"], config: { scorm: false, saveSlots: 0, revealAfter: "abc", codeEditor: "fancy" } }));
  assert.deepStrictEqual([FTT.config.scorm.enabled, FTT.config.saveSlots, FTT.config.revealAfter, FTT.config.codeEditor], [false, 1, 2, "auto"]);
  ({ FTT } = makeEngine({ files: ["js/config.js"], config: "nonsense" }));
  assert.strictEqual(FTT.config.saveSlots, 3);
});

test("config: URL parameters (?hints=off, ?editor=plain, ?localWebR=1 on localhost only)", () => {
  let { FTT } = makeEngine({ files: ["js/config.js"], search: "?Hints=OFF&editor=plain&localWebR=1&sound=off" });
  assert.deepStrictEqual([FTT.config.hints, FTT.config.codeEditor, plain(FTT.config.webr.urls)], [false, "plain", ["/webr/"]]);
  assert.strictEqual(FTT.config.sound, undefined, "?sound is the UI's");
  assert.deepStrictEqual(plain(FTT.parseQuery()), { hints: "OFF", editor: "plain", localwebr: "1", sound: "off" }, "parseQuery() reads the page URL");
  assert.deepStrictEqual(plain(FTT.parseQuery("?Motion=reduce&x&a=1+2&b=%E2%9C%93&bad=%E0%A4%A&__proto__=1")), { motion: "reduce", x: "", a: "1 2", b: "✓" });
  for (const host of ["127.0.0.1", "[::1]"]) {
    ({ FTT } = makeEngine({ files: ["js/config.js"], search: "?localwebr=true", hostname: host }));
    assert.deepStrictEqual(plain(FTT.config.webr.urls), ["/webr/"], host);
  }
  ({ FTT } = makeEngine({ files: ["js/config.js"], search: "?localWebR=1", hostname: "game.example.org" }));
  assert.deepStrictEqual(plain(FTT.config.webr.urls), DEFAULT_WEBR_URLS, "only on the developer's own computer");
  ({ FTT } = makeEngine({ files: ["js/config.js"], search: "?hints=on&editor=codemirror", config: { hints: false, codeEditor: "plain" } }));
  assert.deepStrictEqual([FTT.config.hints, FTT.config.codeEditor], [false, "plain"], "a URL can't turn them back on");
  const built = plain(FTT.buildConfig({ saveSlots: 2 }, { search: "?hints=no", hostname: "localhost" }));
  assert.deepStrictEqual([built.saveSlots, built.hints, built.codeEditor], [2, false, "auto"]);
});

// ---------------------------------------------------------------------------
// FTT.Progress
// ---------------------------------------------------------------------------

function profileWith(shifts, rounds) {
  return { v: 1, name: "Test", truck: {}, settings: {}, seen: {}, shifts: shifts || {}, rounds: rounds || {}, drafts: {} };
}
const done = (stars, takings, extra) => Object.assign({ done: true, bestStars: stars, bestTakings: takings || 0, plays: 1, firstDoneAt: null, lastPlayedAt: null, current: null }, extra || {});
const busy = (time, extra) => Object.assign({ done: false, bestStars: 0, bestTakings: 0, plays: 0, firstDoneAt: null, lastPlayedAt: time, current: { item: 2 } }, extra || {});

test("progress: takings and tips per item; stars from strikes and the number of items", () => {
  const { P } = makeEngine();
  assert.deepStrictEqual(plain(P.TAKINGS), { choice: 10, truefalse: 10, bug: 20, till: 30 });
  assert.strictEqual(P.TIP_RATE, 0.5);
  assert.deepStrictEqual(["choice", "truefalse", "bug", "till"].map((t) => [P.takingsFor(t, false), P.takingsFor(t, true)]), [[10, 15], [10, 15], [20, 30], [30, 45]]);
  assert.deepStrictEqual([P.takingsFor("story", true), P.takingsFor(undefined), P.takingsFor("till")], [0, 0, 30]);
  // ⌈items ÷ 3⌉ strikes still give two stars: 6 → 2, 7 → 3, 9 → 3.
  const table = [[0, 6, 3], [1, 6, 2], [2, 6, 2], [3, 6, 1], [3, 7, 2], [4, 7, 1], [3, 9, 2], [4, 9, 1], [0, 9, 3], [1, 1, 2], [2, 1, 1]];
  for (const [strikes, items, stars] of table) assert.strictEqual(P.starsFor(strikes, items), stars, strikes + " strikes, " + items + " items");
  assert.deepStrictEqual([P.starsFor(-2, 6), P.starsFor("2", "6"), P.starsFor(undefined, 6)], [3, 2, 3]);
  assert.strictEqual(P.starsFor(1, undefined), 2, "a missing item count counts as 1 item");
  assert.strictEqual(P.starsFor(3, P.getShift("1.3")), 2, "a shift works as the item count (9 items)");
  // The most a shift can earn: every item clean (4 quick questions, What breaks, a till task).
  assert.strictEqual(P.maxTakingsFor("1.1"), 4 * 15 + 30 + 45);
  assert.strictEqual(P.maxTakingsFor(P.getShift("1.3")), 6 * 15 + 30 + 2 * 45);
  assert.strictEqual(P.maxTakingsFor("3.1"), 0, "not loaded");
});

test("progress: truck levels and ranks by shifts done", () => {
  const { P } = makeEngine();
  assert.deepStrictEqual(plain(P.LEVELS), [
    { index: 0, title: "Rosa's old van", rank: "New owner", minShifts: 0 },
    { index: 1, title: "Open for business", rank: "Street-food regular", minShifts: 4 },
    { index: 2, title: "Two stops", rank: "Local favourite", minShifts: 8 },
    { index: 3, title: "A second truck on order", rank: "Fleet manager", minShifts: 12 },
    { index: 4, title: "Two trucks", rank: "Food Truck Tycoon", minShifts: 16 },
  ]);
  assert.ok(Object.isFrozen(P.LEVELS) && Object.isFrozen(P.LEVELS[0]));
  assert.deepStrictEqual([0, 3, 4, 7, 8, 11, 12, 15, 16, 99].map((n) => P.levelFor(n).index), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  const level = plain(P.levelFor(5));
  assert.deepStrictEqual([level.index, level.title, level.rank, level.minShifts], [1, "Open for business", "Street-food regular", 4]);
  assert.deepStrictEqual(level.next, { index: 2, title: "Two stops", rank: "Local favourite", minShifts: 8, needed: 3 });
  assert.strictEqual(P.levelFor(16).next, null);
  // From a profile: done sessions count, loaded or not; unfinished records and unknown ids don't.
  const prof = profileWith({ "1.1": done(3), "1.2": done(1), "3.1": done(2), "4.4": done(3), "2.1": busy(at(1)), "9.9": done(3), "x": done(3) });
  assert.deepStrictEqual([P.levelFor(prof).index, P.shiftsDone(prof)], [1, 4]);
  assert.strictEqual(P.levelFor(null).index, 0);
});

test("progress: features, the garage and total takings (each shift's best counts once)", () => {
  const { P } = makeEngine();
  const prof = profileWith({ "1.1": done(3, 150), "1.3": done(2, 200), "2.2": done(1, 90), "1.2": busy(at(5)) },
    { inspection: { best: 20, of: 25, plays: 2 }, festival: { best: 31, of: 40, plays: 1 } });
  assert.deepStrictEqual(plain(P.features(prof)), ["till", "best-seller", "neon-sign", "certificate"], "80 % passes, 77.5 % doesn't");
  assert.deepStrictEqual([P.roundPassed(prof, "inspection"), P.roundPassed(prof, "festival"), P.roundPassed(prof, "nope")], [true, false, false]);
  assert.deepStrictEqual([P.totalTakings(prof), P.totalStars(prof)], [440, 6]);
  const g = plain(P.garage(prof));
  assert.deepStrictEqual([g.stars, g.owned, g.items.length], [6, ["string-lights"], 8]);
  assert.deepStrictEqual(g.next, { id: "paint-gold", kind: "paint", value: "gold", label: "Gold paint", stars: 12, needed: 6 });
  assert.deepStrictEqual(plain(P.GARAGE).map((x) => [x.id, x.kind, x.stars]), [["string-lights", "lights", 6], ["paint-gold", "paint", 12],
    ["awning-scallop", "awning", 18], ["sticker-chilli", "sticker", 24], ["paint-galaxy", "paint", 30], ["awning-neon", "awning", 36],
    ["sticker-crown", "sticker", 42], ["roof-mascot", "mascot", 48]]);
  assert.strictEqual(P.STARS_PER_GARAGE_ITEM, 6);
  const all = profileWith(Object.fromEntries(SESSIONS.map((id) => [id, done(3, 100)])));
  const ga = plain(P.garage(all));
  assert.deepStrictEqual([ga.stars, ga.owned.length, ga.next], [48, 8, null]);
  assert.strictEqual(P.totalTakings(all), 1600);
  assert.strictEqual(P.features(all).length, 16, "every shift's feature (no round passed yet)");
});

test("progress: week stats, overall stats and the report", () => {
  const { P } = makeEngine();
  const prof = profileWith({ "1.1": done(3, 150, { plays: 2 }), "1.2": done(2, 100), "1.3": busy(at(3)), "3.2": done(1, 50) },
    { inspection: { best: 22, of: 25, plays: 1 } });
  assert.deepStrictEqual(plain(P.weekStats(prof, 1)), { week: 1, done: 2, total: 4, stars: 5, maxStars: 12, takings: 250, inProgress: 1, complete: false });
  const w3 = plain(P.weekStats(prof, 3));
  assert.deepStrictEqual([w3.done, w3.total, w3.stars, w3.takings], [1, 4, 1, 50], "3.2 isn't loaded but counts");
  const o = plain(P.overall(prof));
  assert.deepStrictEqual([o.done, o.total, o.stars, o.maxStars, o.takings, o.complete, o.inProgress, o.percent], [3, 16, 6, 48, 300, false, 1, 19]);
  assert.strictEqual(o.maxTakings, FAKE_SHIFTS.reduce((sum, s) => sum + P.maxTakingsFor(s.id), 0));
  const r = plain(P.report(prof));
  assert.strictEqual(r.name, "Test");
  assert.strictEqual(r.weeks.length, 4);
  assert.deepStrictEqual(r.weeks[0].shifts.map((s) => [s.id, s.state, s.stars, s.loaded]),
    [["1.1", "done", 3, true], ["1.2", "done", 2, true], ["1.3", "in-progress", 0, true], ["1.4", "new", 0, true]]);
  assert.deepStrictEqual([r.weeks[2].shifts[1].id, r.weeks[2].shifts[1].state, r.weeks[2].shifts[1].loaded], ["3.2", "done", false]);
  const inspection = r.rounds.find((x) => x.id === "inspection");
  assert.deepStrictEqual([inspection.best, inspection.of, inspection.plays, inspection.percent, inspection.passed], [22, 25, 1, 88, true]);
  assert.deepStrictEqual([r.rounds.find((x) => x.id === "festival").plays, r.rounds.find((x) => x.id === "festival").passed], [0, false]);
});

test("progress: nextShift (in progress first, then the first undone) and nextAfter", () => {
  const { P } = makeEngine();
  const id = (s) => (s ? s.id : null);
  assert.deepStrictEqual([id(P.nextShift(profileWith({}))), id(P.nextShift(null))], ["1.1", "1.1"]);
  assert.strictEqual(id(P.nextShift(profileWith({ "1.1": done(3) }))), "1.2");
  assert.strictEqual(id(P.nextShift(profileWith({ "1.1": done(3), "1.2": busy(at(1)), "2.1": busy(at(9)) }))), "2.1", "the most recently played");
  assert.strictEqual(id(P.nextShift(profileWith({ "1.1": done(3), "1.2": busy(at(9)), "2.1": busy(at(1)) }))), "1.2");
  assert.strictEqual(id(P.nextShift(profileWith({ "1.1": done(3), "3.1": busy(at(9)) }))), "1.2", "only loaded shifts are offered");
  const allLoaded = Object.fromEntries(FAKE_SHIFTS.map((s) => [s.id, done(2)]));
  assert.strictEqual(P.nextShift(profileWith(allLoaded)), null, "everything done");
  allLoaded["1.3"] = done(2, 0, { current: { item: 4 }, lastPlayedAt: at(4) });
  assert.strictEqual(id(P.nextShift(profileWith(allLoaded))), "1.3", "then a replay in progress");

  assert.deepStrictEqual([id(P.nextAfter("1.1")), id(P.nextAfter("1.4")), P.nextAfter("2.2"), P.nextAfter("4.4"), P.nextAfter("nope")],
    ["1.2", "2.1", null, null, null]);
  const prof = profileWith({ "1.1": done(3), "1.3": done(1), "2.1": done(2) });
  assert.strictEqual(id(P.nextAfter("1.2", prof)), "1.4", "skips done shifts");
  assert.strictEqual(id(P.nextAfter("2.2", prof)), "1.2", "wraps round to the start");
  assert.strictEqual(id(P.nextAfter(prof, "1.4")), "2.2", "(profile, id) works too");
  const nearly = profileWith(Object.fromEntries(FAKE_SHIFTS.filter((s) => s.id !== "1.2").map((s) => [s.id, done(3)])));
  assert.strictEqual(P.nextAfter("1.2", nearly), null, "never the shift just closed");
});

test("progress: no content and broken profiles never throw", () => {
  const { P } = makeEngine({ files: ["js/config.js", "js/engine/progress.js"] });
  assert.deepStrictEqual(plain(P.SESSIONS()), SESSIONS, "the course's sessions, even without the registry");
  for (const bad of [null, undefined, 5, "x", [], { shifts: "nope" }, { shifts: { "1.1": null, "1.2": "x", "1.3": { done: "yes", bestStars: "lots" } } }, { rounds: { inspection: null } }]) {
    P.levelFor(bad); P.features(bad); P.garage(bad); P.overall(bad); P.weekStats(bad, 1); P.nextShift(bad); P.nextAfter("1.1", bad); P.report(bad);
    P.totalTakings(bad); P.totalStars(bad); P.shiftState(bad, "1.1");
  }
  assert.strictEqual(P.nextShift(profileWith({})), null, "no shifts loaded");
  assert.strictEqual(P.overall(profileWith({ "1.1": done(3) })).done, 1, "a done record counts without content");
});

// ---------------------------------------------------------------------------
// FTT.Save — local slots
// ---------------------------------------------------------------------------

test("save: init, new profile, slots, copies and reload", () => {
  const storage = makeLocalStorage();
  let e = makeEngine({ storage });
  assert.deepStrictEqual(plain(e.S.init()), { mode: "local", storageOk: true, warning: null, learnerName: null, scormMissing: false, pending: false, scormVersion: null });
  let S = e.S;
  assert.strictEqual(S.isScorm(), false);
  assert.deepStrictEqual(plain(S.listSlots()), [0, 1, 2].map((slot) => ({ slot, empty: true, damaged: false, summary: null })));
  assert.deepStrictEqual([S.current(), S.currentSlot(), S.lastSlot(), S.summary()], [null, null, null, null]);
  const p = plain(S.newProfile(1, "  Ada \u0007 Lovelace\n "));
  assert.strictEqual(p.name, "Ada Lovelace");
  assert.deepStrictEqual(p.truck, { name: "The Rolling R", paint: "tomato", body: "classic", awning: "stripes", sticker: "star" });
  assert.deepStrictEqual(p.settings, { sound: true, reduceMotion: false, textSize: "md", plainEditor: false });
  assert.deepStrictEqual([p.v, p.seen, p.shifts, p.rounds, p.drafts, p.createdAt], [1, {}, {}, {}, {}, iso(START)]);
  assert.match(p.id, /^[A-Za-z0-9_-]{6,64}$/);
  assert.deepStrictEqual([S.currentSlot(), S.lastSlot()], [1, 1]);
  assert.strictEqual(slotJSON(storage, 1).name, "Ada Lovelace");
  assert.strictEqual(storage.getItem(KEY + ":lastSlot"), "1");
  const sum = plain(S.listSlots()[1].summary);
  assert.deepStrictEqual([sum.name, sum.truckName, sum.level, sum.rank, sum.done, sum.total, sum.stars, sum.takings, sum.updatedAt],
    ["Ada Lovelace", "The Rolling R", "Rosa's old van", "New owner", 0, 16, 0, 0, iso(START)]);
  assert.deepStrictEqual(plain(S.summary()), sum);
  assert.strictEqual(S.newProfile(0, "").name, "Chef", "an empty name becomes the default");
  assert.strictEqual(S.newProfile(5, "Nobody"), null, "there is no slot 5");
  assert.strictEqual(S.newProfile("2", "x".repeat(60)).name, "x".repeat(40));
  const copy = S.current();
  copy.name = "Changed";
  copy.shifts["1.1"] = { done: true };
  assert.deepStrictEqual([S.current().name, S.shiftRecord("1.1")], ["x".repeat(40), null], "callers get copies");

  // Rename, truck, settings and seen flags.
  assert.strictEqual(S.rename("  Rosa's   heir "), "Rosa's heir");
  assert.strictEqual(S.rename("   "), "Rosa's heir", "an empty name keeps the old one");
  assert.deepStrictEqual(plain(S.setTruck({ name: "  Taco   Time ", paint: "gold", awning: "bad value!", lights: "string", __proto__: { x: 1 }, mascot: "taco" })),
    { name: "Taco Time", paint: "gold", body: "classic", awning: "stripes", sticker: "star", lights: "string", mascot: "taco" });
  assert.deepStrictEqual(plain(S.setTruck({ name: "", mascot: null, paint: null })),
    { name: "Taco Time", paint: "gold", body: "classic", awning: "stripes", sticker: "star", lights: "string" }, "null removes an extra, not a part");
  assert.deepStrictEqual(plain(S.truck()), plain(S.current().truck));
  assert.deepStrictEqual(plain(S.setSetting("sound", false)), { sound: false, reduceMotion: false, textSize: "md", plainEditor: false });
  assert.deepStrictEqual(plain(S.setSetting({ textSize: "xl", reduceMotion: "yes", volume: 0.5, "bad key!": 1 })),
    { sound: false, reduceMotion: false, textSize: "xl", plainEditor: false, volume: 0.5 });
  assert.deepStrictEqual([S.hasSeen("intro"), S.markSeen("intro"), S.hasSeen("intro"), S.markSeen("__proto__"), S.hasSeen("constructor")], [false, true, true, false, false]);

  // A new page on the same storage: nothing is loaded until the player picks a slot.
  e = makeEngine({ storage });
  e.S.init();
  S = e.S;
  assert.deepStrictEqual([S.current(), S.lastSlot()], [null, 2]);
  assert.strictEqual(S.load(1).name, "Ada Lovelace");
  assert.strictEqual(S.lastSlot(), 1);
  const back = plain(S.load(2));
  assert.deepStrictEqual([back.name, back.truck.name, back.truck.lights, back.settings.textSize, back.settings.volume, back.seen], ["Rosa's heir", "Taco Time", "string", "xl", 0.5, { intro: true }]);
  assert.deepStrictEqual([S.load(7), S.load("x"), S.load(0).name], [null, null, "Chef"]);
  // A new profile takes the current profile's settings.
  assert.strictEqual(S.load(2).settings.textSize, "xl");
  assert.strictEqual(S.newProfile(0, "Fresh").settings.textSize, "xl");
});

test("save: in-progress state survives a reload; clearing it", () => {
  const storage = makeLocalStorage();
  let e = makeEngine({ storage });
  e.S.init();
  e.S.newProfile(0, "Cook");
  const state = { v: 1, phase: "items", item: 2, strikes: 1, hints: 0, takings: 25, salt: 12, answers: [{ ok: true, t: 15 }, { s: 1, w: [2], ok: true, t: 10 }] };
  assert.strictEqual(e.S.saveShiftProgress("1.1", state), true);
  assert.deepStrictEqual(plain(e.S.shiftRecord("1.1")), { done: false, bestStars: 0, bestTakings: 0, plays: 0, firstDoneAt: null, lastPlayedAt: iso(START), current: state });
  assert.strictEqual(e.S.saveShiftProgress("1.1", { big: "x".repeat(9000) }), false, "too big: not saved");
  assert.strictEqual(e.S.saveShiftProgress("1.1", "not an object"), false);
  assert.strictEqual(e.S.saveShiftProgress("nope", { item: 1 }), false);
  assert.strictEqual(e.S.shiftRecord("1.2"), null);
  assert.ok(e.logs.some((l) => /saveShiftProgress\(1\.1\).*not saved/.test(l)));
  e.logs.length = 0;
  e = makeEngine({ storage });
  e.S.init();
  e.S.load(0);
  assert.deepStrictEqual(plain(e.S.shiftRecord("1.1").current), state);
  e.timers.advance(60000);
  assert.strictEqual(e.S.clearShiftProgress("1.1"), true);
  assert.deepStrictEqual([e.S.shiftRecord("1.1").current, e.S.shiftRecord("1.1").lastPlayedAt], [null, at(1)]);
  assert.strictEqual(e.S.clearShiftProgress("2.2"), true, "nothing to clear");
  e.S.saveShiftProgress("2.1", { item: 3 });
  assert.strictEqual(e.S.saveShiftProgress("2.1", null), true, "null clears");
  assert.strictEqual(slotJSON(storage, 0).shifts["2.1"].current, null);
});

test("save: recordShift — stars, takings with tips, replays keep the best, level-ups, unlocks", () => {
  const e = makeEngine();
  e.S.init();
  const S = e.S;
  const P = e.P;
  S.newProfile(0, "Cook");
  S.saveShiftProgress("1.1", { item: 5 });
  // Shift 1.1 (6 items) with one strike: the UI adds up each item's takings, tips for clean items.
  const takings = 3 * P.takingsFor("choice", true) + P.takingsFor("truefalse", false) + P.takingsFor("bug", true) + P.takingsFor("till", true);
  assert.strictEqual(takings, 130);
  e.timers.advance(60000);
  let r = plain(S.recordShift("1.1", { strikes: 1, hints: 0, takings }));
  assert.deepStrictEqual([r.stars, r.firstDone, r.improved, r.takingsGained, r.totalTakings, r.levelUp, r.unlocked], [2, true, true, 130, 130, null, ["till"]]);
  assert.deepStrictEqual([r.shiftId, r.bestStars, r.bestTakings, r.previousStars, r.previousTakings, r.strikes, r.takings, r.garage, r.level.index],
    ["1.1", 2, 130, 0, 0, 1, 130, [], 0]);
  assert.deepStrictEqual(plain(S.shiftRecord("1.1")), { done: true, bestStars: 2, bestTakings: 130, plays: 1, firstDoneAt: at(1), lastPlayedAt: at(1), current: null });
  // Hints are not strikes (they only cost tips), so a `hints` field changes nothing:
  // 1.2 has 7 items, and 3 strikes → ★★ however many hints were taken.
  r = plain(S.recordShift("1.2", { strikes: 3, hints: 4, takings: 50 }));
  assert.deepStrictEqual([r.stars, r.strikes, r.unlocked], [2, 3, ["menu-board"]]);
  // A worse replay changes nothing but the play count; better ones improve what got better.
  e.timers.advance(60000);
  r = plain(S.recordShift("1.1", { strikes: 5, takings: 60 }));
  assert.deepStrictEqual([r.stars, r.firstDone, r.improved, r.takingsGained, r.totalTakings, r.bestStars, r.bestTakings, r.unlocked], [1, false, false, 0, 180, 2, 130, []]);
  assert.deepStrictEqual([S.shiftRecord("1.1").plays, S.shiftRecord("1.1").firstDoneAt, S.shiftRecord("1.1").lastPlayedAt], [2, at(1), at(2)]);
  r = plain(S.recordShift("1.1", { strikes: 0, takings: 120 }));
  assert.deepStrictEqual([r.stars, r.improved, r.takingsGained, r.bestStars, r.bestTakings, r.previousStars], [3, true, 0, 3, 130, 2], "more stars");
  r = plain(S.recordShift("1.1", { strikes: 2, takings: 165 }));
  assert.deepStrictEqual([r.stars, r.improved, r.takingsGained, r.totalTakings, r.bestStars, r.bestTakings], [2, true, 35, 215, 3, 165], "more takings");
  assert.strictEqual(S.shiftRecord("1.1").plays, 4);
  // Stars reach 6+: the first garage item; four shifts done: a new truck level.
  r = plain(S.recordShift("1.3", { strikes: 0, takings: 300 }));
  assert.deepStrictEqual([r.unlocked, r.garage, r.levelUp], [["best-seller"], ["string-lights"], null]);
  r = plain(S.recordShift("1.4", { strikes: 0, takings: 200 }));
  assert.deepStrictEqual(r.levelUp, { from: { index: 0, title: "Rosa's old van", rank: "New owner" }, to: { index: 1, title: "Open for business", rank: "Street-food regular" } });
  assert.deepStrictEqual([r.unlocked, r.level.index, r.totalTakings], [["price-gun"], 1, 715]);
  // A shift whose file didn't load still counts (6 items assumed): 2 strikes → ★★.
  r = plain(S.recordShift("3.1", { strikes: 2, takings: 90 }));
  assert.deepStrictEqual([r.stars, r.unlocked], [2, ["ledger"]]);
  // The UI's item count wins: 3 strikes in 9 items → ★★.
  assert.strictEqual(S.recordShift("2.2", { strikes: 3, itemCount: 9 }).stars, 2);
  // Junk ids, junk details.
  assert.deepStrictEqual(plain(S.recordShift("nope", {})), { stars: 0, firstDone: false, improved: false, takingsGained: 0, totalTakings: 805, levelUp: null, unlocked: [] });
  r = plain(S.recordShift("2.1", { strikes: "lots", takings: -50 }));
  assert.deepStrictEqual([r.stars, r.takings], [3, 0]);
  assert.deepStrictEqual([S.listSlots()[0].summary.done, S.summary().level], [7, "Open for business"]);
  // No profile loaded: nothing to record.
  const e2 = makeEngine();
  e2.S.init();
  assert.strictEqual(e2.S.recordShift("1.1", { strikes: 0 }).stars, 0);
});

test("save: practice rounds keep the best score; 80 % unlocks the round's feature once", () => {
  const e = makeEngine();
  e.S.init();
  const S = e.S;
  // No profile loaded: kept for this session only.
  assert.deepStrictEqual(plain(S.recordRound("inspection", 12, 25)), { best: 12, isBest: true, unlocked: [], of: 25, plays: 1, percent: 48 });
  assert.deepStrictEqual(plain(S.roundRecord("inspection")), { best: 12, of: 25, plays: 1 });
  S.newProfile(0, "Cook");
  assert.strictEqual(S.roundRecord("inspection"), null);
  assert.deepStrictEqual(plain(S.recordRound("inspection", 0, 25)), { best: 0, isBest: false, unlocked: [], of: 25, plays: 1, percent: 0 }, "a first round of 0 is no best");
  assert.deepStrictEqual(plain(S.recordRound("inspection", 19, 25)), { best: 19, isBest: true, unlocked: [], of: 25, plays: 2, percent: 76 });
  assert.deepStrictEqual(plain(S.recordRound("inspection", 20, 25)), { best: 20, isBest: true, unlocked: ["certificate"], of: 25, plays: 3, percent: 80 });
  assert.deepStrictEqual(plain(S.recordRound("inspection", 25, 25)), { best: 25, isBest: true, unlocked: [], of: 25, plays: 4, percent: 100 }, "unlocked only once");
  assert.deepStrictEqual(plain(S.recordRound("inspection", 22, 25)), { best: 25, isBest: false, unlocked: [], of: 25, plays: 5, percent: 100 });
  assert.deepStrictEqual(plain(S.recordRound("festival", 99, 40)).best, 40, "a score above the number of questions is capped");
  assert.deepStrictEqual(plain(S.recordRound("festival", 30, 0)), { best: 40, isBest: false, unlocked: [], of: 40, plays: 2, percent: 100 }, "a missing total counts as the score");
  assert.deepStrictEqual(plain(S.recordRound("Not An Id", 3, 4)).plays, 0);
  assert.deepStrictEqual(plain(S.current().rounds), { inspection: { best: 25, of: 25, plays: 5 }, festival: { best: 40, of: 40, plays: 2 } });
  assert.deepStrictEqual(plain(e.P.features(S.current())), ["certificate", "trophy"]);
});

test("save: drafts are kept per task in this browser, small and capped", () => {
  const storage = makeLocalStorage();
  const e = makeEngine({ storage });
  e.S.init();
  const S = e.S;
  assert.strictEqual(S.saveDraft("1.1/till-1", "x <- 5"), false, "no profile");
  S.newProfile(0, "Cook");
  assert.strictEqual(S.saveDraft("1.1/till-1", "x <- 5\ny <- 6"), true);
  assert.strictEqual(S.draft("1.1/till-1"), "x <- 5\ny <- 6");
  assert.strictEqual(slotJSON(storage, 0).drafts["1.1/till-1"], "x <- 5\ny <- 6");
  assert.strictEqual(S.saveDraft("1.1/till-2", "z".repeat(2049)), false, "longer than 2 KB: not saved");
  assert.strictEqual(S.saveDraft("1.1/till-2", "z".repeat(2048)), true);
  assert.deepStrictEqual([S.saveDraft("bad key!", "x"), S.saveDraft("__proto__", "x"), S.draft("nope")], [false, false, null]);
  assert.strictEqual(S.saveDraft("1.1/till-2", ""), true);
  assert.strictEqual(S.draft("1.1/till-2"), null, "an empty draft is deleted");
  for (let i = 0; i < 105; i++) S.saveDraft("k" + i, "code " + i);
  const drafts = plain(S.current().drafts);
  assert.strictEqual(Object.keys(drafts).length, 100);
  assert.deepStrictEqual([drafts["1.1/till-1"], drafts.k4, drafts.k5, drafts.k104], [undefined, undefined, "code 5", "code 104"], "the oldest go first");
  assert.ok(!codePayload(S.exportCode()).includes("code 104"), "drafts are not in save codes");
});

test("save: deleting a slot and the last-slot pointer", () => {
  const storage = makeLocalStorage();
  const e = makeEngine({ storage });
  e.S.init();
  const S = e.S;
  S.newProfile(0, "A");
  S.newProfile(2, "C");
  assert.strictEqual(S.lastSlot(), 2);
  assert.deepStrictEqual([S.deleteSlot(5), S.deleteSlot("x")], [false, false]);
  assert.strictEqual(S.deleteSlot(2), true);
  assert.deepStrictEqual([S.current(), S.currentSlot(), S.lastSlot(), storage.getItem(KEY + ":slot:2"), storage.getItem(KEY + ":lastSlot")], [null, null, null, null, null]);
  assert.deepStrictEqual(plain(S.listSlots()).map((s) => s.empty), [false, true, true]);
  assert.strictEqual(S.load(0).name, "A");
  assert.strictEqual(S.deleteSlot(1), true, "an empty slot");
  assert.deepStrictEqual([S.current().name, S.lastSlot()], ["A", 0]);
});

test("save: onChange — types, copies, unsubscribe, failing listeners", () => {
  const e = makeEngine();
  e.S.init();
  const S = e.S;
  const seen = [];
  const off = S.onChange((p, info) => { seen.push([info.type, info.shiftId || null, p ? p.name : null]); if (p) p.name = "mutated"; });
  S.onChange(() => { throw new Error("listener bug"); });
  S.newProfile(0, "Cook");
  S.rename("Chef Cook");
  S.setTruck({ paint: "gold" });
  S.setSetting("sound", false);
  S.markSeen("intro");
  S.saveShiftProgress("1.1", { item: 1 });
  S.recordShift("1.1", { strikes: 0 });
  S.recordRound("inspection", 20, 25);
  S.saveDraft("1.1/till-1", "x <- 1");
  S.importCode(S.exportCode(), 1);
  S.load(0);
  S.deleteSlot(1);
  assert.deepStrictEqual(seen.map((x) => x[0]), ["new", "rename", "truck", "settings", "seen", "progress", "shift", "round", "draft", "import", "load", "delete"]);
  assert.deepStrictEqual(seen[6], ["shift", "1.1", "Chef Cook"]);
  assert.strictEqual(S.current().name, "Chef Cook", "listeners get copies");
  assert.ok(e.logs.some((l) => /listener bug/.test(l)));
  e.logs.length = 0;
  off();
  S.rename("Quiet");
  assert.strictEqual(seen.length, 12);
});

test("save: blocked storage (private window) keeps working in memory, with a warning", () => {
  for (const storage of ["blocked", null, "unreadable"]) {
    const e = makeEngine({ storage });
    const r = plain(e.S.init());
    assert.deepStrictEqual([r.mode, r.storageOk], ["local", false], String(storage));
    assert.match(r.warning, /blocking saved games.*save code/);
    assert.strictEqual(e.S.storageWarning(), r.warning);
    const p = e.S.newProfile(0, "Ghost");
    e.S.saveShiftProgress("1.1", { item: 1 });
    e.S.recordShift("1.2", { strikes: 0, takings: 80 });
    e.S.saveDraft("1.1/till-1", "x <- 1");
    e.fire("pagehide", { persisted: false });
    e.hide();
    assert.strictEqual(e.S.current().id, p.id);
    assert.strictEqual(e.S.listSlots()[0].summary.name, "Ghost");
    assert.strictEqual(e.S.lastSlot(), 0);
    assert.strictEqual(e.S.load(0).shifts["1.2"].done, true);
    assert.strictEqual(e.S.draft("1.1/till-1"), "x <- 1");
    assert.match(e.S.exportCode(), /^FTT1\./);
    assert.strictEqual(e.S.importCode(e.S.exportCode(), 2).ok, true);
    assert.strictEqual(e.S.deleteSlot(2), true);
  }
});

test("save: quota errors keep data in memory, warn, and recover", () => {
  const storage = makeLocalStorage();
  const e = makeEngine({ storage });
  e.S.init();
  const S = e.S;
  const types = [];
  S.onChange((p, info) => types.push(info.type));
  S.newProfile(0, "Full");
  S.newProfile(1, "Other");
  S.load(0);
  storage.failWritesLongerThan = 8;                // nearly full: tiny writes (the pointer) still fit
  S.recordShift("1.1", { strikes: 0, takings: 100 });
  assert.match(S.storageWarning(), /storage is full/);
  assert.ok(types.includes("status"), "the warning is announced");
  S.load(1);
  S.load(0);
  assert.match(S.storageWarning(), /storage is full/, "a tiny successful write doesn't clear the warning");
  assert.strictEqual(slotJSON(storage, 0).shifts["1.1"], undefined, "not stored yet");
  assert.strictEqual(S.shiftRecord("1.1").done, true, "…but kept in memory");
  assert.strictEqual(S.listSlots()[0].summary.done, 1, "and listed from memory");
  storage.failWritesLongerThan = 0;                // space freed
  e.hide();                                        // hiding the page retries
  assert.strictEqual(S.storageWarning(), null);
  assert.strictEqual(slotJSON(storage, 0).shifts["1.1"].done, true);
  assert.strictEqual(types.filter((t) => t === "status").length, 2);
  // Storage already full when the game starts.
  const full = makeLocalStorage();
  full.failWrites = true;
  const e2 = makeEngine({ storage: full });
  const r = e2.S.init();
  assert.deepStrictEqual([r.storageOk, /storage is full/.test(r.warning)], [false, true]);
  assert.strictEqual(e2.S.newProfile(0, "Still works").name, "Still works");
});

test("save: corrupt and partly corrupt slots", () => {
  const storage = makeLocalStorage();
  storage.setItem(KEY + ":slot:0", "{not json");
  storage.setItem(KEY + ":slot:1", JSON.stringify({
    v: 1, name: 42, id: "bad id with spaces", createdAt: "yesterday-ish", updatedAt: "2026-10-01T10:00:00Z",
    truck: { name: "\u0000", paint: "gold", body: 5, awning: "<b>", "bad key": "x", constructor: "x" },
    settings: { sound: "loud", textSize: "lg", "<script>": 1, extra: { nested: 1 } },
    seen: { intro: 1, finale: true, "": true, constructor: true },
    shifts: {
      "1.1": { done: true, bestStars: 7, bestTakings: -4, plays: "3", firstDoneAt: "2026-09-01T10:00:00Z", lastPlayedAt: 5, current: "nope" },
      "1.2": { done: "yes", bestStars: 3, current: { item: 2 } },
      "bad id!": { done: true }, "1.3": "nope", "__proto__": { done: true }, "constructor": { done: true },
      "4.9": { done: true, bestStars: 2, bestTakings: 90 },
    },
    rounds: { inspection: { best: "9", of: 25, plays: -1 }, "no good!": { best: 1, of: 2 }, festival: 5 },
    drafts: { "1.1/till-1": "x <- 1", "1.1/till-2": 7, "bad key!": "x" },
    hack: "<script>",
  }));
  storage.setItem(KEY + ":slot:2", "[1,2,3]");
  storage.setItem(KEY + ":lastSlot", "0");
  const e = makeEngine({ storage });
  e.S.init();
  const slots = plain(e.S.listSlots());
  assert.deepStrictEqual(slots[0], { slot: 0, empty: false, damaged: true, summary: null }, "a damaged save is reported, not shown as empty");
  assert.deepStrictEqual(slots[2], { slot: 2, empty: false, damaged: true, summary: null });
  assert.strictEqual(slots[1].summary.name, "42");
  assert.strictEqual(e.S.lastSlot(), null, "the pointer points at a damaged slot");
  assert.strictEqual(e.S.load(0), null);
  const p = plain(e.S.load(1));
  assert.notStrictEqual(p.id, "bad id with spaces");
  assert.strictEqual(p.updatedAt, "2026-10-01T10:00:00.000Z");
  assert.ok(!isNaN(Date.parse(p.createdAt)));
  assert.deepStrictEqual(p.truck, { name: "The Rolling R", paint: "gold", body: "classic", awning: "stripes", sticker: "star" });
  assert.deepStrictEqual(p.settings, { sound: true, reduceMotion: false, textSize: "lg", plainEditor: false });
  assert.deepStrictEqual(p.seen, { finale: true });
  assert.deepStrictEqual(Object.keys(p.shifts).sort(), ["1.1", "1.2", "4.9"]);
  assert.deepStrictEqual(p.shifts["1.1"], { done: true, bestStars: 3, bestTakings: 0, plays: 3, firstDoneAt: "2026-09-01T10:00:00.000Z", lastPlayedAt: null, current: null });
  assert.deepStrictEqual(p.shifts["1.2"], { done: false, bestStars: 0, bestTakings: 0, plays: 0, firstDoneAt: null, lastPlayedAt: null, current: { item: 2 } });
  assert.deepStrictEqual(p.rounds, { inspection: { best: 9, of: 25, plays: 0 } });
  assert.deepStrictEqual(p.drafts, { "1.1/till-1": "x <- 1" });
  assert.strictEqual(p.hack, undefined);
  assert.strictEqual(e.P.overall(p).done, 1, "4.9 is no session of the course: kept, but never counted");
  assert.strictEqual(e.run("({}).polluted"), undefined);
  storage.setItem(KEY + ":lastSlot", "7");
  assert.strictEqual(e.S.lastSlot(), null, "a pointer to no slot");
  e.S.deleteSlot(0);
  assert.strictEqual(e.S.listSlots()[0].empty, true, "deleting the damaged slot empties it");
});

test("save: two tabs on one slot merge instead of erasing each other", () => {
  const storage = makeLocalStorage();
  const A = makeEngine({ storage });
  A.S.init();
  A.S.newProfile(0, "Tester");
  const B = makeEngine({ storage });
  B.S.init();
  B.S.load(0);                                                     // the game opened twice
  A.S.recordShift("1.1", { strikes: 1, takings: 100 });            // tab A finishes a shift
  B.S.load(0);                                                     // tab B: title → Continue
  assert.strictEqual(B.S.shiftRecord("1.1").done, true, "load re-reads the slot");
  B.S.saveShiftProgress("1.4", { item: 1 });
  assert.strictEqual(slotJSON(storage, 0).shifts["1.1"].done, true, "tab B's write kept tab A's shift");

  // A stale tab's next write merges what is stored first.
  A.S.recordShift("1.1", { strikes: 0, takings: 90 });
  assert.strictEqual(slotJSON(storage, 0).shifts["1.4"].current.item, 1);
  assert.deepStrictEqual([slotJSON(storage, 0).shifts["1.1"].bestStars, slotJSON(storage, 0).shifts["1.1"].bestTakings], [3, 100]);

  // A storage event brings the other tab's changes in at once.
  const seen = [];
  B.S.onChange((p, info) => seen.push(info.type));
  B.fire("storage", { key: KEY + ":slot:0" });
  assert.deepStrictEqual(seen, ["sync"]);
  assert.strictEqual(B.S.shiftRecord("1.1").bestStars, 3);
  B.fire("storage", { key: KEY + ":slot:2" });
  assert.deepStrictEqual(seen, ["sync", "slots"], "another slot changed");
  B.fire("storage", { key: "something-else" });
  B.fire("storage", { key: null });
  assert.deepStrictEqual(seen, ["sync", "slots"], "other keys are ignored");

  // The in-progress state follows whichever tab played more recently.
  A.timers.advance(10000);
  A.S.saveShiftProgress("1.4", { item: 3 });                      // A moves on…
  B.timers.advance(5000);
  B.S.markSeen("intro");                                           // …while B (stale) writes something else
  assert.strictEqual(slotJSON(storage, 0).shifts["1.4"].current.item, 3, "A's newer progress wins");
  B.timers.advance(20000);
  B.S.clearShiftProgress("1.4");                                   // B restarts the shift later
  A.S.markSeen("finale");
  assert.strictEqual(slotJSON(storage, 0).shifts["1.4"].current, null, "a newer clear wins too");

  // Names, trucks, settings and drafts follow the tab that changed them.
  B.S.rename("Renamed in B");
  B.S.setTruck({ paint: "gold" });
  A.S.setSetting("sound", false);
  A.S.saveDraft("1.1/till-1", "from A");
  const merged = slotJSON(storage, 0);
  assert.deepStrictEqual([merged.name, merged.truck.paint, merged.settings.sound, merged.seen.intro, merged.seen.finale, merged.drafts["1.1/till-1"]],
    ["Renamed in B", "gold", false, true, true, "from A"]);
  assert.strictEqual(A.S.current().name, "Renamed in B");

  // Another tab starts a new game in the slot: this tab follows it.
  B.S.newProfile(0, "New Player");
  A.fire("storage", { key: KEY + ":slot:0" });
  assert.strictEqual(A.S.current().name, "New Player");
  assert.strictEqual(A.S.shiftRecord("1.1"), null);
});

// ---------------------------------------------------------------------------
// Save codes
// ---------------------------------------------------------------------------

test("save: save codes round-trip everything but the drafts (compact, checksummed)", () => {
  const e = makeEngine();
  e.S.init();
  const S = e.S;
  assert.strictEqual(S.exportCode(), "", "no profile, no code");
  S.newProfile(0, "Zoë Ångström-李");
  S.setTruck({ name: "Ünïcode Tacos", paint: "galaxy", lights: "string" });
  S.setSetting({ textSize: "lg", plainEditor: true, volume: 0.25 });
  S.markSeen("intro");
  S.markSeen("tip-run");
  e.timers.advance(5 * 60000);
  S.recordShift("1.1", { strikes: 1, takings: 130 });
  e.timers.advance(3 * 60000);
  S.recordShift("1.1", { strikes: 0, takings: 110 });
  S.recordShift("3.4", { strikes: 4, takings: 70 });
  S.saveShiftProgress("1.2", { v: 1, phase: "items", item: 3, strikes: 2, answers: [{ ok: true, t: 15, w: [1] }, null, "x"] });
  S.recordRound("inspection", 21, 25);
  S.recordRound("inspection", 18, 25);
  S.saveDraft("1.2/till-1", "SECRET <- 1");
  const code = S.exportCode();
  assert.match(code, /^FTT1\.[A-Za-z0-9_-]+\.[0-9a-z]{6}$/);
  assert.ok(code.length < 600, code.length + " characters");
  assert.ok(!codePayload(code).includes("SECRET"), "drafts stay in this browser");
  const preview = plain(S.previewCode(code));
  assert.deepStrictEqual([preview.ok, preview.summary.name, preview.summary.done, preview.summary.stars], [true, "Zoë Ångström-李", 2, 4]);

  const before = plain(S.current());
  const r = plain(S.importCode("  \"" + code.slice(0, 20) + "\n  " + code.slice(20) + "\".  ", 2));
  assert.strictEqual(r.ok, true, r.error);
  const after = plain(S.current());
  assert.strictEqual(S.currentSlot(), 2, "the imported profile is loaded");
  for (const k of ["id", "name", "truck", "settings", "seen", "rounds"]) assert.deepStrictEqual(after[k], before[k], k);
  assert.deepStrictEqual(after.drafts, {});
  assert.deepStrictEqual(Object.keys(after.shifts).sort(), ["1.1", "1.2", "3.4"]);
  for (const id of ["1.1", "1.2", "3.4"]) {
    const a = after.shifts[id], b = before.shifts[id];
    assert.deepStrictEqual([a.done, a.bestStars, a.bestTakings, a.plays, a.current], [b.done, b.bestStars, b.bestTakings, b.plays, b.current], id);
    assert.deepStrictEqual([a.firstDoneAt, a.lastPlayedAt], [minute(b.firstDoneAt), minute(b.lastPlayedAt)], id + " dates (to the minute)");
  }
  assert.deepStrictEqual([after.createdAt, after.updatedAt], [minute(before.createdAt), minute(before.updatedAt)]);
  assert.strictEqual(r.profile.name, "Zoë Ångström-李");
});

test("save: importCode refuses junk with a message for the player, and changes nothing", () => {
  const storage = makeLocalStorage();
  const e = makeEngine({ storage });
  e.S.init();
  const S = e.S;
  S.newProfile(0, "Keeper");
  S.recordShift("1.1", { strikes: 0, takings: 100 });
  const code = S.exportCode();
  const payload = code.split(".")[1];
  const flipped = "FTT1." + payload.slice(0, 10) + (payload[10] === "A" ? "B" : "A") + payload.slice(11) + "." + code.split(".")[2];
  const snapshot = JSON.stringify([...storage._data.entries()]);
  const cases = [
    ["", /Paste a save code first/],
    [null, /Paste a save code first/],
    [" \n ", /Paste a save code first/],
    ["hello there", /doesn't look like a save code for Food Truck Tycoon.*FTT1\./],
    ["PYRO1.abcdef.abc123", /save code for Pyromancer, not for Food Truck Tycoon/],
    ["SNS1.abcdef.abc123", /save code for Pyromancer/],
    ["CCF1.abcdef.abc123", /save code for The Cardiac Case Files, not for Food Truck Tycoon/],
    ["FTT2.abcdef.abc123", /newer version of Food Truck Tycoon/],
    ["FTT0.abcdef.abc123", /doesn't look like a save code/],
    [code.slice(0, -1), /damaged or incomplete/],
    [code.slice(0, 40) + "." + code.split(".")[2], /damaged or incomplete/],
    [flipped, /damaged or incomplete/],
    ["FTT1." + payload, /damaged or incomplete/],
    ["FTT1.!!!.abc123", /damaged or incomplete/],
    ["FTT1." + "A".repeat(400001), /far too long/],
  ];
  for (const [input, message] of cases) {
    const r = plain(S.importCode(input, 1));
    assert.strictEqual(r.ok, false, String(input).slice(0, 40));
    assert.match(r.error, message, String(input).slice(0, 40));
    const p = plain(S.previewCode(input));
    assert.deepStrictEqual([p.ok, p.error], [false, r.error]);
  }
  assert.match(plain(S.importCode(code, 9)).error, /Choose a save slot from 1 to 3/);
  assert.strictEqual(JSON.stringify([...storage._data.entries()]), snapshot, "storage untouched");
  assert.deepStrictEqual([S.currentSlot(), S.current().name], [0, "Keeper"]);
});

test("save: imported codes are sanitised (bad entries skipped, no prototype keys)", () => {
  const e = makeEngine();
  e.S.init();
  const S = e.S;
  S.newProfile(0, "Source");
  S.recordShift("1.1", { strikes: 0, takings: 100 });
  S.recordRound("inspection", 20, 25);
  const parts = codePayload(S.exportCode()).split("|");
  parts[5] = "__proto__.intro.constructor.tip-run";
  parts[6] += ",9_9:7.a,1_2:9,zz,4_4:5.2s.1";
  parts[8] = "constructor:5.a,inspection:k.p,festival:zz.1,BAD,__proto__:1.2";
  const text = parts.join("|");
  const b64 = Buffer.from(text, "utf8").toString("base64url");
  const crafted = "FTT1." + b64 + "." + S._hash6(b64);
  const r = plain(S.importCode(crafted, 1));
  assert.strictEqual(r.ok, true, r.error);
  const p = r.profile;
  assert.deepStrictEqual(p.seen, { intro: true, "tip-run": true });
  assert.deepStrictEqual(Object.keys(p.shifts).sort(), ["1.1", "4.4", "9.9"]);
  assert.deepStrictEqual([p.shifts["4.4"].done, p.shifts["4.4"].bestStars, p.shifts["4.4"].bestTakings], [true, 2, 100]);
  assert.deepStrictEqual(Object.keys(p.rounds).sort(), ["festival", "inspection"]);
  assert.deepStrictEqual(p.rounds.inspection, { best: 20, of: 25, plays: 0 }, "no play count in the crafted entry");
  assert.ok(p.rounds.festival.best <= p.rounds.festival.of, "a best above the total is capped");
  assert.strictEqual(e.P.overall(p).done, 2, "9.9 is kept but not counted");
  assert.strictEqual(e.run("({}).polluted === undefined && Object.keys(Object.prototype).length === 0"), true);
});

// ---------------------------------------------------------------------------
// FTT.Scorm
// ---------------------------------------------------------------------------

test("scorm: no LMS → not active, every call is a harmless no-op", () => {
  const { FTT } = makeEngine();
  const Sc = FTT.Scorm;
  assert.strictEqual(Sc.connect(), false);
  assert.strictEqual(Sc.isActive(), false);
  assert.strictEqual(Sc.version, null);
  assert.deepStrictEqual(plain(Sc.getLearner()), { id: "", name: "" });
  assert.strictEqual(Sc.isFreshAttempt(), false);
  assert.strictEqual(Sc.loadSuspendData(), "");
  assert.strictEqual(Sc.saveSuspendData("x"), false);
  assert.strictEqual(Sc.reportProgress({ done: 1, total: 16 }), false);
  assert.strictEqual(Sc.commit(), false);
  assert.strictEqual(Sc.finish(), false);
  assert.strictEqual(Sc.lastError(), null);
});

test("scorm: finds a 1.2 API through a cross-origin frame and talks to it", () => {
  const api = makeScorm12();
  const { FTT, timers } = makeEngine({ parent: crossOriginWindow(topWindow({ API: api })) });
  const Sc = FTT.Scorm;
  assert.strictEqual(Sc.connect(), true);
  assert.strictEqual(Sc.connect(), true, "idempotent");
  assert.strictEqual(api.count("init"), 1);
  assert.strictEqual(Sc.version, "1.2");
  assert.strictEqual(api.data["cmi.core.lesson_status"], "incomplete");
  assert.strictEqual(api.data["cmi.core.exit"], "suspend");
  assert.strictEqual(Sc.isFreshAttempt(), true);
  assert.deepStrictEqual(plain(Sc.getLearner()), { id: "learner-42", name: "Jane Doe" });
  assert.strictEqual(Sc.saveSuspendData("F1|abc"), true);
  assert.strictEqual(Sc.loadSuspendData(), "F1|abc");
  assert.strictEqual(Sc.saveSuspendData("x".repeat(4097)), false);
  assert.strictEqual(Sc.suspendDataLimit(), 4096);
  assert.strictEqual(Sc.reportProgress({ done: 1, total: 16 }), true);
  assert.deepStrictEqual(["score.raw", "score.min", "score.max", "lesson_status"].map((k) => api.data["cmi.core." + k]), ["6", "0", "100", "incomplete"]);
  Sc.reportProgress({ done: 16, total: 16 });
  assert.deepStrictEqual([api.data["cmi.core.score.raw"], api.data["cmi.core.lesson_status"]], ["100", "completed"]);
  Sc.reportProgress({ solved: 8, total: 16 });
  assert.deepStrictEqual([api.data["cmi.core.score.raw"], api.data["cmi.core.lesson_status"]], ["50", "completed"], "{ solved } works too; never downgraded");
  assert.strictEqual(Sc.commit(), true);
  timers.advance(3723450);
  assert.strictEqual(Sc.finish(), true);
  assert.strictEqual(Sc.finish(), false);
  assert.strictEqual(api.count("finish"), 1, "finish only once");
  assert.strictEqual(api.data["cmi.core.session_time"], "01:02:03.45");
  assert.strictEqual(Sc.isActive(), false);
  assert.strictEqual(Sc.connect(), false, "no reconnect after finish");
});

test("scorm: 2004 API, completion threshold, opener windows, 'already initialised', disabled", () => {
  const api = makeScorm2004();
  let { FTT } = makeEngine({ parent: topWindow({ API_1484_11: api }), config: { scorm: { completionThreshold: 0.5 } } });
  let Sc = FTT.Scorm;
  assert.strictEqual(Sc.connect(), true);
  assert.strictEqual(Sc.version, "2004");
  assert.strictEqual(api.data["cmi.completion_status"], "incomplete");
  assert.deepStrictEqual(plain(Sc.getLearner()), { id: "learner-2004", name: "Ada Lovelace" });
  assert.strictEqual(Sc.suspendDataLimit(), 64000);
  Sc.reportProgress({ done: 4, total: 16 });
  assert.deepStrictEqual([api.data["cmi.completion_status"], api.data["cmi.score.scaled"], api.data["cmi.progress_measure"], api.data["cmi.success_status"]], ["incomplete", "0.25", "0.25", undefined]);
  Sc.reportProgress({ done: 8, total: 16 });
  assert.deepStrictEqual([api.data["cmi.completion_status"], api.data["cmi.success_status"], api.data["cmi.score.raw"]], ["completed", "passed", "50"]);
  Sc.finish();
  assert.match(api.data["cmi.session_time"], /^PT\d+H\d+M\d+\.\d{2}S$/);
  assert.strictEqual(api.data["cmi.exit"], "suspend");

  // A popup launched by the LMS: the API lives in the opener's frame chain.
  const api2 = makeScorm12();
  ({ FTT } = makeEngine({ opener: { parent: topWindow({ API: api2 }) } }));
  assert.strictEqual(FTT.Scorm.connect(), true);
  assert.strictEqual(FTT.Scorm.version, "1.2");

  // The game was reloaded inside the same LMS session: Initialize fails with 103 / 101.
  const again = makeScorm2004();
  again._setInitialized(true);
  ({ FTT } = makeEngine({ parent: topWindow({ API_1484_11: again }) }));
  assert.strictEqual(FTT.Scorm.connect(), true);
  const again12 = makeScorm12();
  again12._setInitialized(true);
  ({ FTT } = makeEngine({ parent: topWindow({ API: again12 }) }));
  assert.strictEqual(FTT.Scorm.connect(), true);

  // A status from an earlier session is never downgraded ("passed" stays "passed").
  const old = makeScorm12({ "cmi.core.lesson_status": "passed" });
  ({ FTT } = makeEngine({ parent: topWindow({ API: old }) }));
  FTT.Scorm.connect();
  FTT.Scorm.reportProgress({ done: 1, total: 16 });
  assert.strictEqual(old.data["cmi.core.lesson_status"], "passed");

  // Turned off by the configuration.
  for (const scorm of [false, { enabled: false }]) {
    const api3 = makeScorm12();
    ({ FTT } = makeEngine({ parent: topWindow({ API: api3 }), config: { scorm } }));
    assert.strictEqual(FTT.Scorm.connect(), false);
    assert.strictEqual(api3.count("init"), 0);
  }
});

test("scorm: a broken LMS API never makes the game throw", () => {
  const boom = () => { throw new Error("LMS exploded"); };
  const api = { LMSInitialize: boom, LMSGetValue: boom, LMSSetValue: boom, LMSCommit: boom, LMSFinish: boom, LMSGetLastError: boom };
  let e = makeEngine({ parent: topWindow({ API: api }) });
  assert.strictEqual(e.FTT.Scorm.connect(), false);
  assert.strictEqual(e.S.init().mode, "local", "the game falls back to local saves");
  const flaky = makeScorm12();
  flaky.LMSSetValue = boom;
  flaky.LMSCommit = boom;
  flaky.LMSFinish = boom;
  e = makeEngine({ parent: topWindow({ API: flaky }) });
  assert.strictEqual(e.FTT.Scorm.connect(), true);
  assert.strictEqual(e.FTT.Scorm.saveSuspendData("x"), false);
  assert.strictEqual(e.FTT.Scorm.reportProgress({ done: 1, total: 1 }), false);
  assert.strictEqual(e.FTT.Scorm.finish(), false);
  // The same through FTT.Save: it reports the problem instead of throwing.
  const bad = makeScorm12();
  bad.LMSSetValue = () => "false";
  bad.LMSGetLastError = () => "351";
  e = makeEngine({ parent: topWindow({ API: bad }) });
  assert.strictEqual(e.S.init().mode, "scorm");
  e.S.recordShift("1.1", { strikes: 0 });
  assert.match(e.S.storageWarning(), /couldn't be sent to your course/);
  assert.ok(e.logs.some((l) => /LMSSetValue\(cmi\.suspend_data\) failed: error 351/.test(l)), e.logs.join("\n"));
  assert.strictEqual(e.FTT.Scorm._friendlyName("Smith, John"), "John Smith");
  assert.strictEqual(e.FTT.Scorm._friendlyName("  Grace  Hopper "), "Grace Hopper");
});

// ---------------------------------------------------------------------------
// FTT.Save — SCORM mode
// ---------------------------------------------------------------------------

test("save+scorm: one course profile named after the learner; score and status reach the LMS", () => {
  const api = makeScorm12();
  const storage = makeLocalStorage();
  const e = makeEngine({ parent: topWindow({ API: api }), storage });
  assert.deepStrictEqual(plain(e.S.init()), { mode: "scorm", storageOk: true, warning: null, learnerName: "Jane Doe", scormMissing: false, pending: false, scormVersion: "1.2" });
  const S = e.S;
  assert.strictEqual(S.isScorm(), true);
  const p = S.current();
  assert.strictEqual(p.name, "Jane Doe", "the learner's name is the default player name");
  assert.deepStrictEqual(plain(S.listSlots()).map((s) => [s.slot, s.empty, s.summary.name]), [[0, false, "Jane Doe"]]);
  assert.deepStrictEqual([S.currentSlot(), S.lastSlot(), S.deleteSlot(0)], [0, 0, false]);
  assert.ok(api.data["cmi.suspend_data"].startsWith("F1|"));
  assert.strictEqual(api.data["cmi.core.score.raw"], undefined, "no score before there is progress");
  S.markSeen("intro");
  S.saveShiftProgress("1.1", { item: 1 });
  const commits = api.count("commit");
  S.recordShift("1.1", { strikes: 2, takings: 100 });
  assert.strictEqual(api.count("commit"), commits + 1, "a finished shift commits at once");
  assert.deepStrictEqual([api.data["cmi.core.score.raw"], api.data["cmi.core.lesson_status"]], ["6", "incomplete"], "1 of 16 shifts");
  // "New game" in SCORM mode keeps the progress and only takes the name.
  const renamed = S.newProfile(2, "Janie");
  assert.deepStrictEqual([renamed.name, renamed.id, renamed.shifts["1.1"].done], ["Janie", p.id, true]);
  assert.strictEqual(S.load(1).name, "Janie", "slots are ignored");
  assert.strictEqual(storage.getItem(KEY + ":slot:0"), null, "no local slots in SCORM mode");
  assert.strictEqual(JSON.parse(storage.getItem(KEY + ":scorm:learner-42")).name, "Janie", "a local copy by learner id");
  for (const id of SESSIONS.slice(1)) S.recordShift(id, { strikes: 0, takings: 120 });
  assert.deepStrictEqual([api.data["cmi.core.score.raw"], api.data["cmi.core.lesson_status"]], ["100", "completed"]);
  e.fire("pagehide", { persisted: true });
  assert.strictEqual(api.count("finish"), 0, "a page going into the back/forward cache is not finished");
  e.fire("pagehide", { persisted: false });
  e.fire("pagehide", { persisted: false });
  assert.strictEqual(api.count("finish"), 1);
  assert.strictEqual(api.data["cmi.core.exit"], "suspend");
});

/** A course profile at its biggest: every shift done (replays), both rounds, a shift in progress. */
function fillProfile(e) {
  const S = e.S;
  S.rename("Maximilian Alexander Fitzgerald-Okonkwo");
  S.setTruck({ name: "The Rolling R Supreme XL", paint: "galaxy", awning: "neon", sticker: "crown", lights: "string", mascot: "taco" });
  S.setSetting({ sound: false, reduceMotion: true, textSize: "xl", plainEditor: true });
  ["intro", "finale", "garage", "rounds", "report", "tip-run", "tip-check", "tip-hints", "tip-style", "tip-rstudio"].forEach((k) => S.markSeen(k));
  for (let play = 0; play < 3; play++) {
    for (const id of SESSIONS) {
      e.timers.advance(37 * 60000);
      S.recordShift(id, play === 2 ? { strikes: 0, hints: 0, takings: 380 } : { strikes: 5, hints: 1, takings: 300 + play * 40 });
    }
  }
  for (let i = 0; i < 4; i++) { S.recordRound("inspection", 20 + i, 25); S.recordRound("festival", 30 + i, 40); }
  S.saveDraft("4.4/till-1", "x".repeat(2000));
  S.saveDraft("4.4/till-2", "SECRET-DRAFT-" + "y".repeat(1500));
  assert.ok(S.saveShiftProgress("2.3", WORST_CURRENT));
  return WORST_CURRENT;
}

// In-progress states as the UI saves them (js/ui/screen-shift.js, items.js): a typical one, five
// items into a 9-item shift, and the biggest possible one (every field of every item used).
const TYPICAL_CURRENT = {
  v: 1, phase: "items", item: 5, strikes: 2, hints: 1, takings: 95, salt: 417,
  answers: [0, 1, 0, 0, 2].map((s) => ({ s, h: s > 1 ? 1 : 0, w: s ? [2] : [], sm: 0, ok: 1, t: s ? 10 : 15 })),
};
const WORST_CURRENT = {
  v: 1, phase: "items", item: 7, strikes: 6, hints: 2, takings: 185, salt: 937,
  answers: Array.from({ length: 9 }, (_, i) => ({ s: 1, h: 1, w: [1, 2], sm: true, ok: i < 7, t: i < 7 ? 15 : 0, lf: 3, wl: [1, 2], fc: 2, sty: ["equals", "arrow", "TF"] })),
};

test("save+scorm: suspend_data stays well under 4096 with all 16 shifts done, both rounds and a shift in progress", () => {
  const api = makeScorm12();
  const storage = makeLocalStorage();
  const e = makeEngine({ parent: topWindow({ API: api }), storage, content: ALL_CONTENT });
  e.S.init();
  const S = e.S;
  const current = fillProfile(e);
  e.hide();
  const data = api.data["cmi.suspend_data"];
  const sizeWith = (state) => { const p = S.current(); p.shifts["2.3"].current = state; return S._encodeSuspend(p).length; };
  const sizes = [sizeWith(null), sizeWith(TYPICAL_CURRENT), data.length];
  assert.ok(sizes[0] < 1000 && sizes[1] < 1500 && sizes[2] < 2500, "suspend_data sizes: " + sizes.join(", "));
  assert.ok(!data.includes("SECRET") && !/x{50}/.test(data) && !/eHh4eHh4/.test(data), "drafts never reach the LMS");
  assert.deepStrictEqual([api.data["cmi.core.score.raw"], api.data["cmi.core.lesson_status"]], ["100", "completed"]);
  // Everything but the drafts comes back from it.
  const back = plain(S._decodeSuspend(data));
  const now = plain(S.current());
  for (const k of ["id", "name", "truck", "settings", "seen", "rounds"]) assert.deepStrictEqual(back[k], now[k], k);
  assert.deepStrictEqual(back.drafts, {});
  assert.deepStrictEqual(back.shifts["2.3"].current, current);
  for (const id of SESSIONS) {
    const a = back.shifts[id], b = now.shifts[id];
    assert.deepStrictEqual([a.done, a.bestStars, a.bestTakings, a.plays, minute(a.firstDoneAt), minute(a.lastPlayedAt)],
      [b.done, b.bestStars, b.bestTakings, b.plays, minute(b.firstDoneAt), minute(b.lastPlayedAt)], id);
  }
  assert.deepStrictEqual([now.shifts["1.1"].bestStars, now.shifts["1.1"].bestTakings, now.shifts["1.1"].plays], [3, 380, 3]);
  // The local copy (by learner id) keeps the drafts; save codes don't carry them.
  const localCopy = JSON.parse(storage.getItem(KEY + ":scorm:learner-42"));
  assert.ok(localCopy.drafts["4.4/till-2"].startsWith("SECRET-DRAFT"));
  assert.ok(!codePayload(S.exportCode()).includes("SECRET"));
  console.log("       (suspend_data: " + sizes.join(" / ") + " characters of 4096 with no / a typical / the biggest shift in progress; save code: " + S.exportCode().length + ")");
});

test("save+scorm: too much to fit drops optional detail first, and never a finished shift", () => {
  const e = makeEngine({ content: ALL_CONTENT });
  e.S.init();
  e.S.newProfile(0, "Big");
  const current = fillProfile(e);
  const S = e.S;
  const p = S.current();
  const full = S._encodeSuspend(p, 1e6);
  const minimal = S._pack(p, { dates: false, plays: false, seen: false, currents: "none", undone: false, extras: false });
  assert.ok(minimal.length < full.length);
  // One character less: the dates go first (the shift in progress keeps its last-played time).
  let text = S._encodeSuspend(p, full.length - 1);
  assert.ok(text.length <= full.length - 1);
  let back = plain(S._decodeSuspend(text));
  assert.deepStrictEqual([back.shifts["1.1"].firstDoneAt, back.shifts["1.1"].plays, back.seen.intro], [null, 3, true]);
  assert.deepStrictEqual(back.shifts["2.3"].current, current);
  assert.ok(back.shifts["2.3"].lastPlayedAt);
  // Just room for the essentials: every finished shift with its stars and takings.
  text = S._encodeSuspend(p, minimal.length);
  back = plain(S._decodeSuspend(text));
  assert.deepStrictEqual(back.seen, {});
  assert.deepStrictEqual(SESSIONS.map((id) => [back.shifts[id].done, back.shifts[id].bestStars, back.shifts[id].bestTakings, back.shifts[id].plays]), SESSIONS.map(() => [true, 3, 380, 1]));
  assert.strictEqual(back.shifts["2.3"].current, null);
  const bests = (rounds) => Object.keys(rounds).sort().map((k) => [k, rounds[k].best, rounds[k].of]);
  assert.deepStrictEqual(bests(back.rounds), bests(plain(p.rounds)), "round bests always fit");
  // Less than that (only with absurd data): as many entries as fit, never a broken one.
  text = S._encodeSuspend(p, minimal.length - 30);
  assert.ok(text.length <= minimal.length - 30);
  back = plain(S._decodeSuspend(text));
  const kept = Object.keys(back.shifts);
  assert.ok(kept.length >= 12 && kept.length < 16, kept.length + " shifts kept");
  assert.ok(kept.every((id) => back.shifts[id].done && back.shifts[id].bestTakings === 380));
});

test("save+scorm: resume on the same computer, on a new computer, and merging the two", () => {
  const api = makeScorm12();
  const storage = makeLocalStorage();
  let e = makeEngine({ parent: topWindow({ API: api }), storage });
  e.S.init();
  e.S.rename("Jane");
  e.S.recordShift("1.1", { strikes: 1, takings: 110 });
  e.S.saveShiftProgress("1.2", { item: 2, strikes: 1, answers: [{ ok: true }, { w: [1] }] });
  e.S.markSeen("intro");
  e.S.setSetting({ textSize: "lg", sound: false });
  e.S.setTruck({ paint: "gold" });
  e.S.recordRound("inspection", 21, 25);
  e.S.saveDraft("1.2/till-1", "x <- 5");
  e.fire("pagehide", { persisted: false });
  const suspend = api.data["cmi.suspend_data"];
  const facts = (p) => [p.name, p.shifts["1.1"].bestStars, p.shifts["1.1"].bestTakings, p.shifts["1.2"].current.item, p.settings.textSize, p.settings.sound, p.truck.paint, p.rounds.inspection.best, p.seen.intro];
  const expected = ["Jane", 2, 110, 2, "lg", false, "gold", 21, true];

  // Same computer, next session: the drafts come back from the local copy.
  e = makeEngine({ parent: topWindow({ API: makeScorm12({ "cmi.suspend_data": suspend, "cmi.core.lesson_status": "incomplete" }) }), storage });
  e.S.init();
  assert.deepStrictEqual(facts(plain(e.S.current())), expected);
  assert.strictEqual(e.S.draft("1.2/till-1"), "x <- 5");

  // A new computer: everything but the drafts comes back from the LMS alone.
  e = makeEngine({ parent: topWindow({ API: makeScorm12({ "cmi.suspend_data": suspend, "cmi.core.lesson_status": "incomplete" }) }), storage: makeLocalStorage() });
  e.S.init();
  assert.deepStrictEqual(facts(plain(e.S.current())), expected);
  assert.strictEqual(e.S.draft("1.2/till-1"), null);

  // Merging: the LMS knows something the local copy doesn't, and vice versa.
  const localCopy = JSON.parse(storage.getItem(KEY + ":scorm:learner-42"));
  localCopy.shifts["1.3"] = { done: true, bestStars: 3, bestTakings: 200, plays: 1, firstDoneAt: "2026-10-30T10:00:00.000Z", lastPlayedAt: "2026-10-30T10:00:00.000Z", current: null };
  localCopy.name = "Old Local Name";
  const other = makeEngine({ parent: topWindow({ API: makeScorm12({ "cmi.suspend_data": suspend, "cmi.core.lesson_status": "incomplete" }) }), storage: makeLocalStorage() });
  other.S.init();
  other.S.recordShift("2.1", { strikes: 0, takings: 150 });        // on another computer…
  other.S.rename("LMS Name");
  storage.setItem(KEY + ":scorm:learner-42", JSON.stringify(localCopy));
  const api4 = makeScorm12({ "cmi.suspend_data": other.FTT.Scorm.loadSuspendData(), "cmi.core.lesson_status": "incomplete" });
  e = makeEngine({ parent: topWindow({ API: api4 }), storage });   // …then back on this one
  e.S.init();
  const p = plain(e.S.current());
  assert.strictEqual(p.name, "LMS Name", "the LMS wins for the name");
  assert.deepStrictEqual([p.shifts["2.1"].done, p.shifts["1.3"].bestStars, p.shifts["1.1"].bestStars], [true, 3, 2]);
  assert.strictEqual(p.drafts["1.2/till-1"], "x <- 5");
  assert.strictEqual(api4.data["cmi.core.score.raw"], "19", "the merged score (3 of 16) is reported at once");
});

test("save+scorm: a fresh attempt (or an instructor reset) keeps only the name, truck and settings", () => {
  const storage = makeLocalStorage();
  let api = makeScorm12();
  let e = makeEngine({ parent: topWindow({ API: api }), storage });
  e.S.init();
  e.S.rename("Janie");
  e.S.setTruck({ name: "Janie's Tacos" });
  e.S.recordShift("1.1", { strikes: 0, takings: 100 });
  e.S.saveShiftProgress("1.2", { item: 1 });
  e.S.setSetting("textSize", "xl");
  e.S.markSeen("intro");
  e.fire("pagehide", { persisted: false });

  // The LMS lost its suspend_data but the attempt goes on: the local copy is kept in full.
  let again = makeEngine({ parent: topWindow({ API: makeScorm12({ "cmi.core.lesson_status": "incomplete" }) }), storage });
  again.S.init();
  assert.deepStrictEqual([again.S.shiftRecord("1.1").done, again.S.shiftRecord("1.2").current.item], [true, 1]);

  // The instructor resets the attempt: the LMS forgets everything.
  api = makeScorm12();
  e = makeEngine({ parent: topWindow({ API: api }), storage });
  e.S.init();
  const p = plain(e.S.current());
  assert.deepStrictEqual([p.name, p.truck.name, p.settings.textSize, p.shifts, p.rounds, p.seen], ["Janie", "Janie's Tacos", "xl", {}, {}, {}]);
  assert.strictEqual(api.data["cmi.core.score.raw"], undefined, "no score is sent for the new attempt");
  assert.deepStrictEqual(JSON.parse(storage.getItem(KEY + ":scorm:learner-42")).shifts, {}, "the old progress can't come back later");
  // SCORM 2004: entry "ab-initio" means a new attempt.
  e = makeEngine({ parent: topWindow({ API_1484_11: makeScorm2004({ "cmi.entry": "ab-initio", "cmi.learner_id": "learner-42" }) }), storage });
  e.S.init();
  assert.strictEqual(e.FTT.Scorm.isFreshAttempt(), true);
  assert.strictEqual(e.S.current().name, "Janie");
});

test("save+scorm: commits only when something changed, at most once a minute (at once when it matters)", () => {
  const api = makeScorm12();
  const e = makeEngine({ parent: topWindow({ API: api }) });
  e.S.init();
  const S = e.S;
  const commits = () => api.count("commit");
  const sets = () => api.calls.filter((c) => c.startsWith("set ")).length;
  let c0 = commits();
  for (let i = 0; i < 10; i++) S.saveShiftProgress("1.1", { item: i });
  assert.ok(commits() - c0 <= 1, "10 answers: " + (commits() - c0) + " commits");
  e.timers.advance(60000);
  assert.ok(commits() - c0 >= 1 && commits() - c0 <= 2, "the minute's changes were committed");
  c0 = commits();
  let s0 = sets();
  S.saveDraft("1.1/till-1", "x <- 1");
  S.flush();
  e.timers.advance(120000);
  assert.deepStrictEqual([commits(), sets()], [c0, s0], "nothing for the LMS changed (a draft): nothing sent, nothing committed");
  S.recordShift("1.1", { strikes: 0 });
  assert.strictEqual(commits(), c0 + 1, "a finished shift commits at once");
  S.markSeen("intro");
  e.hide();
  assert.strictEqual(commits(), c0 + 2, "hiding the page commits at once");
  s0 = sets();
  e.hide();
  assert.deepStrictEqual([commits(), sets()], [c0 + 2, s0]);
  e.fire("pagehide", { persisted: false });
  assert.strictEqual(api.count("finish"), 1);
  assert.match(api.data["cmi.core.session_time"], /^\d{2}:\d{2}:\d{2}\.\d{2}$/);
});

test("save+scorm: a SCORM package without an LMS warns at once, retries, and switches if the LMS appears", async () => {
  // No LMS at all.
  let e = makeEngine({ config: { scormRequired: true } });
  let r = plain(e.S.init());
  assert.deepStrictEqual([r.mode, r.scormMissing, r.pending], ["local", true, true]);
  assert.match(r.warning, /couldn't connect to your course/);
  let final = null;
  e.S.ready().then((x) => { final = plain(x); });
  await new Promise((resolve) => setImmediate(resolve));
  assert.strictEqual(final, null, "still trying");
  e.timers.advance(5000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepStrictEqual([final.mode, final.scormMissing, final.pending], ["local", true, false]);
  assert.strictEqual(e.S.newProfile(0, "Local").name, "Local", "the game still works on local slots");
  assert.match(e.S.storageWarning(), /couldn't connect to your course/);

  // The LMS's API appears a moment later: the retry connects and the game switches over.
  const lms = topWindow({});
  e = makeEngine({ parent: lms, config: { scormRequired: true } });
  e.S.init();
  e.S.newProfile(1, "Quick Starter");
  const types = [];
  e.S.onChange((prof, info) => types.push(info.type));
  const late = e.S.ready();
  lms.API = makeScorm12();
  e.timers.advance(300);
  r = plain(await late);
  assert.deepStrictEqual([r.mode, r.scormMissing, r.learnerName, r.warning], ["scorm", false, "Jane Doe", null]);
  assert.ok(types.includes("scorm"));
  assert.deepStrictEqual([e.S.current().name, e.S.isScorm()], ["Jane Doe", true]);

  // Not a SCORM package: no retries, no warning.
  e = makeEngine();
  r = plain(e.S.init());
  assert.deepStrictEqual([r.scormMissing, r.pending, r.warning], [false, false, null]);
  assert.deepStrictEqual(plain(await e.S.ready()).mode, "local");
});

test("save+scorm: importing is off by default and merges when allowed; blocked storage still saves to the LMS", () => {
  const web = makeEngine();
  web.S.init();
  web.S.newProfile(0, "Web Player");
  web.S.recordShift("1.1", { strikes: 0, takings: 100 });
  web.S.recordShift("1.2", { strikes: 0, takings: 100 });
  const code = web.S.exportCode();

  const api = makeScorm12();
  const e = makeEngine({ parent: topWindow({ API: api }), storage: "blocked" });
  const r = plain(e.S.init());
  assert.deepStrictEqual([r.mode, r.storageOk, r.warning], ["scorm", false, null], "progress is saved by the course, so no warning");
  const S = e.S;
  S.recordShift("2.2", { strikes: 0, takings: 100 });
  assert.strictEqual(S.canImport(), false);
  assert.match(plain(S.importCode(code, 0)).error, /importing a save code is turned off here/);
  assert.strictEqual(api.data["cmi.core.score.raw"], "6", "the refused import changed nothing");
  e.FTT.config.scorm.allowImport = true;
  assert.strictEqual(S.canImport(), true);
  const merged = plain(S.importCode(code, 2));
  assert.strictEqual(merged.ok, true);
  assert.strictEqual(merged.profile.name, "Jane Doe", "the course keeps its name");
  assert.deepStrictEqual(Object.keys(merged.profile.shifts).sort(), ["1.1", "1.2", "2.2"]);
  assert.strictEqual(api.data["cmi.core.score.raw"], "19");
});

// ---------------------------------------------------------------------------
// tools/build.py
// ---------------------------------------------------------------------------

function python() {
  for (const cmd of ["python3", "python"]) {
    const r = spawnSync(cmd, ["-c", "import sys; print(sys.version_info[0])"], { encoding: "utf8" });
    if (r.status === 0 && r.stdout.trim() === "3") return cmd;
  }
  return null;
}

const CM = "https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/";

function fakeGame(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ftt-build-test-"));
  const all = Object.assign({
    "scorm/imsmanifest.xml": source("scorm/imsmanifest.xml"),
    "index.html": [
      "<!DOCTYPE html>", "<html lang=\"en-GB\"><head><meta charset=\"utf-8\"><title>Food Truck Tycoon</title>",
      "<link rel=\"preconnect\" href=\"https://cdn.jsdelivr.net\" crossorigin>",
      "<link rel=\"preconnect\" href=\"https://fonts.example.invalid\">",
      "<link rel=\"preload\" href=\"assets/fonts/body.woff2\" as=\"font\" crossorigin>",
      "<link rel=\"stylesheet\" href=\"css/fonts.css\">",
      "<link rel=\"stylesheet\" href=\"css/style.css\">",
      "<link rel=\"stylesheet\" href=\"" + CM + "codemirror.min.css\">",
      "<link rel=\"icon\" href=\"assets/icon.svg\">",
      "<!-- <script src=\"js/old.js\"></script> -->",
      "<script>window.FTT_LOAD_ERRORS = [];</script>",
      "</head><body>",
      "<img id=\"logo\" src=\"assets/logo.png\" srcset=\"assets/logo.png 1x, assets/logo@2x.png 2x\" alt=\"\">",
      "<a href=\"https://game-icons.net/\">game-icons.net</a>",
      "<script src=\"js/config.js\"></script>",
      "<script src=\"js/engine/scorm.js\"></script>",
      "<script src=\"js/engine/save.js\"></script>",
      "<script src=\"js/engine/progress.js\"></script>",
      "<script src=\"js/engine/data-files.js\"></script>",
      "<script src=\"js/engine/runner.js\"></script>",
      "<script src=\"js/content/registry.js\"></script>",
      "<script src=\"js/content/w1-test.js\"></script>",
      "<script src=\"" + CM + "codemirror.min.js\"></script>",
      "<script src=\"js/ui/app.js\"></script>",
      "</body></html>", "",
    ].join("\n"),
    "css/style.css": "@import \"" + CM + "theme/neat.min.css\";\nbody { color: #222; background: url(img/paper.svg); }\n" +
      ".stamp { background: url(\"../assets/logo.png\"); }\n.cdn { background: url(https://cdn.jsdelivr.net/npm/x@1.0.0/bg.png); }\n",
    "css/fonts.css": "@font-face { font-family: Body; src: url(\"../assets/fonts/body.woff2\") format(\"woff2\"); }\n",
    "css/img/paper.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n",
    "assets/icon.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n",
    "assets/logo.png": "PNG-fake",
    "assets/logo@2x.png": "PNG-fake-2x",
    "assets/fonts/body.woff2": "wOF2-fake-font",
    "js/config.js": source("js/config.js"),
    "js/engine/scorm.js": source("js/engine/scorm.js"),
    "js/engine/save.js": source("js/engine/save.js"),
    "js/engine/progress.js": source("js/engine/progress.js"),
    "js/engine/data-files.js": "(function (g) { var FTT = (g.FTT = g.FTT || {}); FTT.DATA = { \"truck_orders.csv\": \"order_id,item\\n1,taco\\n\" }; })(typeof window !== \"undefined\" ? window : globalThis);\n",
    "js/engine/runner.js": source("js/engine/runner.js"),
    "js/content/registry.js": source("js/content/registry.js"),
    "js/content/w1-test.js": contentScript([shiftDef("1.1", 6)]) + "\n",
    "js/ui/app.js": "var logo = \"assets/logo.png\"; var s = '<\\/script>'; var prose = \"assets/logo.png is the logo\";\n",
  }, files || {});
  for (const [rel, text] of Object.entries(all)) {
    if (text === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return dir;
}

function build(py, dir, out, extra) {
  return spawnSync(py, [path.join(ROOT, "tools", "build.py"), "--root", dir, "--out", out].concat(extra || []), { encoding: "utf8" });
}

function zipListing(py, zipPath) {
  const script = "import json, sys, zipfile\nz = zipfile.ZipFile(sys.argv[1])\n" +
    "print(json.dumps([[i.filename, list(i.date_time), i.external_attr >> 16, z.read(i.filename).decode('utf-8')] for i in z.infolist()]))";
  const r = spawnSync(py, ["-c", script, zipPath], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.strictEqual(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}

/** Run every inline <script> of a built page in a sandbox (as a browser would); returns the window. */
function runPage(html) {
  const sb = { console: { log() {}, info() {}, warn() {}, error() {} }, setTimeout, clearTimeout, addEventListener() {} };
  sb.window = sb;
  sb.document = { visibilityState: "visible", addEventListener() {} };
  vm.createContext(sb);
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  const scrubbed = html.replace(/<!--[\s\S]*?-->/g, "");
  while ((m = re.exec(scrubbed))) {
    if (/\ssrc=/.test(m[1])) continue;                      // a CDN script (CodeMirror)
    const name = (/data-inlined="([^"]+)"/.exec(m[1]) || [])[1] || "inline";
    sb.__FTT_FILE__ = path.basename(name);
    vm.runInContext(m[2], sb, { filename: name });
  }
  return sb;
}

const b64 = (text) => Buffer.from(text).toString("base64");

test("build: one self-contained file (CDN references kept) and a deterministic SCORM zip", () => {
  const py = python();
  if (!py) { console.log("       (skipped: python3 not found)"); return; }
  const dir = fakeGame();
  try {
    let r = build(py, dir, path.join(dir, "out1"));
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stderr, /dropped <link rel='preconnect' href='https:\/\/fonts\.example\.invalid'>/);
    assert.ok(!/jsdelivr|cloudflare/.test(r.stderr), "no warnings about the CDNs the game uses:\n" + r.stderr);
    r = build(py, dir, path.join(dir, "out2"));
    assert.strictEqual(r.status, 0, r.stderr);
    const read = (p) => fs.readFileSync(path.join(dir, p));
    const page = read("out1/food-truck-tycoon.html").toString("utf8");
    assert.ok(read("out1/food-truck-tycoon.html").equals(read("out2/food-truck-tycoon.html")), "deterministic HTML");
    assert.ok(read("out1/food-truck-tycoon-scorm.zip").equals(read("out2/food-truck-tycoon-scorm.zip")), "deterministic zip");
    assert.ok(page.startsWith("<!DOCTYPE html>\n<!-- Single-file build of Food Truck Tycoon"), "doctype stays first");
    const noComments = page.replace(/<!--[\s\S]*?-->/g, "");
    const scriptSrcs = [...noComments.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(scriptSrcs, [CM + "codemirror.min.js"], "only the CDN script keeps its src");
    const stylesheets = [...noComments.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/g)].map((m) => m[0]);
    assert.deepStrictEqual(stylesheets, ["<link rel=\"stylesheet\" href=\"" + CM + "codemirror.min.css\">"]);
    assert.ok(page.includes("<link rel=\"preconnect\" href=\"https://cdn.jsdelivr.net\" crossorigin>"), "a hint for the webR CDN is kept");
    assert.ok(!/fonts\.example\.invalid|rel="preload"/.test(page), "other hints and local preloads are dropped");
    const hosts = new Set([...noComments.replace(/<a [^>]*>/g, "").matchAll(/https?:\/\/([^/"'\s)]+)/g)].map((m) => m[1]));
    for (const host of hosts) assert.ok(["cdn.jsdelivr.net", "cdnjs.cloudflare.com", "webr.r-wasm.org", "www.w3.org"].includes(host), "unexpected host " + host);
    assert.ok(page.includes("@import \"" + CM + "theme/neat.min.css\";"), "a CDN @import is kept");
    assert.ok(page.includes("url(https://cdn.jsdelivr.net/npm/x@1.0.0/bg.png)"), "a CDN url() is kept");
    assert.ok(page.includes("<!-- <script src=\"js/old.js\"></script> -->"), "comments untouched");
    assert.ok(page.includes("<a href=\"https://game-icons.net/\">game-icons.net</a>"), "links untouched");
    assert.ok(page.includes("<script>window.FTT_LOAD_ERRORS = [];</script>"), "inline scripts untouched");
    const order = ["js/config.js", "js/engine/scorm.js", "js/engine/save.js", "js/engine/progress.js", "js/engine/data-files.js", "js/engine/runner.js", "js/content/registry.js", "js/content/w1-test.js", "js/ui/app.js"];
    const positions = order.map((f) => page.indexOf("<script data-inlined=\"" + f + "\">"));
    assert.ok(positions.every((p) => p > 0), "every local script is inlined");
    assert.deepStrictEqual(positions.slice().sort((a, b) => a - b), positions, "in the same order");
    const logo = "data:image/png;base64," + b64("PNG-fake");
    const logo2 = "data:image/png;base64," + b64("PNG-fake-2x");
    assert.ok(page.includes("<img id=\"logo\" src=\"" + logo + "\" srcset=\"" + logo + " 1x, " + logo2 + " 2x\" alt=\"\">"));
    assert.ok(page.includes("var logo = \"" + logo + "\""), "an asset path in a script string");
    assert.ok(page.includes("\"assets/logo.png is the logo\""), "other strings are left alone");
    assert.ok(page.includes("url(\"data:font/woff2;base64," + b64("wOF2-fake-font") + "\")"), "fonts.css url() resolved against css/");
    assert.ok(page.includes("url(\"" + logo + "\")"), "../assets from css/style.css");
    assert.ok(page.includes("url(\"data:image/svg+xml;base64,"));
    assert.ok(page.includes("<link rel=\"icon\" href=\"data:image/svg+xml;base64,"));
    assert.ok(!page.includes("window.FTT_CONFIG = Object.assign("), "nothing baked into the plain build");

    // The built page runs: the engine, the data and the content load from the inlined scripts.
    let win = runPage(page);
    assert.deepStrictEqual([win.FTT.config.scormRequired, win.FTT.config.hints, win.FTT.content.shifts().length, Object.keys(win.FTT.DATA).length, typeof win.FTT.R.run],
      [false, true, 1, 1, "function"]);

    const entries = zipListing(py, path.join(dir, "out1", "food-truck-tycoon-scorm.zip"));
    assert.deepStrictEqual(entries.map((x) => x[0]), ["imsmanifest.xml", "index.html"]);
    assert.ok(entries.every((x) => x[1].join() === "1980,1,1,0,0,0" && x[2] === 0o100644));
    const inject = "<script>window.FTT_CONFIG = Object.assign({\"scormRequired\":true}, window.FTT_CONFIG || {});</script>\n";
    assert.ok(entries[1][3].includes(inject + "<script data-inlined=\"js/config.js\">"), "the SCORM build requires an LMS");
    assert.strictEqual(entries[1][3].replace(inject, ""), page, "otherwise the same page");
    win = runPage(entries[1][3]);
    assert.strictEqual(win.FTT.config.scormRequired, true);
    assert.match(entries[0][3], /<title>Food Truck Tycoon<\/title>/);
    assert.match(entries[0][3], /adlcp:scormtype="sco" href="index.html"/);

    // --hints off bakes "no hints" into both bundles.
    r = build(py, dir, path.join(dir, "out3"), ["--hints", "off"]);
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /hints off/);
    const noHints = read("out3/food-truck-tycoon.html").toString("utf8");
    assert.ok(noHints.includes("<script>window.FTT_CONFIG = Object.assign({\"hints\":false}, window.FTT_CONFIG || {});</script>"));
    assert.strictEqual(runPage(noHints).FTT.config.hints, false);
    const zipped = zipListing(py, path.join(dir, "out3", "food-truck-tycoon-scorm.zip"))[1][3];
    assert.ok(zipped.includes("Object.assign({\"hints\":false,\"scormRequired\":true}, window.FTT_CONFIG || {})"));
    win = runPage(zipped);
    assert.deepStrictEqual([win.FTT.config.hints, win.FTT.config.scormRequired], [false, true]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("build: refuses other network hosts and unsafe or broken input, with a clear message", () => {
  const py = python();
  if (!py) { console.log("       (skipped: python3 not found)"); return; }
  const page = (extra) => "<!DOCTYPE html><head>" + extra + "</head><script src=\"js/config.js\"></script>";
  const cases = [
    [{ "index.html": page("<script src=\"https://cdn.example.invalid/lib.js\"></script>") }, /<script src> 'https:\/\/cdn\.example\.invalid\/lib\.js' would be fetched from the network/],
    [{ "index.html": page("<script src=\"//cdnjs.cloudflare.com/lib.js\"></script>") }, /would be fetched from the network/],
    [{ "index.html": page("<script src=\"http://cdn.jsdelivr.net/npm/x/lib.js\"></script>") }, /would be fetched from the network/],
    [{ "index.html": page("<script src=\"https://cdn.jsdelivr.net.example.invalid/lib.js\"></script>") }, /would be fetched from the network/],
    [{ "index.html": page("<script src=\"https://user@cdnjs.cloudflare.com/lib.js\"></script>") }, /would be fetched from the network/],
    [{ "index.html": page("<link rel=\"stylesheet\" href=\"https://fonts.example.invalid/css\">") }, /stylesheet.*would be fetched from the network.*cdn\.jsdelivr\.net/],
    [{ "index.html": page("<img src=\"http://example.invalid/x.png\">") }, /src 'http:\/\/example\.invalid\/x\.png' would be fetched/],
    [{ "css/style.css": "@import \"https://fonts.example.invalid/x.css\";\n" }, /css\/style\.css: @import .* would be fetched from the network/],
    [{ "css/style.css": "body { background: url(https://example.invalid/bg.png); }\n" }, /css\/style\.css: url\(\) .* would be fetched/],
    [{ "js/ui/app.js": "var x = 1;\nvar s = '</script>';\n" }, /js\/ui\/app\.js contains "<\/script" on line 2/],
    [{ "js/ui/app.js": "var a = '<!--';\nvar b = '<script>';\n" }, /js\/ui\/app\.js contains "<!--"/],
    [{ "css/style.css": "/* </style> */\n" }, /css\/style\.css contains "<\/style"/],
    [{ "js/content/w1-test.js": null }, /'js\/content\/w1-test\.js' was not found/],
    [{ "assets/logo@2x.png": null }, /'assets\/logo@2x\.png' was not found/],
    [{ "assets/fonts/body.woff2": null }, /css\/fonts\.css: '\.\.\/assets\/fonts\/body\.woff2' was not found/],
    [{ "scorm/imsmanifest.xml": null }, /imsmanifest\.xml was not found/],
    [{ "scorm/imsmanifest.xml": "<manifest><oops></manifest>" }, /not valid XML/],
    [{ "scorm/imsmanifest.xml": "<manifest><resources><resource href=\"game.html\"/></resources></manifest>" }, /href="index\.html"/],
    [{ "index.html": "<!DOCTYPE html><script type=\"module\" src=\"js/config.js\"></script>" }, /module script/],
    [{ "index.html": "<!DOCTYPE html><script src=\"../outside.js\"></script>" }, /outside the game folder/],
    [{ "index.html": "<!DOCTYPE html><script src=\"js/ui/app.js\"></script>" }, /doesn't load js\/config\.js/],
    [{ "index.html": null }, /index\.html was not found/],
  ];
  for (const [files, message] of cases) {
    const dir = fakeGame(files);
    try {
      const out = path.join(dir, "out");
      const r = build(py, dir, out);
      assert.strictEqual(r.status, 1, "expected a failure for " + message + "\n" + r.stdout + r.stderr);
      assert.match(r.stderr, /^build\.py: error: /);
      assert.match(r.stderr, message);
      assert.ok(!fs.existsSync(path.join(out, "food-truck-tycoon.html")), "nothing is written on failure");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("build: the real game folder builds (once every file index.html loads exists)", () => {
  const py = python();
  if (!py) { console.log("       (skipped: python3 not found)"); return; }
  if (!fs.existsSync(path.join(ROOT, "index.html"))) { console.log("       (skipped: index.html isn't written yet)"); return; }
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "ftt-real-build-"));
  try {
    const r = build(py, ROOT, out);
    const missing = /error: (.*) was not found \(looked for ([^)]+)\)/.exec(r.stderr);
    if (r.status !== 0 && missing) {
      // Other builders are still writing files that index.html already refers to.
      console.log("       (skipped: " + missing[2] + " isn't written yet)");
      return;
    }
    assert.strictEqual(r.status, 0, r.stderr);
    const html = fs.readFileSync(path.join(out, "food-truck-tycoon.html"), "utf8");
    const srcs = [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(srcs.every((s) => /^https:\/\/(cdn\.jsdelivr\.net|webr\.r-wasm\.org|cdnjs\.cloudflare\.com)\//.test(s)), "everything local is inlined: " + srcs.join(", "));
    assert.ok(html.includes("data-inlined=\"js/engine/runner.js\""));
    const entries = zipListing(py, path.join(out, "food-truck-tycoon-scorm.zip"));
    assert.deepStrictEqual(entries.map((x) => x[0]), ["imsmanifest.xml", "index.html"]);
    console.log("       (" + Math.round(html.length / 1024) + " KB single file)");
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// tools/dev_server.js and scorm/imsmanifest.xml
// ---------------------------------------------------------------------------

function get(port, rawPath, method) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: rawPath, method: method || "GET" }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({
        status: res.statusCode, type: res.headers["content-type"], cache: res.headers["cache-control"],
        cors: res.headers["access-control-allow-origin"], body: Buffer.concat(chunks),
      }));
    });
    req.on("error", reject);
    req.end();
  });
}

test("dev_server: serves the game folder and webR (/webr/) with the right types and CORS; 404, 403 and 400 otherwise", async () => {
  const { start, GAME, WEBR_DIR } = require("./dev_server.js");
  assert.strictEqual(GAME, ROOT);
  assert.strictEqual(WEBR_DIR, path.join(ROOT, "tools", ".cache", "webr"));
  const dir = fakeGame();
  const { server, port, url } = await start(0, dir);
  try {
    assert.strictEqual(url, "http://127.0.0.1:" + port + "/");
    let r = await get(port, "/");
    assert.deepStrictEqual([r.status, r.type, r.cache, r.cors], [200, "text/html; charset=utf-8", "no-store", "*"]);
    assert.match(r.body.toString(), /<title>Food Truck Tycoon<\/title>/);
    r = await get(port, "/js/engine/save.js?v=2");
    assert.deepStrictEqual([r.status, r.type], [200, "text/javascript; charset=utf-8"]);
    assert.strictEqual(r.body.toString(), source("js/engine/save.js"));
    assert.strictEqual((await get(port, "/css/style.css")).type, "text/css; charset=utf-8");
    assert.strictEqual((await get(port, "/assets/fonts/body.woff2")).type, "font/woff2");
    r = await get(port, "/assets/logo%402x.png");
    assert.deepStrictEqual([r.status, r.body.toString()], [200, "PNG-fake-2x"]);
    assert.strictEqual((await get(port, "/nope.js")).status, 404);
    assert.strictEqual((await get(port, "/%2e%2e/%2e%2e/etc/passwd")).status, 403);
    assert.strictEqual((await get(port, "/webr/%2e%2e/%2e%2e/index.html")).status, 403);
    assert.strictEqual((await get(port, "/%E0%A4%A")).status, 400);
    assert.strictEqual((await get(port, "/index.html", "POST")).status, 405);
    r = await get(port, "/index.html", "OPTIONS");
    assert.deepStrictEqual([r.status, r.cors], [204, "*"]);
    r = await get(port, "/index.html", "HEAD");
    assert.deepStrictEqual([r.status, r.body.length], [200, 0]);
    // webR, from tools/.cache/webr (fetched by tools/fetch_webr.sh).
    if (!fs.existsSync(path.join(WEBR_DIR, "webr.mjs"))) {
      console.log("       (webR part skipped: run bash tools/fetch_webr.sh)");
      r = await get(port, "/webr/webr.mjs");
      assert.match(r.body.toString(), /fetch_webr\.sh/);
      return;
    }
    r = await get(port, "/webr/webr.mjs");
    assert.deepStrictEqual([r.status, r.type, r.cache, r.cors], [200, "text/javascript; charset=utf-8", "public, max-age=3600", "*"]);
    r = await get(port, "/webr/R.bin.wasm", "HEAD");
    assert.deepStrictEqual([r.status, r.type], [200, "application/wasm"]);
    r = await get(port, "/webr/R.bin.data", "HEAD");
    assert.deepStrictEqual([r.status, r.type], [200, "application/octet-stream"]);
    assert.strictEqual((await get(port, "/webr/webr-worker.js", "HEAD")).type, "text/javascript; charset=utf-8");
    assert.strictEqual((await get(port, "/webr/no-such-file.js")).status, 404);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // The default root is the game folder.
  const real = await start();
  try {
    assert.strictEqual((await get(real.port, "/js/engine/progress.js")).status, 200);
    assert.strictEqual((await get(real.port, "/scorm/imsmanifest.xml")).type, "application/xml; charset=utf-8");
  } finally {
    real.server.close();
  }
});

test("manifest: a SCORM 1.2 manifest for Food Truck Tycoon", () => {
  const xml = source("scorm/imsmanifest.xml");
  assert.ok(xml.startsWith("<?xml version=\"1.0\" encoding=\"UTF-8\"?>"));
  assert.match(xml, /<schema>ADL SCORM<\/schema>\s*<schemaversion>1\.2<\/schemaversion>/);
  assert.match(xml, /xmlns="http:\/\/www\.imsproject\.org\/xsd\/imscp_rootv1p1p2"/);
  assert.match(xml, /xmlns:adlcp="http:\/\/www\.adlnet\.org\/xsd\/adlcp_rootv1p2"/);
  assert.strictEqual((xml.match(/<title>Food Truck Tycoon<\/title>/g) || []).length, 2);
  assert.match(xml, /<organizations default="food-truck-tycoon-org">/);
  assert.match(xml, /identifierref="food-truck-tycoon-sco"/);
  assert.match(xml, /<resource identifier="food-truck-tycoon-sco" type="webcontent" adlcp:scormtype="sco" href="index.html">\s*<file href="index.html"\/>/);
  assert.ok(!/\sxsi:schemaLocation\s*=/.test(xml), "no xsi:schemaLocation (the XSDs aren't bundled)");
  assert.ok(!/masteryscore/.test(xml.replace(/<!--[\s\S]*?-->/g, "")), "no mastery score");
  const py = python();
  if (py) {
    const r = spawnSync(py, ["-c", "import sys, xml.etree.ElementTree as ET; ET.parse(sys.argv[1]); print('ok')", path.join(ROOT, "scorm", "imsmanifest.xml")], { encoding: "utf8" });
    assert.strictEqual(r.stdout.trim(), "ok", r.stderr);
  }
});

// ---------------------------------------------------------------------------

(async () => {
  const filter = process.argv[2] || "";
  let passed = 0, failed = 0;
  for (const t of tests) {
    if (filter && !t.name.includes(filter)) continue;
    engines.length = 0;
    try {
      await t.fn();
      const broken = engines.flatMap((e) => e.logs.filter((l) => /internal error in FTT\.Save/.test(l)));
      assert.deepStrictEqual(broken, [], "FTT.Save caught an internal error");
      passed++;
      console.log("  ok   " + t.name);
    } catch (err) {
      failed++;
      console.log("  FAIL " + t.name + "\n       " + String(err && err.stack || err).split("\n").slice(0, 8).join("\n       "));
    }
  }
  console.log("\n" + passed + " passed, " + failed + " failed");
  process.exit(failed ? 1 : 0);
})();
