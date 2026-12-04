/*
 * Food Truck Tycoon — FTT.R, the R runner. Contract: docs/DESIGN.md §5.5.
 *
 * Real R 4.3.3 (webR 0.3.3) through R's own console, so everything shown is exactly what R
 * prints. The same code runs in the browser and in Node (tools/test_runner.js and any tool
 * that wants identical transcripts: FTT.R.createRunner({ webrDir })).
 *
 * API (docs/DESIGN.md §5.5):
 *   FTT.R.status()       "idle" | "loading" | "ready" | "busy" | "failed"
 *   FTT.R.onStatus(fn)   fn(status, detail); returns a function that unsubscribes.
 *                        detail: loading { source, phase: "import"|"start"|"restart", attempt, of }
 *                                ready { source } · failed { error } · busy null
 *   FTT.R.load()         starts loading R (idempotent); → Promise<"ready" | "failed">. After a
 *                        failure, calling it again tries again (a "Try again" button).
 *   FTT.R.run({ code, setup, files })          → Promise<RunResult>
 *   FTT.R.check({ code, setup, files, checks }) → Promise<RunResult & { checks, passed }>
 *   FTT.R.reset()        restarts R (queued after any run); → Promise<"ready" | "failed">
 *
 * RunResult: { ok, problem, transcript: [{ kind: "input"|"cont"|"out"|"err", text }],
 *              plots: ["data:image/png;base64,…"], hadError, style: [{ rule, line, text }] }
 *   ok        false only when R couldn't run the code at all (blank, unavailable, timeout).
 *   problem   null | "blank" | "incomplete" | "timeout" | "unavailable"
 *   style     "eq-assign" (x = 1), "arrow-assign" (1 -> x), "T-F" (T or F as a value), with
 *             the 1-based line and that line's text (trimmed); one entry per rule and line.
 * Extras in every RunResult:
 *   message     the problem in a sentence for the player (null when there is no problem);
 *               for "incomplete" exactly "The code isn't finished: a bracket or quote is still open"
 *   truncated   true when the transcript was cut (more than 2000 lines, or a line over 10,000
 *               characters) or plots were dropped (more than 12)
 *   plotCount   pages drawn (plots holds at most 12)
 *   setupError  null, or why the hidden setup or a data file failed (a content bug)
 *   durationMs
 * check() adds:
 *   checks      [{ ok, message }] in the order given (message = the check's `fail` text, or a
 *               default); every check is evaluated. Empty when `problem` is set (the code
 *               didn't run to the end), so look at `problem` / `failure` first.
 *   passed      no problem and every check ok
 *   failure     the text to show when not passed: the problem's message, or the first failed
 *               check's message; null when passed
 * Checks (docs/DESIGN.md §6.4): { r }, { exists }, { output }, { outputMatches }, { uses },
 * { noError: true }, { plot: true } — each with `fail`. `r` is evaluated as
 * isTRUE({ expr }) in the global environment after the run; `exists` looks in the global
 * environment only; `output` compares out/err lines ignoring trailing spaces; `outputMatches`
 * is a JS regular expression tested on each out/err line; `uses` needs each name as a function
 * call or a function passed by name (sapply(x, mean) uses mean), from R's parse data.
 *
 * Extras on FTT.R:
 *   FTT.R.createRunner(options) → a separate runner with the same API plus close() and
 *       info(). Options: webrDir (Node: a folder with webr.cjs, e.g. tools/.cache/webr),
 *       sources ([{ label, baseUrl, module: () => Promise<webR module> }]), runTimeoutMs,
 *       loadTimeoutMs, getFile(name) → string | Uint8Array | null (default FTT.DATA[name]),
 *       plotMode ("auto" | "canvas" | "png").
 *   FTT.R.info()   { status, source, plotMode, error }
 *   FTT.R.close()  stops R (status "idle"; load() starts it again)
 *   FTT.R.MESSAGES the problem sentences
 *
 * How it works:
 *   * Loading: a dynamic import() of <url>webr.mjs from this classic script, for each URL in
 *     FTT.config.webr.urls in turn (each try gives up after config.webr.loadTimeoutMs), then
 *     new WebR({ baseUrl, channelType: PostMessage }) — no cross-origin isolation needed. The
 *     URL that worked is used first for later restarts.
 *   * On-demand files: webR fetches a few files only when R first reads them (Emscripten lazy
 *     files): the cairo library behind png() and the fonts it draws text with. Emscripten
 *     takes such a file's size from a HEAD request's Content-Length and knows only gzip, so a
 *     server that sends them brotli-compressed (jsDelivr does, to browsers) leaves R files cut
 *     short, and png() warns "unable to load shared object … cairo.so" and makes no file.
 *     Before code that opens a file graphics device (FILE_DEVICE) first runs in a session,
 *     the files R sees at the wrong size (LAZY_FILES) are downloaded whole with fetch() and
 *     written over the lazy ones. webr.r-wasm.org sends them as they are: nothing to do.
 *   * Console: each line goes in with webR.writeConsole(); a reader loop on webR.read() takes
 *     stdout, stderr, prompts and canvas messages. After each prompt a "sync" (webr::eval_js
 *     flushes R's stdout/stderr and prints a private marker line) ends the line, so output
 *     that has no newline yet (cat("a")) still shows, on its own line, and nothing leaks into
 *     the next line. Blank lines are skipped at the "> " prompt (sent inside an unfinished
 *     expression, shown as "+ "); comment lines are sent and shown; after an error the next
 *     lines still run, as when a script's lines are sent to the console.
 *   * Every run starts clean: the global environment emptied, graphics devices closed, sinks
 *     and options and the search path (detached packages attached again) and working
 *     directory put back, the home folder emptied and the data files written again, then the
 *     hidden setup (webR.evalRVoid; what it prints is dropped), then the code. Messages and
 *     warnings from the setup or a check's `r` still reach the JS console through webR (a
 *     content bug to fix, never seen by the player). q() and quit() can't end R: with
 *     save = "no"/"yes" they return to the prompt silently (after the student's own .Last,
 *     if any); otherwise R asks "Save workspace image? [y/n/c]: ", which webR can't answer.
 *   * Unfinished code ("+ " after the last line) is closed with a line that is a syntax error
 *     in any state (the console's Esc); R restarts only if that doesn't work.
 *   * Timeout: no prompt back within config.runTimeoutMs → R is stopped and restarted
 *     (status "loading", then "ready"); webR can't interrupt R with the PostMessage channel.
 *   * Plots: in the browser R draws with webr::canvas (720 × 540, white, 2× pixels); webR
 *     sends each drawing step as an ImageBitmap of what changed, so the images of a page are
 *     painted onto one canvas and each page becomes a PNG data URL. Where the worker has no
 *     OffscreenCanvas (Node), R's png() device writes the pages and they are read back.
 *     `dev.off()` names the device that becomes current, so it prints "canvas" in the
 *     browser and "png" in Node when another plot is still open.
 *   * Nested input (readline(), menu(), browser()) can't work with the PostMessage channel:
 *     the prompt shows as an out line, and webR's "Error: Can't block for input when using
 *     the PostMessage communication channel." follows. Help (?mean) prints nothing.
 *
 * Classic script (no modules); works from file://, in an LMS iframe, and in Node.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var hasOwn = Object.prototype.hasOwnProperty;

  var HOME = "/home/web_user";
  var PLOT_DIR = "/tmp/.ftt-plots";
  var TOP = "> ";
  var CONT = "+ ";
  var PLOT_WIDTH = 720;
  var PLOT_HEIGHT = 540;
  var MAX_LINES = 2000;           // transcript lines kept per run
  var MAX_TEXT = 10000;           // characters kept per transcript line
  var MAX_PLOTS = 12;             // plots kept per run
  var MAX_LINE_BYTES = 4000;      // R's console reads at most 4096 bytes per line
  var DEFAULT_WEBR_VERSION = "0.3.3";
  // webR 0.3.3's on-demand files (see "On-demand files" above) and their real sizes in bytes.
  var LAZY_FILES = {
    "/usr/lib/R/library/grDevices/libs/cairo.so": 4548053,
    "/usr/lib/R/library/translations/DESCRIPTION": 238,
    "/etc/fonts/fonts.conf": 1089,
    "/usr/share/fonts/NotoSans-Bold.ttf": 419112,
    "/usr/share/fonts/NotoSans-BoldItalic.ttf": 434972,
    "/usr/share/fonts/NotoSans-Italic.ttf": 434796,
    "/usr/share/fonts/NotoSans-Regular.ttf": 418820,
    "/usr/share/fonts/NotoSansMono-Bold.ttf": 387484,
    "/usr/share/fonts/NotoSansMono-Regular.ttf": 388660,
    "/usr/share/fonts/NotoSerif-Bold.ttf": 497856,
    "/usr/share/fonts/NotoSerif-BoldItalic.ttf": 517616,
    "/usr/share/fonts/NotoSerif-Italic.ttf": 514648,
    "/usr/share/fonts/NotoSerif-Regular.ttf": 494504,
    "/var/cache/fontconfig/3830d5c3ddfd5cd38a049b759396e72e-le32d8.cache-7": 14080,
    "/var/cache/fontconfig/CACHEDIR.TAG": 200
  };
  // Code that may open one of R's cairo file devices (they need the files above).
  var FILE_DEVICE = /\b(?:png|jpeg|bmp|tiff|svg|cairo_pdf|cairo_ps)\s*\(/;
  // Each is a syntax error in some state of an unfinished expression and harmless text
  // inside a string in the others: outside a string, inside "…", inside '…', inside `…`.
  var ESCAPES = ["\u0001", "\"\u0001", "'\u0001", "`\u0001"];

  var MESSAGES = {
    empty: "There's no code to run yet.",
    blank: "Fill in every ___ blank first.",
    incomplete: "The code isn't finished: a bracket or quote is still open",
    timeout: "R didn't finish in time, so it was restarted. Look for code that never stops.",
    unavailable: "R isn't available right now. Check the internet connection, then try again.",
    longLine: "Error: this line is too long for the console (over 4000 characters)"
  };

  // ---------------------------------------------------------------------------
  // Pure helpers (also used by tools/test_runner.js through FTT.R._internals)
  // ---------------------------------------------------------------------------

  /** Drop NUL characters and unpaired surrogates (R strings can't hold them). */
  function cleanText(s) {
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 0) continue;
      if (c >= 0xd800 && c <= 0xdbff) {
        var d = s.charCodeAt(i + 1);
        if (d >= 0xdc00 && d <= 0xdfff) { out += s.charAt(i) + s.charAt(i + 1); i++; }
        continue;
      }
      if (c >= 0xdc00 && c <= 0xdfff) continue;
      out += s.charAt(i);
    }
    return out;
  }

  /** Code as R gets it: "\n" line ends, no BOM, no NUL, no blank lines at the end. */
  function normaliseCode(code) {
    var s = code == null ? "" : String(code);
    if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    s = cleanText(s.replace(/\r\n?/g, "\n"));
    return s.replace(/(\n[ \t\f\v]*)+$/, "");
  }

  /** Empty, or still has a ___ blank to fill. */
  function isBlank(code) {
    return !/\S/.test(code) || code.indexOf("___") !== -1;
  }

  /** A JS string as an R string literal (JSON escapes are valid R escapes). */
  function rString(s) {
    return JSON.stringify(cleanText(String(s)));
  }

  function utf8Length(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) n += 1;
      else if (c < 0x800) n += 2;
      else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
      else n += 3;
    }
    return n;
  }

  function utf8Encode(s) {
    if (typeof TextEncoder === "function") return new TextEncoder().encode(s);
    var bin = unescape(encodeURIComponent(s));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function base64(bytes) {
    var out = [], n = bytes.length, i = 0, v;
    for (; i + 2 < n; i += 3) {
      v = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out.push(B64.charAt((v >> 18) & 63) + B64.charAt((v >> 12) & 63) + B64.charAt((v >> 6) & 63) + B64.charAt(v & 63));
    }
    if (n - i === 1) {
      v = bytes[i] << 16;
      out.push(B64.charAt((v >> 18) & 63) + B64.charAt((v >> 12) & 63) + "==");
    } else if (n - i === 2) {
      v = (bytes[i] << 16) | (bytes[i + 1] << 8);
      out.push(B64.charAt((v >> 18) & 63) + B64.charAt((v >> 12) & 63) + B64.charAt((v >> 6) & 63) + "=");
    }
    return out.join("");
  }

  /** "line\tcol\ttoken\ttext" rows from R → [{ line, col, token, text }]. */
  function parseTokenRows(text) {
    if (!text) return [];
    return String(text).split("\n").map(function (row) {
      var parts = row.split("\t");
      return { line: parseInt(parts[0], 10), col: parseInt(parts[1], 10), token: parts[2] || "", text: parts.slice(3).join("\t") };
    }).filter(function (t) { return isFinite(t.line) && t.token !== ""; });
  }

  var STYLE_ORDER = { "eq-assign": 0, "arrow-assign": 1, "T-F": 2 };

  /** House-style reminders from parse tokens: `=` assignment, `->`, T / F. */
  function styleFrom(tokens, code) {
    var lines = String(code || "").split("\n");
    var seen = {}, out = [];
    (tokens || []).forEach(function (t, i) {
      var rule = null;
      if (t.token === "EQ_ASSIGN") rule = "eq-assign";
      else if (t.token === "RIGHT_ASSIGN") rule = "arrow-assign";
      else if (t.token === "SYMBOL" && (t.text === "T" || t.text === "F")) {
        var before = i > 0 ? tokens[i - 1].token : "";
        if (before !== "'$'" && before !== "'@'") rule = "T-F";      // not x$T
      }
      if (!rule) return;
      var key = rule + "@" + t.line;
      if (seen[key]) return;
      seen[key] = true;
      out.push({ rule: rule, line: t.line, text: (lines[t.line - 1] || "").trim() });
    });
    out.sort(function (a, b) { return a.line - b.line || STYLE_ORDER[a.rule] - STYLE_ORDER[b.rule]; });
    return out;
  }

  /** Names the code calls or passes as functions (SYMBOL_FUNCTION_CALL and SYMBOL tokens). */
  function usesFrom(tokens) {
    var names = {};
    (tokens || []).forEach(function (t) {
      if (t.token === "SYMBOL_FUNCTION_CALL" || t.token === "SYMBOL") names[t.text.replace(/^`|`$/g, "")] = true;
    });
    return names;
  }

  function asList(value) {
    if (Array.isArray(value)) return value;
    return value === undefined || value === null || value === "" ? [] : [value];
  }

  function cleanName(name) {
    return String(name).trim().replace(/\(\)$/, "");
  }

  function rtrim(s) {
    return String(s).replace(/\s+$/, "");
  }

  var CHECK_KINDS = ["r", "exists", "output", "outputMatches", "uses", "noError", "plot"];

  function checkKind(check) {
    if (!check || typeof check !== "object") return null;
    for (var i = 0; i < CHECK_KINDS.length; i++) if (hasOwn.call(check, CHECK_KINDS[i])) return CHECK_KINDS[i];
    return null;
  }

  function failMessage(check) {
    if (check && typeof check.fail === "string" && check.fail) return check.fail;
    var kind = checkKind(check);
    var names = kind === "exists" || kind === "uses" ? asList(check[kind]).map(cleanName) : [];
    switch (kind) {
      case "exists": return "Store the result in " + names.join(" and ") + ".";
      case "uses": return "Use " + names.map(function (n) { return n + "()"; }).join(" and ") + " for this one.";
      case "output": return "The console should show " + String(check.output) + ".";
      case "outputMatches": return "The console doesn't show the right result yet.";
      case "noError": return "The script stopped with an error — read the red line.";
      case "plot": return "Draw the chart.";
      default: return "The result isn't right yet.";
    }
  }

  function errorText(e) {
    var s = e && e.message ? e.message : String(e);
    return s.length > 500 ? s.slice(0, 500) + "…" : s;
  }

  function withTimeout(promise, ms, what) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        var err = new Error((what || "R") + " timed out");
        err.timeout = true;
        reject(err);
      }, ms);
      Promise.resolve(promise).then(function (v) { clearTimeout(timer); resolve(v); },
        function (e) { clearTimeout(timer); reject(e); });
    });
  }

  function isTimeout(e) {
    return !!(e && e.timeout === true);
  }

  function closeImage(image) {
    try { if (image && typeof image.close === "function") image.close(); } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------------------
  // R code the runner sends (evaluated with webR.evalR*, except the two hidden console
  // lines below; nothing of it shows in a transcript)
  // ---------------------------------------------------------------------------

  // q() and quit() can't end R. R runs .Last first: ours (in Autoloads) aborts back to the
  // prompt, as if nothing happened. Unqualified q()/quit() find these versions (Autoloads comes
  // before package:base), which also cover runLast = FALSE and a .Last the student wrote.
  // save = "default"/"ask" still goes to R's own quit(), which asks "Save workspace image?"
  // and stops there (webR can't wait for an answer).
  var TRAP_CODE = [
    "  assign(\".Last\", function() invokeRestart(\"abort\"), envir = .AutoloadEnv)",
    "  quitter <- function(save = \"default\", status = 0, runLast = TRUE) {",
    "    if (!is.character(save))",
    "      stop(simpleError(\"one of \\\"yes\\\", \\\"no\\\", \\\"ask\\\" or \\\"default\\\" expected.\", sys.call()))",
    "    if (!(save[1L] %in% c(\"yes\", \"no\", \"ask\", \"default\")))",
    "      stop(simpleError(\"unrecognized value of 'save'\", sys.call()))",
    "    if (save[1L] %in% c(\"ask\", \"default\")) base::quit(save, status, TRUE)",
    "    if (isTRUE(runLast) && exists(\".Last\", envir = globalenv(), mode = \"function\", inherits = FALSE))",
    "      get(\".Last\", envir = globalenv())()",
    "    invokeRestart(\"abort\")",
    "  }",
    "  environment(quitter) <- baseenv()",
    "  assign(\"quit\", quitter, envir = .AutoloadEnv)",
    "  assign(\"q\", quitter, envir = .AutoloadEnv)"
  ].join("\n");

  // webR's evalR wraps every evaluation in options(warn = 1) and puts the old value back
  // afterwards, so the console's own `warn` is read and restored with a console line.
  var KEEP_WARN_LINE = "base::local({ st <- base::get(\".ftt_state\", envir = base::.AutoloadEnv); " +
    "st$options$warn <- base::getOption(\"warn\"); base::assign(\".ftt_state\", st, envir = base::.AutoloadEnv) })";
  var RESET_WARN_LINE = "base::options(warn = base::get(\".ftt_state\", envir = base::.AutoloadEnv)$options$warn)";

  function deviceCode(mode) {
    var size = "width = " + PLOT_WIDTH + ", height = " + PLOT_HEIGHT + ", bg = \"white\", ...";
    if (mode === "canvas") {
      return "function(" + size + ") webr::canvas(width = width, height = height, bg = bg, ...)";
    }
    return "local({ n <- 0L; function(" + size + ") { n <<- n + 1L; " +
      "grDevices::png(filename = sprintf(\"" + PLOT_DIR + "/dev%06d-%%03d.png\", n), " +
      "width = width, height = height, bg = bg, ...) } })";
  }

  /** Once per R session (evaluated in the base environment). */
  function initCode(mode) {
    return [
      "local({",
      TRAP_CODE,
      "  dir.create(\"" + PLOT_DIR + "\", showWarnings = FALSE, recursive = TRUE)",
      "  options(device = " + deviceCode(mode) + ")",
      "  assign(\".ftt_state\", list(options = options(), search = search()), envir = .AutoloadEnv)",
      "  invisible(NULL)",
      "})"
    ].join("\n");
  }

  /** Before every run (base environment, with webR's output capture off: it uses sinks). */
  var RESET_CODE = [
    "local({",
    "  st <- get(\".ftt_state\", envir = .AutoloadEnv)",
    "  g <- globalenv()",
    "  try(rm(list = ls(envir = g, all.names = TRUE), envir = g), silent = TRUE)",
    "  try(grDevices::graphics.off(), silent = TRUE)",
    "  while (sink.number() > 0L) sink()",
    "  if (sink.number(type = \"message\") != 2L) try(sink(type = \"message\"), silent = TRUE)",
    "  dir.create(\"" + HOME + "\", showWarnings = FALSE, recursive = TRUE)",
    "  try(setwd(\"" + HOME + "\"), silent = TRUE)",
    "  unlink(list.files(\"" + HOME + "\", all.files = TRUE, full.names = TRUE, no.. = TRUE), recursive = TRUE, force = TRUE)",
    "  dir.create(\"" + PLOT_DIR + "\", showWarnings = FALSE, recursive = TRUE)",
    "  unlink(list.files(\"" + PLOT_DIR + "\", full.names = TRUE), force = TRUE)",
    "  extra <- setdiff(names(options()), names(st$options))",
    "  if (length(extra)) try(options(sapply(extra, function(n) NULL, simplify = FALSE)), silent = TRUE)",
    "  try(options(st$options), silent = TRUE)",
    "  for (s in setdiff(search(), st$search)) try(detach(s, character.only = TRUE), silent = TRUE)",
    "  for (s in setdiff(st$search, search())) if (startsWith(s, \"package:\"))",
    "    try(suppressPackageStartupMessages(library(substring(s, 9L), pos = match(s, st$search),",
    "      character.only = TRUE)), silent = TRUE)",
    TRAP_CODE,
    "  invisible(NULL)",
    "})"
  ].join("\n");

  /** Flush R's stdout/stderr and print a marker line: everything before it belongs to the line. */
  function syncCode(marker) {
    return "webr::eval_js(\"(function(){var S=Module.FS.streams;[1,2].forEach(function(i){" +
      "var s=S[i];if(s&&s.stream_ops&&s.stream_ops.fsync)s.stream_ops.fsync(s);});" +
      "Module.print('" + marker + "');return 0;})()\")";
  }

  var CANVAS_PROBE = "isTRUE(as.logical(webr::eval_js(\"typeof OffscreenCanvas !== 'undefined'\")))";

  /**
   * Terminal parse tokens of the code as "line\tcol\ttoken\ttext" rows. Code that doesn't
   * parse as a whole is parsed in the console's chunks (lines are added until an expression
   * is complete; a chunk with a syntax error is skipped), so the rest still counts.
   */
  function tokensCode(code) {
    return [
      "local({",
      "  code <- " + rString(code),
      "  grab <- function(exprs, offset) {",
      "    pd <- utils::getParseData(exprs, includeText = TRUE)",
      "    if (is.null(pd) || !nrow(pd)) return(character())",
      "    pd <- pd[pd$terminal, , drop = FALSE]",
      "    pd <- pd[order(pd$line1, pd$col1), , drop = FALSE]",
      "    paste(pd$line1 + offset, pd$col1, pd$token, gsub(\"[\\t\\n]\", \" \", pd$text), sep = \"\\t\")",
      "  }",
      "  rows <- character()",
      "  whole <- tryCatch(parse(text = code, keep.source = TRUE), error = function(e) NULL)",
      "  if (!is.null(whole)) rows <- grab(whole, 0L) else {",
      "    lines <- strsplit(code, \"\\n\", fixed = TRUE)[[1L]]",
      "    start <- 1L",
      "    for (i in seq_along(lines)) {",
      "      res <- tryCatch(parse(text = lines[start:i], keep.source = TRUE), error = function(e) e)",
      "      if (!inherits(res, \"error\")) {",
      "        rows <- c(rows, grab(res, start - 1L))",
      "        start <- i + 1L",
      "      } else if (!grepl(\"unexpected end of input|INCOMPLETE_STRING\", conditionMessage(res))) {",
      "        start <- i + 1L",
      "      }",
      "    }",
      "  }",
      "  paste(rows, collapse = \"\\n\")",
      "})"
    ].join("\n");
  }

  function existsCode(names) {
    return "all(vapply(c(" + names.map(rString).join(", ") + "), " +
      "function(n) exists(n, envir = globalenv(), inherits = FALSE), logical(1)))";
  }

  var PLOT_FILES_CODE = "local({ try(grDevices::graphics.off(), silent = TRUE); " +
    "paste(sort(list.files(\"" + PLOT_DIR + "\", pattern = \"[.]png$\", full.names = TRUE)), collapse = \"\\n\") })";

  // ---------------------------------------------------------------------------
  // Session: one webR instance and its console
  // ---------------------------------------------------------------------------

  function Session(webR, makeCanvas) {
    this.webR = webR;
    this.makeCanvas = makeCanvas;       // (w, h) → canvas element, or null (no DOM)
    this.closed = false;
    this.token = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    this.syncCount = 0;
    this.marker = null;
    this.markerWaiter = null;
    this.promptWaiter = null;
    this.lastPrompt = null;
    this.sink = null;                   // fn(kind, text) while a line's output is collected
    this.pages = null;                  // canvas pages while a run collects plots
    this.pageByDevice = {};
    this.plotMode = "png";
    this.baseEnv = null;
    this.baseUrl = null;                // where webR came from (http/https: the browser)
    this.lazyChecked = false;           // repairLazyFiles() has run in this session
  }

  Session.prototype.handle = function (msg) {
    if (!msg || typeof msg !== "object") return;
    var data = msg.data;
    switch (msg.type) {
      case "stdout":
        if (this.marker !== null && data === this.marker) {
          var done = this.markerWaiter;
          this.marker = null;
          this.markerWaiter = null;
          if (done) done(true);
        } else if (this.sink) {
          this.sink("out", String(data));
        }
        break;
      case "stderr":
        if (this.sink) this.sink("err", String(data));
        break;
      case "prompt":
        this.lastPrompt = String(data);
        if (this.sink) this.sink("prompt", this.lastPrompt);
        var waiter = this.promptWaiter;
        this.promptWaiter = null;
        if (waiter) waiter(true);
        break;
      case "canvas":
        this.canvas(data);
        break;
      case "closed":
        this.die();
        break;
      default:
        break;                          // pager, view, … : nothing in the console
    }
  };

  Session.prototype.startReader = function () {
    var self = this;
    function next() {
      if (self.closed) return;
      self.webR.read().then(function (msg) {
        if (self.closed) {
          if (msg && msg.type === "canvas" && msg.data) closeImage(msg.data.image);
          return;
        }
        try { self.handle(msg); } catch (e) { /* keep reading */ }
        next();
      }, function () { self.die(); });
    }
    next();
  };

  Session.prototype.die = function () {
    if (this.closed) return;
    this.closed = true;
    var pw = this.promptWaiter, mw = this.markerWaiter;
    this.promptWaiter = null;
    this.markerWaiter = null;
    this.marker = null;
    if (pw) pw(false);
    if (mw) mw(false);
    this.stopPlots();
  };

  Session.prototype.close = function () {
    this.die();
    try { this.webR.close(); } catch (e) { /* ignore */ }
  };

  /** Resolves true at the next prompt, false after `ms` or if R stops. */
  Session.prototype.waitPrompt = function (ms) {
    var self = this;
    return new Promise(function (resolve) {
      if (self.closed) { resolve(false); return; }
      var timer = setTimeout(function () {
        if (self.promptWaiter === done) self.promptWaiter = null;
        resolve(false);
      }, ms);
      function done(ok) { clearTimeout(timer); resolve(ok); }
      self.promptWaiter = done;
    });
  };

  /** Flush R's output and wait for the marker line; true when it arrives. */
  Session.prototype.sync = function (ms) {
    var self = this;
    if (self.closed) return Promise.resolve(false);
    var marker = "FTT-SYNC-" + self.token + "-" + (++self.syncCount);
    return new Promise(function (resolve) {
      var timer = setTimeout(function () { finish(false); }, ms);
      function finish(ok) {
        clearTimeout(timer);
        if (self.markerWaiter === finish) { self.markerWaiter = null; self.marker = null; }
        resolve(ok);
      }
      self.marker = marker;
      self.markerWaiter = finish;
      self.webR.evalRVoid(syncCode(marker), { env: self.baseEnv }).then(null, function () { finish(false); });
    });
  };

  /** Send one console line; true when R is back at a prompt and its output is all in. */
  Session.prototype.send = function (line, ms) {
    var self = this;
    var prompt = this.waitPrompt(ms);
    this.webR.writeConsole(line);
    return prompt.then(function (ok) { return ok ? self.sync(ms) : false; });
  };

  Session.prototype.ev = function (method, code, options, ms) {
    if (this.closed) return Promise.reject(new Error("R has stopped"));
    return withTimeout(this.webR[method](code, options || {}), ms);
  };

  Session.prototype.start = async function (ms, plotMode) {
    await this.webR.init();
    this.baseEnv = this.webR.objs.baseEnv;
    var banner = this.waitPrompt(ms);
    this.startReader();
    if (!(await banner)) throw new Error("R didn't start");
    var canvas = false;
    if (plotMode === "canvas") canvas = true;
    else if (plotMode !== "png" && this.makeCanvas) {
      try { canvas = await this.ev("evalRBoolean", CANVAS_PROBE, { env: this.baseEnv }, ms); } catch (e) { canvas = false; }
    }
    this.plotMode = canvas ? "canvas" : "png";
    await this.ev("evalRVoid", initCode(this.plotMode), { env: this.baseEnv }, ms);
    if (!(await this.send(KEEP_WARN_LINE, ms))) throw new Error("R didn't answer");
  };

  /** A clean session: see RESET_CODE. Output it might print is discarded. */
  Session.prototype.reset = async function (ms) {
    this.sink = null;
    await this.ev("evalRVoid", RESET_CODE, { env: this.baseEnv, captureStreams: false }, ms);
    if (!(await this.send(RESET_WARN_LINE, ms))) throw new Error("R didn't answer");
  };

  Session.prototype.writeFiles = async function (names, getFile, ms) {
    var problems = [];
    for (var i = 0; i < names.length; i++) {
      var name = String(names[i]);
      if (!/^[A-Za-z0-9._-]+$/.test(name) || /^\.+$/.test(name)) { problems.push(name); continue; }
      var data = null;
      try { data = getFile(name); } catch (e) { data = null; }
      if (data === null || data === undefined) { problems.push(name); continue; }
      var bytes = typeof data === "string" ? utf8Encode(data) : data;
      await withTimeout(this.webR.FS.writeFile(HOME + "/" + name, bytes), ms);
    }
    return problems;
  };

  /**
   * Once per session, before code that may open a file graphics device: the on-demand files
   * R sees at another size than LAZY_FILES says are downloaded whole (fetch() undoes any
   * compression) and written over the lazy ones, when the download's size differs from what
   * R sees. → the number of files replaced. A download that fails leaves that file as it was
   * (R then reports its own warning). Asking R for the sizes sends a HEAD request per file,
   * so it gets fetchMs (the load timeout), like the downloads, not the run timeout.
   */
  Session.prototype.repairLazyFiles = async function (ms, fetchMs) {
    if (this.lazyChecked) return 0;
    this.lazyChecked = true;
    var base = this.baseUrl;
    if (!base || !/^https?:/i.test(base) || typeof fetch !== "function") return 0;
    var paths = Object.keys(LAZY_FILES);
    var seen;
    try {
      seen = String(await this.ev("evalRString", "paste(file.size(c(" + paths.map(rString).join(", ") +
        ")), collapse = \" \")", { env: this.baseEnv }, fetchMs)).split(" ").map(Number);
    } catch (e) {
      if (isTimeout(e) || this.closed) throw e;
      return 0;
    }
    var wrong = paths.filter(function (path, i) { return seen[i] !== LAZY_FILES[path]; });
    var downloads = await Promise.all(wrong.map(function (path) {
      var got = fetch(base + "vfs" + path).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.arrayBuffer();
      });
      return withTimeout(got, fetchMs, "Downloading " + path).then(function (buf) {
        return new Uint8Array(buf);
      }, function () { return null; });
    }));
    var replaced = 0;
    for (var i = 0; i < wrong.length; i++) {
      var bytes = downloads[i];
      if (!bytes || bytes.length === seen[paths.indexOf(wrong[i])]) continue;
      try {
        await withTimeout(this.webR.FS.unlink(wrong[i]), ms);
        await withTimeout(this.webR.FS.writeFile(wrong[i], bytes), ms);
        replaced++;
      } catch (e) {
        if (isTimeout(e) || this.closed) throw e;
      }
    }
    return replaced;
  };

  Session.prototype.tokens = async function (code, ms) {
    return parseTokenRows(await this.ev("evalRString", tokensCode(code), { env: this.baseEnv }, ms));
  };

  /** Run the lines in the console, appending to result.transcript. */
  Session.prototype.runLines = async function (lines, ms, result) {
    var prompt = TOP;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var cont = prompt === CONT;
      if (!cont && !/\S/.test(line)) continue;
      addLine(result, cont ? "cont" : "input", prompt + line);
      if (utf8Length(line) > MAX_LINE_BYTES) { addLine(result, "err", MESSAGES.longLine); continue; }
      var entries = [];
      this.sink = function (kind, text) {
        if (entries.length < MAX_LINES + 50) entries.push({ kind: kind, text: text });
        else result.truncated = true;
      };
      var ok = await this.send(line, ms);
      this.sink = null;
      var last = this.lastPrompt === null ? TOP : this.lastPrompt;
      for (var j = 0; j < entries.length; j++) {
        var e = entries[j];
        if (e.kind !== "prompt") addLine(result, e.kind, e.text);
        else if (e.text !== TOP && e.text !== CONT && e.text !== last) addLine(result, "out", e.text);
      }
      if (!ok) return { timeout: true, prompt: last };
      prompt = last;
    }
    return { timeout: false, prompt: prompt };
  };

  /** Leave an unfinished expression (the console's Esc); true when back at the top level. */
  Session.prototype.escape = async function (ms) {
    this.sink = null;
    for (var i = 0; i < ESCAPES.length; i++) {
      if (!(await this.send(ESCAPES[i], ms))) return false;
      if (this.lastPrompt !== CONT) return this.lastPrompt === TOP;
    }
    return false;
  };

  // Canvas plots: each canvasImage is what changed since the last one, so paint them in turn.
  Session.prototype.startPlots = function () {
    this.stopPlots();
    this.pages = [];
    this.pageByDevice = {};
  };

  Session.prototype.stopPlots = function () {
    (this.pages || []).forEach(function (p) {
      if (p.canvas) { p.canvas.width = 0; p.canvas.height = 0; p.canvas = null; }
    });
    this.pages = null;
    this.pageByDevice = {};
  };

  Session.prototype.canvas = function (data) {
    if (!data) return;
    var image = data.image;
    if (!this.pages) { closeImage(image); return; }
    var id = data.id === undefined || data.id === null ? "0" : String(data.id);
    var page = this.pageByDevice[id];
    if (data.event === "canvasNewPage" || (!page && data.event === "canvasImage")) {
      page = { canvas: null, drawn: false };
      this.pages.push(page);
      this.pageByDevice[id] = page;
    }
    if (data.event === "canvasImage" && image) {
      try {
        if (this.pages.length <= MAX_PLOTS && this.makeCanvas) {
          if (!page.canvas) {
            page.canvas = this.makeCanvas(image.width, image.height);
            var c0 = page.canvas.getContext("2d");
            c0.fillStyle = "#ffffff";
            c0.fillRect(0, 0, image.width, image.height);
          }
          page.canvas.getContext("2d").drawImage(image, 0, 0);
        }
        page.drawn = true;
      } catch (e) {
        page.drawn = true;
      }
      closeImage(image);
    }
  };

  /** → { urls, count } for the pages drawn in this run. */
  Session.prototype.collectPlots = async function (ms, alive) {
    if (this.plotMode === "canvas") {
      var drawn = (this.pages || []).filter(function (p) { return p.drawn; });
      var urls = [];
      drawn.forEach(function (p) {
        if (p.canvas && urls.length < MAX_PLOTS) {
          try { urls.push(p.canvas.toDataURL("image/png")); } catch (e) { /* ignore */ }
        }
      });
      return { urls: urls, count: drawn.length };
    }
    if (!alive) return { urls: [], count: 0 };
    var list = await this.ev("evalRString", PLOT_FILES_CODE, { env: this.baseEnv }, ms);
    var files = list ? list.split("\n") : [];
    var out = [];
    for (var i = 0; i < files.length && i < MAX_PLOTS; i++) {
      var bytes = await withTimeout(this.webR.FS.readFile(files[i]), ms);
      out.push("data:image/png;base64," + base64(bytes));
    }
    return { urls: out, count: files.length };
  };

  function addLine(result, kind, text) {
    String(text).split("\n").forEach(function (piece) {
      if (kind === "err" && /^Error/.test(piece)) result.hadError = true;
      if (result.transcript.length >= MAX_LINES) { result.truncated = true; return; }
      if (piece.length > MAX_TEXT) { piece = piece.slice(0, MAX_TEXT) + "…"; result.truncated = true; }
      result.transcript.push({ kind: kind, text: piece });
    });
  }

  // ---------------------------------------------------------------------------
  // Runner
  // ---------------------------------------------------------------------------

  function domCanvas(width, height) {
    var c = global.document.createElement("canvas");
    c.width = width;
    c.height = height;
    return c;
  }

  function absoluteUrl(url) {
    try {
      var base = (global.document && global.document.baseURI) || (global.location && global.location.href);
      return base ? new URL(url, base).href : url;
    } catch (e) {
      return url;
    }
  }

  /** Where the page loads webR from: FTT.config.webr.urls, read when loading starts. */
  function browserSources() {
    var cfg = FTT.config && FTT.config.webr ? FTT.config.webr : {};
    var version = typeof cfg.version === "string" ? cfg.version : DEFAULT_WEBR_VERSION;
    var urls = Array.isArray(cfg.urls) && cfg.urls.length ? cfg.urls
      : typeof FTT.webrUrls === "function" ? FTT.webrUrls(version)
      : ["https://webr.r-wasm.org/v" + version + "/", "https://cdn.jsdelivr.net/npm/webr@" + version + "/dist/"];
    return urls.map(function (url) {
      var base = absoluteUrl(String(url).replace(/\/?$/, "/"));
      return { label: String(url), baseUrl: base, module: function () { return import(base + "webr.mjs"); } };
    });
  }

  /** Node: webR from a folder (tools/.cache/webr) with the package's webr.cjs. */
  function folderSource(dir) {
    var base = String(dir).replace(/\/?$/, "/");
    return {
      label: base,
      baseUrl: base,
      module: function () {
        if (typeof require !== "function") return Promise.reject(new Error("webrDir needs Node's require()"));
        return Promise.resolve().then(function () { return require(base + "webr.cjs"); });
      }
    };
  }

  function createRunner(options) {
    options = options || {};
    var status = "idle";
    var listeners = [];
    var session = null;
    var loadPromise = null;
    var queue = Promise.resolve();
    var preferred = null;
    var lastError = null;
    var canDraw = typeof options.makeCanvas === "function" ||
      (!!global.document && typeof global.document.createElement === "function");
    var makeCanvas = typeof options.makeCanvas === "function" ? options.makeCanvas : canDraw ? domCanvas : null;

    function setStatus(next, detail) {
      status = next;
      listeners.slice().forEach(function (fn) {
        try { fn(next, detail === undefined ? null : detail); } catch (e) { /* a listener's problem */ }
      });
    }

    function config() { return FTT.config || {}; }

    function runTimeout() {
      var ms = Number(options.runTimeoutMs || config().runTimeoutMs);
      return isFinite(ms) && ms > 0 ? ms : 15000;
    }

    function loadTimeout() {
      var ms = Number(options.loadTimeoutMs || (config().webr && config().webr.loadTimeoutMs));
      return isFinite(ms) && ms > 0 ? ms : 120000;
    }

    function getFile(name) {
      if (typeof options.getFile === "function") return options.getFile(name);
      var data = FTT.DATA;
      return data && hasOwn.call(data, name) ? data[name] : null;
    }

    function sources() {
      var list = Array.isArray(options.sources) ? options.sources.slice()
        : options.webrDir ? [folderSource(options.webrDir)] : browserSources();
      if (preferred) {
        var at = -1;
        list.forEach(function (s, i) { if (s.baseUrl === preferred.baseUrl) at = i; });
        if (at > 0) list.unshift(list.splice(at, 1)[0]);
      }
      return list;
    }

    async function startSession(reason) {
      var old = session;
      session = null;
      if (old) old.close();
      var list = sources();
      var ms = loadTimeout();
      lastError = list.length ? null : "No webR URL is configured.";
      for (var i = 0; i < list.length; i++) {
        var src = list[i];
        var webR = null;
        try {
          setStatus("loading", { source: src.label, phase: reason === "restart" ? "restart" : "import", attempt: i + 1, of: list.length });
          var mod = await withTimeout(src.module(), ms, "Loading webR");
          setStatus("loading", { source: src.label, phase: "start", attempt: i + 1, of: list.length });
          webR = new mod.WebR({ baseUrl: src.baseUrl, channelType: mod.ChannelType.PostMessage });
          var sess = new Session(webR, makeCanvas);
          sess.baseUrl = src.baseUrl;
          try {
            await withTimeout(sess.start(ms, options.plotMode), ms, "Starting R");
          } catch (e) {
            sess.close();
            throw e;
          }
          session = sess;
          preferred = src;
          lastError = null;                 // an earlier URL may have failed: that's fine now
          setStatus("ready", { source: src.label });
          return "ready";
        } catch (e) {
          lastError = errorText(e);
          if (webR) { try { webR.close(); } catch (e2) { /* ignore */ } }
        }
      }
      setStatus("failed", { error: lastError });
      return "failed";
    }

    function load() {
      if (loadPromise && status !== "failed") return loadPromise;
      if (status === "failed" || status === "idle") loadPromise = startSession("load");
      return loadPromise;
    }

    function enqueue(task) {
      var p = queue.then(task, task);
      queue = p.then(function () {}, function () {});
      return p;
    }

    function newResult(checks) {
      var r = {
        ok: true, problem: null, transcript: [], plots: [], hadError: false, style: [],
        message: null, truncated: false, plotCount: 0, setupError: null, durationMs: 0
      };
      if (checks) { r.checks = []; r.passed = false; r.failure = null; }
      return r;
    }

    function setProblem(result, problem, ok) {
      result.problem = problem;
      if (ok === false) result.ok = false;
    }

    function finish(result, checkResults, started) {
      if (result.problem) {
        result.message = result.problem === "timeout"
          ? "R didn't finish within " + Math.round(runTimeout() / 1000) + " seconds, so it was restarted. Look for code that never stops."
          : MESSAGES[result.problem] || null;
      }
      if (hasOwn.call(result, "checks")) {
        result.checks = result.problem ? [] : checkResults || [];
        var failed = null;
        for (var i = 0; i < result.checks.length && !failed; i++) if (!result.checks[i].ok) failed = result.checks[i];
        result.passed = !result.problem && !failed;
        result.failure = result.problem ? result.message : failed ? failed.message : null;
      }
      result.durationMs = Date.now() - started;
      return result;
    }

    async function evaluateChecks(sess, checks, result, tokens, ms) {
      var outcomes = new Array(checks.length);
      var i, c, kind;
      // R-side checks first, while the plots are still open.
      for (i = 0; i < checks.length; i++) {
        c = checks[i];
        kind = checkKind(c);
        try {
          if (kind === "r") {
            // Anything it prints goes to R's console streams and is dropped (see the setup).
            outcomes[i] = await sess.ev("evalRBoolean", "base::isTRUE({\n" + String(c.r) + "\n})", { captureStreams: false }, ms);
          } else if (kind === "exists") {
            var names = asList(c.exists).map(cleanName);
            outcomes[i] = names.length > 0 && await sess.ev("evalRBoolean", existsCode(names), { env: sess.baseEnv }, ms);
          }
        } catch (e) {
          if (isTimeout(e) || sess.closed) throw e;
          outcomes[i] = false;
        }
      }
      return function afterPlots() {
        var lines = result.transcript.filter(function (l) { return l.kind === "out" || l.kind === "err"; });
        var used = usesFrom(tokens);
        return checks.map(function (check, j) {
          var k = checkKind(check);
          var ok = outcomes[j];
          if (ok === undefined) {
            ok = false;
            try {
              if (k === "output") {
                var want = rtrim(check.output);
                ok = lines.some(function (l) { return rtrim(l.text) === want; });
              } else if (k === "outputMatches") {
                var re = new RegExp(String(check.outputMatches));
                ok = lines.some(function (l) { return re.test(l.text); });
              } else if (k === "uses") {
                var want2 = asList(check.uses).map(cleanName);
                ok = want2.length > 0 && want2.every(function (n) { return used[n] === true; });
              } else if (k === "noError") {
                ok = !result.hadError;
              } else if (k === "plot") {
                ok = result.plotCount > 0;
              }
            } catch (e) {
              ok = false;
            }
          }
          return { ok: ok === true, message: failMessage(check) };
        });
      };
    }

    async function runTask(spec, code, checks) {
      var started = Date.now();
      var result = newResult(checks);
      var state = await (loadPromise || load());
      var sess = session;
      if (state !== "ready" || !sess || sess.closed) {
        setProblem(result, "unavailable", false);
        return finish(result, null, started);
      }
      setStatus("busy");
      var ms = runTimeout();
      var restart = false;
      var checkResults = null;
      try {
        await sess.reset(ms);
        var missing = await sess.writeFiles(asList(spec.files), getFile, ms);
        if (missing.length) result.setupError = "Missing data file: " + missing.join(", ");
        if (FILE_DEVICE.test(code) || FILE_DEVICE.test(String(spec.setup || ""))) {
          await sess.repairLazyFiles(ms, loadTimeout());
        }
        var tokens = [];
        try { tokens = await sess.tokens(code, ms); } catch (e) { if (isTimeout(e) || sess.closed) throw e; }
        result.style = styleFrom(tokens, code);
        var setup = normaliseCode(spec.setup);
        if (/\S/.test(setup)) {
          // What the setup prints goes to R's console streams, where nothing is listening (webR's
          // own capture would log it to the JS console: the browser's, or a Node tool's stdout);
          // the sync lets all of it, unfinished lines too, arrive before the code's first line.
          try {
            await sess.ev("evalRVoid", setup, { captureStreams: false }, ms);
          } catch (e) {
            if (isTimeout(e) || sess.closed) throw e;
            result.setupError = (result.setupError ? result.setupError + "; " : "") + "Setup failed: " + errorText(e);
          }
          if (!(await sess.sync(ms))) {
            var silent = new Error("R didn't answer");
            silent.timeout = true;
            throw silent;
          }
        }
        sess.startPlots();
        var outcome = await sess.runLines(code.split("\n"), ms, result);
        var alive = !outcome.timeout;
        if (outcome.timeout) {
          setProblem(result, "timeout", false);
          restart = true;
        } else if (outcome.prompt === CONT) {
          setProblem(result, "incomplete");
          if (!(await sess.escape(ms))) restart = true;
        } else if (outcome.prompt !== TOP) {
          restart = true;                   // the code changed R's prompt: start afresh next time
        }
        var later = null;
        if (checks && !result.problem) later = await evaluateChecks(sess, checks, result, tokens, ms);
        if (sess.closed) alive = false;
        var plots = await sess.collectPlots(ms, alive);
        result.plots = plots.urls;
        result.plotCount = plots.count;
        if (plots.count > plots.urls.length) result.truncated = true;
        if (later) checkResults = later();
      } catch (e) {
        restart = true;
        if (!result.problem || result.problem === "incomplete") {
          setProblem(result, isTimeout(e) || sess.closed ? "timeout" : "unavailable", false);
        }
      } finally {
        sess.stopPlots();
        if (restart || sess.closed) {
          sess.close();
          if (session === sess) session = null;
          loadPromise = startSession("restart");
        } else if (status === "busy") {
          setStatus("ready", { source: preferred ? preferred.label : null });
        }
      }
      return finish(result, checkResults, started);
    }

    function execute(spec, checks) {
      spec = spec && typeof spec === "object" ? spec : {};
      var code = normaliseCode(spec.code);
      if (isBlank(code)) {
        var result = newResult(checks);
        setProblem(result, "blank", false);
        finish(result, null, Date.now());
        result.message = /\S/.test(code) ? MESSAGES.blank : MESSAGES.empty;
        if (checks) result.failure = result.message;
        return Promise.resolve(result);
      }
      return enqueue(function () { return runTask(spec, code, checks); });
    }

    var api = {
      status: function () { return status; },
      onStatus: function (fn) {
        if (typeof fn !== "function") return function () {};
        listeners.push(fn);
        return function () {
          var at = listeners.indexOf(fn);
          if (at !== -1) listeners.splice(at, 1);
        };
      },
      load: load,
      run: function (spec) { return execute(spec, null); },
      check: function (spec) { return execute(spec, asList(spec && spec.checks)); },
      reset: function () {
        return enqueue(function () {
          return Promise.resolve(loadPromise).then(function () {
            loadPromise = startSession("restart");
            return loadPromise;
          });
        });
      },
      close: function () {
        if (session) session.close();
        session = null;
        loadPromise = null;
        setStatus("idle");
      },
      info: function () {
        return {
          status: status,
          source: preferred ? preferred.label : null,
          plotMode: session ? session.plotMode : null,
          error: lastError
        };
      },
      MESSAGES: MESSAGES
    };
    return api;
  }

  FTT.R = createRunner();
  FTT.R.createRunner = createRunner;
  FTT.R._internals = {
    normaliseCode: normaliseCode, isBlank: isBlank, rString: rString, utf8Length: utf8Length,
    base64: base64, parseTokenRows: parseTokenRows, styleFrom: styleFrom, usesFrom: usesFrom,
    failMessage: failMessage, tokensCode: tokensCode, initCode: initCode, RESET_CODE: RESET_CODE,
    ESCAPES: ESCAPES, LIMITS: { lines: MAX_LINES, text: MAX_TEXT, plots: MAX_PLOTS, lineBytes: MAX_LINE_BYTES },
    LAZY_FILES: LAZY_FILES, FILE_DEVICE: FILE_DEVICE
  };
})(typeof window !== "undefined" ? window : globalThis);
