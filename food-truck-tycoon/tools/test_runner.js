#!/usr/bin/env node
/*
 * Food Truck Tycoon — tests of the R runner (js/engine/runner.js) with real R 4.3.3: webR 0.3.3
 * in Node, from tools/.cache/webr (fetch it first: bash tools/fetch_webr.sh).
 *
 *   node tools/test_runner.js            # all tests (about 20 seconds)
 *   node tools/test_runner.js checks     # only tests whose name contains "checks"
 *
 * In Node, webR has no OffscreenCanvas, so plots come from R's png() device (plotMode "png");
 * the browser's canvas path (several drawing steps painted onto one page) is covered by the
 * Playwright smoke test of the UI. Everything else is the same code in both.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const ROOT = path.resolve(__dirname, "..");
const WEBR_DIR = path.join(__dirname, ".cache", "webr");
if (!fs.existsSync(path.join(WEBR_DIR, "webr.cjs"))) {
  console.error("test_runner.js: webR isn't in tools/.cache/webr yet. Run: bash tools/fetch_webr.sh");
  process.exit(1);
}
require(path.join(ROOT, "js", "engine", "data-files.js"));
require(path.join(ROOT, "js", "engine", "runner.js"));
const FTT = globalThis.FTT;

const quietWarn = console.warn;
console.warn = () => {};              // webR's own notices while it starts in Node

function makeRunner(options) {
  const r = FTT.R.createRunner(Object.assign({ webrDir: WEBR_DIR, runTimeoutMs: 20000 }, options || {}));
  r.statuses = [];
  r.onStatus((status, detail) => r.statuses.push(status + (detail && detail.phase ? ":" + detail.phase : "")));
  return r;
}

const R = makeRunner();
const lines = (res) => res.transcript.map((l) => [l.kind, l.text]);
const io = (res) => res.transcript.filter((l) => l.kind === "out" || l.kind === "err").map((l) => l.text);
const isPng = (url) => /^data:image\/png;base64,/.test(url) && Buffer.from(url.split(",")[1], "base64").subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// ---------------------------------------------------------------------------

test("load: R 4.3.3 starts once; status goes loading → ready", async () => {
  assert.strictEqual(R.status(), "idle");
  const first = R.load();
  assert.strictEqual(R.load(), first, "load() is idempotent while loading");
  assert.strictEqual(await first, "ready");
  assert.deepStrictEqual(R.statuses, ["loading:import", "loading:start", "ready"]);
  assert.strictEqual(R.status(), "ready");
  const info = R.info();
  assert.deepStrictEqual([info.status, info.plotMode, info.error], ["ready", "png", null]);
  assert.strictEqual(info.source, WEBR_DIR + "/");
  const res = await R.run({ code: "R.version.string\nSys.getlocale(\"LC_CTYPE\")" });
  assert.deepStrictEqual(io(res), ["[1] \"R version 4.3.3 (2024-02-29)\"", "[1] \"en_US.UTF-8\""]);
  assert.deepStrictEqual(R.statuses.slice(3), ["busy", "ready"]);
  assert.strictEqual(typeof res.durationMs, "number");
});

test("console: inputs, outputs, warnings, messages and errors exactly as R prints them; errors don't stop the script", async () => {
  const res = await R.run({ code: "x <- c(1, 2, 3)\n\n# a comment\nmean(x)\ncat(\"a\")\nprint(1)\nmessage(\"hi\")\nc(1, 2) + c(1, 2, 3)\nmean[1]\ntotl\n\"3\" + 1\nx <- c(1, 2))\nx" });
  assert.deepStrictEqual(lines(res), [
    ["input", "> x <- c(1, 2, 3)"],
    ["input", "> # a comment"],
    ["input", "> mean(x)"], ["out", "[1] 2"],
    ["input", "> cat(\"a\")"], ["out", "a"],
    ["input", "> print(1)"], ["out", "[1] 1"],
    ["input", "> message(\"hi\")"], ["err", "hi"],
    ["input", "> c(1, 2) + c(1, 2, 3)"], ["out", "[1] 2 4 4"],
    ["err", "Warning message:"], ["err", "In c(1, 2) + c(1, 2, 3) :"], ["err", "  longer object length is not a multiple of shorter object length"],
    ["input", "> mean[1]"], ["err", "Error in mean[1] : object of type 'closure' is not subsettable"],
    ["input", "> totl"], ["err", "Error: object 'totl' not found"],
    ["input", "> \"3\" + 1"], ["err", "Error in \"3\" + 1 : non-numeric argument to binary operator"],
    ["input", "> x <- c(1, 2))"], ["err", "Error: unexpected ')' in \"x <- c(1, 2))\""],
    ["input", "> x"], ["out", "[1] 1 2 3"],
  ]);
  assert.deepStrictEqual([res.ok, res.problem, res.hadError, res.message, res.truncated, res.plots, res.style], [true, null, true, null, false, [], []]);
});

test("console: continuation lines, blank lines inside an expression, partial lines, tabs, Unicode, CRLF", async () => {
  let res = await R.run({ code: "\r\n\r\nf <- function(x) {\r\n  y <- x + 1\r\n\r\n  y * 2\r\n}\r\nf(3)\r\n\r\n\r\n" });
  assert.deepStrictEqual(lines(res), [
    ["input", "> f <- function(x) {"], ["cont", "+   y <- x + 1"], ["cont", "+ "], ["cont", "+   y * 2"], ["cont", "+ }"],
    ["input", "> f(3)"], ["out", "[1] 8"],
  ]);
  res = await R.run({ code: "cat(\"a\")\ncat(\"b\\n\")\ncat(\"x\\ny\")\nstr(data.frame(a = 1:3, b = c(\"x\", \"y\", \"z\")))\nz <- \"Zoë ☕ 李\"\nz\nnchar(z)" });
  assert.deepStrictEqual(io(res), ["a", "b", "x", "y", "'data.frame':\t3 obs. of  2 variables:", " $ a: int  1 2 3", " $ b: chr  \"x\" \"y\" \"z\"",
    "[1] \"Zoë ☕ 李\"", "[1] 7"]);
  res = await R.run({ code: "﻿x <- 1\u0000\nx" });
  assert.deepStrictEqual(lines(res), [["input", "> x <- 1"], ["input", "> x"], ["out", "[1] 1"]], "a BOM and NUL characters are dropped");
});

/** What reaches this process's stdout (webR's worker logs there) while fn runs. */
async function stdoutDuring(fn) {
  const write = process.stdout.write;
  let text = "";
  process.stdout.write = function (chunk, ...rest) { text += String(chunk); return write.call(this, chunk, ...rest); };
  try { await fn(); await new Promise((r) => setTimeout(r, 150)); } finally { process.stdout.write = write; }
  return text;
}

