/*
 * Food Truck Tycoon — the items of a shift (FTT.UI.items). DESIGN §4.4, §6.3–6.5.
 *
 *   var view = FTT.UI.items.create(item, ctx)
 *     ctx: { shiftId, seed, state (saved, or null), onUpdate(state, info), onSolved(outcome) }
 *     view: { el, state(), solved(), focus(), destroy() }
 *     outcome: { takings, strikes, hints, clean, rstudio }
 *   FTT.UI.items.quiz(item, { seed, picked, onPick(answer) })   a practice-round question (no feedback)
 *   FTT.UI.items.review(item, answer, { seed })                  that question reviewed afterwards
 *   FTT.UI.items.isCorrect(item, answer)                         answer: option index | true/false
 *   FTT.UI.items.strikesOf(state) / restoreState(item, saved) / compactState(state, id)
 *
 * Per-item state (kept small; saved inside the shift's `current` after every action):
 *   { s: strikes, h: hints shown, w: [wrong picks], sm: Show me used, ok: solved, t: takings,
 *     lf: bug line found, wl: [wrong lines], sm2: Show me for the fix, fc: failed checks,
 *     rs: done in RStudio, sty: [rules] }
 * Strikes (DESIGN §4.4): a wrong pick, Show me, a failed Check. `s` is always worked out from
 * those, so a save from before hints stopped being strikes loses its hint strikes on load.
 * A hint is not a strike: it only costs the item's tip (the tip needs no strike and no hint).
 * Runs are free.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;
  var rich = UI.rich;
  var rc = UI.rconsole;

  var TAKINGS = { choice: 10, truefalse: 10, bug: 20, till: 30 };
  var LETTERS = ["A", "B", "C", "D", "E", "F"];
  var TYPE_LABEL = { choice: "Quick question", truefalse: "True or false?", till: "At the till", bug: "What breaks" };

  function takingsFor(type, clean) {
    var P = FTT.Progress;
    if (P && typeof P.takingsFor === "function") {
      var n = u.safe(function () { return P.takingsFor(type, clean); }, null);
      if (typeof n === "number") return n;
    }
    var base = TAKINGS[type] || 0;
    return clean ? Math.round(base * 1.5) : base;
  }

  function freshState() {
    return { s: 0, h: 0, w: [], sm: 0, ok: 0, t: 0 };
  }

  var STATE_KEYS = ["s", "h", "w", "sm", "ok", "t", "lf", "wl", "sm2", "fc", "rs", "sty"];

  function loadState(saved) {
    var st = freshState();
    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      STATE_KEYS.forEach(function (k) { if (Object.prototype.hasOwnProperty.call(saved, k)) st[k] = saved[k]; });
    }
    // A saved state can come from an older version or a hand-edited save: trust nothing.
    var count = function (v) { return Math.max(0, Math.min(999, Math.floor(Number(v) || 0))); };
    var flag = function (v) { return v ? 1 : 0; };
    var plainValues = function (list) {
      return Array.isArray(list) ? list.filter(function (v) { return typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && isFinite(v)); }).slice(0, 20) : [];
    };
    st.h = count(st.h);
    st.t = count(st.t);
    st.sm = flag(st.sm);
    st.ok = flag(st.ok);
    st.w = plainValues(st.w);
    ["lf", "sm2", "rs"].forEach(function (k) { if (k in st) st[k] = flag(st[k]); });
    if ("fc" in st) st.fc = count(st.fc);
    if ("wl" in st) st.wl = plainValues(st.wl).filter(function (n) { return typeof n === "number"; });
    if ("sty" in st && !Array.isArray(st.sty)) delete st.sty;
    st.s = strikesOf(st);
    return st;
  }

  /** Strikes on one item: wrong picks (answers, lines, fixes), Show me, failed Checks. Not hints. */
  function strikesOf(st) {
    if (!st || typeof st !== "object") return 0;
    var n = function (v) { return Math.max(0, Math.min(999, Math.floor(Number(v) || 0))); };
    var len = function (v) { return Array.isArray(v) ? Math.min(20, v.length) : 0; };
    return len(st.w) + len(st.wl) + (st.sm ? 1 : 0) + (st.sm2 ? 1 : 0) + n(st.fc);
  }

  /** Solved with no strike and no hint: earns the tip. */
  function isClean(st) {
    return strikesOf(st) === 0 && !(Number(st && st.h) > 0);
  }

  /**
   * A saved item state, checked against the item it is about to be used for: null when it can't
   * belong to that item (fields of another item type, answers the item doesn't have).
   */
  function restoreState(item, saved) {
    if (!item || !saved || typeof saved !== "object" || Array.isArray(saved)) return null;
    var type = item.type;
    var has = function (k) { return Object.prototype.hasOwnProperty.call(saved, k) && saved[k] !== null && saved[k] !== undefined && saved[k] !== 0; };
    if (type !== "till" && (has("fc") || has("rs") || has("sty"))) return null;
    if (type !== "bug" && (has("lf") || has("sm2") || (Array.isArray(saved.wl) && saved.wl.length))) return null;
    var st = loadState(saved);
    var okValue;
    if (type === "truefalse") okValue = function (v) { return typeof v === "boolean"; };
    else if (type === "choice") okValue = function (v) { return typeof v === "number" && v >= 0 && v < (item.options || []).length && v === Math.floor(v); };
    else if (type === "bug") okValue = function (v) { return typeof v === "number" && v >= 0 && v < (item.fixes || []).length && v === Math.floor(v); };
    else okValue = function () { return false; };
    var w = st.w.filter(okValue);
    if (w.length !== st.w.length) return null;
    if (type === "bug" && st.wl) {
      var lines = String(item.code || "").split("\n").length;
      if (st.wl.some(function (n) { return n < 1 || n > lines || n === item.broken; })) return null;
    }
    st.s = strikesOf(st);
    return st;
  }

  /** The state as saved: only what isn't a default, plus the item's id (resume by id). */
  function compactState(st, id) {
    var out = {};
    if (id) out.id = String(id);
    out.s = strikesOf(st);
    out.h = Math.max(0, Number(st.h) || 0);
    out.ok = st.ok ? 1 : 0;
    out.t = Math.max(0, Number(st.t) || 0);
    if (Array.isArray(st.w) && st.w.length) out.w = st.w.slice(0, 20);
    if (Array.isArray(st.wl) && st.wl.length) out.wl = st.wl.slice(0, 20);
    ["sm", "sm2", "lf", "rs"].forEach(function (k) { if (st[k]) out[k] = 1; });
    if (st.fc) out.fc = st.fc;
    if (Array.isArray(st.sty) && st.sty.length) out.sty = st.sty.slice(0, 4);
    return out;
  }

  function sound(name, arg) { if (UI.sound) UI.sound.play(name, arg); }

  /** A RichText value as a block (strings → paragraphs). */
  function richBlock(value, cls) { return rich.block(value, cls); }

  function typeTag(item) {
    var label = TYPE_LABEL[item.type] || "Question";
    var icon = item.type === "till" ? "run" : item.type === "bug" ? "breaks" : item.type === "truefalse" ? "check" : "idea";
    return h("p", { class: "item-type item-type-" + item.type }, u.icon(icon), h("span", null, label));
  }

  // ------------------------------------------------------------------------------------
  // Shared parts: feedback, Rosa's hints, explanations, What breaks panels
  // ------------------------------------------------------------------------------------

  function feedbackBox() {
    var el = h("div", { class: "feedback", role: "status", "aria-live": "polite" });
    var kind = null;
    var stale = false;
    return {
      el: el,
      show: function (k, title, body) {
        u.clear(el);
        kind = k;
        stale = false;
        el.className = "feedback feedback-" + k;
        var icon = k === "ok" ? "correct" : k === "bad" ? "wrong" : k === "warn" ? "warn" : "info";
        el.appendChild(h("div", { class: "feedback-inner" },
          h("span", { class: "feedback-icon", "aria-hidden": "true" }, u.icon(icon)),
          h("div", { class: "feedback-text" },
            title ? h("p", { class: "feedback-title" }, title) : null,
            body ? (typeof body === "string" || Array.isArray(body) ? richBlock(body) : body) : null)));
      },
      clear: function () { u.clear(el); el.className = "feedback"; kind = null; stale = false; },
      kind: function () { return kind; },
      /** Keep a verdict on screen but mark it as out of date (the script has changed since). */
      stale: function (note) {
        if (!kind || stale) return;
        stale = true;
        el.classList.add("is-stale");
        var text = el.querySelector(".feedback-text");
        if (text) text.insertBefore(h("p", { class: "feedback-stale-note" }, note), text.firstChild);
      }
    };
  }

  /** Rosa's speech bubble. */
  function rosaSays(content, cls) {
    var D = UI.dialogs;
    return h("div", { class: "rosa-says" + (cls ? " " + cls : "") },
      D ? D.portrait("rosa", "portrait-sm") : null,
      h("div", { class: "rosa-bubble" },
        h("p", { class: "rosa-name" }, "Rosa"),
        typeof content === "string" || Array.isArray(content) ? richBlock(content) : content));
  }

  var TIP_NOTE = {
    choice: "A hint costs this question's tip, nothing more.",
    truefalse: "A hint costs this question's tip, nothing more.",
    till: "A hint costs this task's tip, nothing more.",
    bug: "A hint costs the tip for this fix, nothing more."
  };

  /** "Ask Rosa": reveals hints one at a time. A hint is not a strike; it only costs the tip. */
  function hintsPanel(item, st, onHint) {
    var list = Array.isArray(item.hints) ? item.hints.filter(Boolean) : [];
    if (!u.hintsOn() || !list.length) return { el: null, refresh: function () {}, lock: function () {} };
    var shown = h("div", { class: "hint-list" });
    var btn = u.button("Ask Rosa", { kind: "ghost", icon: "hint", class: "btn-hint" });
    var note = h("span", { class: "hint-note" });
    var row = h("div", { class: "hint-row" }, btn, note);
    var el = h("div", { class: "hints" }, row, shown);
    var rendered = 0;
    function refresh() {
      var want = Math.min(st.h, list.length);
      if (want < rendered) { u.clear(shown); rendered = 0; }
      for (; rendered < want; rendered++) shown.appendChild(rosaSays(list[rendered], "hint-bubble"));
      var left = list.length - Math.min(st.h, list.length);
      btn.hidden = left <= 0 || !!st.ok;
      note.hidden = btn.hidden;
      // True either way: before any strike or hint the tip is still there to lose; after one, it has gone.
      note.textContent = isClean(st) ? (TIP_NOTE[item.type] || TIP_NOTE.choice) : "No tip on this one now, so hints are free.";
      u.setLabel(btn, st.h > 0 ? "Another hint (" + (st.h + 1) + " of " + list.length + ")" : list.length > 1 ? "Ask Rosa (1 of " + list.length + ")" : "Ask Rosa");
    }
    btn.addEventListener("click", function () {
      if (st.ok || st.h >= list.length) return;
      st.h += 1;
      sound("hint");
      refresh();
      var bubble = shown.lastChild;
      onHint();
      if (btn.hidden) {
        // That was the last hint and its button has gone: focus moves to the hint itself.
        u.focusEl(bubble, { preventScroll: true });
        u.reveal(bubble);
      } else {
        u.announce("Rosa says: " + rich.plainText(list[st.h - 1]));
        u.reveal(bubble, btn);
      }
    });
    refresh();
    return { el: el, refresh: refresh, lock: function () { btn.hidden = true; note.hidden = true; } };
  }

  function explainBox(item, extra) {
    if (!item.explain && !extra) return null;
    return h("section", { class: "explain", "aria-label": "Why" },
      h("h3", { class: "explain-title" }, u.icon("idea"), h("span", null, "Why")),
      item.explain ? richBlock(item.explain) : null,
      extra || null);
  }

  /**
   * A red-labelled What breaks panel: the code (broken line marked once known) and, when
   * asked, its R output. opts: { code, setup, files, broken, showOutput, caption, pickable, onPick, wrong }
   */
  function breaksPanel(opts) {
    var codeEl = rc.code(opts.code, {
      broken: opts.broken, pickable: opts.pickable, onPick: opts.onPick, wrong: opts.wrong,
      label: opts.pickable ? "Barry's script: pick the line that breaks" : "Code that breaks"
    });
    var out = opts.showOutput ? rc.snippet(opts.code, opts.setup, opts.files, { label: "What R printed" }) : null;
    return h("section", { class: "breaks-panel", "aria-label": "What breaks" },
      h("header", { class: "breaks-head" },
        h("span", { class: "breaks-label" }, u.icon("breaks"), h("span", null, "What breaks")),
        h("span", { class: "breaks-sub" }, opts.caption || "This code has a mistake in it. Read it, don't copy it.")),
      h("div", { class: "breaks-body" },
        h("div", { class: "breaks-script" }, h("p", { class: "pane-label" }, "Script"), codeEl),
        out ? h("div", { class: "breaks-output" }, h("p", { class: "pane-label" }, "Console"), out) : null));
  }

  /** The fixed version beside the broken one (after answering). */
  function fixedPair(opts) {
    var fixed = rc.fixedCode(opts.code, opts.line, opts.fix);
    var broken = h("div", { class: "pair-side pair-broken" },
      h("p", { class: "pair-label pair-label-broken" }, u.icon("breaks"), h("span", null, opts.brokenLabel || "As written")),
      rc.code(opts.code, { broken: opts.line, label: "The code as written" }),
      opts.brokenOutput === false ? null : rc.snippet(opts.code, opts.setup, opts.files, { label: "Output as written" }));
    var good = h("div", { class: "pair-side pair-fixed" },
      h("p", { class: "pair-label pair-label-fixed" }, u.icon("fix"), h("span", null, opts.fixedLabel || "Fixed")),
      rc.code(fixed, { fixed: opts.line, label: "The fixed code" }),
      rc.snippet(fixed, opts.setup, opts.files, { label: "Output when fixed" }));
    return h("section", { class: "fixed-pair", "aria-label": "The code as written and fixed" }, broken, good);
  }

  /** A code block for a question (plain script; What breaks panel if the code shows a mistake). */
  function questionCode(item, answered) {
    if (!item.code) return null;
    var breaks = item.kind === "message" || (item.breaks && typeof item.breaks === "object");
    if (!breaks) {
      return h("div", { class: "question-code" }, h("p", { class: "pane-label" }, "R"), rc.code(item.code));
    }
    var line = item.breaks && item.breaks.line;
    return breaksPanel({
      code: item.code, setup: item.setup, files: item.files,
      broken: answered ? line : null,
      // A message item asks why R stopped, so R's message is part of the question. Anything
      // else (predict, true/false) would give the answer away, so its output waits.
      showOutput: item.kind === "message"
    });
  }

  /** After answering an item with `breaks`: the fixed version with its output. */
  function breaksReveal(item) {
    if (!item.breaks || !item.code) return null;
    return h("div", { class: "breaks-reveal" },
      h("p", { class: "reveal-intro" }, "Line " + item.breaks.line + " is the problem. Here it is fixed:"),
      fixedPair({ code: item.code, setup: item.setup, files: item.files, line: item.breaks.line, fix: item.breaks.fix }));
  }

  // ------------------------------------------------------------------------------------
  // Options (choice and true/false)
  // ------------------------------------------------------------------------------------

  function optionContent(item, opt) {
    if (item.kind === "predict") return h("pre", { class: "opt-console" }, String(opt.text));
    return h("span", { class: "opt-text" }, rich.inline(opt.text));
  }

  function optionOrder(item, seed) {
    var n = (item.options || []).length;
    return u.shuffledIndices(n, seed || item.id);
  }

  /** The options of a choice item, or True / False, as [{ value, content, correct, why }]. */
  function choicesOf(item, seed) {
    if (item.type === "truefalse") {
      return [true, false].map(function (v) {
        return { value: v, content: h("span", { class: "opt-text" }, v ? "True" : "False"), correct: item.answer === v, why: item.why, plain: v ? "True" : "False" };
      });
    }
    return optionOrder(item, seed).map(function (i) {
      var opt = item.options[i] || {};
      return { value: i, content: optionContent(item, opt), correct: !!opt.correct, why: opt.why, plain: String(opt.text) };
    });
  }

  function isCorrect(item, answer) {
    if (!item) return false;
    if (item.type === "truefalse") return answer === item.answer;
    var opt = item.options && item.options[answer];
    return !!(opt && opt.correct);
  }

  // ------------------------------------------------------------------------------------
  // choice / truefalse in a shift
  // ------------------------------------------------------------------------------------

  function createQuestion(item, ctx, st) {
    var root = h("div", { class: "item item-" + item.type + (item.kind ? " kind-" + item.kind : "") });
    var fb = feedbackBox();
    var choices = choicesOf(item, ctx.seed);
    var codeHolder = h("div", { class: "code-holder" });
    var after = h("div", { class: "item-after" });
    var showMeRow = h("div", { class: "showme-row" });
    var buttons = [];

    root.appendChild(typeTag(item));
    var promptText = item.type === "truefalse" ? item.statement : item.prompt;
    var promptEl = h("div", { class: "item-prompt", id: u.uid("prompt") }, richBlock(promptText, "prompt-rich"));
    root.appendChild(promptEl);
    root.appendChild(codeHolder);
    if (item.type === "truefalse") root.appendChild(h("p", { class: "tf-ask" }, "True or false?"));

    var group = h("div", {
      class: "options" + (item.kind === "predict" ? " options-console" : "") + (item.type === "truefalse" ? " options-tf" : ""),
      role: "group", "aria-label": "Answers"
    });
    choices.forEach(function (c, i) {
      var btn = h("button", { type: "button", class: "option", "data-value": String(c.value), "data-correct": c.correct ? "1" : null },
        item.type === "truefalse" ? null : h("span", { class: "opt-letter", "aria-hidden": "true" }, LETTERS[i]),
        h("span", { class: "opt-body" }, c.content),
        h("span", { class: "opt-mark", "aria-hidden": "true" }),
        h("span", { class: "sr-only opt-state" }));
      btn.addEventListener("click", function () { pick(c, btn); });
      buttons.push({ btn: btn, choice: c });
      group.appendChild(btn);
    });
    root.appendChild(group);
    root.appendChild(showMeRow);
    root.appendChild(fb.el);
    var hints = hintsPanel(item, st, function () { changed("hint"); });
    if (hints.el) root.appendChild(hints.el);
    root.appendChild(after);

    function setState(entry, cls, srText) {
      entry.btn.classList.add(cls);
      entry.btn.setAttribute("aria-disabled", "true");
      entry.btn.querySelector(".opt-state").textContent = " (" + srText + ")";
      u.clear(entry.btn.querySelector(".opt-mark"));
      entry.btn.querySelector(".opt-mark").appendChild(u.icon(cls === "is-correct" ? "correct" : cls === "is-wrong" ? "wrong" : "next"));
    }

    function renderCode() {
      u.clear(codeHolder);
      var block = questionCode(item, !!st.ok);
      if (block) codeHolder.appendChild(block);
    }

    function changed(type) {
      st.s = strikesOf(st);
      hints.refresh();
      if (ctx.onUpdate) ctx.onUpdate(st, { type: type });
    }

    function wrongCount() { return st.w.length; }

    function maybeShowMe() {
      u.clear(showMeRow);
      if (st.ok || item.type === "truefalse") return;
      if (st.sm) { markShowMe(); return; }
      if (wrongCount() < u.revealAfter()) return;
      var btn = u.button("Show me", { kind: "ghost", icon: "idea", class: "btn-showme" });
      btn.addEventListener("click", function () {
        st.sm = 1;
        sound("reveal");
        markShowMe();
        changed("showme");
        u.focusEl(buttons.filter(function (b) { return b.choice.correct; })[0].btn);
      });
      showMeRow.appendChild(h("p", { class: "showme-note" }, "Stuck? Show me marks the right answer (it counts as a strike)."));
      showMeRow.appendChild(btn);
    }

    function markShowMe() {
      u.clear(showMeRow);
      buttons.forEach(function (b) {
        if (b.choice.correct && !st.ok) {
          b.btn.classList.add("is-shown");
          b.btn.querySelector(".opt-state").textContent = "Right answer";
        }
      });
      showMeRow.appendChild(h("p", { class: "showme-note" }, "The right answer is marked. Pick it to see why it's right."));
    }

    function finish(entry, restoring) {
      st.ok = 1;
      if (!restoring) st.t = takingsFor(item.type, isClean(st));
      buttons.forEach(function (b) {
        if (b === entry) setState(b, "is-correct", "correct");
        else if (st.w.indexOf(b.choice.value) < 0) { b.btn.setAttribute("aria-disabled", "true"); b.btn.classList.add("is-off"); }
      });
      fb.show("ok", st.s === 0 ? "Right first time!" : "That's it.", entry.choice.why || null);
      hints.lock();
      u.clear(showMeRow);
      renderCode();
      u.clear(after);
      var reveal = breaksReveal(item);
      if (reveal) after.appendChild(reveal);
      var ex = explainBox(item);
      if (ex) after.appendChild(ex);
      if (!restoring) {
        sound("correct");
        if (ctx.onSolved) ctx.onSolved({ takings: st.t, strikes: st.s, hints: st.h, clean: isClean(st) });
        changed("solved");
      }
    }

    function pick(c, btn) {
      if (st.ok) return;
      var entry = buttons.filter(function (b) { return b.btn === btn; })[0];
      if (btn.getAttribute("aria-disabled") === "true") return;
      if (c.correct) { finish(entry, false); return; }
      st.w.push(c.value);
      setState(entry, "is-wrong", "not right");
      sound("wrong");
      fb.show("bad", item.type === "truefalse" ? "Not quite." : "Not this one.", c.why || "Have another look.");
      maybeShowMe();
      changed("strike");
      // The verdict (and Show me) appear below the answers: bring them into view, keeping the pick.
      u.reveal(fb.el, btn);
    }

    // Restore a saved state.
    st.w.forEach(function (v) {
      var entry = buttons.filter(function (b) { return b.choice.value === v; })[0];
      if (entry) setState(entry, "is-wrong", "not right");
    });
    renderCode();
    if (st.ok) {
      finish(buttons.filter(function (b) { return b.choice.correct; })[0], true);
    } else {
      maybeShowMe();
      if (st.w.length) {
        var lastWrong = buttons.filter(function (b) { return b.choice.value === st.w[st.w.length - 1]; })[0];
        if (lastWrong) fb.show("bad", "Not this one.", lastWrong.choice.why || null);
      }
    }

    return {
      el: root,
      // The question first (a screen reader reads it); Tab then reaches the answers.
      focus: function () { u.focusEl(promptEl, { preventScroll: true }); },
      destroy: function () {}
    };
  }

  // ------------------------------------------------------------------------------------
  // bug — What breaks (Barry's script)
  // ------------------------------------------------------------------------------------

  function createBug(item, ctx, st) {
    if (!Array.isArray(st.wl)) st.wl = [];
    var root = h("div", { class: "item item-bug" });
    var fb = feedbackBox();
    var panelHolder = h("div", { class: "bug-panel" });
    var stepHolder = h("div", { class: "bug-step" });
    var showMeRow = h("div", { class: "showme-row" });
    var after = h("div", { class: "item-after" });
    var fixes = (item.fixes || []);
    var order = u.shuffledIndices(fixes.length, (ctx.seed || item.id) + "/fixes");
    var D = UI.dialogs;

    root.appendChild(typeTag(item));
    var storyEl = h("div", { class: "barry-bubble" }, h("p", { class: "barry-name" }, "Barry"), richBlock(item.story));
    root.appendChild(h("div", { class: "bug-story" },
      D ? D.portrait("barry", "portrait-sm") : null,
      storyEl));
    root.appendChild(panelHolder);
    root.appendChild(stepHolder);
    root.appendChild(showMeRow);
    root.appendChild(fb.el);
    var hints = hintsPanel(item, st, function () { changed("hint"); });
    if (hints.el) root.appendChild(hints.el);
    root.appendChild(after);

    function changed(type) {
      st.s = strikesOf(st);
      hints.refresh();
      if (ctx.onUpdate) ctx.onUpdate(st, { type: type });
    }

    function renderPanel() {
      u.clear(panelHolder);
      panelHolder.appendChild(breaksPanel({
        code: item.code, setup: item.setup, files: item.files,
        broken: st.lf ? item.broken : null,
        wrong: st.wl,
        pickable: !st.lf,
        onPick: pickLine,
        showOutput: true,
        caption: item.loud ? "Barry's script stops with an error." : "Barry's script runs, but something is quietly wrong."
      }));
    }

    function stepNote(stepNo, text) {
      return h("p", { class: "step-label" }, h("span", { class: "step-no" }, "Step " + stepNo + " of 2"), h("span", null, text));
    }

    function renderStep() {
      u.clear(stepHolder);
      u.clear(showMeRow);
      if (st.ok) return;
      if (!st.lf) {
        stepHolder.appendChild(stepNote(1, "Which line is wrong? Pick it in Barry's script."));
        if (st.sm) showMeRow.appendChild(h("p", { class: "showme-note" }, "Line " + item.broken + " is the one. Pick it in the script."));
        else offerShowMe(st.wl.length, function () {
          var btn = panelHolder.querySelector('.code-line-pick[data-line="' + item.broken + '"]');
          if (btn) { btn.classList.add("is-shown"); u.focusEl(btn); }
          u.clear(showMeRow);
          showMeRow.appendChild(h("p", { class: "showme-note" }, "Line " + item.broken + " is the one. Pick it in the script."));
        });
        if (st.sm) {
          var b = panelHolder.querySelector('.code-line-pick[data-line="' + item.broken + '"]');
          if (b) b.classList.add("is-shown");
        }
        return;
      }
      stepHolder.appendChild(stepNote(2, "How should line " + item.broken + " read?"));
      var group = h("div", { class: "options options-code", role: "group", "aria-label": "Fixes for line " + item.broken });
      order.forEach(function (i, n) {
        var f = fixes[i] || {};
        var wrong = st.w.indexOf(i) >= 0;
        var btn = h("button", { type: "button", class: "option option-code" + (wrong ? " is-wrong" : ""), "data-value": String(i), "data-correct": f.correct ? "1" : null, "aria-disabled": wrong ? "true" : null },
          h("span", { class: "opt-letter", "aria-hidden": "true" }, LETTERS[n]),
          h("span", { class: "opt-body" }, h("code", { class: "opt-code" }, String(f.text))),
          h("span", { class: "opt-mark", "aria-hidden": "true" }, wrong ? u.icon("wrong") : null),
          h("span", { class: "sr-only opt-state" }, wrong ? " (not right)" : ""));
        if (st.sm2 && f.correct) { btn.classList.add("is-shown"); btn.querySelector(".opt-state").textContent = "Right answer"; }
        btn.addEventListener("click", function () { pickFix(i, btn); });
        group.appendChild(btn);
      });
      stepHolder.appendChild(group);
      if (st.sm2) showMeRow.appendChild(h("p", { class: "showme-note" }, "The right fix is marked. Pick it to see why it works."));
      else offerShowMe(st.w.length, function () {
        st.sm2 = 1;
        var right = stepHolder.querySelector('.option[data-correct="1"]');
        if (right) { right.classList.add("is-shown"); right.querySelector(".opt-state").textContent = "Right answer"; u.focusEl(right); }
        u.clear(showMeRow);
        showMeRow.appendChild(h("p", { class: "showme-note" }, "The right fix is marked. Pick it to see why it works."));
      });
    }

    function offerShowMe(wrongs, reveal) {
      if (wrongs < u.revealAfter()) return;
      var btn = u.button("Show me", { kind: "ghost", icon: "idea", class: "btn-showme" });
      btn.addEventListener("click", function () {
        if (!st.lf) st.sm = 1;
        sound("reveal");
        reveal();
        changed("showme");
      });
      showMeRow.appendChild(h("p", { class: "showme-note" }, "Stuck? Show me marks the answer (it counts as a strike)."));
      showMeRow.appendChild(btn);
    }

    function pickLine(n) {
      if (st.lf || st.ok) return;
      if (n === item.broken) {
        st.lf = 1;
        sound("correct");
        fb.show("ok", "Yes — line " + n + " is where it goes wrong.", "Now pick the fix.");
        renderPanel();
        renderStep();
        changed("step");
        var first = stepHolder.querySelector(".option");
        if (first) u.focusEl(first, { preventScroll: true });
        // Step 2 and the verdict sit below Barry's script: bring them up, keeping step 2's start.
        u.reveal(fb.el, stepHolder);
        return;
      }
      if (st.wl.indexOf(n) >= 0) return;
      st.wl.push(n);
      sound("wrong");
      fb.show("bad", "Line " + n + " does what it says.", "The mistake is somewhere else. Compare each line with what R printed.");
      renderPanel();
      renderStep();
      changed("strike");
      var next = panelHolder.querySelector(".code-line-pick");
      if (next) u.focusEl(next, { preventScroll: true });
      u.reveal(fb.el, panelHolder.querySelector(".breaks-script") || next);
    }

    function pickFix(i, btn) {
      if (st.ok || btn.getAttribute("aria-disabled") === "true") return;
      var f = fixes[i] || {};
      if (f.correct) { solve(false); return; }
      st.w.push(i);
      sound("wrong");
      fb.show("bad", "That fix doesn't work.", f.why || null);
      renderStep();
      changed("strike");
      var next = stepHolder.querySelector('.option:not([aria-disabled="true"])');
      if (next) u.focusEl(next, { preventScroll: true });
      u.reveal(fb.el, stepHolder);
    }

    function solve(restoring) {
      st.ok = 1;
      st.lf = 1;
      if (!restoring) st.t = takingsFor("bug", isClean(st));
      var right = fixes.filter(function (f) { return f.correct; })[0] || { text: "" };
      u.clear(panelHolder);
      u.clear(stepHolder);
      u.clear(showMeRow);
      hints.lock();
      fb.show("ok", st.s === 0 ? "Fixed, first time!" : "Fixed.", right.why || null);
      u.clear(after);
      after.appendChild(fixedPair({
        code: item.code, setup: item.setup, files: item.files, line: item.broken, fix: right.text,
        brokenLabel: "Barry's script", fixedLabel: "Fixed"
      }));
      var ex = explainBox(item);
      if (ex) after.appendChild(ex);
      if (!restoring) {
        sound("correct");
        if (ctx.onSolved) ctx.onSolved({ takings: st.t, strikes: st.s, hints: st.h, clean: isClean(st) });
        changed("solved");
      }
    }

    if (st.ok) solve(true);
    else { renderPanel(); renderStep(); }

    return {
      el: root,
      // Barry's story first (a screen reader reads it); Tab then reaches his script.
      focus: function () { u.focusEl(storyEl, { preventScroll: true }); },
      destroy: function () {}
    };
  }

  // ------------------------------------------------------------------------------------
  // till — write real R
  // ------------------------------------------------------------------------------------

  /** Names a setup script creates ("prices <- …" → "prices"). */
  function assignedNames(setup) {
    var names = [];
    var depth = 0;   // inside { } (a function body), assignments are local
    String(setup || "").split("\n").forEach(function (line) {
      if (depth === 0) {
        var m = /^\s*([A-Za-z.][A-Za-z0-9._]*)\s*(<<-|<-|=(?!=))/.exec(line);
        if (m && names.indexOf(m[1]) < 0) names.push(m[1]);
      }
      // Count braces outside strings and comments.
      var code = line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "").replace(/#.*$/, "");
      depth = Math.max(0, depth + (code.match(/\{/g) || []).length - (code.match(/\}/g) || []).length);
    });
    return names;
  }

  var STYLE_NOTES = {
    "eq-assign": "It works! One habit for this course: store values with `<-` rather than `=`.",
    "arrow-assign": "It works! One habit for this course: put the name first and use `<-` rather than `->`.",
    "T-F": "It works! One habit for this course: write `TRUE` and `FALSE` in full rather than `T` and `F`."
  };

  function styleReminder(rules) {
    var seen = {};
    var notes = [];
    (rules || []).forEach(function (r) {
      var key = r && typeof r === "object" ? r.rule : r;
      if (!STYLE_NOTES[key] || seen[key]) return;
      seen[key] = true;
      var where = r && r.line ? " (line " + r.line + ")" : "";
      notes.push(STYLE_NOTES[key].replace(/\.$/, where + "."));
    });
    if (!notes.length) return null;
    return rosaSays(notes.length === 1 ? notes[0] : { list: notes }, "style-note");
  }

  function draftKey(ctx, item) { return (ctx.shiftId || "x") + "/" + item.id; }

  function readDraft(key) {
    var S = FTT.Save;
    if (!S || typeof S.draft !== "function") return null;
    var d = u.safe(function () { return S.draft(key); }, null);
    return typeof d === "string" && d ? d : null;
  }

  function writeDraft(key, code) {
    var S = FTT.Save;
    if (S && typeof S.saveDraft === "function") u.safe(function () { S.saveDraft(key, code); });
  }

  /** The .R file for "Try it in RStudio": comments, the hidden setup, then the starter. */
  function rScript(item, ctx) {
    var lines = [];
    lines.push("# Food Truck Tycoon: shift " + (ctx.shiftId || "") + ", " + item.id);
    var prompt = rich.plainText(item.prompt);
    wrap(prompt, 76).forEach(function (l) { lines.push("# " + l); });
    lines.push("#");
    if (item.files && item.files.length) {
      lines.push("# Keep this file in the same folder as " + item.files.join(" and ") + ", then in RStudio:");
      lines.push("# Session > Set Working Directory > To Source File Location.");
    }
    lines.push("# Replace each ___ with your code, then run the script from the top.");
    lines.push("");
    if (item.setup) {
      lines.push("# In the game, this was already in your session:");
      lines.push(String(item.setup));
      lines.push("");
    }
    lines.push(String(item.starter || ""));
    return lines.join("\n") + "\n";
  }

  function wrap(text, width) {
    var out = [];
    String(text || "").split(/\n+/).forEach(function (para) {
      var line = "";
      para.split(/\s+/).forEach(function (word) {
        if (!word) return;
        if (line && (line + " " + word).length > width) { out.push(line); line = word; }
        else line = line ? line + " " + word : word;
      });
      if (line) out.push(line);
    });
    return out;
  }

  function scriptName(item, ctx) {
    return "shift-" + String(ctx.shiftId || "x").replace(/\./g, "-") + "-" + String(item.id).replace(/[^A-Za-z0-9-]/g, "-") + ".R";
  }

  /** "Try it in RStudio": download the data and a starter script. */
  function rstudioDialog(item, ctx) {
    var D = UI.dialogs;
    if (!D) return;
    var data = FTT.DATA || {};
    var files = (item.files || []).slice();
    var status = h("p", { class: "dl-status", role: "status", "aria-live": "polite" });
    var name = scriptName(item, ctx);
    var buttons = files.map(function (f) {
      return u.button("Download " + f, {
        kind: "ghost", icon: "download", onClick: function () {
          if (typeof data[f] !== "string") { status.textContent = f + " isn't available in this copy of the game."; return; }
          var ok = u.downloadText(f, data[f], "text/csv;charset=utf-8");
          status.textContent = ok ? f + " downloaded." : "Your browser blocked the download.";
        }
      });
    });
    buttons.push(u.button("Download " + name, {
      kind: "primary", icon: "download", onClick: function () {
        var ok = u.downloadText(name, rScript(item, ctx), "text/plain;charset=utf-8");
        status.textContent = ok ? name + " downloaded." : "Your browser blocked the download.";
      }
    }));
    var steps = [
      files.length ? "Download the file" + (files.length > 1 ? "s" : "") + " below and keep them in one folder." : "Download the script below.",
      "Open `" + name + "` in RStudio.",
      files.length ? "Choose **Session → Set Working Directory → To Source File Location**." : null,
      "Replace each `___`, then run the whole script (**Source**, or select it all and press Ctrl+Enter / ⌘+Enter).",
      "Compare what R prints with the task."
    ].filter(Boolean);
    D.open({
      title: "Try it in RStudio",
      icon: "rstudio",
      size: "md",
      className: "modal-rstudio",
      body: h("div", null,
        h("p", null, "This task works the same in RStudio on your own computer."),
        rich.block([{ olist: steps }]),
        h("div", { class: "dl-buttons" }, buttons),
        status),
      actions: [{ label: "Done", kind: "ghost", value: true }]
    });
  }

  function createTill(item, ctx, st) {
    if (typeof st.fc !== "number") st.fc = 0;
    var root = h("div", { class: "item item-till" });
    var fb = feedbackBox();
    var key = draftKey(ctx, item);
    var initial = readDraft(key) || String(item.starter || "");
    var editor = null;
    var busy = false;
    var draftTimer = null;
    var offStatus = null;
    var consoleMode = "idle";   // idle | busy | result: what the console shows
    var idleNote = null;        // the idle console's message, when it isn't the usual one
    var settingCode = false;    // the game itself is changing the editor (Show me, Start again)
    var MOD = UI.Editor ? UI.Editor.modKey : "Ctrl";

    root.appendChild(typeTag(item));
    var promptEl = h("div", { class: "item-prompt", id: u.uid("prompt") }, richBlock(item.prompt, "prompt-rich"));
    root.appendChild(promptEl);

    // What is already in R's session and working folder.
    var names = assignedNames(item.setup);
    var session = [];
    if (names.length) session.push(h("span", { class: "sess-part" }, "Already in your session: ", names.map(function (n, i) { return [i ? ", " : "", h("code", { class: "inline-code" }, n)]; })));
    if (item.files && item.files.length) session.push(h("span", { class: "sess-part" }, "In your working folder: ", item.files.map(function (f, i) { return [i ? ", " : "", h("code", { class: "inline-code" }, f)]; })));
    if (session.length) root.appendChild(h("p", { class: "till-session" }, u.icon("data"), h("span", null, session)));

    // RStudio-like panes: script, console, plots. Run and Check sit in the script's header bar,
    // but come after the editor in the page, so Esc then Tab out of the script reaches them.
    var editorHost = h("div", { class: "editor-host" });
    var runBtn = u.button("Run", { kind: "ghost", size: "sm", icon: "run", class: "btn-run", title: "Run the whole script (" + MOD + "+Enter). Runs are free." });
    var checkBtn = u.button("Check my answer", { kind: "primary", size: "sm", icon: "check", class: "btn-check", title: "Run your script and grade it (" + MOD + "+Shift+Enter)." });
    var scriptPane = h("section", { class: "pane pane-script", "aria-label": "Script" },
      h("div", { class: "pane-head" },
        h("span", { class: "pane-tab" }, u.icon("script"), h("span", null, scriptName(item, ctx)))),
      editorHost,
      h("div", { class: "pane-tools script-tools" }, runBtn, checkBtn));
    var consoleBody = h("div", { class: "console-body" });
    var chip = rc.status.chip();
    var consolePane = h("section", { class: "pane pane-console", "aria-label": "Console" },
      h("div", { class: "pane-head" },
        h("span", { class: "pane-tab" }, u.icon("console"), h("span", null, "Console")),
        h("span", { class: "pane-meta" }, h("span", { class: "r-version" }, "R 4.3.3"), chip)),
      consoleBody);
    var plotsBody = h("div", { class: "plots-body" });
    var plotsPane = h("section", { class: "pane pane-plots", "aria-label": "Plots", hidden: true },
      h("div", { class: "pane-head" }, h("span", { class: "pane-tab" }, u.icon("plot"), h("span", null, "Plots"))),
      plotsBody);
    var ide = h("div", { class: "till-ide" }, scriptPane, h("div", { class: "till-right" }, consolePane, plotsPane));
    root.appendChild(ide);

    var resetBtn = u.button("Start again", { kind: "link", icon: "replay", class: "btn-reset" });
    var rstudioBtn = u.button("Try it in RStudio", { kind: "link", icon: "rstudio", class: "btn-rstudio" });
    root.appendChild(h("div", { class: "till-tools" }, resetBtn, rstudioBtn));
    var styleHolder = h("div", { class: "style-holder" });
    var showMeRow = h("div", { class: "showme-row" });
    var fallback = h("div", { class: "till-fallback" });
    root.appendChild(fb.el);
    root.appendChild(styleHolder);
    root.appendChild(showMeRow);
    root.appendChild(fallback);
    var hints = hintsPanel(item, st, function () { changed("hint"); });
    if (hints.el) root.appendChild(hints.el);
    var after = h("div", { class: "item-after" });
    root.appendChild(after);

    function changed(type) {
      st.s = strikesOf(st);
      hints.refresh();
      if (ctx.onUpdate) ctx.onUpdate(st, { type: type });
    }

    /** The console before anything has run (or after Show me): what to do next. */
    function consoleIdle(note) {
      consoleMode = "idle";
      idleNote = note || null;
      u.clear(consoleBody);
      if (rc.status.get() === "failed" && !st.ok) {
        consoleBody.appendChild(h("p", { class: "console-hint console-unavailable" },
          "R isn't available in this browser, so Run and Check can't work here. Use ",
          h("strong", null, "Try it in RStudio"), " below: this task works the same way there."));
        return;
      }
      if (note) { consoleBody.appendChild(h("p", { class: "console-hint" }, note)); return; }
      consoleBody.appendChild(h("p", { class: "console-hint" },
        "Press ", h("strong", null, "Run"), " to try your script — runs are free. ",
        h("strong", null, "Check my answer"), " runs it and grades it."));
    }

    function showResult(res, ranCode) {
      consoleMode = "result";
      u.clear(consoleBody);
      // Like RStudio: text in the console, charts in the Plots pane only.
      consoleBody.appendChild(rc.result(res, { plots: false }));
      var pics = res && Array.isArray(res.plots) ? res.plots : [];
      u.clear(plotsBody);
      var pv = rc.plots(pics, { code: ranCode });
      if (pv) { plotsBody.appendChild(pv); plotsPane.hidden = false; }
      else plotsPane.hidden = true;
      return !!pv;
    }

    /** While R runs, Run and Check stay focusable (aria-disabled, not disabled): focus stays put. */
    function setBusy(on, label) {
      busy = on;
      [runBtn, checkBtn].forEach(function (b) {
        if (on) b.setAttribute("aria-disabled", "true");
        else b.removeAttribute("aria-disabled");
      });
      checkBtn.disabled = !!st.ok;
      root.classList.toggle("is-busy", on);
      if (on) {
        consoleMode = "busy";
        u.clear(consoleBody);
        consoleBody.appendChild(label ? h("p", { class: "console-hint console-wait" }, h("span", { class: "spinner", "aria-hidden": "true" }), h("span", null, label))
          : rc.status.waitNote("Starting R… your script runs as soon as it's ready."));
      }
    }

    function code() { return editor ? editor.getValue() : initial; }

    function runner() { return FTT.R && typeof FTT.R.run === "function" ? FTT.R : null; }

    /** Wait for R, then call fn(R). Shows the fallback if R can't start. */
    function withR(fn) {
      var R = runner();
      if (!R) { showFallback(); consoleIdle(); return Promise.resolve(null); }
      var s = rc.status.get();
      if (s === "failed") { showFallback(); consoleIdle(); return Promise.resolve(null); }
      setBusy(true, s === "ready" ? "Running…" : null);
      return rc.status.whenReady().then(function (ok) {
        if (!ok) { setBusy(false); consoleIdle(); showFallback(); return null; }
        if (rc.status.get() !== "busy") setBusy(true, "Running…");
        return Promise.resolve(fn(R)).then(function (res) { setBusy(false); return res; }, function (err) {
          setBusy(false);
          consoleMode = "result";
          u.clear(consoleBody);
          consoleBody.appendChild(h("p", { class: "run-problem" }, "R couldn't run this script. Try again."));
          if (global.console) console.warn("[Food Truck Tycoon] run failed", err);
          return null;
        });
      });
    }

    /** A Check verdict no longer matches the script once it changes or runs again. */
    function verdictOutOfDate() {
      if (st.ok) return;
      var kind = fb.kind();
      if (kind === "warn") fb.clear();
      else if (kind === "bad") fb.stale("From your last Check. Press Check my answer again to see if it passes now.");
    }

    /** Bring new output (or a new chart) into view, keeping the button that was pressed on screen. */
    function showOutput(hasPlot, from) {
      var keep = from && !u.touchFirst() ? from : null;
      var target = hasPlot ? plotsPane : consolePane;
      var go = function () { u.reveal(target, keep || target); };
      var img = hasPlot ? plotsBody.querySelector("img") : null;
      if (img && !img.complete && img.decode) img.decode().then(go, go);
      else go();
    }

    function run(from) {
      if (busy) return;
      sound("run");
      verdictOutOfDate();
      var ran = code();
      withR(function (R) { return R.run({ code: ran, setup: item.setup, files: item.files }); }).then(function (res) {
        if (!res) return;
        var hasPlot = showResult(res, ran);
        if (res.problem === "unavailable") showFallback();
        u.announce(res.problem ? rc.problemText(res.problem) : "Ran your script. " + (res.hadError ? "R printed an error." : hasPlot ? "Your chart is in the Plots pane." : "Output is in the console."));
        showOutput(hasPlot, from);
      });
    }

    function firstFailure(res) {
      var list = Array.isArray(res.checks) ? res.checks : [];
      for (var i = 0; i < list.length; i++) {
        if (list[i] && !list[i].ok) return list[i].message || (item.checks && item.checks[i] && item.checks[i].fail) || "Not quite yet.";
      }
      return "Not quite yet.";
    }

    function check(from) {
      if (busy || st.ok) return;
      var R = runner();
      if (!R || typeof R.check !== "function") { showFallback(); consoleIdle(); return; }
      sound("run");
      var ran = code();
      withR(function (r) { return r.check({ code: ran, setup: item.setup, files: item.files, checks: item.checks }); }).then(function (res) {
        if (!res) return;
        showResult(res, ran);
        if (res.problem === "blank" || res.problem === "unavailable" || res.problem === "timeout") {
          fb.show("warn", res.problem === "blank" ? "Fill in the blank first." : "That didn't run.", rc.problemText(res.problem));
          if (res.problem === "unavailable") showFallback();
          u.reveal(fb.el, from && !u.touchFirst() ? from : fb.el);
          return;
        }
        if (res.passed && !res.problem) {
          solve(res, false);
          return;
        }
        st.fc += 1;
        sound("wrong");
        fb.show("bad", "Not yet.", res.failure || (res.problem ? rc.problemText(res.problem) : firstFailure(res)));
        if (res.setupError && global.console) console.warn("[Food Truck Tycoon] setup problem in " + item.id + ":", res.setupError);
        renderShowMe();
        changed("strike");
        // The verdict (and Show me) sit below the panes: bring them up, keeping Check on screen.
        u.reveal(showMeRow.firstChild ? showMeRow : fb.el, from && !u.touchFirst() ? from : fb.el);
      });
    }

    /** The game puts code in the editor (Show me, Start again) without it counting as an edit. */
    function putCode(value) {
      if (!editor) return;
      settingCode = true;
      try { editor.setValue(value); } finally { settingCode = false; }
      clearTimeout(draftTimer);
      writeDraft(key, value);
    }

    function renderShowMe() {
      u.clear(showMeRow);
      if (st.ok || st.fc < u.revealAfter() || !item.solution) return;
      if (st.sm) {
        showMeRow.appendChild(h("p", { class: "showme-note" }, "Rosa's answer is in the editor. Read it, then press Check my answer."));
        return;
      }
      var btn = u.button("Show me the answer", { kind: "ghost", icon: "idea", class: "btn-showme" });
      btn.addEventListener("click", function () {
        st.sm = 1;
        sound("reveal");
        putCode(item.solution);
        // The old verdict and the old output were about the old script: clear them.
        fb.clear();
        u.clear(plotsBody);
        plotsPane.hidden = true;
        consoleIdle("Rosa's answer is in the editor. Press Run to see what it prints, or Check my answer.");
        renderShowMe();
        changed("showme");
        if (editor) editor.focus();
      });
      showMeRow.appendChild(h("p", { class: "showme-note" }, "Stuck? Rosa can fill in the answer (it counts as a strike)."));
      showMeRow.appendChild(btn);
    }

    function showFallback() {
      u.clear(fallback);
      if (st.ok) return;
      var solutionBox = h("div", { class: "fallback-solution", hidden: true },
        h("p", { class: "pane-label" }, "Rosa's answer"), rc.code(item.solution || ""),
        item.solution ? rc.snippet(item.solution, item.setup, item.files, { label: "What it prints" }) : null);
      var showBtn = u.button("Show Rosa's answer", { kind: "ghost", icon: "idea", class: "btn-fallback-answer" });
      showBtn.addEventListener("click", function () { solutionBox.hidden = false; showBtn.hidden = true; u.focusEl(solutionBox, { preventScroll: true }); });
      var doneBtn = u.button("I've done it in RStudio", { kind: "ghost", icon: "check", class: "btn-fallback-done" });
      doneBtn.addEventListener("click", function () {
        st.rs = 1;
        solve(null, false);
      });
      var retry = u.button("Try starting R again", { kind: "link", icon: "replay", class: "btn-fallback-retry" });
      retry.addEventListener("click", function () {
        u.focusEl(runBtn, { preventScroll: true });
        u.clear(fallback);
        setBusy(true, null);
        rc.status.start().then(function (ok) {
          setBusy(false);
          consoleIdle();
          if (!ok) showFallback();
        });
      });
      fallback.appendChild(h("div", { class: "fallback-box", role: "note" },
        h("p", { class: "fallback-title" }, u.icon("warn"), h("span", null, "R couldn't start in this browser")),
        h("p", null, "You can still do this task in RStudio: download the data and a starter script, run it, then compare with Rosa's answer. (Tasks done this way earn no takings.)"),
        h("div", { class: "fallback-actions" },
          u.button("Try it in RStudio", { kind: "primary", icon: "rstudio", class: "btn-fallback-rstudio", onClick: function () { rstudioDialog(item, ctx); } }),
          showBtn, doneBtn, retry),
        solutionBox));
    }

    function solve(res, restoring) {
      st.ok = 1;
      if (!restoring) {
        st.t = st.rs ? 0 : takingsFor("till", isClean(st));
        if (res && Array.isArray(res.style) && res.style.length) st.sty = res.style.map(function (r) { return { rule: r.rule, line: r.line }; }).slice(0, 4);
      }
      checkBtn.disabled = true;
      checkBtn.removeAttribute("aria-disabled");
      u.setLabel(checkBtn, "Done");
      u.clear(showMeRow);
      u.clear(fallback);
      hints.lock();
      if (st.rs) fb.show("ok", "Marked as done in RStudio.", "Compare your script with Rosa's answer below.");
      else fb.show("ok", st.s === 0 ? "Passed, first time!" : "Passed.", st.sm ? "That's Rosa's answer — make sure each line makes sense to you." : "Every check passed.");
      if (consoleMode === "idle") consoleIdle();
      u.clear(styleHolder);
      var note = styleReminder(st.sty);
      if (note) styleHolder.appendChild(note);
      u.clear(after);
      var extra = null;
      if (item.solution && (st.rs || st.sm || (editor && editor.getValue().trim() !== String(item.solution).trim()))) {
        extra = h("details", { class: "rosa-version", open: st.rs ? true : null },
          h("summary", null, "Rosa's version"),
          rc.code(item.solution),
          rc.snippet(item.solution, item.setup, item.files, { label: "What Rosa's version prints" }));
      }
      var ex = explainBox(item, extra);
      if (ex) after.appendChild(ex);
      if (!restoring) {
        sound("correct");
        if (ctx.onSolved) ctx.onSolved({ takings: st.t, strikes: st.s, hints: st.h, clean: isClean(st), rstudio: !!st.rs });
        changed("solved");
      }
    }

    // Wire up.
    if (UI.Editor) {
      editor = UI.Editor.create(editorHost, {
        value: initial,
        label: "R script for this task",
        describedBy: promptEl.id,
        onRun: function () { run(null); },
        onCheck: function () { check(null); },
        onChange: function (value) {
          if (!settingCode) verdictOutOfDate();
          clearTimeout(draftTimer);
          draftTimer = setTimeout(function () { writeDraft(key, value); }, 400);
        }
      });
    } else {
      editorHost.appendChild(h("pre", { class: "code-fallback" }, initial));
    }
    runBtn.addEventListener("click", function () { run(runBtn); });
    checkBtn.addEventListener("click", function () { check(checkBtn); });
    rstudioBtn.addEventListener("click", function () { rstudioDialog(item, ctx); });
    resetBtn.addEventListener("click", function () {
      if (!editor) return;
      var D = UI.dialogs;
      var doReset = function () {
        putCode(String(item.starter || ""));
        verdictOutOfDate();
        editor.focus();
      };
      if (D && editor.getValue() !== String(item.starter || "")) {
        D.confirm({ title: "Start again?", message: "Put the starter script back in the editor? Your changes will be lost.", confirmLabel: "Start again", danger: true })
          .then(function (yes) { if (yes) doReset(); });
      } else doReset();
    });
    consoleIdle();
    offStatus = rc.status.on(function (status) {
      if (status === "failed" && !st.ok) showFallback();
      // The idle console says whether Run can work; keep that true as R's status changes.
      if (consoleMode === "idle" && (status === "failed" || status === "ready")) consoleIdle(idleNote);
    });
    if (rc.status.get() === "failed" && !st.ok) showFallback();
    if (st.ok) solve(null, true);
    else renderShowMe();

    return {
      el: root,
      // Straight into the script at the first blank (the editor is described by the task), except
      // on a touch-first device, where that would pop up the keyboard over the task.
      focus: function () {
        if (!editor || st.ok || u.touchFirst()) { u.focusEl(promptEl, { preventScroll: true }); return; }
        if (editor.firstBlank()) editor.selectFirstBlank();
        else editor.focus();
      },
      refresh: function () { if (editor) editor.refresh(); },
      destroy: function () {
        clearTimeout(draftTimer);
        if (editor) {
          writeDraft(key, editor.getValue());
          editor.destroy();
        }
        if (offStatus) offStatus();
      }
    };
  }

  // ------------------------------------------------------------------------------------
  // Public: create
  // ------------------------------------------------------------------------------------

  function create(item, ctx) {
    ctx = ctx || {};
    var st = loadState(ctx.state);
    var view;
    // Mark the item element as solved (styling and tests), then pass the news on.
    var inner = Object.assign({}, ctx, {
      onSolved: function (outcome) {
        if (view && view.el) view.el.classList.add("is-solved");
        if (ctx.onSolved) ctx.onSolved(outcome);
      }
    });
    if (item.type === "choice" || item.type === "truefalse") view = createQuestion(item, inner, st);
    else if (item.type === "bug") view = createBug(item, inner, st);
    else if (item.type === "till") view = createTill(item, inner, st);
    else {
      view = { el: h("div", { class: "item" }, h("p", null, "This item can't be shown.")), focus: function () {}, destroy: function () {} };
      st.ok = 1;
    }
    view.state = function () { return st; };
    view.solved = function () { return !!st.ok; };
    view.el.setAttribute("data-item", item.id);
    view.el.setAttribute("data-type", item.type);
    if (st.ok) view.el.classList.add("is-solved");
    return view;
  }

  // ------------------------------------------------------------------------------------
  // Practice rounds: a question with no feedback, and its review
  // ------------------------------------------------------------------------------------

  /** opts: { seed, picked (value or undefined), onPick(value) } */
  function quiz(item, opts) {
    opts = opts || {};
    var root = h("div", { class: "item item-" + item.type + " item-quiz" + (item.kind ? " kind-" + item.kind : "") });
    root.appendChild(typeTag(item));
    root.appendChild(h("div", { class: "item-prompt" }, richBlock(item.type === "truefalse" ? item.statement : item.prompt, "prompt-rich")));
    var block = questionCode(item, false);
    if (block) root.appendChild(block);
    if (item.type === "truefalse") root.appendChild(h("p", { class: "tf-ask" }, "True or false?"));
    var group = h("div", { class: "options" + (item.kind === "predict" ? " options-console" : "") + (item.type === "truefalse" ? " options-tf" : ""), role: "radiogroup", "aria-label": "Answers" });
    var choices = choicesOf(item, opts.seed);
    var btns = [];
    choices.forEach(function (c, i) {
      var selected = opts.picked === c.value;
      var btn = h("button", { type: "button", class: "option" + (selected ? " is-picked" : ""), role: "radio", "aria-checked": selected ? "true" : "false", "data-value": String(c.value), tabindex: selected || (opts.picked === undefined && i === 0) ? "0" : "-1" },
        item.type === "truefalse" ? null : h("span", { class: "opt-letter", "aria-hidden": "true" }, LETTERS[i]),
        h("span", { class: "opt-body" }, c.content),
        h("span", { class: "opt-mark", "aria-hidden": "true" }));
      btn.addEventListener("click", function () { select(i); });
      btn.addEventListener("keydown", function (e) {
        var dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        select((i + dir + btns.length) % btns.length);
      });
      btns.push(btn);
      group.appendChild(btn);
    });
    function select(i) {
      btns.forEach(function (b, j) {
        b.classList.toggle("is-picked", j === i);
        b.setAttribute("aria-checked", j === i ? "true" : "false");
        b.tabIndex = j === i ? 0 : -1;
      });
      u.focusEl(btns[i], { preventScroll: true });
      sound("click");
      if (opts.onPick) opts.onPick(choices[i].value);
    }
    root.appendChild(group);
    return {
      el: root,
      focus: function () {
        var target = btns.filter(function (b) { return b.tabIndex === 0; })[0] || btns[0];
        u.focusEl(target, { preventScroll: true });
      }
    };
  }

  /** A round question reviewed: the player's answer, the right one and why. */
  function review(item, answer, opts) {
    opts = opts || {};
    var right = isCorrect(item, answer);
    var root = h("article", { class: "review-item " + (right ? "is-right" : "is-wrong") });
    root.appendChild(h("p", { class: "review-verdict" }, u.icon(right ? "correct" : "wrong"), h("span", null, right ? "Right" : answer === undefined || answer === null ? "Not answered" : "Not right")));
    root.appendChild(h("div", { class: "item-prompt" }, richBlock(item.type === "truefalse" ? item.statement : item.prompt, "prompt-rich")));
    var block = questionCode(item, true);
    if (block) root.appendChild(block);
    var group = h("ul", { class: "review-options" + (item.kind === "predict" ? " options-console" : "") });
    choicesOf(item, opts.seed).forEach(function (c) {
      var mine = answer === c.value;
      var cls = c.correct ? "is-correct" : mine ? "is-wrong" : "";
      group.appendChild(h("li", { class: "review-option " + cls },
        h("span", { class: "opt-body" }, c.content),
        c.correct ? h("span", { class: "review-tag tag-right" }, "right answer") : null,
        mine ? h("span", { class: "review-tag tag-mine" }, "your answer") : null,
        (mine || c.correct) && c.why && item.type !== "truefalse" ? h("div", { class: "review-why" }, rich.inline(c.why)) : null));
    });
    root.appendChild(group);
    if (item.type === "truefalse" && item.why) root.appendChild(h("div", { class: "review-why" }, rich.inline(item.why)));
    var reveal = breaksReveal(item);
    if (reveal) root.appendChild(reveal);
    if (item.explain) root.appendChild(h("div", { class: "review-explain" }, richBlock(item.explain)));
    return root;
  }

  UI.items = {
    create: create,
    quiz: quiz,
    review: review,
    isCorrect: isCorrect,
    takingsFor: takingsFor,
    strikesOf: strikesOf,
    isClean: isClean,
    restoreState: restoreState,
    compactState: compactState,
    assignedNames: assignedNames,
    rScript: rScript,
    rstudioDialog: rstudioDialog,
    styleReminder: styleReminder,
    breaksPanel: breaksPanel,
    fixedPair: fixedPair,
    rosaSays: rosaSays,
    TYPE_LABEL: TYPE_LABEL
  };
})(typeof window !== "undefined" ? window : globalThis);
