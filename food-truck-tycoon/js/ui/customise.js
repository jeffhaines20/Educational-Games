/*
 * Food Truck Tycoon — the truck customiser (FTT.UI.customise), used by "Customise your truck"
 * (first run) and the garage. One screen, live preview (DESIGN §4.1, §4.7).
 *
 *   var c = FTT.UI.customise.create({ truck, features, garage: bool, stars, ownedIds, onChange(truck) })
 *   c.el, c.value(), c.preview (the preview holder), c.focus() → false on a touch screen (no focus)
 *
 * Choices are native radio buttons (arrow keys move within a group); locked garage items are
 * shown disabled with the stars they need.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});
  var u = UI.util;
  var h = u.h;

  var AWNING_SWATCH = {
    stripes: "repeating-linear-gradient(90deg, #E04A32 0 10px, #FFF9EF 10px 20px)",
    dots: "radial-gradient(circle at 5px 5px, #FFF9EF 2.6px, transparent 3px) 0 0 / 12px 12px, #E04A32",
    checks: "conic-gradient(#E04A32 25%, #FFF9EF 0 50%, #E04A32 0 75%, #FFF9EF 0) 0 0 / 14px 14px",
    plain: "#E04A32",
    scallop: "radial-gradient(circle at 50% 100%, #FFF9EF 6px, transparent 6.5px) 0 4px / 14px 10px repeat-x, #E04A32",
    neon: "repeating-linear-gradient(90deg, #221C45 0 6px, #FF4FA3 6px 9px, #221C45 9px 15px, #3DE7FF 15px 18px)"
  };

  function create(opts) {
    opts = opts || {};
    var T = UI.truck;
    var truck = T.normalize(opts.truck);
    var owned = T.ownedAt(opts.stars || 0, opts.ownedIds);
    var showGarage = !!opts.garage;
    var groupId = u.uid("cz");
    var preview = h("div", { class: "cz-preview" });
    var live = h("p", { class: "sr-only", "aria-live": "polite" });

    function emit() {
      paintPreview();
      if (opts.onChange) opts.onChange(T.normalize(truck));
    }

    function paintPreview() {
      u.clear(preview);
      preview.appendChild(T.render(truck, { features: opts.features || [], scene: true, locked: false, title: truck.name, className: "truck-preview" }));
    }

    // ---- Name -------------------------------------------------------------------------
    var nameId = u.uid("truck-name");
    var countId = u.uid("truck-name-count");
    var nameInput = h("input", { class: "input", id: nameId, type: "text", maxlength: "24", autocomplete: "off", spellcheck: "false", "aria-describedby": countId });
    nameInput.value = truck.name;
    var counter = h("span", { class: "field-count", id: countId }, Array.from(truck.name).length + " of 24 characters");
    nameInput.addEventListener("input", function () {
      var clean = T.cleanName(nameInput.value);
      counter.textContent = Array.from(nameInput.value).length + " of 24 characters";
      truck.name = clean || T.DEFAULT.name;
      emit();
    });
    nameInput.addEventListener("blur", function () {
      if (!T.cleanName(nameInput.value)) { nameInput.value = T.DEFAULT.name; counter.textContent = Array.from(T.DEFAULT.name).length + " of 24 characters"; }
    });
    var nameField = h("div", { class: "cz-field cz-name" },
      h("label", { class: "cz-label", for: nameId }, "Truck name"),
      nameInput, counter);

    // ---- Radio groups -------------------------------------------------------------------
    function lockText(kind, id) {
      var item = T.unlockFor(kind, id);
      return item ? item.stars + " stars" : "";
    }

    function radioGroup(kind, label, list, render) {
      var name = groupId + "-" + kind;
      var items = list.filter(function (x) { return showGarage || !x.garage || truck[kind] === x.id; });
      var fieldset = h("fieldset", { class: "cz-field cz-group cz-group-" + kind },
        h("legend", { class: "cz-label" }, label));
      var row = h("div", { class: "cz-options" });
      items.forEach(function (x) {
        var available = !x.garage || !!(owned[kind] && owned[kind][x.id]);
        var inputId = u.uid("cz-" + kind);
        var input = h("input", { type: "radio", class: "cz-radio", name: name, id: inputId, value: x.id, checked: truck[kind] === x.id, disabled: !available });
        input.addEventListener("change", function () {
          if (!input.checked) return;
          truck[kind] = x.id;
          live.textContent = label + ": " + x.name;
          if (UI.sound) UI.sound.play("click");
          emit();
        });
        var lock = available ? null : h("span", { class: "cz-lock" }, u.icon("lock"), h("span", null, lockText(kind, x.id)));
        row.appendChild(h("div", { class: "cz-option" + (available ? "" : " is-locked") },
          input,
          h("label", { for: inputId, class: "cz-choice", title: available ? x.name : x.name + " — unlocks at " + lockText(kind, x.id) },
            render(x), h("span", { class: "cz-choice-name" }, x.name), lock,
            available ? null : h("span", { class: "sr-only" }, " (locked: unlocks at " + lockText(kind, x.id) + ")"))));
      });
      fieldset.appendChild(row);
      return fieldset;
    }

    var paints = radioGroup("paint", "Paint", T.PAINTS, function (p) {
      var bg = p.gradient ? "linear-gradient(180deg, " + p.gradient[0] + ", " + p.gradient[1] + ")" : p.base;
      return h("span", { class: "cz-swatch", style: { background: bg }, "aria-hidden": "true" });
    });
    var bodies = radioGroup("body", "Body", T.BODIES, function (b) {
      var mini = T.render({ name: " ", paint: truck.paint, body: b.id, awning: truck.awning, sticker: truck.sticker }, { features: [], scene: false, locked: false, className: "truck-mini", title: b.name });
      mini.setAttribute("aria-hidden", "true");
      return h("span", { class: "cz-thumb" }, mini);
    });
    var awnings = radioGroup("awning", "Awning", T.AWNINGS, function (a) {
      return h("span", { class: "cz-awning", style: { background: AWNING_SWATCH[a.id] || "#E04A32" }, "aria-hidden": "true" });
    });
    var stickers = radioGroup("sticker", "Sticker", T.STICKERS, function (s) {
      var name = FTT.Icons ? FTT.Icons.sticker(s.id) : null;
      return h("span", { class: "cz-sticker", "aria-hidden": "true" }, name ? u.icon(name) : null);
    });

    // ---- Extras (garage) -------------------------------------------------------------------
    var extras = null;
    if (showGarage) {
      extras = h("fieldset", { class: "cz-field cz-extras" }, h("legend", { class: "cz-label" }, "Extras"));
      var lightsItem = T.unlockFor("lights", "string");
      var lightsId = u.uid("cz-lights");
      var lights = h("input", { type: "checkbox", id: lightsId, class: "cz-check", checked: !!truck.lights, disabled: !owned.lights });
      lights.addEventListener("change", function () { truck.lights = lights.checked ? "string" : ""; emit(); });
      extras.appendChild(h("div", { class: "cz-toggle" + (owned.lights ? "" : " is-locked") }, lights,
        h("label", { for: lightsId }, "String lights", owned.lights ? null : h("span", { class: "cz-lock" }, u.icon("lock"), h("span", null, lightsItem ? lightsItem.stars + " stars" : "")))));
      T.MASCOTS.filter(function (m) { return m.id; }).forEach(function (m) {
        var have = !!owned.mascot[m.id];
        var item = T.unlockFor("mascot", m.id);
        var mid = u.uid("cz-mascot");
        var box = h("input", { type: "checkbox", id: mid, class: "cz-check", checked: truck.mascot === m.id, disabled: !have });
        box.addEventListener("change", function () { truck.mascot = box.checked ? m.id : ""; emit(); });
        extras.appendChild(h("div", { class: "cz-toggle" + (have ? "" : " is-locked") }, box,
          h("label", { for: mid }, m.name + " on the roof", have ? null : h("span", { class: "cz-lock" }, u.icon("lock"), h("span", null, item ? item.stars + " stars" : "")))));
      });
    }

    // Body thumbnails follow the paint.
    function refreshThumbs() {
      Array.prototype.forEach.call(bodies.querySelectorAll(".cz-thumb"), function (holder, i) {
        var b = T.BODIES[i];
        if (!b) return;
        u.clear(holder);
        var mini = T.render({ name: " ", paint: truck.paint, body: b.id, awning: truck.awning, sticker: truck.sticker }, { features: [], scene: false, locked: false, className: "truck-mini", title: b.name });
        mini.setAttribute("aria-hidden", "true");
        holder.appendChild(mini);
      });
    }
    var baseEmit = emit;
    emit = function () { refreshThumbs(); baseEmit(); };

    var controls = h("div", { class: "cz-controls" }, nameField, paints, bodies, awnings, stickers, extras, live);
    var el = h("div", { class: "customiser" + (showGarage ? " is-garage" : "") }, h("div", { class: "cz-preview-wrap" }, preview), controls);
    paintPreview();

    return {
      el: el,
      preview: preview,
      value: function () { return T.normalize(truck); },
      // The name field, except on a touch screen, where that would pop up the keyboard over the
      // preview before anything has been chosen. Returns whether it took the focus.
      focus: function () {
        if (u.touchFirst()) return false;
        u.focusEl(nameInput, { preventScroll: true });
        return true;
      }
    };
  }

  UI.customise = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