test("setup is hidden; data files are written fresh; problems with them are reported for the content author", async () => {
  let res, after;
  const leaked = await stdoutDuring(async () => {
    res = await R.run({ code: "ls()\nprices\nlist.files()\norders <- read.csv(\"truck_orders.csv\")\nnrow(orders)\ngetwd()",
      setup: "prices <- c(8.5, 9, 4)\nprint(\"setup output is never shown\")\ncat(\"nor this\")", files: ["truck_orders.csv"] });
    await R.check({ code: "z <- 1", checks: [{ r: "{ print(\"from a check\"); cat(\"partial check\"); TRUE }" }] });
    after = await R.run({ code: "1 + 1" });
  });
  assert.deepStrictEqual(io(res), ["[1] \"prices\"", "[1] 8.5 9.0 4.0", "[1] \"truck_orders.csv\"", "[1] 300", "[1] \"/home/web_user\""]);
  assert.strictEqual(res.setupError, null);
  assert.strictEqual(res.transcript[0].text, "> ls()", "nothing from the setup shows");
  assert.deepStrictEqual(lines(after), [["input", "> 1 + 1"], ["out", "[1] 2"]], "nothing from a check shows later");
  assert.ok(!/never shown|nor this|check/.test(leaked), "hidden output reached stdout: " + JSON.stringify(leaked));
  res = await R.run({ code: "1 + 1", setup: "stop(\"bad setup\")", files: ["truck_orders.csv", "nope.csv", "../etc"] });
  assert.deepStrictEqual(io(res), ["[1] 2"]);
  assert.match(res.setupError, /^Missing data file: nope\.csv, \.\.\/etc; Setup failed: .*bad setup/);
  assert.strictEqual(res.problem, null);
});

