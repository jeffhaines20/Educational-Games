/*
 * Food Truck Tycoon — run R snippets in Node with webR 0.3.3 (R 4.3.3), through R's real
 * console, exactly as the game does in the browser. Used by tools/validate_content.js.
 *
 *   const { startR } = require("./rnode.js");
 *   const r = await startR();
 *   const res = await r.run({ code, setup, files });   // { transcript, plots, hadError, problem }
 *   const tokens = await r.tokens(code);                // parse data, or null if it doesn't parse
 *   const ok = await r.evalBool("exists('x')");          // after a run, against its global environment
 *   await r.close();
 *
 * webR is read from tools/.cache/webr (run tools/fetch_webr.sh first).
 *
 * Two engines:
 *   "runner"  (default) the game's own runner, js/engine/runner.js (FTT.R.createRunner), so
 *             transcripts and check verdicts are exactly what the game shows; run() given
 *             `checks` returns the game's verdicts too. Plots are counted as pages (png device).
 *   "console" the original stand-alone console driver (FTT_RNODE=console), kept for
 *             comparison; plots go to R's pdf device and a before.plot.new hook counts them.
 * tokens() always uses a separate plain webR session (R's parse data).
 */
"use strict";
const fs = require("fs");
const path = require("path");

const GAME = path.resolve(__dirname, "..");
const WEBR_DIR = path.join(__dirname, ".cache", "webr");
const DATA_DIR = path.join(GAME, "data");
const HOME = "/home/web_user/";

const HIDDEN_HELPERS = [
  ".ftt_plots <- 0L",
  "setHook(\"before.plot.new\", function(...) .ftt_plots <<- .ftt_plots + 1L, action = \"replace\")",
  "setHook(\"before.grid.newpage\", function(...) .ftt_plots <<- .ftt_plots + 1L, action = \"replace\")"
].join("\n");

async function startR(opts) {
  opts = opts || {};
  const engine = opts.engine || process.env.FTT_RNODE || "runner";
  if (engine === "runner") return startRunner(opts);
  if (!fs.existsSync(path.join(WEBR_DIR, "webr.cjs"))) {
    throw new Error("webR 0.3.3 is not in tools/.cache/webr — run: bash tools/fetch_webr.sh");
  }
  const { WebR, ChannelType } = require(path.join(WEBR_DIR, "webr.cjs"));
  const timeoutMs = opts.timeoutMs || 15000;
  let webR, waiters, lines, plots;

  const origLog = console.log, origWarn = console.warn;
  async function boot() {
    console.warn = console.log = function () {};   // "WebR is using `PostMessage` communication channel…"
    webR = new WebR({ baseUrl: WEBR_DIR + "/", channelType: ChannelType.PostMessage });
    try { await webR.init(); } finally { console.warn = origWarn; console.log = origLog; }
    waiters = [];
    lines = null;
    (async () => {
      for (;;) {
        let m;
        try { m = await webR.read(); } catch (e) { return; }
        if (m.type === "prompt") { const w = waiters.shift(); if (w) w(m.data); }
        else if ((m.type === "stdout" || m.type === "stderr") && lines) {
          lines.push({ kind: m.type === "stdout" ? "out" : "err", text: m.data });
        }
      }
    })();
    await nextPrompt(60000);                // the banner
  }
  function nextPrompt(ms) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), ms || timeoutMs);
      waiters.push((p) => { clearTimeout(timer); resolve(p); });
    });
  }
  async function restart() {
    try { webR.close(); } catch (e) { /* ignore */ }
    await boot();
  }

  function dataFile(name) { return fs.readFileSync(path.join(DATA_DIR, name)); }

  async function clean(files) {
    await webR.evalRVoid([
      "rm(list = ls(all.names = TRUE, envir = globalenv()), envir = globalenv())",
      "graphics.off()",
      "invisible(file.remove(list.files(\"" + HOME + "\", full.names = TRUE)))"
    ].join("\n"));
    for (const f of files || []) await webR.FS.writeFile(HOME + f, new Uint8Array(dataFile(f)));
    await webR.evalRVoid(HIDDEN_HELPERS);
  }

  /** Run a snippet like the game: clean session, files, hidden setup, then the code in the console. */
  async function run(snippet) {
    const code = snippet.code || "";
    if (/___/.test(code) || !code.trim()) return { transcript: [], plots: 0, hadError: false, problem: "blank" };
    await clean(snippet.files);
    if (snippet.setup) await webR.evalRVoid(snippet.setup);
    const transcript = [];
    lines = transcript;
    let prompt = "> ", problem = null;
    for (const line of code.split("\n")) {
      if (!line.trim() && prompt === "> ") continue;
      transcript.push({ kind: prompt === "+ " ? "cont" : "input", text: prompt + line });
      webR.writeConsole(line);
      try { prompt = await nextPrompt(); } catch (e) { problem = "timeout"; break; }
    }
    lines = null;
    if (!problem && prompt === "+ ") problem = "incomplete";
    if (problem) { await restart(); return { transcript, plots: 0, hadError: true, problem }; }
    const plotCount = await webR.evalRNumber(".ftt_plots");
    plots = plotCount;
    const hadError = transcript.some((l) => l.kind === "err" && /^Error/.test(l.text));
    return { transcript, plots: plotCount, hadError, problem: null };
  }

  /** Terminal parse-data tokens of the code: [{ line, token, text }], or null if it doesn't parse. */
  async function tokens(code) {
    const shelter = await new webR.Shelter();
    try {
      const fn = await shelter.evalR([
        "function(code) {",
        "  exprs <- tryCatch(parse(text = code, keep.source = TRUE), error = function(e) NULL)",
        "  if (is.null(exprs)) return(\"<<PARSE ERROR>>\")",
        "  pd <- getParseData(exprs)",
        "  pd <- pd[pd$terminal, c(\"line1\", \"col1\", \"token\", \"text\")]",
        "  pd <- pd[order(pd$line1, pd$col1), ]",
        "  paste(pd$line1, pd$token, pd$text, sep = \"\\t\", collapse = \"\\n\")",
        "}"
      ].join("\n"));
      const out = await (await fn.exec(code)).toJs();
      const text = out.values[0];
      if (text === "<<PARSE ERROR>>") return null;
      if (!text) return [];
      return text.split("\n").map((row) => {
        const [line, token, ...rest] = row.split("\t");
        return { line: +line, token, text: rest.join("\t") };
      });
    } finally {
      await shelter.purge();
    }
  }

  async function evalBool(expr) {
    try { return await webR.evalRBoolean("isTRUE({" + expr + "\n})"); } catch (e) { return false; }
  }

  await boot();
  return {
    engine: "console", run, tokens, evalBool,
    close: async () => { try { webR.close(); } catch (e) { /* ignore */ } console.log = origLog; }
  };
}

