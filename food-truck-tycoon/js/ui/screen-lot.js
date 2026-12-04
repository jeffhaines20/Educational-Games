/*
 * Food Truck Tycoon — the lot (home) and the garage (DESIGN §4.2, §4.7).
 * Registered as FTT.UI.screens.lot and FTT.UI.screens.garage.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;
  var screens = (UI.screens = UI.screens || {});

  function P() { return FTT.Progress || null; }
  function S() { return FTT.Save || null; }

  function prog(fn, fallback) {
    var p = P();
    return p ? u.safe(function () { return fn(p); }, fallback) : fallback;
  }

  function sessions() {
    var c = FTT.content;
    return c && Array.isArray(c.SESSIONS) ? c.SESSIONS : ["1.1", "1.2", "1.3", "1.4", "2.1", "2.2", "2.3", "2.4", "3.1", "3.2", "3.3", "3.4", "4.1", "4.2", "4.3", "4.4"];
  }

  function weekList() {
    var c = FTT.content;
    return c && Array.isArray(c.WEEKS) ? c.WEEKS : [1, 2, 3, 4].map(function (w) { return { week: w, title: "Week " + w, subtitle: "" }; });
  }

  function state(profile, id) {
    return prog(function (p) { return p.shiftState(profile, id); }, "new") || "new";
  }

  /** Open a shift: carry on if it's in progress, otherwise start (a replay if done). */
  function openShift(app, id) {
    app.go("shift", { id: id });
  }

  function roundPool(id) {
    var c = FTT.content;
    return c && c.roundPool ? u.safe(function () { return c.roundPool(id); }, []) : [];
  }

  // ------------------------------------------------------------------------------------
  // The lot
  // ------------------------------------------------------------------------------------

  screens.lot = function (params, app) {
    var profile = u.profile();
    var T = UI.truck;
    var feats = prog(function (p) { return p.features(profile); }, []);
    var level = prog(function (p) { return p.levelFor(profile); }, { title: "Rosa's old van", rank: "New owner", next: null, shiftsDone: 0 });
    var overall = prog(function (p) { return p.overall(profile); }, { done: 0, total: 16, stars: 0, maxStars: 48, takings: 0, complete: false });
    var next = prog(function (p) { return p.nextShift(profile); }, null);
    var name = (profile && profile.name) || "";

    // The truck, large, on its street, with a dashed outline where the next shift's feature goes.
    var nextFeature = next ? u.featureFor(next.id) : null;
    var outline = nextFeature && feats.indexOf(nextFeature.id) < 0 ? [nextFeature.id] : [];
    var truckSvg = T.render(profile.truck, { features: feats, scene: true, locked: outline, labels: true, title: (profile.truck && profile.truck.name) || "Your truck", className: "lot-truck-svg" });

    // Player card.
    var nextBtn;
    function bigButton(label, sub, onClick) {
      return h("button", { type: "button", class: "btn btn-primary btn-lg btn-next-shift", on: { click: onClick } },
        u.icon("next", { className: "btn-icon" }),
        h("span", { class: "btn-label" }, h("span", { class: "ns-label" }, label), h("span", { class: "ns-title" }, sub || "")));
    }
    if (next) {
      var st = state(profile, next.id);
      var rec = u.shiftRecord(next.id);
      var label = rec && rec.current ? "Carry on: shift " + next.id : st === "done" ? "Replay shift " + next.id : "Next shift: " + next.id;
      nextBtn = bigButton(label, next.title, function () { openShift(app, next.id); });
    } else {
      // Every shift that's here is done: point to a practice round that can be played.
      var rounds = (FTT.content && Array.isArray(FTT.content.ROUNDS)) ? FTT.content.ROUNDS : [];
      var playable = rounds.filter(function (r) { return roundPool(r.id).length >= 4; });
      var unpassed = playable.filter(function (r) {
        var rr = profile.rounds && profile.rounds[r.id];
        return !(rr && rr.of && rr.best / rr.of >= (typeof r.pass === "number" ? r.pass : 0.8) - 1e-9);
      });
      var pickRound = unpassed[0] || playable[0] || null;
      nextBtn = pickRound
        ? bigButton("Practice round", pickRound.title, function () { app.go("round", { id: pickRound.id }); })
        : u.button(overall.done ? "Every shift is done" : "No shifts available yet", { kind: "primary", size: "lg", disabled: true });
    }
    var levelBar = null;
    if (level.next) {
      var span = Math.max(1, level.next.minShifts - level.minShifts);
      var into = Math.max(0, (level.shiftsDone || overall.done) - level.minShifts);
      levelBar = h("div", { class: "level-progress" },
        u.progressBar(into / span, "Progress to " + level.next.title),
        h("p", { class: "level-next" }, u.plural(level.next.needed, "more shift") + " to ", h("strong", null, level.next.title)));
    } else {
      levelBar = h("p", { class: "level-next" }, "Top level reached. Two trucks on the road!");
    }
    var card = h("aside", { class: "player-card", "aria-label": "Your business" },
      h("p", { class: "pc-hello" }, "Owner"),
      h("h1", { class: "pc-name" }, name || "Your truck"),
      h("p", { class: "pc-rank" }, h("span", { class: "rank-badge" }, u.icon("rank"), h("span", null, level.rank)), h("span", { class: "pc-level" }, level.title)),
      levelBar,
      h("dl", { class: "pc-stats" },
        h("div", { class: "pc-stat" }, h("dt", null, "Takings"), h("dd", null, u.money(overall.takings))),
        h("div", { class: "pc-stat" }, h("dt", null, "Stars"), h("dd", null, String(overall.stars), h("span", { class: "of" }, " / " + overall.maxStars))),
        h("div", { class: "pc-stat" }, h("dt", null, "Shifts"), h("dd", null, String(overall.done), h("span", { class: "of" }, " / " + overall.total)))),
      nextBtn);

    var hero = h("div", { class: "lot-hero" },
      h("div", { class: "lot-truck" }, truckSvg),
      card);

    // Finale banner (every shift done).
    var finale = null;
    var seenFinale = S() && S().hasSeen ? u.safe(function () { return S().hasSeen("finale"); }, true) : true;
    if (overall.complete && !seenFinale) {
      finale = h("div", { class: "notice notice-party", role: "status" }, u.icon("party"),
        h("span", null, "Every shift is done. Rosa has something to say."),
        u.button("See the finale", { kind: "primary", size: "sm", onClick: function () { app.go("finale"); } }));
    }

    // Weeks of shift cards.
    var weeksEl = h("section", { class: "lot-section lot-weeks", "aria-labelledby": "weeks-h" },
      h("h2", { id: "weeks-h", class: "section-title" }, "Your shifts"),
      h("p", { class: "section-sub" }, "Every shift is open. Each one is one session of the course."));
    weekList().forEach(function (w) {
      var ids = sessions().filter(function (id) { return parseInt(id, 10) === w.week; });
      var ws = prog(function (p) { return p.weekStats(profile, w.week); }, { done: 0, total: ids.length });
      var row = h("div", { class: "shift-row" });
      ids.forEach(function (id) {
        var shift = u.getShift(id);
        var stt = state(profile, id);
        var feature = u.featureFor(id);
        var starsN = prog(function (p) { return p.bestStars(profile, id); }, 0);
        var stateChip = !shift ? h("span", { class: "state-chip chip-off" }, "Not available")
          : stt === "done" ? h("span", { class: "state-chip chip-done" }, u.icon("correct"), h("span", null, "Done"))
            : stt === "in-progress" ? h("span", { class: "state-chip chip-busy" }, u.icon("motion"), h("span", null, "In progress"))
              : h("span", { class: "state-chip chip-new" }, "New");
        var cardEl = h(shift ? "button" : "div", {
          type: shift ? "button" : null,
          class: "shift-card is-" + (shift ? stt : "missing"),
          "data-shift": id,
          "aria-label": shift ? "Shift " + id + ": " + (shift.title || "") + ". " + (stt === "done" ? "Done, " + starsN + " of 3 stars" : stt === "in-progress" ? "In progress" : "Not started") : null,
          on: shift ? { click: function () { openShift(app, id); } } : null
        },
          h("span", { class: "sc-top" }, h("span", { class: "sc-id" }, id), stateChip),
          h("span", { class: "sc-title" }, shift ? shift.title : "Shift " + id),
          h("span", { class: "sc-foot" },
            stt === "done" ? u.stars(starsN, 3, "sm") : h("span", { class: "sc-stars-empty" }),
            feature ? h("span", { class: "sc-feature" }, feature.name) : null));
        row.appendChild(cardEl);
      });
      weeksEl.appendChild(h("div", { class: "week-block week-" + w.week },
        h("div", { class: "week-head" },
          h("span", { class: "week-icon", "aria-hidden": "true" }, u.icon(FTT.Icons ? FTT.Icons.week(w.week) : "brand")),
          h("div", null,
            h("h3", { class: "week-title" }, "Week " + w.week + ": " + w.title),
            w.subtitle ? h("p", { class: "week-sub" }, w.subtitle) : null),
          h("span", { class: "week-count" }, ws.done + " of " + ws.total + " done")),
        row));
    });

    // Practice rounds.
    var report = prog(function (p) { return p.report(profile); }, { rounds: [] });
    var roundsEl = h("section", { class: "lot-section lot-rounds", "aria-labelledby": "rounds-h" },
      h("h2", { id: "rounds-h", class: "section-title" }, "Practice rounds"),
      h("p", { class: "section-sub" }, "Questions from the shifts, no hints and no feedback until the end. Score 80% or more to win a feature for the truck."));
    var roundRow = h("div", { class: "round-row" });
    u.rounds().forEach(function (r) {
      var rec = (report.rounds || []).filter(function (x) { return x.id === r.id; })[0] || { best: 0, of: 0, plays: 0, passed: false };
      var pool = roundPool(r.id).length;
      var size = Math.min(r.count || 0, pool);
      var feature = (FTT.content && FTT.content.feature) ? u.safe(function () { return FTT.content.feature(r.feature); }, null) : null;
      var ready = size >= 4;
      var best = rec.plays ? "Best: " + rec.best + " of " + rec.of + " (" + (rec.of ? Math.round(100 * rec.best / rec.of) : 0) + "%)" : "Not tried yet";
      var going = ready && UI.rounds && UI.rounds.progress ? u.safe(function () { return UI.rounds.progress(r.id); }, null) : null;
      var label = going ? "Carry on" : rec.plays ? "Play again" : "Start";
      roundRow.appendChild(h("article", { class: "round-card round-" + r.id + (rec.passed ? " is-passed" : "") + (going ? " is-in-progress" : ""), "data-round": r.id },
        h("span", { class: "round-icon", "aria-hidden": "true" }, u.icon(r.id === "inspection" ? "inspection" : "festival")),
        h("div", { class: "round-text" },
          h("h3", null, r.title),
          h("p", { class: "round-sub" }, r.subtitle + " · " + (size || r.count) + " questions"),
          h("p", { class: "round-best" }, best, rec.passed ? h("span", { class: "passed-tag" }, u.icon("correct"), h("span", null, "Passed")) : null),
          going ? h("p", { class: "round-going" }, "In progress: " + going.answered + " of " + going.of + " answered") : null,
          feature ? h("p", { class: "round-prize" }, rec.passed ? "Won: " : "Prize: ", feature.name) : null),
        ready ? u.button(label, { kind: going ? "primary" : rec.passed ? "ghost" : "secondary", icon: "next", class: "btn-round-start", ariaLabel: label + ": " + r.title, onClick: function () { app.go("round", { id: r.id }); } })
          : h("p", { class: "round-wait" }, "Not enough questions yet.")));
    });
    roundsEl.appendChild(roundRow);

    // What's on the truck (a text list of the features, for everyone).
    var list = h("ul", { class: "feature-list" });
    u.features().forEach(function (f) {
      var have = feats.indexOf(f.id) >= 0;
      list.appendChild(h("li", { class: have ? "is-on" : "is-off" },
        h("span", { class: "fl-mark", "aria-hidden": "true" }, u.icon(have ? "correct" : "lock")),
        h("span", { class: "fl-name" }, f.label || f.name),
        h("span", { class: "fl-from" }, have ? "" : f.shift ? "shift " + f.shift : "80% in the " + (f.round === "inspection" ? "health inspection" : "festival")),
        have ? null : h("span", { class: "sr-only" }, " (not yet)")));
    });
    var featuresEl = h("details", { class: "lot-section lot-features" },
      h("summary", null, h("span", { class: "section-title" }, "On your truck"), h("span", { class: "fl-count" }, feats.length + " of " + u.features().length + " features")),
      list);

    var tools = h("div", { class: "lot-tools" },
      u.button("Garage", { kind: "ghost", icon: "garage", onClick: function () { app.go("garage"); } }),
      u.button("Progress report", { kind: "ghost", icon: "report", onClick: function () { app.go("report"); } }),
      u.button("Settings", { kind: "ghost", icon: "settings", onClick: function () { if (UI.panels) UI.panels.settings(); } }));

    var el = h("section", { class: "screen screen-lot" }, hero, h("div", { class: "lot-body" }, finale, weeksEl, roundsEl, featuresEl, tools));
    return {
      el: el,
      title: "The lot",
      focus: function () { u.focusEl(card.querySelector("h1"), { preventScroll: true }); }
    };
  };

  // ------------------------------------------------------------------------------------
  // The garage
  // ------------------------------------------------------------------------------------

  screens.garage = function (params, app) {
    var profile = u.profile();
    var T = UI.truck;
    var g = prog(function (p) { return p.garage(profile); }, null);
    var stars = g ? g.stars : prog(function (p) { return p.totalStars(profile); }, 0);
    var owned = g ? g.owned : null;
    var feats = prog(function (p) { return p.features(profile); }, []);
    var status = h("p", { class: "save-status", role: "status", "aria-live": "polite" });
    var timer = null;
    var cz = UI.customise.create({
      truck: profile.truck, features: feats, garage: true, stars: stars, ownedIds: owned,
      onChange: function (truck) {
        clearTimeout(timer);
        timer = setTimeout(function () {
          var ok = S() && S().setTruck ? u.safe(function () { S().setTruck(truck); return true; }, false) : false;
          status.textContent = ok ? "Saved." : "Couldn't save the change.";
          app.refreshChrome();
        }, 250);
      }
    });

    var items = (g && g.items) || T.garage().map(function (x) { return { id: x.id, label: x.label, stars: x.stars, owned: stars >= x.stars }; });
    var list = h("ol", { class: "garage-list" });
    items.forEach(function (it) {
      list.appendChild(h("li", { class: it.owned ? "is-owned" : "is-locked" },
        h("span", { class: "gl-stars" }, "★ " + it.stars),
        h("span", { class: "gl-name" }, it.label),
        h("span", { class: "gl-state" }, it.owned ? h("span", null, u.icon("unlock"), h("span", null, "Unlocked")) : h("span", null, u.icon("lock"), h("span", null, (it.stars - stars) + " more")))));
    });
    var nextLine = g && g.next ? h("p", { class: "garage-next" }, "Next: ", h("strong", null, g.next.label), " at " + g.next.stars + " stars (" + g.next.needed + " more).")
      : h("p", { class: "garage-next" }, "Everything in the garage is unlocked. Looking good!");

    var el = h("section", { class: "screen screen-garage" },
      h("div", { class: "page page-wide" },
        h("div", { class: "garage-head" },
          h("div", null,
            h("h1", null, "Garage"),
            h("p", { class: "lead" }, "Change your truck's look. Stars from your shifts unlock new paint, awnings, stickers and extras.")),
          h("div", { class: "garage-stars" }, h("span", { class: "gs-num" }, String(stars)), h("span", { class: "gs-label" }, "stars"))),
        nextLine,
        cz.el,
        status,
        h("section", { class: "garage-unlocks", "aria-labelledby": "garage-unlocks-h" },
          h("h2", { id: "garage-unlocks-h", class: "section-title" }, "Unlocks"),
          list),
        h("div", { class: "page-actions" }, u.button("Back to the lot", { kind: "primary", icon: "back", onClick: function () { app.go("lot"); } }))));
    return {
      el: el,
      title: "Garage",
      focus: function () { u.focusEl(el.querySelector("h1"), { preventScroll: true }); },
      destroy: function () {
        if (timer) {
          clearTimeout(timer);
          var t = cz.value();
          if (S() && S().setTruck) u.safe(function () { S().setTruck(t); });
        }
      }
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