test("every run starts clean: objects, files, options, sinks, devices, search path, working directory", async () => {
  let res = await R.run({
    code: "x <- 1\nT <- FALSE\noptions(digits = 3, warn = 2, myopt = 1)\nwriteLines(\"a\", \"mine.txt\")\npng(\"p.png\")\nlibrary(tools)\n" +
      "detach(\"package:stats\")\nsetwd(\"/tmp\")\nsink(\"o.txt\")\nprint(\"hidden\")",
    files: ["truck_orders.csv"],
  });
  assert.deepStrictEqual(io(res), [], "the sink swallowed the output");
  res = await R.run({ code: "ls(all.names = TRUE)\nT\npi\ngetOption(\"warn\")\nis.null(getOption(\"myopt\"))\nlist.files()\ndev.cur()\nsink.number()\nsearch()\nmedian(1:3)\ngetwd()\nas.integer(\"x\")" });
  assert.deepStrictEqual(io(res), [
    "character(0)", "[1] TRUE", "[1] 3.141593", "[1] 0", "[1] TRUE", "character(0)", "null device ", "          1 ", "[1] 0",
    "[1] \".GlobalEnv\"        \"package:stats\"     \"package:graphics\" ",
    "[4] \"package:grDevices\" \"package:utils\"     \"package:datasets\" ",
    "[7] \"package:methods\"   \"Autoloads\"         \"package:base\"     ",
    "[1] 2", "[1] \"/home/web_user\"",
    "[1] NA", "Warning message:", "NAs introduced by coercion ",
  ]);
});

test("traps: q(), quit(), readline(), menu() and help can't break the console", async () => {
  let res = await R.run({ code: "x <- 1\nq()\nx\nquit(save = \"no\")\nx\nquit(\"no\", runLast = FALSE)\nf <- function() { q(\"no\"); cat(\"after\\n\") }\nf()\n.Last <- function() cat(\"bye\\n\")\nq(\"yes\")\nq(\"maybe\")\nx" });
  assert.deepStrictEqual(lines(res), [
    ["input", "> x <- 1"],
    ["input", "> q()"], ["out", "Save workspace image? [y/n/c]: "], ["err", "Error: Can't block for input when using the PostMessage communication channel."],
    ["input", "> x"], ["out", "[1] 1"],
    ["input", "> quit(save = \"no\")"],
    ["input", "> x"], ["out", "[1] 1"],
    ["input", "> quit(\"no\", runLast = FALSE)"],
    ["input", "> f <- function() { q(\"no\"); cat(\"after\\n\") }"],
    ["input", "> f()"],
    ["input", "> .Last <- function() cat(\"bye\\n\")"],
    ["input", "> q(\"yes\")"], ["out", "bye"],
    ["input", "> q(\"maybe\")"], ["err", "Error in q(\"maybe\") : unrecognized value of 'save'"],
    ["input", "> x"], ["out", "[1] 1"],
  ]);
  res = await R.run({ code: "readline(\"name? \")\nmenu(c(\"a\", \"b\"))\n?mean\nhelp(mean)\n2 + 2" });
  assert.deepStrictEqual(lines(res), [
    ["input", "> readline(\"name? \")"], ["out", "name? "], ["out", "[1] \"\""],
    ["err", "Error: Can't block for input when using the PostMessage communication channel."],
    ["input", "> menu(c(\"a\", \"b\"))"], ["out", ""], ["out", "1: a"], ["out", "2: b"], ["out", ""], ["out", "Selection: "],
    ["out", "Enter an item from the menu, or 0 to exit"], ["out", "Selection: "],
    ["err", "Error: Can't block for input when using the PostMessage communication channel."],
    ["input", "> ?mean"], ["input", "> help(mean)"],
    ["input", "> 2 + 2"], ["out", "[1] 4"],
  ]);
  assert.strictEqual(R.status(), "ready");
  assert.ok(!R.statuses.includes("loading:restart"), "R never had to restart: " + R.statuses.join(" "));
});

test("plots: each page becomes a PNG data URL; png() files work too", async () => {
  let res = await R.run({ code: "hist(c(1, 2, 2, 3, 3, 3), main = \"H\")\nabline(v = 2)\nboxplot(c(1, 5, 9))\npng(\"chart.png\")\nbarplot(c(a = 3, b = 5))\ndev.off()\nfile.exists(\"chart.png\")" });
  assert.deepStrictEqual([res.plotCount, res.plots.length], [2, 2], "the hist + abline page and the boxplot page (not the student's own png file)");
  assert.ok(res.plots.every(isPng));
  assert.notStrictEqual(res.plots[0], res.plots[1]);
  assert.deepStrictEqual(io(res), ["png ", "  2 ", "[1] TRUE"], "dev.off() names the device that becomes current (\"canvas\" in the browser)");
  res = await R.run({ code: "for (i in 1:14) plot(i)" });
  assert.deepStrictEqual([res.plotCount, res.plots.length, res.truncated], [14, 12, true], "at most 12 plots are kept");
  res = await R.run({ code: "1 + 1" });
  assert.deepStrictEqual([res.plotCount, res.plots], [0, []], "plots don't leak into the next run");
});

