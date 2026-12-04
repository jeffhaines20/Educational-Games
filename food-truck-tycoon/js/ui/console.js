/*
 * Food Truck Tycoon — R on screen (FTT.UI.rconsole).
 *
 *   transcript(lines, opts)          an RStudio-style console transcript (input blue, errors red,
 *                                    tabs and spacing exactly as R printed them)
 *   code(code, opts)                 a static script with line numbers and light R colouring;
 *                                    opts: { broken: n, fixed: n, pickable, onPick(n), label, startLine }
 *   plots(list, opts)                plot images (data URLs from the runner)
 *   result(runResult, opts)          problem message + transcript + plots for a Run / Check
 *   snippet(code, setup, files, o)   the recorded R 4.3.3 output of a content snippet
 *                                    (FTT.content.output) with a "Run it" fallback
 *   fixedCode(code, line, fix)       code with line `line` replaced by `fix` (verbatim)
 *   status: { get, on(fn) → off, start, label, chip() }   R loading status for the chip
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

  function runner() {
    var R = FTT.R;
    return R && typeof R.status === "function" ? R : null;
  }

  function get() {
    var R = runner();
    if (!R) return "failed";
    return u.safe(function () { return R.status(); }, "failed") || "idle";
  }

  function emit(status, detail) {
    lastStatus = status;
    lastDetail = detail || null;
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
    return LABELS[status] || LABELS.idle;
  }

  /** A status chip that keeps itself up to date while it is on the page. */
  function chip(opts) {
    opts = opts || {};
    var text = h("span", { class: "rchip-text" });
    var dot = h("span", { class: "rchip-dot", "aria-hidden": "true" });
    var el = h("span", { class: "rchip", role: "status", "aria-live": "polite" }, dot, text);
    var everConnected = false;
    function paint(status) {
      if (everConnected && !el.isConnected) { off(); return; }
      if (el.isConnected) everConnected = true;
      el.setAttribute("data-status", status);
      text.textContent = label(status);
      el.title = status === "failed"
        ? "R couldn't start. You can still answer the questions; till tasks offer Try it in RStudio."
        : status === "loading" ? "R runs inside your browser. It downloads once, then starts quickly." : "";
    }
    var off = on(function (status) { paint(status); });
    paint(get());
    if (opts.start) start();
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

  /** Plot images. */
  function plots(list, opts) {
    opts = opts || {};
    var arr = Array.isArray(list) ? list.filter(function (p) { return typeof p === "string" && /^data:image\//.test(p); }) : [];
    if (!arr.length) return null;
    return h("div", { class: "plots" + (opts.className ? " " + opts.className : "") }, arr.map(function (src, i) {
      return h("figure", { class: "plot" },
        h("img", { src: src, alt: (opts.alt || "Chart drawn by R") + (arr.length > 1 ? " (" + (i + 1) + " of " + arr.length + ")" : ""), loading: "lazy" }));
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

  /** A Run / Check result: problem banner, transcript and plots. opts: { emptyText, plotAlt, plots: false } */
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
      var pics = plots(res.plots, { alt: opts.plotAlt });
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
          body.appendChild(result(res));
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
    status: { get: get, on: on, start: start, whenReady: whenReady, label: label, chip: chip, requested: function () { return startRequested; } }
  };
})(typeof window !== "undefined" ? window : globalThis);