/** The game's own runner (js/engine/runner.js) in Node, plus a plain webR session for tokens(). */
async function startRunner(opts) {
  if (!globalThis.FTT || !globalThis.FTT.R) {
    require(path.join(GAME, "js", "engine", "runner.js"));
  }
  const FTT = globalThis.FTT;
  const getFile = (name) => {
    const full = path.join(DATA_DIR, name);
    return fs.existsSync(full) ? new Uint8Array(fs.readFileSync(full)) : null;
  };
  const quietWarn = console.warn, quietLog = console.log;
  console.warn = console.log = function () {};
  let runner;
  try {
    runner = FTT.R.createRunner({ webrDir: WEBR_DIR, plotMode: "png", runTimeoutMs: opts.timeoutMs || 15000, getFile });
    const status = await runner.load();
    if (status !== "ready") throw new Error("the game's R runner didn't start: " + JSON.stringify(runner.info()));
  } finally {
    console.warn = quietWarn; console.log = quietLog;
  }
  const plain = await startR(Object.assign({}, opts, { engine: "console" }));   // for tokens()

  async function run(snippet) {
    const code = snippet.code || "";
    if (/___/.test(code) || !code.trim()) return { transcript: [], plots: 0, hadError: false, problem: "blank" };
    const spec = { code, setup: snippet.setup, files: snippet.files };
    const res = snippet.checks ? await runner.check(Object.assign(spec, { checks: snippet.checks })) : await runner.run(spec);
    return {
      transcript: res.transcript, plots: res.plotCount, hadError: res.hadError, problem: res.problem,
      setupError: res.setupError, checks: snippet.checks ? res.checks : undefined, style: res.style
    };
  }
  return {
    engine: "runner", run, tokens: plain.tokens,
    evalBool: () => { throw new Error("evalBool isn't available with the runner engine; pass checks to run()"); },
    close: async () => { try { runner.close(); } catch (e) { /* ignore */ } await plain.close(); }
  };
}

module.exports = { startR, WEBR_DIR, DATA_DIR };
