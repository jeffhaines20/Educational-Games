/*
 * Food Truck Tycoon — R on screen (FTT.UI.rconsole).
 *
 *   transcript(lines, opts)          an RStudio-style console transcript (input blue, errors red,
 *                                    tabs and spacing exactly as R printed them)
 *   code(code, opts)                 a static script with line numbers and light R colouring;
 *                                    opts: { broken: n, fixed: n, pickable, onPick(n), label, startLine }
 *   plots(list, opts)                plot images (data URLs from the runner); opts.code (the script
 *                                    that drew them) gives each one alt text; a tap opens it full size
 *   result(runResult, opts)          problem message + transcript + plots for a Run / Check
 *   snippet(code, setup, files, o)   the recorded R 4.3.3 output of a content snippet
 *                                    (FTT.content.output) with a "Run it" fallback
 *   fixedCode(code, line, fix)       code with line `line` replaced by `fix` (verbatim)
 *   status: { get, on(fn) → off, start, label, chip(), waitNote(text), elapsed() }   R loading
 *                                    status for the chip; a slow start shows its seconds and why
 *
 * Every string is set with textContent.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;

  // ------------------------------------------------------------------------------------
  // R status
  // ------------------------------------------------------------------------------------

  var listeners = [];
  var hooked = false;
  var lastStatus = null;
  var lastDetail = null;
  var startRequested = false;
  var loadingSince = null;   // when R started loading (ms), for "12 s so far"
  var tickers = [];
  var tickTimer = null;
  var SLOW_AFTER = 4;        // seconds before a slow start says more

  function runner() {
    var R = FTT.R;
    return R && typeof R.status === "function" ? R : null;
  }

  function get() {
    var R = runner();
    if (!R) return "failed";
    return u.safe(function () { return R.status(); }, "failed") || "idle";
  }

  /** Whole seconds R has been loading (0 when it isn't loading). */
  function elapsed() {
    if (get() !== "loading") return 0;
    if (loadingSince === null) loadingSince = Date.now();
    return Math.max(0, Math.floor((Date.now() - loadingSince) / 1000));
  }

  /** Call fn every second while R is loading. Returns a function that stops it. */
  function onTick(fn) {
    tickers.push(fn);
    if (get() === "loading") startTicking();
    return function () {
      var i = tickers.indexOf(fn);
      if (i >= 0) tickers.splice(i, 1);
    };
  }

  function startTicking() {
    if (tickTimer) return;
    tickTimer = setInterval(function () {
      if (get() !== "loading") { clearInterval(tickTimer); tickTimer = null; }
      tickers.slice().forEach(function (fn) { u.safe(fn); });
    }, 1000);
  }

  function emit(status, detail) {
    lastStatus = status;
    lastDetail = detail || null;
    if (status === "loading") {
      if (loadingSince === null) loadingSince = Date.now();
      startTicking();
    } else {
      loadingSince = null;
    }
    listeners.slice().forEach(function (fn) { u.safe(function () { fn(status, detail || null); }); });
  }

  function hook() {
    if (hooked) return;
    var R = runner();
    if (!R || typeof R.onStatus !== "function") return;
    hooked = true;
    u.safe(function () { R.onStatus(function (status, detail) { emit(status, detail); }); });
  }

  /** Listen for status changes: fn(status, detail). Returns a function that stops listening. */
  function on(fn) {
    hook();
    listeners.push(fn);
    return function () {
      var i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  /** Start loading R in the background (idempotent; never throws or rejects). */
  function start() {
    hook();
    var R = runner();
    if (!R || typeof R.load !== "function") { emit("failed", { reason: "missing" }); return Promise.resolve(false); }
    startRequested = true;
    var p;
    try { p = R.load(); } catch (err) { emit("failed", { reason: "error" }); return Promise.resolve(false); }
    // Some runners only report through the promise; make sure the chip catches up.
    setTimeout(function () { var s = get(); if (s !== lastStatus) emit(s, null); }, 0);
    return Promise.resolve(p).then(function () {
      var s = get();
      if (s !== lastStatus) emit(s, null);
      return s === "ready" || s === "busy";
    }, function () {
      if (get() !== lastStatus) emit(get(), null);
      return false;
    });
  }

  /** Wait until R is ready (starting it if needed). Resolves true (ready) or false (failed). */
  function whenReady() {
    var s = get();
    if (s === "ready") return Promise.resolve(true);
    if (s === "failed") return Promise.resolve(false);
    return new Promise(function (resolve) {
      var off = on(function (status) {
        if (status === "ready" || status === "failed") { off(); resolve(status === "ready"); }
      });
      if (s === "idle") start();
      // Belt and braces: poll in case a status change was missed.
      var timer = setInterval(function () {
        var now = get();
        if (now === "ready" || now === "failed") { clearInterval(timer); off(); resolve(now === "ready"); }
      }, 500);
    });
  }

  var LABELS = {
    idle: "R starts when you need it",
    loading: "Starting R… (downloads once)",
    ready: "R ready",
    busy: "R is running…",
    failed: "R couldn't start"
  };

  function label(status) {
    if (status === "loading" && lastDetail && lastDetail.phase === "restart") return "Restarting R…";
    return LABELS[status] || LABELS.idle;
  }

  /** The chip's short form on a phone: "R" and a mark (its full text stays for screen readers). */
  function shortLabel(status) {
    var mark = status === "ready" ? u.icon("correct") : status === "failed" ? u.icon("wrong") : null;
    return [h("span", null, status === "loading" || status === "busy" ? "R…" : "R"), mark];
  }

  /** A status chip that keeps itself up to date while it is on the page. */
  function chip(opts) {
    opts = opts || {};
    var text = h("span", { class: "rchip-text", role: "status", "aria-live": "polite" });
    var short = h("span", { class: "rchip-short", "aria-hidden": "true" });
    var time = h("span", { class: "rchip-time", "aria-hidden": "true" });
    var dot = h("span", { class: "rchip-dot", "aria-hidden": "true" });
    var el = h("span", { class: "rchip" }, dot, text, short, time);
    var everConnected = false;
    var shownLabel = null;
    function alive() {
      if (everConnected && !el.isConnected) { off(); offTick(); return false; }
      if (el.isConnected) everConnected = true;
      return true;
    }
    function paintTime() {
      var s = elapsed();
      time.textContent = s >= SLOW_AFTER ? " " + s + " s" : "";
      // Only a real change of wording is announced (the seconds are not).
      var l = label(get());
      if (l !== shownLabel) { shownLabel = l; text.textContent = l; }
    }
    function paint(status) {
      if (!alive()) return;
      el.setAttribute("data-status", status);
      shownLabel = label(status);
      text.textContent = shownLabel;
      u.clear(short);
      u.append(short, shortLabel(status));
      paintTime();
      el.title = status === "failed"
        ? "R couldn't start. You can still answer the questions; till tasks offer Try it in RStudio."
        : status === "loading" ? "R runs inside your browser. It downloads once (about 14 MB), then starts quickly." : "";
    }
    var off = on(function (status) { paint(status); });
    var offTick = onTick(function () { if (alive()) paintTime(); });
    paint(get());
    if (opts.start) start();
    return el;
  }

  /**
   * "Starting R…" for the till's console. After a few seconds it says why it's slow (the
   * download) and counts the seconds, so a slow connection doesn't look like a frozen game.
   */
  function waitNote(text) {
    var more = h("span", { class: "wait-more" });
    var time = h("span", { class: "wait-time", "aria-hidden": "true" });
    var el = h("p", { class: "console-hint console-wait" },
      h("span", { class: "spinner", "aria-hidden": "true" }),
      h("span", { class: "wait-text" }, h("span", null, text || "Starting R…"), more, time));
    var connected = false;
    var told = false;
    function paint() {
      if (connected && !el.isConnected) { stop(); return; }
      if (el.isConnected) connected = true;
      var s = elapsed();
      if (s < SLOW_AFTER || get() !== "loading") { time.textContent = ""; return; }
      if (!told) {
        told = true;
        more.textContent = " R runs inside your browser and downloads once (about 14 MB), so the first start can take a minute on a slow connection.";
        u.announce("R is still downloading. The first start can take a minute.");
      }
      time.textContent = " " + s + " s so far.";
    }
    var stop = onTick(paint);
    paint();
    return el;
  }

  // ------------------------------------------------------------------------------------
  // Light R colouring for static code (keywords, strings, numbers, comments, calls, blanks)
  // ------------------------------------------------------------------------------------

  var KEYWORDS = { "function": 1, "if": 1, "else": 1, "for": 1, "while": 1, "repeat": 1, "in": 1, "next": 1, "break": 1, "return": 1 };
  var CONSTANTS = { "TRUE": 1, "FALSE": 1, "NA": 1, "NULL": 1, "Inf": 1, "NaN": 1, "NA_integer_": 1, "NA_real_": 1, "NA_character_": 1 };

  /** Split one line of R into [{ cls, text }] tokens (approximate; for display only). */
  function tokens(line) {
    var out = [];
    var i = 0;
    var n = line.length;
    function push(cls, text) {
      if (!text) return;
      var last = out[out.length - 1];
      if (last && last.cls === cls && !cls) last.text += text;
      else out.push({ cls: cls, text: text });
    }
    while (i < n) {
      var ch = line.charAt(i);
      var rest = line.slice(i);
      var m;
      if (rest.indexOf("___") === 0) { push("tok-blank", "___"); i += 3; continue; }
      if (ch === "#") { push("tok-comment", rest); break; }
      if (ch === '"' || ch === "'") {
        var j = i + 1;
        while (j < n && line.charAt(j) !== ch) { if (line.charAt(j) === "\\") j++; j++; }
        push("tok-string", line.slice(i, Math.min(n, j + 1)));
        i = Math.min(n, j + 1);
        continue;
      }
      if ((m = /^(?:\d+\.?\d*(?:[eE][+-]?\d+)?L?|\.\d+(?:[eE][+-]?\d+)?)/.exec(rest)) && !/[A-Za-z._]/.test(line.charAt(i - 1) || "")) {
        push("tok-number", m[0]); i += m[0].length; continue;
      }
      if ((m = /^[A-Za-z.][A-Za-z0-9._]*/.exec(rest)) || (m = /^`[^`]*`/.exec(rest))) {
        var word = m[0];
        var after = line.slice(i + word.length);
        if (KEYWORDS[word]) push("tok-keyword", word);
        else if (CONSTANTS[word]) push("tok-constant", word);
        else if (/^\s*\(/.test(after)) push("tok-call", word);
        else push("", word);
        i += word.length;
        continue;
      }
      if ((m = /^(<<-|<-|->>|->|\|>|%[^%]*%|==|!=|<=|>=|&&|\|\|)/.exec(rest))) { push("tok-op", m[0]); i += m[0].length; continue; }
      push("", ch);
      i += 1;
    }
    return out;
  }

  function colourLine(line) {
    var frag = document.createDocumentFragment();
    tokens(line).forEach(function (t) {
      if (t.cls) frag.appendChild(h("span", { class: t.cls }, t.text));
      else frag.appendChild(document.createTextNode(t.text));
    });
    return frag;
  }

  // ------------------------------------------------------------------------------------
  // Views
  // ------------------------------------------------------------------------------------

  /**
   * A static script. opts: { broken, fixed, pickable, onPick(line, button), label, wrong: [lines],
   * caption, className }. Pickable lines are real buttons (keyboard and screen readers).
   */
  function code(src, opts) {
    opts = opts || {};
    var lines = String(src == null ? "" : src).split("\n");
    var wrong = opts.wrong || [];
    var list = h("div", { class: "code-lines" });
    lines.forEach(function (text, idx) {
      var n = idx + 1;
      var state = n === opts.broken ? "is-broken" : n === opts.fixed ? "is-fixed" : wrong.indexOf(n) >= 0 ? "is-wrong" : null;
      var badge = n === opts.broken ? h("span", { class: "line-badge badge-broken" }, "breaks here")
        : n === opts.fixed ? h("span", { class: "line-badge badge-fixed" }, "fixed")
          : wrong.indexOf(n) >= 0 ? h("span", { class: "line-badge badge-ok" }, "not this one") : null;
      var inner = [h("span", { class: "ln", "aria-hidden": "true" }, String(n)),
        h("span", { class: "lc" }, text ? colourLine(text) : "\u200b"), badge];
      if (opts.pickable && text.trim() && state !== "is-wrong") {
        var spoken = "Line " + n + ": " + (text.trim() || "blank");
        list.appendChild(h("button", {
          type: "button", class: ["code-line", "code-line-pick", state], "data-line": String(n), "aria-label": spoken,
          on: { click: function (e) { if (opts.onPick) opts.onPick(n, e.currentTarget); } }
        }, inner));
      } else {
        list.appendChild(h("div", { class: ["code-line", state], "data-line": String(n) }, inner));
      }
    });
    return h("div", {
      class: ["code-view", opts.className, opts.pickable ? "is-pickable" : null],
      role: opts.pickable ? "group" : null,
      "aria-label": opts.label || (opts.pickable ? "Script lines: pick the line that breaks" : "R code")
    }, opts.caption ? h("div", { class: "code-caption" }, opts.caption) : null, list);
  }

  /** An R console transcript: [{ kind: input|cont|out|err, text }]. */
  function transcript(lines, opts) {
    opts = opts || {};
    var pre = h("pre", { class: "console-transcript" + (opts.className ? " " + opts.className : ""), tabindex: opts.focusable ? "0" : null, "aria-label": opts.label || "R console output" });
    var list = Array.isArray(lines) ? lines : [];
    if (!list.length) {
      pre.appendChild(h("span", { class: "c-line c-empty" }, opts.emptyText || "(nothing printed)"));
      return pre;
    }
    list.forEach(function (line, i) {
      var kind = line && typeof line.kind === "string" ? line.kind : "out";
      var text = line && line.text !== undefined && line.text !== null ? String(line.text) : "";
      var cls = kind === "input" || kind === "cont" ? "c-in" : kind === "err" ? (/^\s*Warning/.test(text) || (i > 0 && list[i - 1] && list[i - 1].kind === "err" && /^Warning/.test(String(list[i - 1].text)) && /^\s/.test(text)) ? "c-err c-warn" : "c-err") : "c-out";
      pre.appendChild(h("span", { class: "c-line " + cls }, text + "\n"));
    });
    return pre;
  }

  // Functions that start a new chart, and functions that add to the chart already drawn.
  var NEW_PLOT = /^(plot|hist|barplot|boxplot|pie|dotchart|stripchart|mosaicplot|spineplot|pairs|coplot|curve|matplot|image|contour|filled\.contour|persp|qqnorm|sunflowerplot|symbols|smoothScatter|heatmap|plot\.new|plot\.default)$/;
  var ADD_PLOT = /^(lines|points|abline|text|legend|title|axis|mtext|grid|polygon|rect|segments|arrows|box|rug|qqline|matlines|matpoints)$/;

  /** Top-level statements of a script (a call spread over lines counts once), comments removed. */
  function statements(src) {
    var out = [];
    var buf = "";
    var depth = 0;
    String(src == null ? "" : src).split("\n").forEach(function (line) {
      var code = line.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|#.*$/g, function (m, str) { return str || ""; });
      var bare = code.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "");
      buf += (buf ? " " : "") + code.trim();
      depth = Math.max(0, depth + (bare.match(/[([{]/g) || []).length - (bare.match(/[)\]}]/g) || []).length);
      if (depth === 0 && buf.trim()) { out.push(buf.replace(/\s+/g, " ").trim()); buf = ""; }
    });
    if (buf.trim()) out.push(buf.replace(/\s+/g, " ").trim());
    return out;
  }

  /** "new" if a statement draws a chart, "add" if it adds to one, else null. */
  function plotKind(stmt) {
    var bare = stmt.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "\"\"");
    var re = /(^|[^A-Za-z0-9._$@])([A-Za-z.][A-Za-z0-9._]*)\s*\(/g;
    var m, kind = null;
    while ((m = re.exec(bare))) {
      if (NEW_PLOT.test(m[2])) return "new";
      if (ADD_PLOT.test(m[2])) kind = "add";
    }
    return kind;
  }

  function clip(text, n) { return text.length > n ? text.slice(0, n - 1) + "…" : text; }

  /**
   * Alt text for each chart a script drew: the line of code that drew it (and what was added to
   * it), so a screen reader hears what the chart is of. Falls back to a plain description.
   */
  function plotAlts(code, count) {
    var charts = [];
    statements(code).forEach(function (s) {
      var kind = plotKind(s);
      if (kind === "new") charts.push({ main: s, extra: [] });
      else if (kind === "add" && charts.length) charts[charts.length - 1].extra.push(s);
    });
    var describe = function (c) { return clip(c.main, 160) + (c.extra.length ? ", then " + clip(c.extra.join("; "), 120) : ""); };
    var out = [];
    for (var i = 0; i < count; i++) {
      if (charts.length === count) out.push("Chart drawn by R from: " + describe(charts[i]));
      else if (count === 1 && charts.length) out.push("Chart drawn by R from: " + clip(charts.map(describe).join("; "), 300));
      else out.push(null);
    }
    return out;
  }

  /** A small "expand" mark for the full-size button (drawn here: no icon licence needed). */
  function expandMark() {
    return u.svg("svg", { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true", focusable: "false" },
      u.svg("path", { d: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }));
  }

  /** A chart at full size (720 × 540, as R drew it), in a dialog that scrolls on a small screen. */
  function openPlot(src, alt) {
    var D = UI.dialogs;
    if (!D) return;
    var img = h("img", { src: src, alt: alt, width: "720", height: "540", class: "plot-full-img" });
    D.open({
      title: "Chart",
      icon: "plot",
      size: "lg",
      className: "modal-plot",
      body: h("div", null,
        h("div", { class: "plot-full", tabindex: "0", role: "group", "aria-label": "The chart at full size (scrolls)" }, img),
        h("p", { class: "plot-full-note" }, "On a small screen, drag to see the whole chart; turning the phone sideways shows more of it.")),
      actions: [{ label: "Close", kind: "primary" }]
    });
  }

  /** Plot images. opts: { alt, code (the script that drew them: used for the alt text), className } */
  function plots(list, opts) {
    opts = opts || {};
    var arr = Array.isArray(list) ? list.filter(function (p) { return typeof p === "string" && /^data:image\//.test(p); }) : [];
    if (!arr.length) return null;
    var alts = opts.code ? plotAlts(opts.code, arr.length) : [];
    return h("div", { class: "plots" + (opts.className ? " " + opts.className : "") }, arr.map(function (src, i) {
      var alt = (alts[i] || opts.alt || "Chart drawn by R") + (arr.length > 1 ? " (" + (i + 1) + " of " + arr.length + ")" : "");
      // Width and height reserve the chart's space before it decodes (so scrolling to it works).
      var img = h("img", { src: src, alt: alt, width: "720", height: "540", decoding: "async" });
      return h("figure", { class: "plot" },
        h("button", { type: "button", class: "plot-open", title: "Open the chart full size", on: { click: function () { openPlot(src, alt); } } },
          img,
          h("span", { class: "plot-zoom" }, expandMark(), h("span", { class: "plot-zoom-text" }, "Full size"))));
    }));
  }

  var PROBLEMS = {
    blank: "The script still has a ___ blank. Replace it with your own code, then try again.",
    incomplete: "The code isn't finished: a bracket or quote is still open.",
    timeout: "R took too long to answer, so the till restarted R. Check for code that never finishes, then try again.",
    unavailable: "R isn't available right now. You can still try this task in RStudio."
  };

  function problemText(problem) {
    return PROBLEMS[problem] || "R couldn't run this code.";
  }

  /** A Run / Check result: problem banner, transcript and plots. opts: { emptyText, plotAlt, code, plots: false } */
  function result(res, opts) {
    opts = opts || {};
    var box = h("div", { class: "run-result" });
    if (!res) return box;
    if (res.problem) {
      box.appendChild(h("p", { class: "run-problem", role: "alert" }, u.icon("warn"), h("span", null, problemText(res.problem))));
    }
    if (res.problem !== "blank" && res.problem !== "unavailable") {
      box.appendChild(transcript(res.transcript, { emptyText: opts.emptyText || "(the script ran; nothing was printed)" }));
    }
    if (opts.plots !== false) {
      var pics = plots(res.plots, { alt: opts.plotAlt, code: opts.code });
      if (pics) box.appendChild(pics);
    }
    return box;
  }

  /** code with line `line` (1-based) replaced verbatim by `fix` (DESIGN §6.5). */
  function fixedCode(src, line, fix) {
    var lines = String(src == null ? "" : src).split("\n");
    if (line >= 1 && line <= lines.length) lines[line - 1] = String(fix);
    return lines.join("\n");
  }

  /** The recorded output of a content snippet, or null. */
  function recorded(src, setup, files) {
    var c = FTT.content;
    if (!c || typeof c.output !== "function") return null;
    return u.safe(function () { return c.output(src, setup, files); }, null);
  }

  /** Input lines for code that has no recorded output yet ("> x" / "+ y"). */
  function echo(src) {
    var out = [];
    var depth = 0;
    String(src == null ? "" : src).split("\n").forEach(function (line) {
      out.push({ kind: depth > 0 ? "cont" : "input", text: (depth > 0 ? "+ " : "> ") + line });
      var stripped = line.replace(/#.*$/, "").replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/g, "");
      depth += (stripped.match(/[({[]/g) || []).length - (stripped.match(/[)}\]]/g) || []).length;
      if (depth < 0) depth = 0;
    });
    return out;
  }

  /**
   * The output of a snippet as R 4.3.3 prints it (from FTT.OUTPUTS). Plots are drawn live by
   * the runner ("Run it to see the chart"); a snippet with no recorded output offers "Run it".
   * opts: { label, live (always offer Run it), className }
   */
  function snippet(src, setup, files, opts) {
    opts = opts || {};
    var out = recorded(src, setup, files);
    var box = h("div", { class: "snippet" + (opts.className ? " " + opts.className : "") });
    var body = h("div", { class: "snippet-body" });
    box.appendChild(body);
    var needsRun = !out || (out.plots > 0);
    body.appendChild(transcript(out ? out.transcript : echo(src), { label: opts.label }));
    if (!needsRun && !opts.live) return box;
    var note = h("p", { class: "snippet-note" }, !out ? "This output hasn't been recorded yet." : "This code draws a chart.");
    var btn = u.button(out && out.plots > 0 ? "Run it to see the chart" : "Run it", { kind: "ghost", size: "sm", icon: "run" });
    var row = h("div", { class: "snippet-run" }, note, btn);
    box.appendChild(row);
    btn.addEventListener("click", function () {
      var R = runner();
      if (!R || typeof R.run !== "function") { note.textContent = "R isn't available here."; return; }
      btn.disabled = true;
      u.setLabel(btn, get() === "ready" ? "Running…" : "Starting R…");
      whenReady().then(function (ok) {
        if (!ok) { note.textContent = "R couldn't start, so this can't run here."; btn.disabled = false; u.setLabel(btn, "Try again"); return null; }
        u.setLabel(btn, "Running…");
        return Promise.resolve(R.run({ code: src, setup: setup, files: files })).then(function (res) {
          u.clear(body);
          body.appendChild(result(res, { code: src }));
          u.remove(row);
        });
      }).catch(function () {
        note.textContent = "R couldn't run this code.";
        btn.disabled = false;
        u.setLabel(btn, "Try again");
      });
    });
    return box;
  }

  UI.rconsole = {
    transcript: transcript,
    code: code,
    plots: plots,
    result: result,
    snippet: snippet,
    recorded: recorded,
    echo: echo,
    fixedCode: fixedCode,
    problemText: problemText,
    tokens: tokens,
    plotAlts: plotAlts,
    openPlot: openPlot,
    status: {
      get: get, on: on, start: start, whenReady: whenReady, label: label, chip: chip, waitNote: waitNote, elapsed: elapsed,
      requested: function () { return startRequested; }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
