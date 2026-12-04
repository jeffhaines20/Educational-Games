/*
 * Food Truck Tycoon — the app: boot, settings, the top bar and screen routing (FTT.UI.app).
 * Loads last (index.html). Every engine call is guarded: a missing or failing file degrades
 * the game instead of breaking it (DESIGN §3). Without FTT.Save or the registry the game
 * can't run, and a friendly "couldn't start" screen says which file is missing.
 *
 *   FTT.UI.app.go(name, params)   screens: title, slots, setup, intro, lot, shift, garage,
 *                                 round, report, finale (FTT.UI.screens[name](params, app))
 *   FTT.UI.app.refreshChrome()    update the top bar (takings, stars)
 *   FTT.UI.app.applySettings()    text size, reduced motion, sound
 *
 * URL: ?sound=off and ?motion=reduce (the UI's own); ?hints=off, ?editor=plain and
 * ?localWebR=1 are read by js/config.js.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;
  var screens = (UI.screens = UI.screens || {});

  var TEXT_SIZES = { sm: 1, md: 1, lg: 1, xl: 1 };
  var params = u.query();
  var soundForcedOff = /^(off|0|false|no)$/i.test(params.sound || "");
  var motionForced = /^(reduce|off|0|none)$/i.test(params.motion || "");

  var state = { name: null, params: null, view: null, notices: [], booted: false, storageNoted: null };

  // ------------------------------------------------------------------------------------
  // Missing files (recorded by the inline script in index.html)
  // ------------------------------------------------------------------------------------

  function loadErrors() {
    var list = global.FTT_LOAD_ERRORS;
    return Array.isArray(list) ? list.map(function (x) { return typeof x === "string" ? x : (x && x.src) || ""; }).filter(Boolean) : [];
  }

  function baseName(src) {
    var s = String(src).split("?")[0];
    return s.slice(s.lastIndexOf("/") + 1);
  }

  function missingContentFiles() {
    return loadErrors().filter(function (src) { return /js\/content\/w\d[^\/]*\.js/.test(src); }).map(baseName).filter(function (n, i, all) { return all.indexOf(n) === i; });
  }

  // ------------------------------------------------------------------------------------
  // Settings
  // ------------------------------------------------------------------------------------

  function applySettings() {
    var s = u.settings();
    var html = document.documentElement;
    html.setAttribute("data-text-size", TEXT_SIZES[s.textSize] ? s.textSize : "md");
    html.classList.toggle("reduce-motion", !!s.reduceMotion || motionForced);
    if (UI.sound) UI.sound.setEnabled(!!s.sound && !soundForcedOff);
    paintSoundToggle();
  }

  function setSetting(key, value) {
    var S = FTT.Save;
    if (S && typeof S.setSetting === "function") u.safe(function () { S.setSetting(key, value); });
    applySettings();
  }

  // ------------------------------------------------------------------------------------
  // The top bar
  // ------------------------------------------------------------------------------------

  var chrome = null;

  function buildChrome() {
    var bar = document.getElementById("topbar");
    if (!bar) return null;
    u.clear(bar);
    var brand = h("button", { type: "button", class: "brand", "aria-label": "Food Truck Tycoon: back to the lot", on: { click: function () { go(FTT.Save && FTT.Save.current && FTT.Save.current() ? "lot" : "title"); } } },
      h("span", { class: "brand-mark", "aria-hidden": "true" }, u.icon("brand")),
      h("span", { class: "brand-name" }, "Food Truck Tycoon"));
    function navButton(label, icon, screen) {
      return h("button", { type: "button", class: "nav-btn", "data-screen": screen, "aria-label": label, on: { click: function () { go(screen); } } },
        u.icon(icon), h("span", { class: "nav-label" }, label));
    }
    var nav = h("nav", { class: "topnav", "aria-label": "Main" },
      navButton("The lot", "lot", "lot"),
      navButton("Garage", "garage", "garage"),
      navButton("Report", "report", "report"));
    var takings = h("span", { class: "stat-chip chip-takings", title: "Total takings" }, u.icon("takings"), h("span", { class: "sr-only" }, "Takings: "), h("span", { class: "chip-value" }, "$0"));
    var stars = h("span", { class: "stat-chip chip-stars", title: "Stars" }, h("span", { class: "chip-star", "aria-hidden": "true" }, "★"), h("span", { class: "sr-only" }, "Stars: "), h("span", { class: "chip-value" }, "0"));
    var soundBtn = h("button", { type: "button", class: "icon-btn sound-toggle", on: { click: toggleSound } });
    var settingsBtn = h("button", { type: "button", class: "icon-btn btn-settings", "aria-label": "Settings", title: "Settings", on: { click: function () { if (UI.panels) UI.panels.settings(); } } }, u.icon("settings"));
    bar.appendChild(h("div", { class: "topbar-inner" }, brand, nav,
      h("div", { class: "topbar-stats", role: "group", "aria-label": "Your progress" }, takings, stars),
      h("div", { class: "topbar-tools" }, soundBtn, settingsBtn)));
    chrome = { bar: bar, takings: takings, stars: stars, sound: soundBtn, nav: nav };
    paintSoundToggle();
    return chrome;
  }

  function paintSoundToggle() {
    if (!chrome || !chrome.sound) return;
    var on = UI.sound ? UI.sound.isEnabled() : false;
    u.clear(chrome.sound);
    chrome.sound.appendChild(u.icon(on ? "soundOn" : "soundOff"));
    chrome.sound.setAttribute("aria-label", on ? "Sound on (turn off)" : "Sound off (turn on)");
    chrome.sound.setAttribute("aria-pressed", on ? "true" : "false");
    chrome.sound.title = on ? "Sound on" : "Sound off";
  }

  function toggleSound() {
    var on = UI.sound ? UI.sound.isEnabled() : false;
    if (soundForcedOff && !on) { soundForcedOff = false; }
    setSetting("sound", !on);
    if (!on && UI.sound) UI.sound.play("click");
  }

  function refreshChrome() {
    if (!chrome) return;
    var p = u.profile();
    var P = FTT.Progress;
    var takings = p && P ? u.safe(function () { return P.totalTakings(p); }, 0) : 0;
    var stars = p && P ? u.safe(function () { return P.totalStars(p); }, 0) : 0;
    chrome.takings.querySelector(".chip-value").textContent = u.money(takings);
    chrome.takings.setAttribute("aria-label", "Total takings " + u.money(takings));
    chrome.stars.querySelector(".chip-value").textContent = String(stars);
    chrome.stars.setAttribute("aria-label", stars + " stars");
    Array.prototype.forEach.call(chrome.nav.querySelectorAll(".nav-btn"), function (b) {
      var here = b.getAttribute("data-screen") === state.name;
      if (here) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  }

  // ------------------------------------------------------------------------------------
  // Notices (storage problems, missing content files)
  // ------------------------------------------------------------------------------------

  function noticeBar() {
    var el = document.getElementById("notices");
    if (!el) return;
    u.clear(el);
    var warning = FTT.Save && FTT.Save.storageWarning ? u.safe(function () { return FTT.Save.storageWarning(); }, null) : null;
    if (warning) {
      el.appendChild(h("div", { class: "notice notice-warn", role: "status" }, u.icon("warn"),
        h("span", null, String(warning), " "),
        h("button", { type: "button", class: "btn btn-link btn-sm", on: { click: function () { if (UI.panels) UI.panels.saveCode(); } } }, "Get a save code")));
    }
    var missing = missingContentFiles();
    var dismissed = false;
    try { dismissed = global.sessionStorage && sessionStorage.getItem("ftt-missing-dismissed") === missing.join(","); } catch (e) { dismissed = false; }
    if (missing.length && !dismissed && (state.name === "lot" || state.name === "title")) {
      var close = h("button", { type: "button", class: "icon-btn notice-close", "aria-label": "Dismiss this notice" }, "✕");
      var box = h("div", { class: "notice notice-quiet", role: "status" }, u.icon("info"),
        h("span", null, "Some shifts couldn't be loaded (" + missing.join(", ") + "), so they're missing for now. Everything else works."), close);
      close.addEventListener("click", function () {
        try { if (global.sessionStorage) sessionStorage.setItem("ftt-missing-dismissed", missing.join(",")); } catch (e) { /* ignore */ }
        u.remove(box);
      });
      el.appendChild(box);
    }
  }

  // ------------------------------------------------------------------------------------
  // Routing
  // ------------------------------------------------------------------------------------

  function main() { return document.getElementById("main"); }

  function needsProfile(name) {
    return name !== "title" && name !== "slots" && name !== "fatal";
  }

  /** Show a screen. opts: { focus: false } keeps focus where it is. */
  function go(name, params, opts) {
    opts = opts || {};
    if (!screens[name]) name = "title";
    if (needsProfile(name) && !u.profile()) name = "title";
    if (UI.dialogs) UI.dialogs.closeAll();
    if (UI.dialogs && UI.dialogs.clearScreenToasts) UI.dialogs.clearScreenToasts();
    var old = state.view;
    if (old && typeof old.destroy === "function") u.safe(function () { old.destroy(); });
    state.view = null;
    state.name = name;
    state.params = params || null;
    var host = main();
    if (!host) return;
    u.clear(host);
    var view = u.safe(function () { return screens[name](params || {}, api); }, null);
    if (!view || !view.el) {
      view = { el: h("section", { class: "screen screen-error" }, h("h1", null, "Something went wrong"), h("p", null, "This screen couldn't be shown."), u.button("Back to the lot", { kind: "primary", onClick: function () { go("lot"); } })) };
    }
    state.view = view;
    document.body.setAttribute("data-screen", name);
    var withChrome = view.chrome !== false;
    var bar = document.getElementById("topbar");
    if (bar) bar.hidden = !withChrome;
    host.appendChild(view.el);
    document.title = (view.title ? view.title + " · " : "") + u.GAME_NAME;
    refreshChrome();
    noticeBar();
    try { global.scrollTo(0, 0); } catch (e) { /* ignore */ }
    if (opts.focus !== false) {
      if (typeof view.focus === "function") u.safe(function () { view.focus(); });
      else {
        var heading = view.el.querySelector("h1");
        u.focusEl(heading || host, { preventScroll: true });
      }
    }
    if (typeof view.shown === "function") u.safe(function () { view.shown(); });
  }

  // ------------------------------------------------------------------------------------
  // Fatal: the game can't run (save.js or the registry is missing)
  // ------------------------------------------------------------------------------------

  screens.fatal = function (p) {
    var missing = p.missing || [];
    return {
      chrome: false,
      title: "Couldn't start",
      el: h("section", { class: "screen screen-fatal" },
        h("div", { class: "fatal-card" },
          h("span", { class: "fatal-icon", "aria-hidden": "true" }, u.icon("brand")),
          h("h1", null, "The truck won't start"),
          h("p", null, "Food Truck Tycoon couldn't load everything it needs, so it can't run in this copy."),
          missing.length ? h("p", null, "Missing: ", missing.map(function (m, i) { return [i ? ", " : "", h("code", { class: "inline-code" }, m)]; })) : null,
          h("p", null, "Try reloading the page. If that doesn't help, let your instructor know."),
          u.button("Reload", { kind: "primary", icon: "replay", onClick: function () { try { global.location.reload(); } catch (e) { /* ignore */ } } })))
    };
  };

  // ------------------------------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------------------------------

  function boot() {
    if (state.booted) return;
    state.booted = true;
    buildChrome();
    var essentials = [];
    if (!FTT.Save || typeof FTT.Save.init !== "function") essentials.push("js/engine/save.js");
    if (!FTT.content || typeof FTT.content.shift !== "function") essentials.push("js/content/registry.js");
    if (essentials.length) {
      applySettings();
      go("fatal", { missing: essentials });
      return;
    }
    if (FTT.content && typeof FTT.content.finalize === "function") u.safe(function () { FTT.content.finalize(); });
    state.init = u.safe(function () { return FTT.Save.init(); }, null) || {};
    var ready = FTT.Save.ready && typeof FTT.Save.ready === "function" ? u.safe(function () { return FTT.Save.ready(); }, null) : null;
    Promise.resolve(ready).then(function (info) {
      if (info && typeof info === "object") state.init = info;
      start();
    }, start);
  }

  function start() {
    applySettings();
    if (FTT.Save.onChange) {
      u.safe(function () {
        FTT.Save.onChange(function (profile, info) {
          var type = info && info.type;
          if (type === "settings" || type === "load" || type === "new" || type === "import" || type === "sync") applySettings();
          if (type === "scorm") { go("title"); return; }
          if (type === "status") noticeBar();
          refreshChrome();
        });
      });
    }
    if (global.console && FTT.content && FTT.content.errors && FTT.content.errors.length) {
      console.warn("[Food Truck Tycoon] content problems (shifts not registered):", FTT.content.errors);
    }
    // First load: leave focus at the top of the page (the skip link is the first Tab stop).
    go("title", null, { focus: false });
  }

  var api = {
    go: go,
    refreshChrome: refreshChrome,
    applySettings: applySettings,
    setSetting: setSetting,
    noticeBar: noticeBar,
    current: function () { return state.name; },
    initInfo: function () { return state.init || {}; },
    params: function () { return state.params; },
    missingContentFiles: missingContentFiles,
    soundForcedOff: function () { return soundForcedOff; },
    motionForced: function () { return motionForced; }
  };
  UI.app = api;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(typeof window !== "undefined" ? window : globalThis);
