/*
 * Food Truck Tycoon — practice rounds (DESIGN §4.6): the health inspection and the food truck
 * festival. Questions are drawn from the shifts' own quick questions, balanced by session; no
 * hints and no feedback until the end, then a review of every question with its explanation.
 * A score of 80 % or more unlocks the round's truck feature. Registered as FTT.UI.screens.round.
 *
 * A round in progress is kept in this browser only (as an FTT.Save draft, like till code: never
 * in an LMS's suspend data or a save code), so leaving for the lot or reloading the page
 * doesn't lose it. Where the browser can't store it, the page asks before it's closed.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;
  var screens = (UI.screens = UI.screens || {});

  function sound(name, arg) { if (UI.sound) UI.sound.play(name, arg); }

  /** Draw `count` questions: one from each session in turn (shuffled within), then shuffle. */
  function draw(round, rand) {
    var c = FTT.content;
    var pool = c && c.roundPool ? u.safe(function () { return c.roundPool(round.id); }, []) : [];
    var bySession = {};
    var order = [];
    pool.forEach(function (entry) {
      if (!bySession[entry.shift]) { bySession[entry.shift] = []; order.push(entry.shift); }
      bySession[entry.shift].push(entry);
    });
    order.forEach(function (sid) { bySession[sid] = u.shuffle(bySession[sid], rand); });
    var count = Math.min(round.count || pool.length, pool.length);
    var picked = [];
    var turn = 0;
    while (picked.length < count) {
      var progressed = false;
      for (var i = 0; i < order.length && picked.length < count; i++) {
        var list = bySession[order[(i + turn) % order.length]];
        if (list.length) { picked.push(list.shift()); progressed = true; }
      }
      turn += 1;
      if (!progressed) break;
    }
    return u.shuffle(picked, rand);
  }

  // ---- A round in progress ---------------------------------------------------------------
  // The draft: { v: 1, seed, i: the question on screen, q: ["shift/itemId", …], a: [answer or null, …] }

  function progressKey(roundId) { return "round/" + roundId; }

  function validAnswer(item, a) {
    if (item.type === "truefalse") return typeof a === "boolean";
    return typeof a === "number" && a >= 0 && a === Math.floor(a) && a < (item.options || []).length;
  }

  /** The saved round, matched to the questions the content has now: { questions, answers, index, seed } or null. */
  function readProgress(round) {
    var S = FTT.Save;
    if (!round || !S || typeof S.draft !== "function") return null;
    var raw = u.safe(function () { return S.draft(progressKey(round.id)); }, null);
    var data = raw ? u.safe(function () { return JSON.parse(raw); }, null) : null;
    if (!data || typeof data !== "object" || !Array.isArray(data.q)) return null;
    var c = FTT.content;
    var byKey = Object.create(null);
    (c && c.roundPool ? u.safe(function () { return c.roundPool(round.id); }, []) : []).forEach(function (e) {
      if (e && e.item) byKey[e.shift + "/" + e.item.id] = e;
    });
    var questions = [];
    var answers = [];
    var keys = [];
    var onScreen = typeof data.q[data.i] === "string" ? data.q[data.i] : null;
    data.q.slice(0, 100).forEach(function (key, i) {
      if (typeof key !== "string" || !byKey[key] || keys.indexOf(key) >= 0) return;   // gone from the content
      keys.push(key);
      questions.push(byKey[key]);
      var a = Array.isArray(data.a) ? data.a[i] : undefined;
      answers.push(validAnswer(byKey[key].item, a) ? a : undefined);
    });
    if (!questions.length) return null;
    var firstOpen = answers.indexOf(undefined);
    var index = onScreen ? keys.indexOf(onScreen) : -1;
    if (index < 0) index = firstOpen >= 0 ? firstOpen : questions.length - 1;
    if (firstOpen >= 0 && firstOpen < index) index = firstOpen;   // nothing skipped
    return {
      questions: questions, answers: answers, index: index,
      seed: typeof data.seed === "string" && data.seed.length <= 20 ? data.seed : String(Math.floor(Math.random() * 1e9))
    };
  }

  /** For the lot: { answered, of } for a round in progress, or null. */
  function progressSummary(roundId) {
    var c = FTT.content;
    var round = c && c.round ? u.safe(function () { return c.round(roundId); }, null) : null;
    var p = readProgress(round);
    if (!p) return null;
    return { answered: p.answers.filter(function (a) { return a !== undefined; }).length, of: p.questions.length };
  }

  /** Whether this browser keeps what's stored (a reload brings it back). */
  function browserKeeps() {
    try {
      var ls = global.localStorage;
      ls.setItem("ftt-probe", "1");
      ls.removeItem("ftt-probe");
      return true;
    } catch (e) { return false; }
  }

  screens.round = function (params, app) {
    var c = FTT.content;
    var round = c && c.round ? u.safe(function () { return c.round(params.id); }, null) : null;
    var root = h("section", { class: "screen screen-round" });
    if (!round) {
      root.appendChild(h("div", { class: "page-narrow" }, h("h1", null, "This round isn't available"),
        u.button("Back to the lot", { kind: "primary", icon: "back", onClick: function () { app.go("lot"); } })));
      return { el: root, title: "Practice round" };
    }
    var feature = c.feature ? u.safe(function () { return c.feature(round.feature); }, null) : null;
    var passMark = typeof round.pass === "number" ? round.pass : 0.8;
    var questions = [];
    var answers = [];
    var seedBase = String(Math.floor(Math.random() * 1e9));
    var index = 0;
    var quizView = null;
    var playing = false;     // a round is under way (not finished)
    var kept = false;        // the last save of it worked and this browser keeps it

    function saveProgress() {
      var S = FTT.Save;
      kept = false;
      if (!playing || !questions.length || !S || typeof S.saveDraft !== "function") return false;
      var data = {
        v: 1, seed: seedBase, i: index,
        q: questions.map(function (q) { return q.shift + "/" + q.item.id; }),
        a: answers.map(function (a) { return a === undefined ? null : a; })
      };
      var ok = u.safe(function () { return S.saveDraft(progressKey(round.id), JSON.stringify(data)); }, false) === true;
      kept = ok && browserKeeps();
      return ok;
    }

    function clearProgress() {
      var S = FTT.Save;
      if (S && typeof S.saveDraft === "function") u.safe(function () { S.saveDraft(progressKey(round.id), null); });
    }

    // Where the round can't be kept for a reload, ask before the page goes.
    function beforeUnload(e) {
      if (!playing || kept) return undefined;
      e.preventDefault();
      e.returnValue = "";
      return "";
    }
    global.addEventListener("beforeunload", beforeUnload);

    function record() {
      var p = u.profile();
      return p && p.rounds && p.rounds[round.id] ? p.rounds[round.id] : null;
    }

    function intro() {
      u.clear(root);
      var rec = record();
      var pool = c.roundPool ? u.safe(function () { return c.roundPool(round.id).length; }, 0) : 0;
      var size = Math.min(round.count || 0, pool);
      var saved = readProgress(round);
      var answered = saved ? saved.answers.filter(function (a) { return a !== undefined; }).length : 0;
      var start = u.button(saved ? "Start a new round" : "Start the round", { kind: saved ? "ghost" : "primary", size: saved ? null : "lg", after: saved ? null : "next", icon: saved ? "replay" : null, class: "btn-start-round", disabled: size < 4 });
      function begin() {
        questions = draw(round, Math.random);
        answers = questions.map(function () { return undefined; });
        index = 0;
        seedBase = String(Math.floor(Math.random() * 1e9));
        playing = true;
        saveProgress();
        sound("horn");
        ask();
      }
      start.addEventListener("click", function () {
        if (!saved) { begin(); return; }
        UI.dialogs.confirm({ title: "Start a new round?", message: "The round you started (" + answered + " of " + saved.questions.length + " answered) will be lost.", confirmLabel: "Start a new round", danger: true })
          .then(function (yes) { if (yes) begin(); });
      });
      var resume = saved ? u.button("Carry on", { kind: "primary", size: "lg", after: "next", class: "btn-resume-round" }) : null;
      if (resume) {
        resume.addEventListener("click", function () {
          questions = saved.questions;
          answers = saved.answers;
          index = saved.index;
          seedBase = saved.seed;
          playing = true;
          saveProgress();
          sound("page");
          ask();
        });
      }
      root.appendChild(h("div", { class: "page-narrow round-intro" },
        h("article", { class: "ticket round-ticket" },
          h("p", { class: "ticket-kicker" }, "Practice round"),
          h("h1", { class: "ticket-title" }, round.title),
          h("p", { class: "lead" }, round.subtitle),
          UI.rich.block({ list: [
            size + " questions from the shifts" + (size < (round.count || 0) ? " (more appear as more shifts are available)" : "") + ".",
            "No hints and no feedback until the end: then you can review every question.",
            "Score " + Math.round(passMark * 100) + "% or more" + (feature ? " to win the **" + feature.name.toLowerCase() + "** for your truck." : ".")
          ] }),
          rec && rec.plays ? h("p", { class: "round-best" }, "Your best: " + rec.best + " of " + rec.of + ".") : null,
          size < 4 ? h("p", { class: "round-wait" }, "There aren't enough questions for this round yet.") : null,
          saved ? h("p", { class: "round-saved" }, u.icon("replay"), h("span", null, "You have a round in progress: " + answered + " of " + saved.questions.length + " answered.")) : null,
          h("div", { class: "page-actions" },
            u.button("Back to the lot", { kind: "ghost", icon: "back", onClick: function () { app.go("lot"); } }),
            start, resume))));
      u.focusEl(root.querySelector("h1"), { preventScroll: true });
    }

    function ask() {
      u.clear(root);
      var q = questions[index];
      var next = u.button(index === questions.length - 1 ? "Finish" : "Next", { kind: "primary", after: "next", class: "btn-round-next", disabled: answers[index] === undefined });
      var back = u.button("Back", { kind: "ghost", icon: "back", disabled: index === 0 });
      quizView = UI.items.quiz(q.item, {
        seed: seedBase + "/" + q.shift + "/" + q.item.id,
        picked: answers[index],
        onPick: function (value) {
          answers[index] = value;
          next.disabled = false;
          saveProgress();
        }
      });
      next.addEventListener("click", function () {
        if (answers[index] === undefined) return;
        if (index < questions.length - 1) { index += 1; saveProgress(); sound("page"); ask(); }
        else finish();
      });
      back.addEventListener("click", function () { if (index > 0) { index -= 1; saveProgress(); ask(); } });
      var quit = u.button("Leave the round", { kind: "link", size: "sm", class: "btn-quit-round" });
      quit.addEventListener("click", function () {
        if (saveProgress()) {
          playing = false;
          if (UI.dialogs) UI.dialogs.toast("Your round is saved. Carry on from the lot any time.", { kind: "ok", icon: "correct" });
          app.go("lot");
          return;
        }
        UI.dialogs.confirm({ title: "Leave the round?", message: "Your answers in this round won't be kept.", confirmLabel: "Leave", danger: true })
          .then(function (yes) { if (yes) { playing = false; app.go("lot"); } });
      });
      root.appendChild(h("div", { class: "page-narrow round-play", "data-shift": q.shift, "data-item": q.item.id },
        h("header", { class: "round-head" },
          h("p", { class: "round-name" }, round.title),
          h("p", { class: "round-count" }, "Question " + (index + 1) + " of " + questions.length),
          u.progressBar(index / questions.length, "Round progress"), quit),
        h("p", { class: "round-from" }, "From shift " + q.shift),
        quizView.el,
        h("div", { class: "round-nav" }, back, next)));
      quizView.focus();
    }

    function finish() {
      var score = 0;
      questions.forEach(function (q, i) { if (UI.items.isCorrect(q.item, answers[i])) score += 1; });
      var of = questions.length;
      playing = false;
      clearProgress();
      var save = FTT.Save;
      var res = save && save.recordRound ? u.safe(function () { return save.recordRound(round.id, score, of); }, null) : null;
      app.refreshChrome();
      results(score, of, res || {});
    }

    function results(score, of, res) {
      u.clear(root);
      var pct = of ? Math.round((100 * score) / of) : 0;
      var passed = of > 0 && score / of >= passMark - 1e-9;
      var unlocked = feature && (res.unlocked || []).indexOf(feature.id) >= 0;
      var p = u.profile();
      var feats = FTT.Progress && p ? u.safe(function () { return FTT.Progress.features(p); }, []) : [];
      var reviewList = h("ol", { class: "review-list" });
      var wrongCount = 0;
      questions.forEach(function (q, i) {
        var right = UI.items.isCorrect(q.item, answers[i]);
        if (!right) wrongCount += 1;
        reviewList.appendChild(h("li", { class: right ? "is-right" : "is-wrong" },
          h("p", { class: "review-no" }, "Question " + (i + 1) + " · shift " + q.shift),
          UI.items.review(q.item, answers[i], { seed: seedBase + "/" + q.shift + "/" + q.item.id })));
      });
      // With a long review, let the player look at just the answers they missed.
      var filter = null;
      if (wrongCount > 0 && wrongCount < questions.length) {
        var box = h("input", { type: "checkbox", id: "review-only-wrong", class: "review-filter-input" });
        box.addEventListener("change", function () {
          reviewList.classList.toggle("only-wrong", box.checked);
          u.announce(box.checked ? "Showing the " + u.plural(wrongCount, "question") + " you missed." : "Showing every question.");
        });
        filter = h("p", { class: "review-filter" }, box, h("label", { for: "review-only-wrong" }, "Only show the " + u.plural(wrongCount, "question") + " I missed"));
      }
      var art = unlocked ? UI.truck.render(p && p.truck, { features: feats, scene: true, highlight: feature.id, title: "Your truck", className: "round-truck" }) : null;
      root.appendChild(h("div", { class: "page-narrow round-results" },
        h("article", { class: "ticket round-score" + (passed ? " is-passed" : "") },
          h("p", { class: "ticket-kicker" }, round.title),
          h("h1", { class: "score-title" }, passed ? "Passed!" : "Not this time"),
          h("p", { class: "score-big" }, h("span", { class: "score-num" }, score + " of " + of), h("span", { class: "score-pct" }, pct + "%")),
          h("p", null, passed
            ? (unlocked ? "The " + feature.name.toLowerCase() + " is yours: it's on your truck now." : "Well done — you scored " + Math.round(passMark * 100) + "% or more.")
            : "You need " + Math.round(passMark * 100) + "% to pass. Review the answers below, then try again."),
          res.isBest && res.best ? h("p", { class: "round-best" }, "A new best score!") : (typeof res.best === "number" ? h("p", { class: "round-best" }, "Your best: " + res.best + " of " + of + ".") : null),
          art ? h("div", { class: "round-art" }, art) : null,
          h("div", { class: "page-actions" },
            u.button("Back to the lot", { kind: "ghost", icon: "lot", onClick: function () { app.go("lot"); } }),
            u.button("Play again", { kind: "primary", icon: "replay", onClick: function () { app.go("round", { id: round.id }); } }))),
        h("section", { class: "round-review", "aria-labelledby": "review-h" },
          h("h2", { id: "review-h", class: "section-title" }, "Review your answers"),
          filter,
          reviewList)));
      u.focusEl(root.querySelector("h1"), { preventScroll: true });
      sound(passed ? "levelup" : "page");
      if (unlocked) setTimeout(function () { sound("unlock"); }, 600);
    }

    intro();
    return {
      el: root,
      title: round.title,
      focus: function () { u.focusEl(root.querySelector("h1"), { preventScroll: true }); },
      destroy: function () { global.removeEventListener("beforeunload", beforeUnload); }
    };
  };

  UI.rounds = { draw: draw, progress: progressSummary };
})(typeof window !== "undefined" ? window : globalThis);
