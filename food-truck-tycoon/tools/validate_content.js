#!/usr/bin/env node
/*
 * Food Truck Tycoon — content validator (and output renderer).
 *
 *   node tools/validate_content.js            # check everything; exit 1 on any error
 *   node tools/validate_content.js 2.3        # only report problems for shift 2.3 (or a file name)
 *   node tools/validate_content.js --write    # also (re)write js/content/outputs.js
 *   node tools/validate_content.js 3.1 3.2 --write   # only these shifts (ids or file names)
 *   node tools/validate_content.js --write --prune   # rewrite outputs.js from scratch
 *   node tools/validate_content.js --no-r     # schema and text rules only (no webR)
 *   node tools/validate_content.js --show 2.3 # print every snippet's R transcript for a shift
 *
 * Checks (docs/DESIGN.md §6, docs/COURSE-MAP.md):
 *   - the registry's schema checks (js/content/registry.js);
 *   - text: British spelling, no calendar dates or weekdays, no sentence starting "May",
 *     no pair or group work;
 *   - R: the week's vocabulary only (R's own parser), no loops / randomness / setwd / tidyverse,
 *     `<-` not `=`, TRUE/FALSE not T/F, snake_case names, a comment above every function,
 *     no return() on a function's last line — except on the broken line of What breaks code;
 *   - R, run in webR 0.3.3 (R 4.3.3) through the real console: every snippet's transcript
 *     (stored in js/content/outputs.js, which must be up to date), "predict" answers equal
 *     the real output, till solutions pass every check and runnable starters fail one, bug
 *     scripts break the way they say and their fixes change the output.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(ROOT, "js", "content");
const OUTPUTS_FILE = path.join(CONTENT_DIR, "outputs.js");

// ------------------------------------------------------------------------------------------
// The course's vocabulary (COURSE-MAP §4)
// ------------------------------------------------------------------------------------------

const VOCAB = {
  1: ["c", "class", "length", "str", "seq", "rep", "sum", "mean", "median", "min", "max", "range",
      "round", "sd", "var", "quantile", "summary", "which", "which.max", "is.na", "function", "return",
      "invisible", "sapply", "cat", "sprintf", "print", "paste", "read.csv", "head", "nrow", "ncol",
      "getwd", "install.packages", "library", "sessionInfo", "help"],
  2: ["ifelse", "any", "all", "factor", "levels", "nlevels", "table", "trimws", "tolower",
      "toupper", "nchar", "substr", "sub", "gsub", "paste0", "list", "names", "lapply", "seq_along",
      "seq_len", "complete.cases", "as.integer", "as.numeric", "as.character"],
  3: ["dim", "tail", "subset", "order", "merge", "rbind", "cbind", "do.call", "write.csv",
      "aggregate", "tapply", "xtabs", "prop.table", "apply", "stack", "unstack", "as.data.frame",
      "as.table"],
  4: ["IQR", "cor", "lm", "coef", "hist", "boxplot", "plot", "barplot", "abline", "lines", "legend",
      "par", "png", "dev.off", "t.test"]
};
const ALWAYS = ["abs"];
const OPERATOR_WEEK = { "'$'": 2, "LBB": 2, "PIPE": 3, "NS_GET": 1, "'?'": 1 };   // token → week introduced
const FORBIDDEN_TOKENS = { AND2: "use & (the course teaches &, | and !), not &&", OR2: "use | (the course teaches &, | and !), not ||", FOR: "loops aren't taught (use whole-vector arithmetic or sapply())",
  WHILE: "loops aren't taught", REPEAT: "loops aren't taught",
  EQ_ASSIGN: "use <- for assignment (= only names an argument)",
  RIGHT_ASSIGN: "use <- for assignment, never ->" };
function weekOfFunction(name) {
  for (const w of [1, 2, 3, 4]) if (VOCAB[w].includes(name)) return w;
  return ALWAYS.includes(name) ? 0 : null;
}

// ------------------------------------------------------------------------------------------
// Text rules (COURSE-MAP §3)
// ------------------------------------------------------------------------------------------

const US_WORDS = {
  color: "colour", colors: "colours", colored: "coloured", colorful: "colourful", center: "centre",
  centers: "centres", centered: "centred", behavior: "behaviour", behaviors: "behaviours",
  favorite: "favourite", favorites: "favourites", flavor: "flavour", flavors: "flavours",
  honor: "honour", labor: "labour", neighbor: "neighbour", neighbors: "neighbours", gray: "grey",
  catalog: "catalogue", labeled: "labelled", labeling: "labelling", canceled: "cancelled",
  traveling: "travelling", traveled: "travelled", modeling: "modelling", modeled: "modelled",
  totaled: "totalled", totaling: "totalling", fueled: "fuelled", jewelry: "jewellery",
  defense: "defence", offense: "offence", aging: "ageing", artifact: "artefact",
  meter: "metre (for length)", liter: "litre", fulfill: "fulfil", enroll: "enrol",
  check: null, program: null, license: null
};
const IZE_EXCEPTIONS = new Set(["size", "sizes", "sized", "prize", "prizes", "seize", "seized", "capsize",
  "resize", "resized", "citizen", "citizens", "bite-size", "oversized", "downsize", "maize", "baize"]);
const WEEKDAYS = /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mondays|Fridays|weekend|weekends)\b/i;
const MONTHS = /\b(January|February|April|June|July|September|October|November|December)\b/;
const MONTH_WITH_DAY = /\b(\d{1,2}(st|nd|rd|th)?\s+(March|May|August)|(March|May|August)\s+\d{1,2}(st|nd|rd|th)?)\b/;
const DATE_NUM = /\b(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/;
const MAY_START = /(^|[.!?]\s+|\n)["“'(]?May\b/;
const GROUP_WORK = /\b(partner|partners|pair up|(work|working|talk|discuss|do this|try this) in pairs|group work|work in groups|your group|with a classmate|team up)\b/i;

function stripCode(text) { return String(text).replace(/`[^`]*`/g, " "); }

function textProblems(text) {
  const out = [];
  const t = stripCode(text);
  const words = t.match(/[A-Za-z][A-Za-z'-]*/g) || [];
  for (const w of words) {
    const lw = w.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(US_WORDS, lw) && US_WORDS[lw]) out.push("American spelling \"" + w + "\" (use \"" + US_WORDS[lw] + "\")");
    else if (/(iz(e|es|ed|ing|ation|ations|er|ers))$|yz(e|es|ed|ing)$/.test(lw) && !IZE_EXCEPTIONS.has(lw)) out.push("American spelling \"" + w + "\" (British uses -ise / -yse)");
  }
  if (WEEKDAYS.test(t)) out.push("names a weekday (no weekdays or weekends)");
  if (MONTHS.test(t) || MONTH_WITH_DAY.test(t) || DATE_NUM.test(t)) out.push("contains a calendar date or month");
  if (MAY_START.test(t)) out.push("a sentence starts with \"May\"");
  if (GROUP_WORK.test(t)) out.push("mentions pair or group work (every task is individual)");
  return out;
}