test("checks: every kind (r, exists, output, outputMatches, uses, noError, plot), default and custom messages", async () => {
  const res = await R.check({
    code: "prices <- c(4, 5, 6)\nmean(prices)\nprint(\"done\")\nhist(prices)\ns <- sapply(list(1:3), median)",
    checks: [
      { r: "identical(prices, c(4, 5, 6))" },
      { r: "prices[1] == 99", fail: "The first price should be 99." },
      { exists: "prices" }, { exists: ["prices", "nope"] },
      { output: "[1] 5   " }, { outputMatches: "^\\[1\\] \"done\"$" },
      { uses: ["mean", "print()"] }, { uses: "median" }, { uses: ["sum"] },
      { noError: true }, { plot: true },
      { r: "stop('boom')" }, { r: "c(TRUE, TRUE)" }, { output: "[1] 6" }, { outputMatches: "^zzz" },
    ],
  });
  assert.deepStrictEqual(res.checks.map((c) => c.ok), [true, false, true, false, true, true, true, true, false, true, true, false, false, false, false]);
  assert.deepStrictEqual(res.checks.map((c) => c.message), [
    "The result isn't right yet.", "The first price should be 99.", "Store the result in prices.", "Store the result in prices and nope.",
    "The console should show [1] 5   .", "The console doesn't show the right result yet.", "Use mean() and print() for this one.",
    "Use median() for this one.", "Use sum() for this one.", "The script stopped with an error — read the red line.", "Draw the chart.",
    "The result isn't right yet.", "The result isn't right yet.", "The console should show [1] 6.", "The console doesn't show the right result yet.",
  ]);
  assert.deepStrictEqual([res.passed, res.failure, res.problem, res.plotCount], [false, "The first price should be 99.", null, 1]);
  let ok = await R.check({ code: "total <- sum(c(2, 3))\ntotal", setup: "x <- 1", checks: [{ r: "total == 5" }, { output: "[1] 5" }, { uses: "sum" }, { noError: true }] });
  assert.deepStrictEqual([ok.passed, ok.failure, ok.checks.every((c) => c.ok)], [true, null, true]);
  ok = await R.check({ code: "total <- sum(c(2, 3))\nmean(totl)", checks: [{ exists: "total" }, { noError: true, fail: "Fix the red line." }, { plot: true }] });
  assert.deepStrictEqual([ok.hadError, ok.passed, ok.failure, ok.checks.map((c) => c.ok)], [true, false, "Fix the red line.", [true, false, false]]);
  // Checks see the student's objects, not the hidden setup's leftovers from an earlier run.
  ok = await R.check({ code: "y <- 2", checks: [{ exists: "prices" }, { r: "!exists(\"total\")" }] });
  assert.deepStrictEqual(ok.checks.map((c) => c.ok), [false, true]);
});

test("style: = and -> assignments and T/F as values are noticed (not names, strings or arguments)", async () => {
  const res = await R.run({ code: "x = 5\n5 -> y\nz <- T\nd <- data.frame(T = 1)\nd$T\nisTRUE(F)\ng <- function(a = 1) a\n\"T\"\nl <- list(T = 1, F = 2)\nl$F\nw <<- 2\n3 ->> v\nif (F) 1" });
  assert.deepStrictEqual(res.style, [
    { rule: "eq-assign", line: 1, text: "x = 5" },
    { rule: "arrow-assign", line: 2, text: "5 -> y" },
    { rule: "T-F", line: 3, text: "z <- T" },
    { rule: "T-F", line: 6, text: "isTRUE(F)" },
    { rule: "arrow-assign", line: 12, text: "3 ->> v" },
    { rule: "T-F", line: 13, text: "if (F) 1" },
  ]);
  const broken = await R.run({ code: "x = c(1, 2))\ny = 2" });
  assert.deepStrictEqual(broken.style.map((s) => [s.rule, s.line]), [["eq-assign", 2]], "a line that doesn't parse doesn't hide the rest");
});

