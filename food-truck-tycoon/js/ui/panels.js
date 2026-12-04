/*
 * Food Truck Tycoon — Settings, save codes, About and credits (FTT.UI.panels). DESIGN §4.7.
 *
 *   FTT.UI.panels.settings()       sound, reduce motion, text size, plain editor, player, save code
 *   FTT.UI.panels.saveCode()       export a save code (copy / download)
 *   FTT.UI.panels.importCode(cb)   paste a save code → cb(profile) after importing
 *   FTT.UI.panels.about()          the premise, how saving works, credits
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;

  function D() { return UI.dialogs; }
  function S() { return FTT.Save || null; }
  function app() { return UI.app || null; }

  function isScorm() {
    var s = S();
    return !!(s && s.isScorm && u.safe(function () { return s.isScorm(); }, false));
  }

  function canImport() {
    var s = S();
    if (!s || typeof s.importCode !== "function") return false;
    if (typeof s.canImport === "function") return !!u.safe(function () { return s.canImport(); }, false);
    if (isScorm()) return !!(FTT.config && FTT.config.scorm && FTT.config.scorm.allowImport);
    return true;
  }

  function toggle(label, help, checked, onChange, key) {
    var id = u.uid("set");
    var input = h("input", { type: "checkbox", id: id, class: "switch-input", role: "switch", checked: !!checked, "aria-describedby": help ? id + "-help" : null, "data-setting": key || null });
    input.addEventListener("change", function () { onChange(input.checked); });
    return h("div", { class: "setting setting-toggle" },
      input,
      h("label", { for: id, class: "switch-label" }, h("span", { class: "switch", "aria-hidden": "true" }), h("span", { class: "setting-name" }, label)),
      help ? h("p", { class: "setting-help", id: id + "-help" }, help) : null);
  }

  function settings() {
    var d = D();
    if (!d) return;
    var s = u.settings();
    var a = app();
    var body = h("div", { class: "settings" });

    body.appendChild(h("h3", { class: "settings-head" }, "Sound and motion"));
    body.appendChild(toggle("Sound effects", "Short, quiet sounds for right answers and takings.", UI.sound ? UI.sound.isEnabled() : s.sound, function (on) {
      if (a) a.setSetting("sound", on);
      if (on && UI.sound) UI.sound.play("click");
    }, "sound"));
    body.appendChild(toggle("Reduce motion", "Turns off the animations.", s.reduceMotion || (a && a.motionForced()), function (on) {
      if (a) a.setSetting("reduceMotion", on);
    }, "reduceMotion"));

    body.appendChild(h("h3", { class: "settings-head" }, "Reading and typing"));
    var sizes = [["sm", "Small"], ["md", "Medium"], ["lg", "Large"], ["xl", "Extra large"]];
    var sizeName = u.uid("textsize");
    var sizeGroup = h("fieldset", { class: "setting setting-sizes" }, h("legend", { class: "setting-name" }, "Text size"));
    var row = h("div", { class: "segmented" });
    sizes.forEach(function (pair) {
      var id = u.uid("size");
      var input = h("input", { type: "radio", name: sizeName, id: id, value: pair[0], checked: (s.textSize || "md") === pair[0], class: "seg-input", "data-setting": "textSize" });
      input.addEventListener("change", function () { if (input.checked && a) a.setSetting("textSize", pair[0]); });
      row.appendChild(input);
      row.appendChild(h("label", { for: id, class: "seg-label" }, pair[1]));
    });
    sizeGroup.appendChild(row);
    body.appendChild(sizeGroup);
    body.appendChild(toggle("Plain text editor", "A simple text box for code instead of the colourful editor (good with screen readers). Applies to the next till task you open.", s.plainEditor || (FTT.config && FTT.config.codeEditor === "plain"), function (on) {
      if (a) a.setSetting("plainEditor", on);
    }, "plainEditor"));

    var profile = u.profile();
    if (profile) {
      body.appendChild(h("h3", { class: "settings-head" }, "Player"));
      var nameEl = h("strong", { class: "player-name" }, profile.name || "");
      var rename = u.button("Rename", { kind: "ghost", size: "sm", icon: "rename", class: "btn-rename" });
      rename.addEventListener("click", function () {
        d.prompt({ title: "Rename player", label: "Your name", value: profile.name || "", maxLength: 40, selectAll: true, confirmLabel: "Save",
          clean: function (v) { return u.cleanName(v, 40); },
          validate: function (v) { return v ? null : "Please type a name."; } })
          .then(function (v) {
            if (!v) return;
            var cleaned = S() && S().rename ? u.safe(function () { return S().rename(v); }, null) : null;
            nameEl.textContent = cleaned || v;
            if (a) a.refreshChrome();
          });
      });
      var playerRow = h("div", { class: "setting setting-player" }, h("span", null, "Playing as "), nameEl, rename);
      body.appendChild(playerRow);
      if (!isScorm()) {
        body.appendChild(h("div", { class: "setting" }, u.button("Switch player or save slot", { kind: "ghost", size: "sm", icon: "slots", class: "btn-switch-player", onClick: function () {
          d.closeAll();
          if (a) a.go("slots", { mode: "switch" });
        } })));
      }
      body.appendChild(h("h3", { class: "settings-head" }, "Save code"));
      body.appendChild(h("p", { class: "setting-help" }, "A save code holds your whole game. Keep it somewhere safe to move to another computer or browser."));
      var codeRow = h("div", { class: "setting setting-buttons" },
        u.button("Get my save code", { kind: "ghost", size: "sm", icon: "exportSave", class: "btn-save-code", onClick: function () { saveCode(); } }));
      if (canImport()) codeRow.appendChild(u.button("Use a save code", { kind: "ghost", size: "sm", icon: "importSave", class: "btn-use-code", onClick: function () { importCode(function () { d.closeAll(); if (a) a.go("lot"); }); } }));
      body.appendChild(codeRow);
    }

    body.appendChild(h("h3", { class: "settings-head" }, "About"));
    body.appendChild(h("div", { class: "setting setting-buttons" },
      u.button("About and credits", { kind: "ghost", size: "sm", icon: "info", onClick: function () { about(); } }),
      profile ? u.button("Progress report", { kind: "ghost", size: "sm", icon: "report", onClick: function () { d.closeAll(); if (a) a.go("report"); } }) : null));

    d.open({ title: "Settings", icon: "settings", size: "md", className: "modal-settings", body: body, actions: [{ label: "Done", kind: "primary", value: true }] });
  }

  function saveCode() {
    var d = D();
    var s = S();
    if (!d || !s || typeof s.exportCode !== "function") return;
    var code = u.safe(function () { return s.exportCode(); }, "");
    if (!code) {
      d.open({ title: "Save code", icon: "exportSave", size: "sm", body: h("p", null, "There's no game to save yet."), actions: [{ label: "OK", kind: "primary" }] });
      return;
    }
    var box = h("textarea", { class: "input code-box save-code", readonly: true, rows: "4", "aria-label": "Your save code", spellcheck: "false" });
    box.value = code;
    var status = h("p", { class: "copy-status", role: "status", "aria-live": "polite" });
    var name = (u.profile() && u.profile().name) || "player";
    var fileName = "food-truck-tycoon-" + String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + ".txt";
    d.open({
      title: "Your save code",
      icon: "exportSave",
      size: "md",
      body: h("div", { class: "save-code-panel" },
        h("p", null, "Copy this code and keep it safe. On another computer, choose ", h("strong", null, "I have a save code"), " on the title screen and paste it."),
        box, status),
      initialFocus: box,
      actions: [
        { label: "Download as a file", kind: "ghost", icon: "download", onClick: function () {
          var ok = u.downloadText(fileName, code + "\n");
          status.textContent = ok ? "Downloaded " + fileName + "." : "Your browser blocked the download. Copy the code instead.";
          return false;
        } },
        { label: "Copy", kind: "primary", icon: "exportSave", onClick: function () {
          u.copyText(code).then(function (ok) {
            status.textContent = ok ? "Copied." : "Couldn't copy automatically. Select the code and copy it yourself.";
            if (!ok) u.safe(function () { box.focus(); box.select(); });
          });
          return false;
        } }
      ]
    });
    u.safe(function () { box.select(); });
  }

  /** Paste a save code. cb(profile) after a successful import. opts: { slot } */
  function importCode(cb, opts) {
    opts = opts || {};
    var d = D();
    var s = S();
    if (!d || !s || typeof s.importCode !== "function") return;
    d.prompt({
      title: "Use a save code",
      icon: "importSave",
      label: "Save code",
      multiline: true,
      placeholder: "FTT1.…",
      confirmLabel: "Load this game",
      intro: h("p", null, "Paste the save code you copied earlier. It replaces the game in ", opts.slot !== undefined ? "save slot " + (Number(opts.slot) + 1) : "this save slot", "."),
      clean: function (v) { return String(v || "").replace(/\s+/g, ""); },
      validate: function (v) {
        if (!v) return "Paste your save code first.";
        if (typeof s.previewCode === "function") {
          var pre = u.safe(function () { return s.previewCode(v); }, null);
          if (pre && pre.ok === false) return pre.error || "That doesn't look like a Food Truck Tycoon save code.";
        }
        return null;
      }
    }).then(function (value) {
      if (!value) return;
      var slot = opts.slot !== undefined ? opts.slot : (typeof s.currentSlot === "function" ? u.safe(function () { return s.currentSlot(); }, null) : null);
      if (slot === null || slot === undefined) slot = 0;
      var res = u.safe(function () { return s.importCode(value, slot); }, null);
      if (res && res.ok) {
        d.toast("Save code loaded. Welcome back" + (res.profile && res.profile.name ? ", " + u.firstName(res.profile.name) : "") + "!", { kind: "ok" });
        if (UI.app) UI.app.applySettings();
        if (cb) cb(res.profile || null);
      } else {
        d.open({ title: "That code didn't work", icon: "warn", size: "sm", body: h("p", null, (res && res.error) || "That doesn't look like a Food Truck Tycoon save code. Check you copied all of it."), actions: [{ label: "OK", kind: "primary" }] });
      }
    });
  }

  function about() {
    var d = D();
    if (!d) return;
    var conf = FTT.config || {};
    var credits = [
      "**R** runs in your browser with **webR** (" + ((conf.webr && conf.webr.version) ? "webR " + conf.webr.version + ", " : "") + "R 4.3.3) — the R Project and the webR authors (GPL and MIT licences).",
      "The code editor is **CodeMirror 5** (MIT licence).",
      "Icons by the **game-icons.net** contributors (Lorc, Delapouite and others), CC BY 3.0.",
      "Fonts: **Fredoka**, **Inter** and **JetBrains Mono** (SIL Open Font Licence)."
    ];
    d.open({
      title: "About Food Truck Tycoon",
      icon: "brand",
      size: "md",
      className: "modal-about",
      body: h("div", { class: "about" },
        UI.rich.block([
          "Rosa is retiring and has handed you her food truck. The till runs **R**: every shift is one session of the course, with quick questions and real R code to write.",
          "Good work earns takings and new features for the truck. Barry's broken scripts across the street show what goes wrong — and how to fix it.",
          { list: [
            "The R in this game is real R 4.3.3, running in your browser. What it prints is exactly what RStudio prints.",
            "Your progress is saved in this browser" + (isScorm() ? " and in your course" : "") + ". A save code moves it to another computer."
          ] }
        ]),
        h("h3", null, "Credits"),
        UI.rich.block([{ list: credits }]),
        h("p", { class: "about-version" }, "Version " + (conf.version || "1.0.0"))),
      actions: [{ label: "Close", kind: "primary" }]
    });
  }

  UI.panels = { settings: settings, saveCode: saveCode, importCode: importCode, about: about, canImport: canImport, isScorm: isScorm };
})(typeof window !== "undefined" ? window : globalThis);