function eachText(value, visit, where) {
  if (value == null) return;
  if (typeof value === "string") { visit(value, where); return; }
  if (Array.isArray(value)) { value.forEach((v, i) => eachText(v, visit, where + "[" + i + "]")); return; }
  if (typeof value === "object") Object.keys(value).forEach((k) => eachText(value[k], visit, where + "." + k));
}

// ------------------------------------------------------------------------------------------
// Loading the content (the way the browser does)
// ------------------------------------------------------------------------------------------

function contentScriptsFromIndex() {
  const index = path.join(ROOT, "index.html");
  if (!fs.existsSync(index)) return null;
  const html = fs.readFileSync(index, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const out = [];
  const re = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) {
    const src = m[1].split("?")[0];
    if (/^js\/content\/[^/]+\.js$/.test(src)) out.push(src.slice("js/content/".length));
  }
  return out;
}

function loadContent() {
  const fromIndex = contentScriptsFromIndex();
  const all = fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith(".js")).sort();
  const first = ["registry.js", "story.js", "outputs.js"].filter((f) => all.includes(f));
  const files = fromIndex && fromIndex.length ? fromIndex : first.concat(all.filter((f) => !first.includes(f)));
  const sandbox = { console };
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const loadErrors = [];
  for (const f of files) {
    const full = path.join(CONTENT_DIR, f);
    if (!fs.existsSync(full)) { if (f !== "outputs.js") loadErrors.push({ where: f, message: "is referenced by index.html but doesn't exist (yet)" }); continue; }
    sandbox.__FTT_FILE__ = f;
    try { vm.runInContext(fs.readFileSync(full, "utf8"), sandbox, { filename: f }); }
    catch (err) { loadErrors.push({ where: f, message: "failed to run: " + String(err && err.stack || err).split("\n").slice(0, 3).join(" | ") }); }
  }
  const FTT = sandbox.FTT;
  if (!FTT || !FTT.content) throw new Error("js/content/registry.js did not define FTT.content");
  FTT.content.finalize();
  return { FTT, content: FTT.content, files, loadErrors, indexOrder: fromIndex };
}