test("blank and unfinished code: a message for the player, no restart", async () => {
  let res = await R.run({ code: "   \n\n" });
  assert.deepStrictEqual([res.ok, res.problem, res.message, res.transcript], [false, "blank", "There's no code to run yet.", []]);
  res = await R.check({ code: "x <- ___", checks: [{ noError: true }] });
  assert.deepStrictEqual([res.ok, res.problem, res.message, res.passed, res.failure, res.checks], [false, "blank", "Fill in every ___ blank first.", false, "Fill in every ___ blank first.", []]);
  const before = R.statuses.length;
  for (const code of ["mean(c(1, 2)", "x <- \"abc", "f <- function() {", "y <- 'it''s", "`abc", "if (TRUE) {\n  1"]) {
    res = await R.run({ code });
    assert.deepStrictEqual([res.ok, res.problem, res.message], [true, "incomplete", "The code isn't finished: a bracket or quote is still open"], code);
    const after = await R.run({ code: "1 + 1" });
    assert.deepStrictEqual(io(after), ["[1] 2"], "the console is back at > after " + JSON.stringify(code));
  }
  res = await R.check({ code: "x <- c(1,", checks: [{ noError: true }] });
  assert.deepStrictEqual([res.problem, res.checks, res.passed, res.failure], ["incomplete", [], false, "The code isn't finished: a bracket or quote is still open"]);
  assert.ok(!R.statuses.slice(before).some((s) => s.startsWith("loading")), "no restarts: " + R.statuses.slice(before).join(" "));
});

test("limits: a line too long for the console, very long output, very many lines", async () => {
  let res = await R.run({ code: "x <- \"" + "a".repeat(4100) + "\"\nnchar(\"ok\")" });
  assert.deepStrictEqual(io(res), ["Error: this line is too long for the console (over 4000 characters)", "[1] 2"]);
  assert.strictEqual(res.hadError, true);
  res = await R.run({ code: "cat(strrep(\"a\", 20000))\n1" });
  assert.strictEqual(res.transcript[1].text.length, 10001);
  assert.deepStrictEqual([res.truncated, io(res)[1]], [true, "[1] 1"]);
  res = await R.run({ code: Array.from({ length: 1100 }, () => "1").join("\n") });
  assert.deepStrictEqual([res.transcript.length, res.truncated], [2000, true]);
});

test("runs queue up in order; reset() restarts R; close() then run() starts it again", async () => {
  const results = await Promise.all([1, 2, 3].map((n) => R.run({ code: "x <- " + n + "\nx * 10" })));
  assert.deepStrictEqual(results.map(io), [["[1] 10"], ["[1] 20"], ["[1] 30"]]);
  let mark = R.statuses.length;
  assert.strictEqual(await R.reset(), "ready");
  assert.deepStrictEqual(R.statuses.slice(mark), ["loading:restart", "loading:start", "ready"]);
  assert.deepStrictEqual(io(await R.run({ code: "exists(\"x\")" })), ["[1] FALSE"]);
  R.close();
  assert.strictEqual(R.status(), "idle");
  mark = R.statuses.length;
  assert.deepStrictEqual(io(await R.run({ code: "1 + 2" })), ["[1] 3"], "run() loads R when it isn't running");
  assert.deepStrictEqual(R.statuses.slice(mark), ["loading:import", "loading:start", "ready", "busy", "ready"]);
});

test("timeout: code that never stops is stopped, R restarts, and the next run works", async () => {
  const T = makeRunner({ runTimeoutMs: 2500 });
  try {
    assert.strictEqual(await T.load(), "ready");
    let res = await T.run({ code: "x <- 1\nwhile (TRUE) {}\nx" });
    assert.deepStrictEqual([res.ok, res.problem], [false, "timeout"]);
    assert.strictEqual(res.message, "R didn't finish within 3 seconds, so it was restarted. Look for code that never stops.");
    assert.deepStrictEqual(lines(res), [["input", "> x <- 1"], ["input", "> while (TRUE) {}"]]);
    assert.ok(res.durationMs >= 2500 && res.durationMs < 8000, res.durationMs + " ms");
    assert.deepStrictEqual(io(await T.run({ code: "exists(\"x\")\n1 + 1" })), ["[1] FALSE", "[1] 2"]);
    assert.ok(T.statuses.includes("loading:restart"), T.statuses.join(" "));
    // A check that never finishes, and a setup that never finishes, are timeouts too.
    res = await T.check({ code: "y <- 1", checks: [{ r: "{ while (TRUE) {}; TRUE }" }, { noError: true }] });
    assert.deepStrictEqual([res.problem, res.passed, res.checks, res.failure], ["timeout", false, [], res.message]);
    res = await T.run({ code: "1", setup: "repeat {}" });
    assert.strictEqual(res.problem, "timeout");
    assert.deepStrictEqual(io(await T.run({ code: "2 + 2" })), ["[1] 4"]);
    assert.strictEqual(T.status(), "ready");
  } finally {
    T.close();
  }
});

