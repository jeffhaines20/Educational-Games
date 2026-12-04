/*
 * Food Truck Tycoon — the first-run screens (DESIGN §4.1): title, save slots, the player's name,
 * the truck setup (standard or customised), Rosa's handover (story.intro, once) and the finale.
 * Registered as FTT.UI.screens.title / slots / setup / intro / finale.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;
  var screens = (UI.screens = UI.screens || {});

  function S() { return FTT.Save; }
  function D() { return UI.dialogs; }

  function isScorm() { return UI.panels ? UI.panels.isScorm() : false; }

  function slots() {
    var s = S();
    var list = s && s.listSlots ? u.safe(function () { return s.listSlots(); }, []) : [];
    return Array.isArray(list) ? list : [];
  }

  function slotName(entry) {
    var sum = entry && entry.summary;
    return (sum && sum.name) || (entry && entry.name) || "";
  }

  function isEmpty(entry) {
    return !entry || entry.empty === true || (!entry.summary && !entry.damaged && !entry.name);
  }

  function slotTime(entry) {
    var sum = entry && entry.summary;
    var t = Date.parse((sum && sum.updatedAt) || (entry && entry.updatedAt) || "");
    return isFinite(t) ? t : 0;
  }

  /** The slot "Continue" picks: the last one used, else the most recent. Null if none. */
  function continueSlot() {
    var s = S();
    var list = slots();
    var last = s && s.lastSlot ? u.safe(function () { return s.lastSlot(); }, null) : null;
    var pick = null;
    list.forEach(function (e, i) {
      var slot = e && typeof e.slot === "number" ? e.slot : i;
      if (isEmpty(e) || (e && e.damaged)) return;
      if (slot === last) pick = { slot: slot, entry: e };
    });
    if (pick) return pick;
    list.forEach(function (e, i) {
      var slot = e && typeof e.slot === "number" ? e.slot : i;
      if (isEmpty(e) || (e && e.damaged)) return;
      if (!pick || slotTime(e) > slotTime(pick.entry)) pick = { slot: slot, entry: e };
    });
    return pick;
  }

  function featureIds(profile) {
    var P = FTT.Progress;
    return P && profile ? u.safe(function () { return P.features(profile); }, []) : [];
  }

  // ------------------------------------------------------------------------------------
  // Flow helpers
  // ------------------------------------------------------------------------------------

  /** After a profile is loaded: Rosa's handover once, then the lot. */
  function enterGame(app) {
    var s = S();
    var p = u.profile();
    var seen = function (key) { return s && s.hasSeen ? !!u.safe(function () { return s.hasSeen(key); }, true) : true; };
    // A player who left before choosing a truck (and so never met Rosa) goes back to the setup.
    if (p && !seen("truck") && !seen("intro")) { app.go("setup"); return; }
    app.go(seen("intro") ? "lot" : "intro");
  }

  function askName(app, slot) {
    var d = D();
    var info = app.initInfo ? app.initInfo() : {};
    var learner = isScorm() && info && typeof info.learnerName === "string" ? info.learnerName : "";
    return d.prompt({
      title: "What's your name?",
      icon: "keys",
      label: "Your name",
      help: "Rosa hands the keys to you. Your name goes on your progress report.",
      value: learner ? u.firstName(learner) : "",
      maxLength: 40,
      confirmLabel: "Next",
      confirmIcon: "next",
      clean: function (v) { return u.cleanName(v, 40); },
      validate: function (v) { return v ? null : "Please type your name."; }
    }).then(function (name) {
      if (!name) return false;
      var p = u.safe(function () { return S().newProfile(slot, name); }, null);
      if (!p) {
        d.open({ title: "Couldn't start a game", icon: "warn", size: "sm", body: h("p", null, "This save slot couldn't be used. Try another one."), actions: [{ label: "OK", kind: "primary" }] });
        return false;
      }
      if (UI.sound) UI.sound.play("horn");
      app.applySettings();
      app.go("setup");
      return true;
    });
  }

  function newGame(app) {
    if (isScorm()) { askName(app, 0); return; }
    var list = slots();
    var used = list.filter(function (e) { return !isEmpty(e); });
    if (!used.length) { askName(app, list.length && typeof list[0].slot === "number" ? list[0].slot : 0); return; }
    app.go("slots", { mode: "new" });
  }

  function loadSlot(app, slot) {
    var p = u.safe(function () { return S().load(slot); }, null);
    if (!p) {
      D().open({ title: "Couldn't load that game", icon: "warn", size: "sm", body: h("p", null, "This save slot couldn't be read. You can delete it and start again, or use a save code."), actions: [{ label: "OK", kind: "primary" }] });
      return;
    }
    app.applySettings();
    enterGame(app);
  }

  // ------------------------------------------------------------------------------------
  // Title
  // ------------------------------------------------------------------------------------

  screens.title = function (params, app) {
    var s = S();
    var scorm = isScorm();
    var current = scorm ? u.profile() : null;
    var cont = scorm ? (current ? { slot: null, name: current.name } : null) : continueSlot();
    var contName = cont ? (cont.name || slotName(cont.entry)) : "";
    var showcase = null;
    if (scorm && current) showcase = current;
    else if (cont && cont.entry) showcase = null;

    var truckData = showcase && showcase.truck ? showcase.truck : { name: "The Rolling R", lights: "string" };
    var feats = showcase ? featureIds(showcase) : ["till", "menu-board", "best-seller", "neon-sign", "order-rail", "price-gun"];
    var art = UI.truck ? UI.truck.render(truckData, { features: feats, scene: true, locked: false, title: "A food truck on a sunny street", className: "title-truck" }) : null;

    var actions = h("div", { class: "title-actions" });
    if (cont) {
      actions.appendChild(u.button("Continue as " + (u.firstName(contName) || contName || "player"), {
        kind: "primary", size: "lg", icon: "next", class: "btn-continue",
        onClick: function () {
          if (scorm) { enterGame(app); return; }
          loadSlot(app, cont.slot);
        }
      }));
    }
    if (!(scorm && current)) {
      actions.appendChild(u.button("Start a new game", { kind: cont ? "secondary" : "primary", size: "lg", icon: "newGame", class: "btn-new", onClick: function () { newGame(app); } }));
    }
    if (UI.panels && UI.panels.canImport() && !(scorm && current)) {
      actions.appendChild(u.button("I have a save code", { kind: "ghost", icon: "importSave", class: "btn-code", onClick: function () {
        var slot = 0;
        if (!scorm) {
          var list = slots();
          var free = list.filter(function (e) { return isEmpty(e); })[0];
          if (free && typeof free.slot === "number") slot = free.slot;
          else if (cont) slot = cont.slot;
          if (!free && list.length) {
            app.go("slots", { mode: "import" });
            return;
          }
        }
        UI.panels.importCode(function () { enterGame(app); }, { slot: slot });
      } }));
    }
    actions.appendChild(u.button("About", { kind: "link", icon: "info", class: "btn-about", onClick: function () { if (UI.panels) UI.panels.about(); } }));

    var el = h("section", { class: "screen screen-title" },
      h("div", { class: "title-lights", "aria-hidden": "true" }),
      h("div", { class: "title-inner" },
        h("div", { class: "title-head" },
          h("p", { class: "title-kicker" }, "An R course on wheels"),
          h("h1", { class: "game-title" }, h("span", { class: "gt-1" }, "Food Truck"), " ", h("span", { class: "gt-2" }, "Tycoon")),
          h("p", { class: "tagline" }, "Rosa is retiring and the truck is yours. The till runs R: every shift, a new idea, real code and real customers.")),
        h("div", { class: "title-art" }, art),
        actions));
    return {
      el: el,
      chrome: false,
      title: "Welcome",
      focus: function () { u.focusEl(actions.querySelector("button"), { preventScroll: true }); }
    };
  };

  // ------------------------------------------------------------------------------------
  // Save slots (not in an LMS)
  // ------------------------------------------------------------------------------------

  screens.slots = function (params, app) {
    var mode = params.mode || "switch";
    var list = slots();
    var grid = h("div", { class: "slot-grid" });

    function render() {
      list = slots();
      u.clear(grid);
      list.forEach(function (e, i) {
        var slot = typeof e.slot === "number" ? e.slot : i;
        var sum = e.summary || {};
        var card = h("article", { class: "slot-card" + (isEmpty(e) ? " is-empty" : "") + (e.damaged ? " is-damaged" : "") });
        card.appendChild(h("p", { class: "slot-no" }, "Save slot " + (slot + 1)));
        if (e.damaged) {
          card.appendChild(h("p", { class: "slot-name" }, "Unreadable save"));
          card.appendChild(h("p", { class: "slot-meta" }, "Something in this slot couldn't be read."));
          card.appendChild(h("div", { class: "slot-actions" }, u.button("Clear this slot", { kind: "danger", size: "sm", icon: "remove", onClick: function () { removeSlot(slot); } })));
        } else if (isEmpty(e)) {
          card.appendChild(h("p", { class: "slot-name" }, "Empty"));
          var label = mode === "import" ? "Load a save code here" : "Start a new game here";
          card.appendChild(h("div", { class: "slot-actions" }, u.button(label, { kind: "primary", size: "sm", icon: mode === "import" ? "importSave" : "newGame", class: "btn-slot-use", onClick: function () { useEmpty(slot); } })));
        } else {
          var done = typeof sum.solved === "number" ? sum.solved : typeof sum.shiftsDone === "number" ? sum.shiftsDone : typeof sum.done === "number" ? sum.done : null;
          var total = sum.total || 16;
          card.appendChild(h("p", { class: "slot-name" }, sum.name || "Player"));
          var meta = [];
          if (sum.rankTitle || sum.rank) meta.push(sum.rankTitle || sum.rank);
          if (done !== null) meta.push(done + " of " + total + " shifts");
          if (typeof sum.stars === "number") meta.push(sum.stars + " ★");
          card.appendChild(h("p", { class: "slot-meta" }, meta.join(" · ")));
          if (sum.updatedAt) card.appendChild(h("p", { class: "slot-time" }, "Last played " + u.relativeTime(sum.updatedAt)));
          var actions = h("div", { class: "slot-actions" });
          if (mode === "new" || mode === "import") {
            actions.appendChild(u.button(mode === "import" ? "Replace with a save code" : "Start over here", { kind: "ghost", size: "sm", icon: mode === "import" ? "importSave" : "newGame", onClick: function () { replaceSlot(slot, sum.name); } }));
          } else {
            actions.appendChild(u.button("Play", { kind: "primary", size: "sm", icon: "next", class: "btn-slot-play", ariaLabel: "Play as " + (sum.name || "this player") + " (save slot " + (slot + 1) + ")", onClick: function () { loadSlot(app, slot); } }));
          }
          actions.appendChild(u.button("Delete", { kind: "link", size: "sm", icon: "remove", ariaLabel: "Delete save slot " + (slot + 1) + " (" + (sum.name || "player") + ")", onClick: function () { removeSlot(slot, sum.name); } }));
          card.appendChild(actions);
        }
        grid.appendChild(card);
      });
    }

    function useEmpty(slot) {
      if (mode === "import") UI.panels.importCode(function () { enterGame(app); }, { slot: slot });
      else askName(app, slot);
    }

    function replaceSlot(slot, name) {
      D().confirm({
        title: mode === "import" ? "Replace this game?" : "Start over in this slot?",
        message: "**" + (name || "This game") + "** will be deleted for good. A save code is the only way back.",
        confirmLabel: mode === "import" ? "Replace it" : "Start over",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        if (mode === "import") { UI.panels.importCode(function () { enterGame(app); }, { slot: slot }); return; }
        u.safe(function () { S().deleteSlot(slot); });
        askName(app, slot);
      });
    }

    function removeSlot(slot, name) {
      D().confirm({
        title: "Delete this game?",
        message: "**" + (name || "This save slot") + "** will be deleted for good.",
        confirmLabel: "Delete",
        danger: true
      }).then(function (yes) {
        if (!yes) return;
        u.safe(function () { S().deleteSlot(slot); });
        render();
        u.announce("Save slot " + (slot + 1) + " deleted.");
      });
    }

    render();
    var el = h("section", { class: "screen screen-slots" },
      h("div", { class: "page-narrow" },
        h("h1", null, mode === "new" ? "Choose a save slot" : mode === "import" ? "Where should the save code go?" : "Save slots"),
        h("p", { class: "lead" }, mode === "new" ? "Each slot holds one player's game." : "Pick a game to play, or start a new one in an empty slot."),
        grid,
        h("div", { class: "page-actions" }, u.button("Back", { kind: "ghost", icon: "back", onClick: function () { app.go(u.profile() && mode === "switch" ? "lot" : "title"); } }))));
    return { el: el, chrome: false, title: "Save slots" };
  };

  // ------------------------------------------------------------------------------------
  // Your truck (standard or customised)
  // ------------------------------------------------------------------------------------

  screens.setup = function (params, app) {
    var T = UI.truck;
    var root = h("section", { class: "screen screen-setup" });

    function finish(truck) {
      if (S().setTruck) u.safe(function () { S().setTruck(truck); });
      if (S().markSeen) u.safe(function () { S().markSeen("truck"); });
      if (UI.sound) UI.sound.play("cash");
      var seen = S().hasSeen ? u.safe(function () { return S().hasSeen("intro"); }, false) : false;
      app.go(seen ? "lot" : "intro");
    }

    function choose() {
      u.clear(root);
      var std = T.render(T.DEFAULT, { features: [], scene: false, title: "The standard truck", className: "setup-truck" });
      var mine = T.render({ name: "Your name here", paint: "mint", body: "stepvan", awning: "dots", sticker: "taco" }, { features: [], scene: false, title: "A customised truck", className: "setup-truck" });
      var customise = h("button", { type: "button", class: "big-choice choice-custom", on: { click: function () { customiseView(); } } },
        h("span", { class: "big-art", "aria-hidden": "true" }, mine),
        h("span", { class: "big-title" }, "Customise your truck"),
        h("span", { class: "big-sub" }, "Name, paint, body, awning and sticker. Takes a minute."));
      var standard = h("button", { type: "button", class: "big-choice choice-standard", on: { click: function () { finish(T.DEFAULT); } } },
        h("span", { class: "big-art", "aria-hidden": "true" }, std),
        h("span", { class: "big-title" }, "Take the standard truck and start"),
        h("span", { class: "big-sub" }, "The Rolling R, in tomato red. You can change it later in the garage."));
      root.appendChild(h("div", { class: "page" },
        h("p", { class: "kicker" }, "Step 2 of 2"),
        h("h1", null, "Your truck"),
        h("p", { class: "lead" }, "Rosa's old truck is yours now. Give it your own look, or keep it as it is."),
        h("div", { class: "big-choices" }, customise, standard)));
      focusNow = function () { u.focusEl(customise, { preventScroll: true }); };
      focusNow();
    }

    function customiseView() {
      u.clear(root);
      var p = u.profile();
      var cz = UI.customise.create({ truck: (p && p.truck) || T.DEFAULT, features: [], garage: false });
      root.appendChild(h("div", { class: "page page-wide" },
        h("h1", null, "Customise your truck"),
        h("p", { class: "lead" }, "Everything here can be changed later in the garage."),
        cz.el,
        h("div", { class: "page-actions" },
          u.button("Back", { kind: "ghost", icon: "back", onClick: choose }),
          u.button("Open for business", { kind: "primary", size: "lg", icon: "next", class: "btn-open-business", onClick: function () { finish(cz.value()); } }))));
      // The name field (not on a touch screen: the keyboard would cover the preview).
      focusNow = function () { if (!cz.focus()) u.focusEl(root.querySelector("h1"), { preventScroll: true }); };
      focusNow();
    }

    var focusNow = null;
    if (params.mode === "customise") customiseView(); else choose();
    return { el: root, chrome: false, title: "Your truck", focus: function () { if (focusNow) focusNow(); } };
  };

  // ------------------------------------------------------------------------------------
  // Rosa's handover (once) and the finale
  // ------------------------------------------------------------------------------------

  function storyScreen(kind, app, opts) {
    var story = FTT.content && FTT.content.story;
    var panels = story && Array.isArray(story[kind]) ? story[kind] : [];
    var p = u.profile();
    if (!panels.length) {
      setTimeout(function () { opts.done(); }, 0);
      return { el: h("section", { class: "screen" }), chrome: false };
    }
    var view = UI.dialogs.dialogueView(panels, {
      title: opts.title, finishLabel: opts.finishLabel, skipLabel: opts.skipLabel || "Skip the story", onDone: function () { opts.done(); }
    });
    var art = UI.truck.render(p && p.truck ? p.truck : UI.truck.DEFAULT, {
      features: opts.features || [], scene: true, locked: false, title: (p && p.truck && p.truck.name) || "The truck", className: "story-truck"
    });
    var el = h("section", { class: "screen screen-story screen-" + kind },
      h("div", { class: "story-art" }, art),
      h("div", { class: "story-panel" }, view.el));
    return { el: el, chrome: kind === "finale", title: opts.title, focus: function () { view.focus(); } };
  }

  screens.intro = function (params, app) {
    return storyScreen("intro", app, {
      title: "Rosa's handover",
      finishLabel: "Take the keys",
      done: function () {
        if (S().markSeen) u.safe(function () { S().markSeen("intro"); });
        if (UI.sound) UI.sound.play("horn");
        app.go("lot");
      }
    });
  };

  screens.finale = function (params, app) {
    var p = u.profile();
    return storyScreen("finale", app, {
      title: "Food Truck Tycoon",
      finishLabel: "Back to the lot",
      features: featureIds(p),
      done: function () {
        if (S().markSeen) u.safe(function () { S().markSeen("finale"); });
        app.go("lot");
      }
    });
  };

  UI.titleFlow = { enterGame: enterGame, newGame: newGame, continueSlot: continueSlot };
})(typeof window !== "undefined" ? window : globalThis);