// ------------------------------------------------------------------------------------------
// Snippets: every piece of R a shift shows or runs
// ------------------------------------------------------------------------------------------

function replaceLine(code, n, text) {
  const lines = code.split("\n");
  lines[n - 1] = text;
  return lines.join("\n");
}

function snippetsOf(shift) {
  const out = [];
  const add = (where, code, extra) => out.push(Object.assign({ where, code, setup: undefined, files: undefined, shown: true, exempt: [] }, extra || {}));
  (shift.idea && shift.idea.examples || []).forEach((ex, i) => add("idea.examples[" + i + "]", ex.code, { setup: ex.setup, files: ex.files, role: "example" }));
  (shift.items || []).forEach((it) => {
    const base = { setup: it.setup, files: it.files, item: it };
    const w = "items." + it.id;
    if (it.type === "choice" || it.type === "truefalse") {
      if (it.code) {
        const broken = it.breaks ? [it.breaks.line] : [];
        add(w + ".code", it.code, Object.assign({}, base, { role: it.type === "choice" ? it.kind : "truefalse", exempt: broken }));
        if (it.breaks) add(w + ".fixed", replaceLine(it.code, it.breaks.line, it.breaks.fix), Object.assign({}, base, { role: "fixed" }));
      }
    } else if (it.type === "till") {
      add(w + ".solution", it.solution, Object.assign({}, base, { role: "solution" }));
      add(w + ".starter", it.starter, Object.assign({}, base, { role: "starter", run: !/___/.test(it.starter) }));
    } else if (it.type === "bug") {
      add(w + ".code", it.code, Object.assign({}, base, { role: "bug", exempt: [it.broken] }));
      const right = (it.fixes || []).find((f) => f.correct);
      if (right) add(w + ".fixed", replaceLine(it.code, it.broken, right.text), Object.assign({}, base, { role: "bug-fixed" }));
    }
  });
  return out;
}

// ------------------------------------------------------------------------------------------
// Static R rules (on parse-data tokens)
// ------------------------------------------------------------------------------------------

const NAME_RE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

/** Names the code assigns a function to (`name <- function(...)`), so calling them is fine. */
function definedFunctions(tokenLists) {
  const out = new Set();
  for (const toks of tokenLists) {
    const real = (toks || []).filter((t) => t.token !== "COMMENT");
    for (let i = 0; i + 2 < real.length; i++) {
      if (real[i].token === "SYMBOL" && real[i + 1].token === "LEFT_ASSIGN" && real[i + 2].token === "FUNCTION") out.add(real[i].text);
    }
  }
  return out;
}