test("unavailable: when webR can't be loaded, runs say so and nothing throws", async () => {
  const U = makeRunner({ webrDir: path.join(__dirname, ".cache", "no-webr-here") });
  assert.strictEqual(await U.load(), "failed");
  assert.strictEqual(U.status(), "failed");
  assert.ok(U.info().error, "the reason is kept for the console");
  const res = await U.run({ code: "1 + 1" });
  assert.deepStrictEqual([res.ok, res.problem, res.message, res.transcript], [false, "unavailable", "R isn't available right now. Check the internet connection, then try again.", []]);
  const chk = await U.check({ code: "1 + 1", checks: [{ noError: true }] });
  assert.deepStrictEqual([chk.passed, chk.failure, chk.checks], [false, res.message, []]);
  U.close();
});

test("helpers: code normalisation, blanks, UTF-8 lengths, R strings", () => {
  const I = FTT.R._internals;
  assert.strictEqual(I.normaliseCode("﻿a <- 1\r\nb\rc\u0000\n\n  \n"), "a <- 1\nb\nc");
  assert.strictEqual(I.normaliseCode(null), "");
  assert.deepStrictEqual(["", "  \n", "x <- ___", "x <- 1"].map(I.isBlank), [true, true, true, false]);
  assert.deepStrictEqual(["abc", "é", "☕", "😀"].map(I.utf8Length), [3, 2, 3, 4]);
  assert.strictEqual(FTT.R.MESSAGES.incomplete, "The code isn't finished: a bracket or quote is still open");
  assert.deepStrictEqual(Object.keys(FTT.R).sort(), ["MESSAGES", "_internals", "check", "close", "createRunner", "info", "load", "onStatus", "reset", "run", "status"]);
});

test("on-demand files: LAZY_FILES matches webR's list and sizes; FILE_DEVICE spots png()", () => {
  const I = FTT.R._internals;
  const yes = ["png(\"a.png\")", "png (\"a.png\")", "jpeg(\"a.jpg\")", "x <- 1; svg(\"a.svg\")", "cairo_pdf(\"a.pdf\")"];
  const no = ["pngs <- 1", "png_file <- \"a.png\"", "plot(1:3)", "pdf(\"a.pdf\")", "dev.off()"];
  assert.deepStrictEqual(yes.map((c) => I.FILE_DEVICE.test(c)), yes.map(() => true));
  assert.deepStrictEqual(no.map((c) => I.FILE_DEVICE.test(c)), no.map(() => false));
  // The table must list exactly the files webR's R.bin.js loads on demand, at their real sizes
  // (a new webR version needs a new table; the repair still works, but checks every file).
  const binJs = path.join(WEBR_DIR, "R.bin.js");
  if (!fs.existsSync(binJs)) { console.log("       (no tools/.cache/webr: sizes not compared)"); return; }
  const listed = {};
  const re = /^loadFile\('([^']*)','([^']*)','(vfs[^']*)'\)/gm;
  for (let m; (m = re.exec(fs.readFileSync(binJs, "utf8")));) {
    listed[m[1] + "/" + m[2]] = fs.statSync(path.join(WEBR_DIR, m[3])).size;
  }
  assert.ok(Object.keys(listed).length > 0, "R.bin.js lists on-demand files");
  assert.deepStrictEqual(I.LAZY_FILES, listed);
});

// ---------------------------------------------------------------------------

(async () => {
  const filter = process.argv[2] || "";
  let passed = 0, failed = 0;
  const started = Date.now();
  for (const t of tests) {
    if (filter && !t.name.includes(filter) && !t.name.startsWith("load")) continue;
    try {
      await t.fn();
      passed++;
      console.log("  ok   " + t.name);
    } catch (err) {
      failed++;
      console.log("  FAIL " + t.name + "\n       " + String(err && err.stack || err).split("\n").slice(0, 10).join("\n       "));
    }
  }
  R.close();
  console.warn = quietWarn;
  console.log("\n" + passed + " passed, " + failed + " failed (" + Math.round((Date.now() - started) / 1000) + " s)");
  process.exit(failed ? 1 : 0);
})();
