/*
 * Food Truck Tycoon — a shift (DESIGN §4.3): the situation and today's idea, the items one at
 * a time, then the close (takings, stars, the new truck feature). Progress saves after every
 * action (FTT.Save.saveShiftProgress), so a reload resumes at the same item.
 * Registered as FTT.UI.screens.shift; params: { id, restart }.
 *
 * `current` (saved in the shift record): { v: 1, phase: "intro" | "items", item, strikes, hints,
 *   takings, salt, answers: [per-item state, see items.js] }.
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

  function cleanCurrent(raw, count) {
    if (!raw || typeof raw !== "object") return null;
    var c = {
      v: 1,
      phase: raw.phase === "items" ? "items" : "intro",
      item: Math.max(0, Math.min(count - 1, Math.floor(Number(raw.item) || 0))),
      strikes: 0, hints: 0, takings: 0,
      salt: Math.max(0, Math.floor(Number(raw.salt) || 0)),
      answers: Array.isArray(raw.answers) ? raw.answers.slice(0, count) : []
    };
    if (c.item > 0 || c.answers.length) c.phase = "items";
    return c;
  }

  function totals(current) {
    var t = { strikes: 0, hints: 0, takings: 0, solved: 0 };
    current.answers.forEach(function (a) {
      if (!a || typeof a !== "object") return;
      t.strikes += Math.max(0, Number(a.s) || 0);
      t.hints += Math.max(0, Number(a.h) || 0);
      if (a.ok) { t.takings += Math.max(0, Number(a.t) || 0); t.solved += 1; }
    });
    return t;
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
    var current = !params.restart && record && record.current ? cleanCurrent(record.current, items.length) : null;
    var resumed = !!current;
    if (!current) current = { v: 1, phase: "intro", item: 0, strikes: 0, hints: 0, takings: 0, salt: Math.floor(Math.random() * 1000), answers: [] };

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
        h("span", { class: "sb-takings", title: "Takings this shift" }, u.icon("tipJar"), takingsValue),
        chip));
    var root = h("section", { class: "screen screen-shift", "data-shift": shift.id }, bar, stage);

    function persist() {
      var t = totals(current);
      current.strikes = t.strikes;
      current.hints = t.hints;
      current.takings = t.takings;
      if (save && save.saveShiftProgress) u.safe(function () { save.saveShiftProgress(id, current); });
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
            u.focusEl(nextBtn, { preventScroll: true });
            var fb = stage.querySelector(".feedback");
            if (fb) u.scrollIntoView(fb, "nearest");
          }, 60);
        }
      });
      if (view.solved()) {
        nextBtn.hidden = false;
        var st = view.state();
        if (st && st.ok) showGain({ takings: st.t || 0, clean: (st.s || 0) === 0, rstudio: !!st.rs }, item, gained, true);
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

    function showGain(outcome, item, el, quiet) {
      if (outcome.rstudio) { el.textContent = "Done in RStudio — no takings for this one."; return; }
      var base = baseTakings(item.type);
      var t = outcome.takings || 0;
      u.clear(el);
      el.appendChild(u.icon("takings"));
      el.appendChild(h("span", null, "+" + u.money(t) + (t > base ? " (" + u.money(base) + " and a " + u.money(t - base) + " tip)" : "")));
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
        res = u.safe(function () { return save.recordShift(id, { strikes: t.strikes, hints: t.hints, takings: t.takings, itemCount: items.length }); }, null);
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

      var card = h("article", { class: "close-card ticket" },
        h("p", { class: "ticket-kicker" }, "Shift " + shift.id + " · " + shift.title),
        h("h1", { class: "close-title" }, stars === 3 ? "A perfect shift!" : "Closing time!"),
        h("div", { class: "close-stars" }, starsEl),
        h("p", { class: "close-takings" }, takingsBig, h("span", { class: "close-takings-label" }, "taken this shift")),
        tips > 0 ? h("p", { class: "close-tips" }, "including " + u.money(tips) + " in tips for answers with no strikes") : null,
        lines,
        shift.wrap ? UI.items.rosaSays(shift.wrap, "close-wrap") : null,
        buttons);
      stage.appendChild(h("div", { class: "shift-close" + (isNew ? " has-new" : "") }, h("div", { class: "close-truck" }, truckSvg), card));
      u.announce("Shift " + shift.id + " closed. " + stars + " of 3 stars, " + u.money(t.takings) + " taken." + (isNew ? " New on your truck: " + feature.name + "." : ""));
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