function codeRules(snippet, tokens, week, report) {
  const exempt = new Set(snippet.exempt || []);
  const ownFunctions = snippet.ownFunctions || new Set();
  const lines = snippet.code.split("\n");
  if (tokens === null) {
    if (!exempt.size) report(snippet.where, "doesn't parse as R (only What breaks code may)");
    return;
  }
  tokens.forEach((t, i) => {
    if (exempt.has(t.line)) return;
    const at = snippet.where + " line " + t.line;
    if (FORBIDDEN_TOKENS[t.token]) report(at, FORBIDDEN_TOKENS[t.token]);
    if (t.token === "SYMBOL_FUNCTION_CALL") {
      if (ownFunctions.has(t.text)) return;           // the player's (or the setup's) own function
      const w = weekOfFunction(t.text);
      if (w === null) report(at, t.text + "() is not in the course's vocabulary (COURSE-MAP §4–5)");
      else if (w > week) report(at, t.text + "() is a week " + w + " function; this is week " + week);
      if (["assign", "setwd", "sample", "rnorm", "runif", "set.seed", "cut", "list.files", "droplevels"].includes(t.text)) report(at, t.text + "() is left out of the course");
    } else if (t.token === "SYMBOL") {
      if (t.text === "T" || t.text === "F") report(at, "write TRUE / FALSE in full, not " + t.text);
      const w = weekOfFunction(t.text);
      if (w && w > week) report(at, t.text + " (a week " + w + " function) used before its week");
      const next = tokens[i + 1];
      if (next && (next.token === "LEFT_ASSIGN" || next.token === "EQ_ASSIGN")) {
        if (!NAME_RE.test(t.text)) report(at, "name \"" + t.text + "\" should be snake_case words");
        else if (t.text.length === 1 && !["i", "j", "n"].includes(t.text)) report(at, "single-letter name \"" + t.text + "\" (only i, j, n)");
      }
    } else if (t.token === "SYMBOL_FORMALS") {
      if (!NAME_RE.test(t.text) || (t.text.length === 1 && !["i", "j", "n"].includes(t.text))) report(at, "parameter \"" + t.text + "\" should be snake_case words");
    } else if (OPERATOR_WEEK[t.token] && OPERATOR_WEEK[t.token] > week) {
      report(at, "\"" + t.text + "\" is introduced in week " + OPERATOR_WEEK[t.token] + "; this is week " + week);
    } else if (t.token === "SPECIAL" && t.text !== "%in%" && t.text !== "%%" && t.text !== "%/%") {
      report(at, "operator " + t.text + " isn't part of the course");
    }
  });
  // A comment line above every named function; no return() on a function's last line.
  lines.forEach((line, i) => {
    if (exempt.has(i + 1)) return;
    if (/[^\x00-\x7F]/.test(line)) report(snippet.where + " line " + (i + 1), "keep R code ASCII (no curly quotes, dashes or currency signs)");
    if (/<-\s*function\s*\(/.test(line)) {
      let j = i - 1;
      while (j >= 0 && !lines[j].trim()) j--;
      if (j < 0 || !/^\s*#/.test(lines[j])) report(snippet.where + " line " + (i + 1), "needs a # comment line above the function");
    }
    if (/^}\s*$/.test(line)) {
      let j = i - 1;
      while (j >= 0 && !lines[j].trim()) j--;
      if (j >= 0 && /^\s*return\s*\(/.test(lines[j])) report(snippet.where + " line " + (j + 1), "return() on a function's last line (the last expression is the answer)");
    }
  });
}

// ------------------------------------------------------------------------------------------
// Running R
// ------------------------------------------------------------------------------------------

function outputText(transcript) {
  return transcript.filter((l) => l.kind === "out" || l.kind === "err").map((l) => l.text.replace(/\s+$/, "")).join("\n");
}

async function evaluateChecks(r, checks, res, code, tokensOf) {
  const results = [];
  for (const ch of checks || []) {
    const kind = Object.keys(ch).find((k) => k !== "fail");
    const v = ch[kind];
    let ok = false;
    if (kind === "r") ok = await r.evalBool(v);
    else if (kind === "exists") ok = await r.evalBool("exists(\"" + v + "\", envir = globalenv(), inherits = FALSE)");
    else if (kind === "output") ok = res.transcript.some((l) => (l.kind === "out" || l.kind === "err") && l.text.replace(/\s+$/, "") === v.replace(/\s+$/, ""));
    else if (kind === "outputMatches") { const re = new RegExp(v); ok = res.transcript.some((l) => (l.kind === "out" || l.kind === "err") && re.test(l.text)); }
    else if (kind === "uses") { const toks = (await tokensOf(code)) || []; ok = v.every((name) => toks.some((t) => (t.token === "SYMBOL_FUNCTION_CALL" || t.token === "SYMBOL") && t.text === name)); }
    else if (kind === "noError") ok = !res.hadError && !res.problem;
    else if (kind === "plot") ok = res.plots > 0;
    results.push({ kind, ok, fail: ch.fail });
  }
  return results;
}


// ------------------------------------------------------------------------------------------
// Writing js/content/outputs.js. Several writers may run at once, so the file is read again
// under a lock just before writing, and this run's transcripts are merged into it. Only
// --write --prune with no filter replaces it outright (dropping transcripts nothing uses).
// ------------------------------------------------------------------------------------------

function sleepMs(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }

function readStoredOutputs() {
  if (!fs.existsSync(OUTPUTS_FILE)) return {};
  const sandbox = {};
  sandbox.window = sandbox; sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(OUTPUTS_FILE, "utf8"), sandbox, { filename: "outputs.js" });
  return (sandbox.FTT && sandbox.FTT.OUTPUTS) || {};
}

function writeOutputs(outputs, replaceAll) {
  const lock = OUTPUTS_FILE + ".lock";
  const started = Date.now();
  for (;;) {
    try { fs.mkdirSync(lock); break; } catch (e) {
      if (e.code !== "EEXIST") throw e;
      let age = 0;
      try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch (e2) { continue; }
      if (age > 60000) { try { fs.rmdirSync(lock); } catch (e3) { /* someone else did */ } continue; }
      if (Date.now() - started > 120000) throw new Error("outputs.js is locked (" + lock + ")");
      sleepMs(100);
    }
  }
  try {
    const merged = replaceAll ? outputs : Object.assign({}, readStoredOutputs(), outputs);
    const keys = Object.keys(merged).sort();
    const lines = [
      "/*",
      " * Food Truck Tycoon — R 4.3.3 transcripts of every snippet in the content (FTT.OUTPUTS).",
      " * GENERATED by `node tools/validate_content.js --write` (webR 0.3.3 in Node); do not edit.",
      " */",
      "(function (global) {",
      "  \"use strict\";",
      "  var FTT = (global.FTT = global.FTT || {});",
      "  FTT.OUTPUTS = {",
      keys.map((k) => "    " + JSON.stringify(k) + ": " + JSON.stringify(merged[k])).join(",\n"),
      "  };",
      "})(typeof window !== \"undefined\" ? window : globalThis);",
      ""
    ];
    const tmp = OUTPUTS_FILE + ".tmp." + process.pid;
    fs.writeFileSync(tmp, lines.join("\n"));
    fs.renameSync(tmp, OUTPUTS_FILE);
  } finally {
    try { fs.rmdirSync(lock); } catch (e) { /* already gone */ }
  }
}

// ------------------------------------------------------------------------------------------
// Main
// ------------------------------------------------------------------------------------------

async function main(argv) {
  const args = argv.slice(2);
  const write = args.includes("--write");
  const useR = !args.includes("--no-r");
  const showAt = args.indexOf("--show");
  const show = showAt >= 0 ? args[showAt + 1] : null;
  const prune = args.includes("--prune");
  const filters = args.filter((a, i) => !a.startsWith("--") && !(showAt >= 0 && i === showAt + 1));
  const filter = filters.length ? filters.join(" ") : null;
  const wanted = (s) => !filters.length || filters.some((f) => s.id === f || s._file.includes(f));

  const { FTT, content, files, loadErrors, indexOrder } = loadContent();
  const errors = loadErrors.slice().concat(content.errors);
  const warnings = content.warnings.slice();
  const report = (where, message) => errors.push({ where, message });
  const warn = (where, message) => warnings.push({ where, message });

  if (indexOrder) {
    fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith(".js")).forEach((f) => {
      if (!indexOrder.includes(f)) report(f, "is not loaded by index.html");
    });
  }

  // Text rules.
  const shifts = content.shifts();
  for (const s of shifts) {
    const where = "shift " + s.id + " [" + s._file + "]";
    const visit = (text, at) => textProblems(text).forEach((p) => report(where + " → " + at.replace(/^\./, ""), p));
    ["title", "story", "wrap"].forEach((k) => eachText(s[k], visit, "." + k));
    eachText(s.idea && s.idea.title, visit, ".idea.title");
    eachText(s.idea && s.idea.body, visit, ".idea.body");
    (s.items || []).forEach((it) => {
      ["prompt", "statement", "why", "hints", "explain", "story"].forEach((k) => eachText(it[k], visit, ".items." + it.id + "." + k));
      (it.options || it.fixes || []).forEach((o, i) => { eachText(o.why, visit, ".items." + it.id + ".options[" + i + "].why"); if (it.kind !== "predict") eachText(o.text, visit, ".items." + it.id + ".options[" + i + "].text"); });
      (it.checks || []).forEach((c, i) => eachText(c.fail, visit, ".items." + it.id + ".checks[" + i + "].fail"));
    });
    (s.newToday || []).forEach((fnName) => {
      const name = String(fnName).replace(/\(\)$/, "");
      const w = weekOfFunction(name);
      if (w === null && !["<-", "=", "[", "[[", "$", ":", "%in%", "&", "|", "!", "if", "else", "na.rm =", "drop = FALSE", "|>"].includes(name)) warn("shift " + s.id, "newToday \"" + fnName + "\" isn't in the vocabulary list");
      else if (w && w > s.week) report("shift " + s.id, "newToday \"" + fnName + "\" is a week " + w + " function");
    });
  }
  if (content.story) eachText(content.story, (text, at) => textProblems(text).forEach((p) => report("story" + at, p)), "");

  // R rules and runs.
  const outputs = {};
  let ran = 0;
  if (useR) {
    const { startR } = require("./rnode.js");
    const r = await startR();
    const tokenCache = new Map();
    const tokensOf = async (code) => { if (!tokenCache.has(code)) tokenCache.set(code, await r.tokens(code)); return tokenCache.get(code); };
    const stored = (FTT.OUTPUTS || {});
    try {
      for (const s of shifts) {
        if (!wanted(s)) continue;
        const where = "shift " + s.id + " [" + s._file + "]";
        for (const sn of snippetsOf(s)) {
          const at = where + " → " + sn.where;
          const toks = await tokensOf(sn.role === "starter" ? sn.code.replace(/___/g, "blank_value") : sn.code);
          const ownFunctions = definedFunctions([toks, sn.setup ? await tokensOf(sn.setup) : null]);
          codeRules(Object.assign({}, sn, { where: at, ownFunctions }), toks, s.week, report);
          if (sn.run === false) continue;
          const it0 = sn.item;
          const wantChecks = r.engine === "runner" && (sn.role === "solution" || sn.role === "starter") && it0 && it0.checks;
          const res = await r.run({ code: sn.code, setup: sn.setup, files: sn.files, checks: wantChecks ? it0.checks : undefined });
          ran++;
          if (res.problem) report(at, "R couldn't run it: " + res.problem);
          if (res.setupError) report(at, "the hidden setup or a data file failed: " + res.setupError);
          const key = content.snippetKey(sn.code, sn.setup, sn.files);
          outputs[key] = { transcript: res.transcript, plots: res.plots };
          if (show && s.id === show) {
            console.log("── " + sn.where + (res.plots ? "  (" + res.plots + " plot" + (res.plots > 1 ? "s" : "") + ")" : ""));
            console.log(res.transcript.map((l) => l.text).join("\n"));
          }
          if (!write) {
            const prev = stored[key];
            if (!prev || JSON.stringify(prev.transcript) !== JSON.stringify(res.transcript) || prev.plots !== res.plots) report(at, "js/content/outputs.js is out of date — run: node tools/validate_content.js --write");
          }
          const it = sn.item;
          if (sn.role === "predict") {
            const real = outputText(res.transcript);
            const opts = it.options || [];
            const right = opts.find((o) => o.correct);
            const norm = (t) => String(t).split("\n").map((x) => x.replace(/\s+$/, "")).join("\n");
            if (right && norm(right.text) !== real) report(at, "the correct option isn't what R prints.\n      R prints:\n        " + real.split("\n").join("\n        ") + "\n      option says:\n        " + norm(right.text).split("\n").join("\n        "));
            opts.forEach((o, i) => { if (!o.correct && norm(o.text) === real) report(at, "option " + i + " is marked wrong but is exactly what R prints"); });
          }
          if (sn.role === "message" && !res.hadError && !res.transcript.some((l) => l.kind === "err")) warn(at, "a \"message\" question whose code prints no error or warning");
          const verdicts = async () => res.checks
            ? res.checks.map((c, i) => ({ kind: Object.keys(it.checks[i]).find((k) => k !== "fail"), ok: c.ok, fail: c.message }))
            : evaluateChecks(r, it.checks, res, sn.code, tokensOf);
          if (sn.role === "solution") {
            const checks = await verdicts();
            checks.forEach((c, i) => { if (!c.ok) report(at, "the solution fails check " + i + " (" + c.kind + "): " + c.fail); });
          }
          if (sn.role === "starter") {
            const checks = await verdicts();
            if (!res.problem && checks.length && checks.every((c) => c.ok)) report(at, "the starter code already passes every check");
          }
          if (sn.role === "bug") {
            if (!it.loud && res.hadError) report(at, "a quiet bug's script stops with an error (set loud: true if that's the point)");
            if (it.loud && !res.hadError) report(at, "loud: true but the script runs without an error");
            sn._out = outputText(res.transcript);
            s._bugOut = sn._out;
          }
          if (sn.role === "bug-fixed") {
            if (res.hadError) report(at, "the fixed script still stops with an error");
            if (outputText(res.transcript) === s._bugOut) report(at, "the fix doesn't change the output — the broken script must give a different (wrong) result");
          }
          if (sn.role === "fixed" && res.hadError) report(at, "the fixed version still stops with an error");
        }
      }
    } finally {
      await r.close();
    }
    if (write) writeOutputs(outputs, prune && !filters.length);
  }

  // Report.
  const keep = (m) => !filters.length || filters.some((f) => m.where.includes("shift " + f) || m.where.includes(f));
  const shownErrors = errors.filter(keep);
  const shownWarnings = warnings.filter(keep);
  console.log("Food Truck Tycoon — content check" + (filter ? " (filter: " + filter + ")" : "") + (useR ? "" : " (no R)"));
  console.log("Files: " + files.join(", "));
  content.weeks().forEach((w) => console.log("  Week " + w.week + " · " + w.title.padEnd(22) + w.shifts.map((s) => s.id).join(" ")));
  console.log("  " + shifts.length + " of 16 shifts; " + shifts.reduce((n, s) => n + s.items.length, 0) + " items" + (useR ? "; " + ran + " R runs" + (write ? "; wrote js/content/outputs.js" : "") : ""));
  console.log("");
  if (shownErrors.length) { console.log("ERRORS (" + shownErrors.length + ")"); shownErrors.forEach((e) => console.log("  ✗ " + e.where + ": " + e.message)); console.log(""); }
  if (shownWarnings.length) { console.log("Warnings (" + shownWarnings.length + ")"); shownWarnings.forEach((w) => console.log("  ! " + w.where + ": " + w.message)); console.log(""); }
  console.log(shownErrors.length ? "FAILED — " + shownErrors.length + " error(s)." : "OK — no errors" + (shownWarnings.length ? " (" + shownWarnings.length + " warning(s))." : "."));
  return shownErrors.length ? 1 : 0;
}

if (require.main === module || process.argv.includes("--write") && require.main && /render_outputs\.js$/.test(require.main.filename)) main(process.argv).then((code) => process.exit(code), (e) => { console.error(e); process.exit(2); });
module.exports = { loadContent, snippetsOf, textProblems, VOCAB };
