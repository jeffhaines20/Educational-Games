/*
 * Food Truck Tycoon — a shift (DESIGN §4.3): the situation and today's idea, the items one at
 * a time, then the close (takings, stars, the new truck feature). Progress saves after every
 * action (FTT.Save.saveShiftProgress), so a reload resumes at the same item.
 * Registered as FTT.UI.screens.shift; params: { id, restart }.
 *
 * `current` (saved in the shift record): { v: 2, phase: "intro" | "items", item, itemId, strikes,
 *   hints, takings, salt, answers: [per-item state with its item's id, see items.js] }.
 * A resume matches answers to items by id, so a shift whose items changed between visits keeps
 * the answers that still fit, drops the rest, and opens on the same item (or the first one not
 * yet solved if that item has gone). A v1 `current` (answers by position) still loads.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;
  var rc = UI.rconsole;
  var screens = (UI.screens = UI.screens || {});

  function S() { return FTT.Save || null; }
  function P() { return FTT.Progress || null; }

  function sound(name, arg) { if (UI.sound) UI.sound.play(name, arg); }

  /** A saved `current`, matched to the shift's items as they are now (by id when it has ids). */
  function cleanCurrent(raw, items) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    var count = items.length;
    if (!count) return null;
    var ids = items.map(function (it) { return it && it.id; });
    var list = Array.isArray(raw.answers) ? raw.answers.slice(0, 200) : [];
    var byId = list.some(function (a) { return a && typeof a === "object" && typeof a.id === "string"; });
    var answers = [];
    list.forEach(function (a, i) {
      var at = byId ? (a && typeof a.id === "string" ? ids.indexOf(a.id) : -1) : i;
      if (at < 0 || at >= count || answers[at]) return;
      var st = UI.items.restoreState(items[at], a);
      if (st) answers[at] = st;
    });
    for (var j = 0; j < answers.length; j++) if (!answers[j]) answers[j] = null;
    var item;
    if (typeof raw.itemId === "string" && raw.itemId) {
      item = ids.indexOf(raw.itemId);
      if (item < 0) item = firstUnsolved(answers, count);
    } else {
      item = Math.max(0, Math.min(count - 1, Math.floor(Number(raw.item) || 0)));
    }
    var c = {
      v: 2,
      phase: raw.phase === "items" ? "items" : "intro",
      item: item,
      strikes: 0, hints: 0, takings: 0,
      salt: Math.max(0, Math.floor(Number(raw.salt) || 0)),
      answers: answers
    };
    if (c.item > 0 || answers.some(Boolean)) c.phase = "items";
    return c;
  }

  /** The first item not yet solved (or the last item, when every one is solved). */
  function firstUnsolved(answers, count) {
    for (var i = 0; i < count; i++) if (!answers[i] || !answers[i].ok) return i;
    return count - 1;
  }

  function totals(current) {
    var t = { strikes: 0, hints: 0, takings: 0, solved: 0, wrong: 0, failedChecks: 0, showMe: 0 };
    current.answers.forEach(function (a) {
      if (!a || typeof a !== "object") return;
      // Strikes come from what happened (a save from before hints stopped being strikes counts
      // its hints in `s`, so `s` itself isn't trusted).
      t.strikes += UI.items.strikesOf(a);
      t.wrong += (Array.isArray(a.w) ? a.w.length : 0) + (Array.isArray(a.wl) ? a.wl.length : 0);
      t.failedChecks += Math.max(0, Number(a.fc) || 0);
      t.showMe += (a.sm ? 1 : 0) + (a.sm2 ? 1 : 0);
      t.hints += Math.max(0, Number(a.h) || 0);
      if (a.ok) { t.takings += Math.max(0, Number(a.t) || 0); t.solved += 1; }
    });
    return t;
  }

  /** "1 wrong pick, 1 failed Check": what the strikes in `t` (from totals) came from. */
  function strikeParts(t) {
    var parts = [];
    if (t.wrong) parts.push(u.plural(t.wrong, "wrong pick"));
    if (t.failedChecks) parts.push(u.plural(t.failedChecks, "failed Check"));
    if (t.showMe) parts.push(t.showMe === 1 ? "1 Show me" : t.showMe + " uses of Show me");
    return parts;
  }

  /** The most strikes that still earn two stars on a shift of `count` items (from FTT.Progress). */
  function twoStarLimit(count) {
    var Pr = P();
    if (!Pr || typeof Pr.starsFor !== "function") return 0;
    var k = 0;
    while (k < 100 && u.safe(function () { return Pr.starsFor(k + 1, count); }, 0) >= 2) k++;
    return k;
  }

  /** The base takings of an item type (no tip). */
  function baseTakings(type) {
    return UI.items.takingsFor(type, false);
  }

  /** The idea: title, body, "New today" chips and example transcripts. */
  function ideaBoard(shift, headingLevel) {
    var idea = shift.idea || {};
    var chips = Array.isArray(shift.newToday) && shift.newToday.length
      ? h("div", { class: "new-today" }, h("span", { class: "nt-label" }, "New today"),
        h("ul", { class: "nt-chips" }, shift.newToday.map(function (fn) { return h("li", null, h("code", null, fn)); })))
      : null;
    var examples = (idea.examples || []).map(function (ex, i) {
      return h("figure", { class: "idea-example" },
        h("figcaption", { class: "pane-label" }, (idea.examples.length > 1 ? "Example " + (i + 1) : "Example") + " · R console"),
        rc.snippet(ex.code, ex.setup, ex.files, { label: "Example: R console" }));
    });
    return h("article", { class: "chalkboard idea-board" },
      h("p", { class: "cb-kicker" }, u.icon("idea"), h("span", null, "Today's idea")),
      h(headingLevel || "h2", { class: "cb-title" }, idea.title || ""),
      UI.rich.block(idea.body, "cb-body"),
      chips,
      examples.length ? h("div", { class: "idea-examples" }, examples) : null);
  }

  screens.shift = function (params, app) {
    var id = params.id;
    var shift = u.getShift(id);
    var save = S();
    if (!shift) {
      return {
        title: "Shift " + id,
        el: h("section", { class: "screen screen-shift" }, h("div", { class: "page-narrow" },
          h("h1", null, "Shift " + (id || "") + " isn't available"),
          h("p", null, "This shift couldn't be loaded. The other shifts still work."),
          u.button("Back to the lot", { kind: "primary", icon: "back", onClick: function () { app.go("lot"); } })))
      };
    }
    var items = Array.isArray(shift.items) ? shift.items : [];
    var record = save && save.shiftRecord ? u.safe(function () { return save.shiftRecord(id); }, null) : null;
    var current = !params.restart && record && record.current ? cleanCurrent(record.current, items) : null;
    var resumed = !!current;
    if (!current) current = { v: 2, phase: "intro", item: 0, strikes: 0, hints: 0, takings: 0, salt: Math.floor(Math.random() * 1000), answers: [] };

    var view = null;          // the item view on screen
    var closed = false;
    var stage = h("div", { class: "shift-stage" });
    var takingsValue = h("span", { class: "sb-takings-value" }, u.money(totals(current).takings));
    var dots = h("ol", { class: "sb-dots", "aria-label": "Your progress through this shift" });
    var chip = rc.status.chip();
    var exitBtn = u.button("The lot", { kind: "ghost", size: "sm", icon: "back", class: "sb-exit", ariaLabel: "Back to the lot (your shift is saved)" });
    var ideaBtn = u.button("Today's idea", { kind: "ghost", size: "sm", icon: "idea", class: "sb-idea" });
    var bar = h("header", { class: "shift-bar" },
      h("div", { class: "sb-left" }, exitBtn,
        h("div", { class: "sb-title" }, h("span", { class: "sb-id" }, "Shift " + shift.id), h("span", { class: "sb-name" }, shift.title))),
      dots,
      h("div", { class: "sb-right" }, ideaBtn,
        h("span", { class: "sb-takings", title: "Takings this shift (the top bar shows your total)" }, u.icon("tipJar"),
          h("span", { class: "sb-takings-label" }, "This shift"), h("span", { class: "sr-only" }, ": "), takingsValue),
        chip));
    var root = h("section", { class: "screen screen-shift", "data-shift": shift.id }, bar, stage);

    function persist() {
      var t = totals(current);
      current.strikes = t.strikes;
      current.hints = t.hints;
      current.takings = t.takings;
      if (!save || !save.saveShiftProgress) return;
      // Small (it travels in an LMS's suspend data): each answer carries only what isn't a
      // default, plus its item's id so a resume can match it to the item.
      var payload = {
        v: 2, phase: current.phase, item: current.item, itemId: items[current.item] ? items[current.item].id : null,
        strikes: t.strikes, hints: t.hints, takings: t.takings, salt: current.salt,
        answers: current.answers.map(function (a, i) { return a && items[i] ? UI.items.compactState(a, items[i].id) : null; })
      };
      u.safe(function () { save.saveShiftProgress(id, payload); });
    }

    function paintDots() {
      u.clear(dots);
      items.forEach(function (it, i) {
        var a = current.answers[i];
        var done = !!(a && a.ok);
        var here = current.phase === "items" && i === current.item && !closed;
        dots.appendChild(h("li", { class: "sb-dot" + (done ? " is-done" : "") + (here ? " is-here" : ""), "aria-current": here ? "step" : null },
          h("span", { class: "sr-only" }, (i + 1) + ": " + (done ? "done" : here ? "current" : "to do"))));
      });
      dots.hidden = current.phase !== "items" || closed;
    }

    function paintTakings(animateFrom) {
      var to = totals(current).takings;
      if (typeof animateFrom === "number" && !u.reducedMotion()) countUp(takingsValue, animateFrom, to, 600);
      else takingsValue.textContent = u.money(to);
    }

    function countUp(el, from, to, ms) {
      var start = null;
      function step(ts) {
        if (start === null) start = ts;
        var k = Math.min(1, (ts - start) / ms);
        var eased = 1 - Math.pow(1 - k, 3);
        el.textContent = u.money(Math.round(from + (to - from) * eased));
        if (k < 1 && el.isConnected) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    function destroyView() {
      if (view && view.destroy) u.safe(function () { view.destroy(); });
      view = null;
    }

    /** After Start, Next or Close: if the new content starts above the window, scroll up to it. */
    function revealStage() {
      u.safe(function () {
        var top = stage.getBoundingClientRect().top - (bar.offsetHeight || 0) - 8;
        if (top >= 0) return;
        var y = Math.max(0, (global.pageYOffset || 0) + top);
        global.scrollTo({ top: y, behavior: u.reducedMotion() ? "auto" : "smooth" });
      });
    }

    // ---- Phase 1: the situation and today's idea --------------------------------------
    function showIntro(focus) {
      destroyView();
      current.phase = "intro";
      paintDots();
      ideaBtn.hidden = true;
      u.clear(stage);
      var startBtn = u.button(resumed && current.answers.length ? "Carry on" : "Start the shift", { kind: "primary", size: "lg", after: "next", class: "btn-start-shift" });
      startBtn.addEventListener("click", function () {
        current.phase = "items";
        persist();
        sound("page");
        showItem(current.item, true);
      });
      var feature = u.featureFor(shift.id);
      stage.appendChild(h("div", { class: "shift-intro" },
        h("article", { class: "ticket situation" },
          h("p", { class: "ticket-kicker" }, "Shift " + shift.id + " · The situation"),
          h("h1", { class: "ticket-title" }, shift.title),
          UI.rich.block(shift.story, "ticket-body"),
          h("p", { class: "ticket-meta" }, u.plural(items.length, "item") + " · about 15 minutes" + (feature ? " · unlocks: " + feature.name : ""))),
        ideaBoard(shift, "h2"),
        h("div", { class: "intro-actions" }, startBtn)));
      if (focus !== false) u.focusEl(stage.querySelector("h1"), { preventScroll: true });
    }

    // ---- Phase 2: the items -------------------------------------------------------------
    function showItem(index, focus) {
      destroyView();
      current.phase = "items";
      current.item = index;
      ideaBtn.hidden = false;
      paintDots();
      u.clear(stage);
      var item = items[index];
      var nextBtn = u.button(index === items.length - 1 ? "Close the shift" : "Next", { kind: "primary", size: "lg", after: "next", class: "btn-next-item" });
      var gained = h("p", { class: "gained", role: "status", "aria-live": "polite" });
      var nav = h("div", { class: "item-nav" }, gained, nextBtn);
      var counter = h("p", { class: "item-counter" }, (index + 1) + " of " + items.length);
      nextBtn.hidden = true;
      view = UI.items.create(item, {
        shiftId: shift.id,
        seed: shift.id + "/" + item.id + "/" + current.salt,
        state: current.answers[index],
        onUpdate: function (st) {
          current.answers[index] = st;
          persist();
          paintDots();
        },
        onSolved: function (outcome) {
          if (view) current.answers[index] = view.state();
          var before = totals(current).takings - (outcome.takings || 0);
          persist();
          paintTakings(before);
          paintDots();
          showGain(outcome, item, gained);
          nextBtn.hidden = false;
          if (outcome.takings > 0) setTimeout(function () { sound("cash"); }, 250);
          setTimeout(function () {
            if (!nextBtn.isConnected) return;
            // Show the verdict and Next together when they fit; focus Next then. When they
            // don't (a long explanation, a short window), keep the verdict in view and focus
            // it: Tab goes on to Next once it has been read.
            var fb = stage.querySelector(".feedback:not(:empty)");
            var fits = u.reveal(nextBtn, fb);
            if (fits || !fb) u.focusEl(nextBtn, { preventScroll: true });
            else u.focusEl(fb, { preventScroll: true });
          }, 60);
        }
      });
      if (view.solved()) {
        nextBtn.hidden = false;
        var st = view.state();
        if (st && st.ok) showGain({ takings: st.t || 0, strikes: UI.items.strikesOf(st), hints: st.h || 0, rstudio: !!st.rs }, item, gained, true);
      }
      nextBtn.addEventListener("click", function () {
        if (!view || !view.solved()) return;
        if (index < items.length - 1) {
          current.item = index + 1;
          persist();
          sound("page");
          showItem(index + 1, true);
        } else {
          closeShift();
        }
      });
      stage.appendChild(h("div", { class: "item-stage" }, counter, view.el, nav));
      if (focus !== false) {
        revealStage();
        setTimeout(function () { if (view) view.focus(); }, 30);
      }
    }

    /** "+$15 ($10 and a $5 tip)", or why there was no tip: "+$10 (no tip after a hint)". */
    function showGain(outcome, item, el, quiet) {
      if (outcome.rstudio) { el.textContent = "Done in RStudio — no takings for this one."; return; }
      var base = baseTakings(item.type);
      var t = outcome.takings || 0;
      var strikes = Math.max(0, Number(outcome.strikes) || 0);
      var hints = Math.max(0, Number(outcome.hints) || 0);
      var why = "";
      if (t > base) why = " (" + u.money(base) + " and a " + u.money(t - base) + " tip)";
      else if (strikes) why = " (no tip after " + (strikes === 1 ? "a strike" : strikes + " strikes") + ")";
      else if (hints) why = " (no tip after " + (hints === 1 ? "a hint" : hints + " hints") + ")";
      u.clear(el);
      el.appendChild(u.icon("takings"));
      el.appendChild(h("span", null, "+" + u.money(t) + why));
      if (!quiet) el.classList.add("pop");
    }

    // ---- Phase 3: the close -------------------------------------------------------------
    function closeShift() {
      if (closed) return;
      closed = true;
      destroyView();
      var t = totals(current);
      var profileBefore = u.profile();
      var garageBefore = P() && profileBefore ? u.safe(function () { return P().garage(profileBefore).owned; }, []) : [];
      var res = null;
      if (save && save.recordShift) {
        // Hints cost tips, not stars, so they aren't passed on (FTT.Save would count each hint
        // as a strike as well).
        res = u.safe(function () { return save.recordShift(id, { strikes: t.strikes, takings: t.takings, itemCount: items.length }); }, null);
      }
      var rec = save && save.shiftRecord ? u.safe(function () { return save.shiftRecord(id); }, null) : null;
      if (rec && rec.current && save.clearShiftProgress) u.safe(function () { save.clearShiftProgress(id); });
      var stars = res && typeof res.stars === "number" ? res.stars : (P() ? u.safe(function () { return P().starsFor(t.strikes, items.length); }, 1) : 1);
      app.refreshChrome();
      showClose(t, stars, res || {}, garageBefore);
    }

    function showClose(t, stars, res, garageBefore) {
      paintDots();
      ideaBtn.hidden = true;
      u.clear(stage);
      var profile = u.profile();
      var feature = u.featureFor(shift.id);
      var feats = P() && profile ? u.safe(function () { return P().features(profile); }, []) : [];
      var isNew = !!(feature && (res.unlocked || []).indexOf(feature.id) >= 0);
      var garageAfter = P() && profile ? u.safe(function () { return P().garage(profile); }, null) : null;
      var newGarage = garageAfter ? garageAfter.items.filter(function (it) { return it.owned && garageBefore.indexOf(it.id) < 0; }) : [];
      var tips = 0;
      current.answers.forEach(function (a, i) {
        if (a && a.ok && items[i]) tips += Math.max(0, (a.t || 0) - (a.t ? baseTakings(items[i].type) : 0));
      });

      var truckSvg = UI.truck.render(profile && profile.truck, { features: feats, scene: true, locked: false, highlight: feature ? feature.id : null, title: (profile && profile.truck && profile.truck.name) || "Your truck", className: "close-truck-svg" });
      var takingsBig = h("span", { class: "close-takings-num" }, u.money(0));
      var starsEl = u.stars(stars, 3, "xl");
      var bestTakings = P() && profile ? u.safe(function () { return P().bestTakings(profile, shift.id); }, t.takings) : t.takings;
      var next = P() ? u.safe(function () { return P().nextAfter(shift.id, profile); }, null) : null;
      var overall = P() && profile ? u.safe(function () { return P().overall(profile); }, null) : null;
      var seenFinale = save && save.hasSeen ? u.safe(function () { return save.hasSeen("finale"); }, true) : true;

      var lines = [];
      if (feature) {
        lines.push(h("p", { class: "close-feature" + (isNew ? " is-new" : "") }, u.icon("sparkle"),
          h("span", null, isNew ? "New on your truck: " : "On your truck: ", h("strong", null, feature.name), " — " + (feature.label || ""))));
      }
      if (res.levelUp) {
        var to = res.levelUp.to;
        var lvl = P() && profile ? u.safe(function () { return P().levelFor(profile); }, null) : null;
        lines.push(h("div", { class: "level-up", role: "status" }, u.icon("level"),
          h("div", null, h("p", { class: "lu-title" }, "Level up!"),
            h("p", null, "Your business is now ", h("strong", null, (lvl && lvl.title) || (typeof to === "string" ? to : "")), lvl ? ". Your rank: " + lvl.rank + "." : "."))));
      }
      if (newGarage.length) {
        lines.push(h("p", { class: "close-garage" }, u.icon("garage"),
          h("span", null, "New in the garage: ", newGarage.map(function (g, i) { return [i ? ", " : "", h("strong", null, g.label)]; }), ". "),
          h("button", { type: "button", class: "btn btn-link btn-sm", on: { click: function () { app.go("garage"); } } }, "Try it on")));
      }
      if (!res.improved && !res.firstDone && bestTakings > t.takings) {
        lines.push(h("p", { class: "close-best" }, "Your best for this shift is still " + u.money(bestTakings) + "."));
      }

      var buttons = h("div", { class: "close-actions" });
      var primary = null;
      if (overall && overall.complete && !seenFinale) {
        primary = u.button("See what happens next", { kind: "primary", size: "lg", icon: "party", onClick: function () { app.go("finale"); } });
      } else if (next) {
        primary = u.button("Next shift: " + next.id, { kind: "primary", size: "lg", after: "next", class: "btn-next-shift", onClick: function () { app.go("shift", { id: next.id }); } });
      }
      if (primary) buttons.appendChild(primary);
      buttons.appendChild(u.button("Back to the lot", { kind: primary ? "ghost" : "primary", icon: "lot", class: "btn-to-lot", onClick: function () { app.go("lot"); } }));
      buttons.appendChild(u.button("Replay this shift", { kind: "ghost", icon: "replay", class: "btn-replay", onClick: function () { app.go("shift", { id: shift.id, restart: true }); } }));

      // How the stars came about: the strikes and where they came from, then (short of three
      // stars) what earns more. Hints never cost stars, only tips.
      var parts = strikeParts(t);
      var limit = twoStarLimit(items.length);
      var rule = stars < 3
        ? "A shift with no strikes earns 3 stars" + (limit ? (limit === 1 ? ", and one with 1 strike earns 2." : ", and one with up to " + limit + " strikes earns 2.") : ".")
        : null;
      var hintNote = t.hints ? "You asked Rosa for " + u.plural(t.hints, "hint") + ": hints cost tips, never stars." : null;
      var score = h("div", { class: "close-score" },
        h("p", { class: "close-strikes" }, t.strikes
          ? [h("strong", null, u.plural(t.strikes, "strike")), parts.length ? ": " + parts.join(", ") + "." : "."]
          : h("strong", null, "No strikes this shift.")),
        rule || hintNote ? h("p", { class: "close-rule" }, [rule, hintNote].filter(Boolean).join(" ")) : null);

      var card = h("article", { class: "close-card ticket" },
        h("p", { class: "ticket-kicker" }, "Shift " + shift.id + " · " + shift.title),
        h("h1", { class: "close-title" }, stars === 3 ? "A perfect shift!" : "Closing time!"),
        h("div", { class: "close-stars" }, starsEl),
        score,
        h("p", { class: "close-takings" }, takingsBig, h("span", { class: "close-takings-label" }, "taken this shift")),
        tips > 0 ? h("p", { class: "close-tips" }, "including " + u.money(tips) + " in tips for answers with no strikes or hints") : null,
        lines,
        shift.wrap ? UI.items.rosaSays(shift.wrap, "close-wrap") : null,
        buttons);
      stage.appendChild(h("div", { class: "shift-close" + (isNew ? " has-new" : "") }, h("div", { class: "close-truck" }, truckSvg), card));
      u.announce("Shift " + shift.id + " closed. " + stars + " of 3 stars, " + (t.strikes ? u.plural(t.strikes, "strike") : "no strikes") + ", " + u.money(t.takings) + " taken." + (isNew ? " New on your truck: " + feature.name + "." : ""));
      revealStage();
      u.focusEl(card.querySelector("h1"), { preventScroll: true });

      // Celebrate (skippable: everything is already on screen; reduced motion skips it).
      if (u.reducedMotion()) {
        takingsBig.textContent = u.money(t.takings);
      } else {
        countUp(takingsBig, 0, t.takings, 900);
        Array.prototype.forEach.call(starsEl.querySelectorAll(".star.on"), function (s, i) {
          s.style.animationDelay = (0.25 + i * 0.22) + "s";
          s.classList.add("pop");
        });
      }
      sound("cash");
      for (var i = 0; i < stars; i++) (function (k) { setTimeout(function () { sound("star", k); }, 300 + k * 220); })(i);
      if (isNew) setTimeout(function () { sound("unlock"); }, 1000);
      if (res.levelUp) setTimeout(function () { sound("levelup"); }, 1500);
    }

    // ---- Wiring -------------------------------------------------------------------------
    exitBtn.addEventListener("click", function () {
      if (!closed && (current.phase === "items" || current.answers.length)) {
        persist();
        if (UI.dialogs) UI.dialogs.toast("Shift " + shift.id + " is saved. Carry on any time.", { kind: "ok", icon: "correct" });
      }
      app.go("lot");
    });
    ideaBtn.addEventListener("click", function () {
      if (!UI.dialogs) return;
      UI.dialogs.open({ title: "Today's idea", icon: "idea", size: "lg", className: "modal-idea", body: ideaBoard(shift, "h3"), actions: [{ label: "Back to the shift", kind: "primary" }] });
    });

    rc.status.start();
    if (current.phase === "items") showItem(current.item, false);
    else showIntro(false);

    return {
      el: root,
      title: "Shift " + shift.id + ": " + shift.title,
      focus: function () {
        if (current.phase === "items" && view) view.focus();
        else u.focusEl(stage.querySelector("h1") || stage, { preventScroll: true });
      },
      shown: function () {
        // An editor built before the screen was on the page needs to measure itself again.
        if (current.phase === "items" && view && view.refresh) view.refresh();
        if (resumed && current.phase === "items" && UI.dialogs) UI.dialogs.toast("Welcome back: carrying on from " + (current.item + 1) + " of " + items.length + ".", { kind: "info", icon: "replay", screen: true });
      },
      destroy: function () { destroyView(); }
    };
  };

  UI.shiftParts = { ideaBoard: ideaBoard };
})(typeof window !== "undefined" ? window : globalThis);
