/*
 * Food Truck Tycoon — the till's script editor (FTT.UI.Editor).
 *
 * CodeMirror 5 with R highlighting (loaded on demand from cdnjs, FTT.config.codeMirror.url)
 * when it can be loaded; otherwise a plain <textarea> with line numbers, Tab indentation,
 * auto-indent and the `___` blanks highlighted behind the text. An editor created before
 * CodeMirror has arrived starts as a textarea and upgrades itself in place.
 *
 *   var ed = FTT.UI.Editor.create(host, { value, label, onChange(code), onRun(), onCheck(), readOnly });
 *   ed.getValue() / setValue(code) / focus() / goToLine(n) / markLine(n, "error") / clearMarks()
 *   ed.firstBlank() → { line, ch } | null / selectFirstBlank() / refresh() / destroy()
 *
 * Keyboard: Tab / Shift+Tab indent by two spaces (R style), Ctrl/⌘+Enter runs the script,
 * Ctrl/⌘+Shift+Enter checks it (as RStudio's "source" shortcut runs the whole file), Ctrl/⌘+/
 * toggles comments, Esc then Tab moves focus out of the editor (to Run and Check).
 * The plain editor is used with ?editor=plain, FTT.config.codeEditor = "plain", or the
 * "Plain text editor" setting.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;

  var DEFAULT_BASE = "https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/";
  var ADDONS = ["mode/r/r.min.js", "addon/edit/matchbrackets.min.js", "addon/edit/closebrackets.min.js"];
  var IS_MAC = /Mac|iPhone|iPad|iPod/.test((global.navigator && (navigator.platform || navigator.userAgent)) || "");
  var MOD = IS_MAC ? "⌘" : "Ctrl";
  var INDENT = 2;
  var BLANK = "___";

  var loadPromise = null;
  var live = []; // editors waiting to upgrade

  function wantsPlain() {
    var conf = FTT.config || {};
    if (conf.codeEditor === "plain") return true;
    if (u.settings().plainEditor === true) return true;
    try { return /[?&]editor=plain\b/i.test(global.location.search); } catch (err) { return false; }
  }

  function baseURL() {
    var conf = FTT.config || {};
    var base = conf.codeMirror && typeof conf.codeMirror.url === "string" && conf.codeMirror.url ? conf.codeMirror.url : DEFAULT_BASE;
    return base.charAt(base.length - 1) === "/" ? base : base + "/";
  }

  function loadScript(src, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var el = document.createElement("script");
      el.src = src;
      el.async = false;
      el.onload = function () { if (!done) { done = true; resolve(); } };
      el.onerror = function () { if (!done) { done = true; reject(new Error("failed: " + src)); } };
      setTimeout(function () { if (!done) { done = true; reject(new Error("timeout: " + src)); } }, timeoutMs || 15000);
      document.head.appendChild(el);
    });
  }

  function loadStylesheet(href, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var el = document.createElement("link");
      el.rel = "stylesheet";
      el.href = href;
      el.onload = function () { if (!done) { done = true; resolve(); } };
      el.onerror = function () { if (!done) { done = true; reject(new Error("failed: " + href)); } };
      setTimeout(function () { if (!done) { done = true; reject(new Error("timeout: " + href)); } }, timeoutMs || 15000);
      // Before our own stylesheet, so the till's theme wins.
      var ours = document.querySelector('link[href$="css/style.css"], style[data-inlined$="style.css"]');
      if (ours && ours.parentNode) ours.parentNode.insertBefore(el, ours);
      else document.head.appendChild(el);
    });
  }

  /** Load CodeMirror once. Resolves true when it is ready, false if it can't be used. */
  function loadCodeMirror() {
    if (loadPromise) return loadPromise;
    if (wantsPlain()) { loadPromise = Promise.resolve(false); return loadPromise; }
    if (global.CodeMirror && global.CodeMirror.modes && global.CodeMirror.modes.r) {
      loadPromise = Promise.resolve(true);
      return loadPromise;
    }
    var base = baseURL();
    var css = loadStylesheet(base + "codemirror.min.css");
    var js = (global.CodeMirror ? Promise.resolve() : loadScript(base + "codemirror.min.js")).then(function () {
      if (!global.CodeMirror) throw new Error("CodeMirror missing");
      return Promise.all(ADDONS.map(function (file) {
        return loadScript(base + file).catch(function () { return null; });
      }));
    });
    loadPromise = Promise.all([css, js]).then(function () { return !!global.CodeMirror; }, function () { return false; })
      .then(function (ok) {
        if (ok) live.slice().forEach(function (ed) { u.safe(function () { ed._upgrade(); }); });
        return ok;
      });
    return loadPromise;
  }

  // --------------------------------------------------------------------------
  // Shared helpers
  // --------------------------------------------------------------------------

  function commentToggleLines(lines) {
    var nonEmpty = lines.filter(function (l) { return l.trim() !== ""; });
    if (!nonEmpty.length) return lines;
    var allCommented = nonEmpty.every(function (l) { return /^\s*#/.test(l); });
    if (allCommented) return lines.map(function (l) { return l.replace(/^(\s*)# ?/, "$1"); });
    var indent = Math.min.apply(null, nonEmpty.map(function (l) { return l.match(/^ */)[0].length; }));
    return lines.map(function (l) { return l.trim() === "" ? l : l.slice(0, indent) + "# " + l.slice(indent); });
  }

  /** The first `___` blank in some code: { line (1-based), ch, index } or null. */
  function findBlank(code) {
    var index = String(code).indexOf(BLANK);
    if (index < 0) return null;
    var before = String(code).slice(0, index);
    var line = before.split("\n").length;
    return { line: line, ch: index - (before.lastIndexOf("\n") + 1), index: index };
  }

  /** Spaces to add after a line that opens a block or an unfinished call. */
  function extraIndentAfter(line) {
    var code = line.replace(/#.*$/, "").replace(/\s+$/, "");
    return /[{(\[]$/.test(code) || /(<-|=|\+|-|\*|\/|,|&|\||%[^%]*%|\|>)$/.test(code) ? INDENT : 0;
  }

  // --------------------------------------------------------------------------
  // CodeMirror implementation
  // --------------------------------------------------------------------------

  function createCodeMirror(surface, opts, hooks) {
    var CM = global.CodeMirror;
    var escaped = false;
    var marks = [];
    var hasR = !!(CM.modes && CM.modes.r);

    function run() { if (hooks.onRun) hooks.onRun(); }
    function check() { if (hooks.onCheck) hooks.onCheck(); }

    function toggleComment(cm) {
      var from = cm.getCursor("from"), to = cm.getCursor("to");
      var last = to.line;
      if (to.ch === 0 && last > from.line) last -= 1;
      var lines = [];
      for (var i = from.line; i <= last; i++) lines.push(cm.getLine(i));
      var next = commentToggleLines(lines);
      cm.operation(function () {
        for (var j = 0; j < next.length; j++) {
          if (next[j] !== lines[j]) cm.replaceRange(next[j], { line: from.line + j, ch: 0 }, { line: from.line + j, ch: lines[j].length }, "+comment");
        }
      });
    }

    var bindings = {
      Tab: function (ed) {
        if (ed.somethingSelected()) ed.indentSelection("add");
        else ed.execCommand("insertSoftTab");
      },
      "Shift-Tab": function (ed) { ed.indentSelection("subtract"); },
      Esc: function () { escaped = true; if (hooks.onEscape) hooks.onEscape(); },
      "Ctrl-Enter": run,
      "Cmd-Enter": run,
      "Shift-Ctrl-Enter": check,
      "Shift-Cmd-Enter": check,
      "Ctrl-/": toggleComment,
      "Cmd-/": toggleComment,
      Backspace: function (ed) {
        if (ed.somethingSelected()) return CM.Pass;
        var cur = ed.getCursor();
        var before = ed.getLine(cur.line).slice(0, cur.ch);
        if (before.length && /^ +$/.test(before)) {
          var n = before.length % INDENT || INDENT;
          ed.replaceRange("", { line: cur.line, ch: cur.ch - n }, cur, "+delete");
          return undefined;
        }
        return CM.Pass;
      }
    };
    // Right after Esc, Tab / Shift-Tab map to `false` ("not handled") so the browser moves
    // focus out of the editor (CodeMirror.Pass would fall through and insert a tab).
    var extraKeys = {
      call: function (key) {
        if (escaped && (key === "Tab" || key === "Shift-Tab")) { escaped = false; return false; }
        return Object.prototype.hasOwnProperty.call(bindings, key) ? bindings[key] : undefined;
      }
    };

    var cm = CM(surface, {
      value: opts.value || "",
      mode: hasR ? "r" : "text/plain",
      theme: "till",
      lineNumbers: true,
      indentUnit: INDENT,
      tabSize: INDENT,
      indentWithTabs: false,
      smartIndent: true,
      electricChars: true,
      matchBrackets: true,
      autoCloseBrackets: true,
      lineWrapping: false,
      viewportMargin: Infinity,
      gutters: ["CodeMirror-linenumbers", "till-marks"],
      inputStyle: "contenteditable",
      screenReaderLabel: opts.label || "R script",
      spellcheck: false,
      autocorrect: false,
      autocapitalize: false,
      readOnly: !!opts.readOnly,
      extraKeys: extraKeys
    });
    // Blanks: an overlay that marks every ___ (class cm-blank).
    u.safe(function () {
      cm.addOverlay({
        token: function (stream) {
          if (stream.match(BLANK)) return "blank";
          while (stream.next() != null && !stream.match(BLANK, false)) { /* skip */ }
          return null;
        }
      });
    });

    cm.on("keydown", function (ed, e) {
      if (e.key !== "Escape" && e.key !== "Tab" && e.key !== "Shift") escaped = false;
    });
    cm.on("blur", function () { escaped = false; if (hooks.onBlur) hooks.onBlur(); });
    cm.on("focus", function () { if (hooks.onFocus) hooks.onFocus(); });
    cm.on("change", function (ed, change) {
      if (marks.length) {
        var fromLine = change.from.line, toLine = change.from.line + Math.max(change.text.length - 1, change.to.line - change.from.line);
        marks = marks.filter(function (m) {
          var ln = ed.getLineNumber(m.handle);
          if (ln === null || (ln >= fromLine && ln <= toLine)) {
            if (ln !== null) {
              ed.removeLineClass(m.handle, "wrap", "cm-till-line-" + m.kind);
              ed.setGutterMarker(m.handle, "till-marks", null);
            }
            return false;
          }
          return true;
        });
      }
      if (hooks.onChange) hooks.onChange(ed.getValue());
    });
    // An editor built before its panel is on the page measures a zero-width gutter, so
    // measure again once it has a real width (and whenever the width changes).
    var resizeObs = null;
    u.safe(function () {
      if (typeof global.ResizeObserver !== "function") return;
      var lastW = 0, queued = false;
      resizeObs = new global.ResizeObserver(function (entries) {
        var w = entries && entries[0] ? Math.round(entries[0].contentRect.width) : 0;
        if (!w || w === lastW || queued) return;
        lastW = w;
        queued = true;
        (global.requestAnimationFrame || setTimeout)(function () {
          queued = false;
          if (cm.getWrapperElement().isConnected) cm.refresh();
        });
      });
      resizeObs.observe(cm.getWrapperElement());
    });
    var input = cm.getInputField();
    if (input) {
      if (hooks.describedBy) input.setAttribute("aria-describedby", hooks.describedBy);
      input.setAttribute("role", "textbox");
      input.setAttribute("aria-multiline", "true");
    }

    return {
      kind: "codemirror",
      cm: cm,
      getValue: function () { return cm.getValue(); },
      setValue: function (value) { cm.setValue(String(value == null ? "" : value)); cm.clearHistory(); },
      replaceAll: function (value) {
        var last = cm.lastLine();
        cm.replaceRange(String(value == null ? "" : value), { line: cm.firstLine(), ch: 0 }, { line: last, ch: cm.getLine(last).length }, "+replace");
        cm.setCursor({ line: 0, ch: 0 });
      },
      focus: function () { cm.focus(); },
      hasFocus: function () { return cm.hasFocus(); },
      refresh: function () { cm.refresh(); },
      setReadOnly: function (on) { cm.setOption("readOnly", !!on); },
      getSelectionIndex: function () { return [cm.indexFromPos(cm.getCursor("from")), cm.indexFromPos(cm.getCursor("to"))]; },
      setSelectionIndex: function (start, end) { cm.setSelection(cm.posFromIndex(start), cm.posFromIndex(end)); },
      lineCount: function () { return cm.lineCount(); },
      goToLine: function (line) {
        var idx = Math.max(0, Math.min(cm.lineCount() - 1, line - 1));
        var text = cm.getLine(idx) || "";
        cm.focus();
        cm.setCursor({ line: idx, ch: text.length - text.replace(/^\s+/, "").length });
        cm.scrollIntoView({ line: idx, ch: 0 }, 60);
      },
      markLine: function (line, kind) {
        var idx = line - 1;
        if (idx < 0 || idx >= cm.lineCount()) return false;
        var handle = cm.addLineClass(idx, "wrap", "cm-till-line-" + kind);
        cm.setGutterMarker(idx, "till-marks", h("span", { class: "till-gutter-mark " + kind, title: "R stopped near this line" }));
        marks.push({ handle: handle, kind: kind });
        return true;
      },
      clearMarks: function () {
        marks.forEach(function (m) {
          if (cm.getLineNumber(m.handle) !== null) cm.removeLineClass(m.handle, "wrap", "cm-till-line-" + m.kind);
        });
        cm.clearGutter("till-marks");
        marks = [];
      },
      markedLines: function () {
        return marks.map(function (m) { return { line: (cm.getLineNumber(m.handle) || 0) + 1, kind: m.kind }; });
      },
      destroy: function () {
        var wrapper = cm.getWrapperElement();
        if (resizeObs) u.safe(function () { resizeObs.disconnect(); });
        stopCodeMirror(cm);
        u.remove(wrapper);
      }
    };
  }

  /** Stop CodeMirror's timers so a removed editor doesn't linger in memory. */
  function stopCodeMirror(cm) {
    function noop() {}
    u.safe(function () { cm.setOption("extraKeys", null); });
    u.safe(function () {
      var d = cm.display || {};
      clearInterval(d.blinker);
      if (d.input) clearTimeout(d.input.readDOMTimeout);
      var sb = d.scrollbars || {};
      [sb.disableHoriz, sb.disableVert, d.input && d.input.polling, cm.state && cm.state.highlight].forEach(function (t) {
        if (!t) return;
        if (t.id) clearTimeout(t.id);
        t.id = 0;
        t.f = noop;
      });
    });
  }

  // --------------------------------------------------------------------------
  // Plain <textarea> implementation (no CDN needed)
  // --------------------------------------------------------------------------

  function createPlain(surface, opts, hooks) {
    var escaped = false;
    var marks = [];
    var lastCount = -1;
    var ta = h("textarea", {
      class: "plain-input",
      spellcheck: "false",
      autocapitalize: "off",
      autocomplete: "off",
      autocorrect: "off",
      wrap: "off",
      "aria-label": opts.label || "R script",
      "aria-describedby": hooks.describedBy || null,
      "aria-multiline": "true",
      readonly: opts.readOnly ? true : null
    });
    ta.value = opts.value || "";
    var gutterInner = h("div", { class: "plain-gutter-inner" });
    var gutter = h("div", { class: "plain-gutter", "aria-hidden": "true" }, gutterInner);
    var backdropInner = h("div", { class: "plain-backdrop-inner" });
    var backdrop = h("div", { class: "plain-backdrop", "aria-hidden": "true" }, backdropInner);
    var marksLayer = h("div", { class: "plain-marks", "aria-hidden": "true" });
    var main = h("div", { class: "plain-main" }, marksLayer, backdrop, ta);
    var root = h("div", { class: "plain-editor" }, gutter, main);
    surface.appendChild(root);

    function renumber() {
      var count = ta.value.split("\n").length;
      if (count === lastCount) return;
      lastCount = count;
      var nums = [];
      for (var i = 1; i <= count; i++) nums.push(i);
      gutterInner.textContent = nums.join("\n");
    }

    /** Draw the text behind the (transparent) textarea with every ___ highlighted. */
    function paintBackdrop() {
      u.clear(backdropInner);
      var parts = ta.value.split(BLANK);
      parts.forEach(function (part, i) {
        if (part) backdropInner.appendChild(document.createTextNode(part));
        if (i < parts.length - 1) backdropInner.appendChild(h("mark", { class: "blank-mark" }, BLANK));
      });
      backdropInner.appendChild(document.createTextNode("\n"));
    }

    function syncScroll() {
      var y = -ta.scrollTop, x = -ta.scrollLeft;
      gutterInner.style.transform = "translateY(" + y + "px)";
      marksLayer.style.transform = "translateY(" + y + "px)";
      backdropInner.style.transform = "translate(" + x + "px, " + y + "px)";
    }

    function metrics() {
      var style = getComputedStyle(ta);
      var lineHeight = parseFloat(style.lineHeight);
      if (!isFinite(lineHeight)) lineHeight = parseFloat(style.fontSize) * 1.55;
      return { lineHeight: lineHeight, top: parseFloat(style.paddingTop) || 0 };
    }

    function drawMarks() {
      u.clear(marksLayer);
      var m = metrics();
      marks.forEach(function (mark) {
        marksLayer.appendChild(h("div", {
          class: "plain-mark " + mark.kind,
          style: { top: (m.top + (mark.line - 1) * m.lineHeight) + "px", height: m.lineHeight + "px" }
        }));
      });
    }

    function changed() {
      renumber();
      paintBackdrop();
      syncScroll();
      if (marks.length) { marks = []; drawMarks(); }
      if (hooks.onChange) hooks.onChange(ta.value);
    }

    /** Replace [start, end) with text, keeping the browser's undo history when possible. */
    function replace(start, end, text, selStart, selEnd) {
      var before = ta.value;
      ta.focus();
      ta.setSelectionRange(start, end);
      var ok = false;
      if (document.activeElement === ta) {
        try { ok = document.execCommand("insertText", false, text); } catch (err) { ok = false; }
      }
      var expected = before.slice(0, start) + text + before.slice(end);
      if (!ok || ta.value !== expected) {
        ta.value = expected;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (selStart !== undefined) ta.setSelectionRange(selStart, selEnd === undefined ? selStart : selEnd);
    }

    function lineBlock() {
      var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
      var start = v.lastIndexOf("\n", s - 1) + 1;
      var endIdx = e;
      if (endIdx > s && v.charAt(endIdx - 1) === "\n") endIdx -= 1;
      var end = v.indexOf("\n", endIdx);
      if (end < 0) end = v.length;
      return { start: start, end: end, text: v.slice(start, end), s: s, e: e };
    }

    function pad(n) { return new Array(n + 1).join(" "); }

    function indent() {
      var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
      if (s === e || v.slice(s, e).indexOf("\n") < 0) {
        var lineStart = v.lastIndexOf("\n", s - 1) + 1;
        var n = INDENT - ((s - lineStart) % INDENT);
        replace(s, e, pad(n), s + n);
        return;
      }
      var b = lineBlock();
      var out = b.text.split("\n").map(function (l) { return l.length ? pad(INDENT) + l : l; }).join("\n");
      replace(b.start, b.end, out, b.start, b.start + out.length);
    }

    function dedent() {
      var b = lineBlock();
      var removedFirst = 0;
      var re = new RegExp("^( {1," + INDENT + "}|\\t)");
      var out = b.text.split("\n").map(function (l, i) {
        var m = l.match(re);
        var n = m ? m[0].length : 0;
        if (i === 0) removedFirst = n;
        return l.slice(n);
      }).join("\n");
      if (out === b.text) return;
      if (b.s === b.e) replace(b.start, b.end, out, Math.max(b.start, b.s - removedFirst));
      else replace(b.start, b.end, out, b.start, b.start + out.length);
    }

    function newline() {
      var v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
      var lineStart = v.lastIndexOf("\n", s - 1) + 1;
      var line = v.slice(lineStart, s);
      var indentText = line.match(/^[ \t]*/)[0] + pad(extraIndentAfter(line));
      replace(s, e, "\n" + indentText, s + 1 + indentText.length);
    }

    function toggleComment() {
      var b = lineBlock();
      var out = commentToggleLines(b.text.split("\n")).join("\n");
      replace(b.start, b.end, out, b.start, b.start + out.length);
    }

    ta.addEventListener("keydown", function (e) {
      if (e.isComposing) return;
      if (e.key === "Escape") { escaped = true; if (hooks.onEscape) hooks.onEscape(); return; }
      if (e.key === "Tab") {
        if (escaped || e.ctrlKey || e.altKey || e.metaKey || opts.readOnly) { escaped = false; return; }
        e.preventDefault();
        if (e.shiftKey) dedent(); else indent();
        return;
      }
      if (e.key !== "Shift") escaped = false;
      if (opts.readOnly) return;
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && e.shiftKey) { e.preventDefault(); if (hooks.onCheck) hooks.onCheck(); return; }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (hooks.onRun) hooks.onRun(); return; }
      if (e.key === "Enter" && !e.shiftKey && !e.altKey) { e.preventDefault(); newline(); return; }
      if ((e.ctrlKey || e.metaKey) && (e.key === "/" || e.code === "Slash")) { e.preventDefault(); toggleComment(); return; }
      if (e.key === "Backspace" && ta.selectionStart === ta.selectionEnd) {
        var v = ta.value, s = ta.selectionStart;
        var before = v.slice(v.lastIndexOf("\n", s - 1) + 1, s);
        if (before.length && /^ +$/.test(before)) {
          e.preventDefault();
          var n = before.length % INDENT || INDENT;
          replace(s - n, s, "", s - n);
        }
      }
    });
    ta.addEventListener("input", changed);
    ta.addEventListener("scroll", syncScroll);
    ta.addEventListener("blur", function () { escaped = false; if (hooks.onBlur) hooks.onBlur(); });
    ta.addEventListener("focus", function () { if (hooks.onFocus) hooks.onFocus(); });
    renumber();
    paintBackdrop();

    return {
      kind: "plain",
      textarea: ta,
      getValue: function () { return ta.value; },
      setValue: function (value) { ta.value = String(value == null ? "" : value); renumber(); paintBackdrop(); marks = []; drawMarks(); syncScroll(); },
      replaceAll: function (value) { replace(0, ta.value.length, String(value == null ? "" : value), 0); ta.scrollTop = 0; syncScroll(); },
      focus: function () { u.focusEl(ta); },
      hasFocus: function () { return document.activeElement === ta; },
      refresh: function () { renumber(); paintBackdrop(); drawMarks(); syncScroll(); },
      setReadOnly: function (on) { ta.readOnly = !!on; },
      getSelectionIndex: function () { return [ta.selectionStart, ta.selectionEnd]; },
      setSelectionIndex: function (start, end) { ta.setSelectionRange(start, end); },
      lineCount: function () { return ta.value.split("\n").length; },
      goToLine: function (line) {
        var lines = ta.value.split("\n");
        var idx = Math.max(0, Math.min(lines.length - 1, line - 1));
        var pos = 0;
        for (var i = 0; i < idx; i++) pos += lines[i].length + 1;
        pos += lines[idx].length - lines[idx].replace(/^\s+/, "").length;
        ta.focus();
        ta.setSelectionRange(pos, pos);
        syncScroll();
      },
      markLine: function (line, kind) {
        if (line < 1 || line > ta.value.split("\n").length) return false;
        marks.push({ line: line, kind: kind });
        drawMarks();
        return true;
      },
      clearMarks: function () { marks = []; drawMarks(); },
      markedLines: function () { return marks.slice(); },
      destroy: function () { u.remove(root); }
    };
  }

  // --------------------------------------------------------------------------
  // Public wrapper
  // --------------------------------------------------------------------------

  function create(host, options) {
    var opts = Object.assign({ value: "", label: "R script" }, options || {});
    var helpId = u.uid("editor-help");
    var surface = h("div", { class: "editor-surface" });
    var escapeNote = h("span", { class: "editor-escape-note", "aria-live": "polite" });
    var help = h("p", { class: "editor-help", id: helpId },
      h("span", null, h("kbd", null, "Tab"), " indents · ", h("kbd", null, MOD + "+Enter"), " runs · ",
        opts.onCheck ? [h("kbd", null, MOD + "+Shift+Enter"), " checks · "] : null,
        h("kbd", null, "Esc"), " then ", h("kbd", null, "Tab"), " leaves the editor"),
      escapeNote);
    var shell = h("div", { class: "editor-shell" }, surface, opts.showHelp === false ? null : help);
    host.appendChild(shell);

    var escapeTimer = null;
    var hooks = {
      describedBy: (opts.describedBy ? opts.describedBy + " " : "") + helpId,
      onChange: function (code) { if (opts.onChange) opts.onChange(code); },
      onRun: function () { if (opts.onRun) opts.onRun(); },
      onCheck: function () { if (opts.onCheck) opts.onCheck(); },
      onEscape: function () {
        escapeNote.textContent = opts.onCheck ? "Press Tab to move to Run and Check." : "Press Tab to move out of the editor.";
        shell.classList.add("escaped");
        clearTimeout(escapeTimer);
        escapeTimer = setTimeout(function () { escapeNote.textContent = ""; shell.classList.remove("escaped"); }, 4000);
      },
      onFocus: function () { shell.classList.add("focused"); },
      onBlur: function () {
        shell.classList.remove("focused");
        shell.classList.remove("escaped");
        escapeNote.textContent = "";
      }
    };

    var impl = null;
    var destroyed = false;
    var api = {};

    function build(value) {
      var o = Object.assign({}, opts, { value: value });
      impl = (global.CodeMirror && !wantsPlain()) ? createCodeMirror(surface, o, hooks) : createPlain(surface, o, hooks);
      shell.classList.toggle("is-codemirror", impl.kind === "codemirror");
      shell.classList.toggle("is-plain", impl.kind === "plain");
      shell.setAttribute("data-editor", impl.kind);
    }

    api._upgrade = function () {
      if (destroyed || !impl || impl.kind === "codemirror" || !global.CodeMirror || wantsPlain()) return;
      var value = impl.getValue();
      var focused = impl.hasFocus();
      var sel = impl.getSelectionIndex();
      var oldMarks = impl.markedLines();
      impl.destroy();
      build(value);
      oldMarks.forEach(function (m) { impl.markLine(m.line, m.kind); });
      if (focused) {
        impl.focus();
        impl.setSelectionIndex(sel[0], sel[1]);
      }
      setTimeout(function () { if (impl) impl.refresh(); }, 30);
      var i = live.indexOf(api);
      if (i >= 0) live.splice(i, 1);
      if (opts.onUpgrade) opts.onUpgrade("codemirror");
    };

    /** Run fn (which focuses the editor) without the page jumping if the editor is on screen. */
    function keepScroll(fn) {
      var r = shell.getBoundingClientRect();
      var vh = global.innerHeight || document.documentElement.clientHeight;
      var onScreen = r.top >= 0 && r.top < vh - 60;
      var sx = global.scrollX || 0, sy = global.scrollY || 0;
      fn();
      if (onScreen && ((global.scrollX || 0) !== sx || (global.scrollY || 0) !== sy)) global.scrollTo(sx, sy);
    }

    api.getValue = function () { return impl ? impl.getValue() : ""; };
    api.setValue = function (v) { if (impl) impl.setValue(v); };
    api.replaceAll = function (v) { if (impl) impl.replaceAll(v); };
    api.focus = function () { if (impl) keepScroll(function () { impl.focus(); }); };
    api.hasFocus = function () { return impl ? impl.hasFocus() : false; };
    api.refresh = function () { if (impl) impl.refresh(); };
    api.goToLine = function (line) { if (impl) keepScroll(function () { impl.goToLine(line); }); };
    api.markLine = function (line, kind) { return impl ? impl.markLine(line, kind || "error") : false; };
    api.clearMarks = function () { if (impl) impl.clearMarks(); };
    api.markedLines = function () { return impl ? impl.markedLines() : []; };
    api.setReadOnly = function (on) { if (impl) impl.setReadOnly(on); };
    api.kind = function () { return impl ? impl.kind : "none"; };
    api.lineCount = function () { return impl ? impl.lineCount() : 0; };
    api.firstBlank = function () { return findBlank(api.getValue()); };
    /** Put the cursor on the first ___ (selected, so typing replaces it). */
    api.selectFirstBlank = function () {
      var b = findBlank(api.getValue());
      if (!b || !impl) return false;
      keepScroll(function () {
        impl.focus();
        impl.setSelectionIndex(b.index, b.index + BLANK.length);
      });
      return true;
    };
    api.el = shell;
    api.destroy = function () {
      destroyed = true;
      var i = live.indexOf(api);
      if (i >= 0) live.splice(i, 1);
      clearTimeout(escapeTimer);
      if (impl) impl.destroy();
      impl = null;
      opts.onChange = opts.onRun = opts.onCheck = opts.onUpgrade = null;
      Object.keys(hooks).forEach(function (k) { if (typeof hooks[k] === "function") hooks[k] = function () {}; });
      u.remove(shell);
    };

    build(opts.value);
    if (impl.kind === "plain" && !wantsPlain()) {
      live.push(api);
      loadCodeMirror();
    }
    return api;
  }

  UI.Editor = {
    create: create,
    loadCodeMirror: loadCodeMirror,
    findBlank: findBlank,
    wantsPlain: wantsPlain,
    modKey: MOD,
    isMac: IS_MAC,
    BLANK: BLANK
  };
})(typeof window !== "undefined" ? window : globalThis);
