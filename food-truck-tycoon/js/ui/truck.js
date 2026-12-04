/*
 * Food Truck Tycoon — the truck (FTT.UI.truck). DESIGN §8.2.
 *
 * A flat, cheerful SVG drawn in layers: an optional street scene; the second truck (parked
 * behind, feature "second-truck"); the body (3 shapes × the paints); the awning (patterns);
 * the serving window and everything on its counter; the truck's name on its side; the sticker;
 * then every feature slot (FTT.content.FEATURES) — drawn when unlocked, or as a faint dashed
 * outline labelled with the session that unlocks it.
 *
 *   FTT.UI.truck.render(truck, { features: [...ids], locked: true, labels: true, scene: true,
 *                                 highlight: "order-rail", title: "…", className })  → <svg>
 *   FTT.UI.truck.normalize(truck)    → { name, paint, body, awning, sticker, lights, mascot }
 *   FTT.UI.truck.describe(truck, features) → a sentence for screen readers
 *   FTT.UI.truck.PAINTS / BODIES / AWNINGS / STICKERS / MASCOTS, garage() (FTT.Progress.GARAGE)
 *   FTT.UI.truck.ownedAt(stars, ownedIds) / unlockFor(kind, id) / cosmeticName(item)
 *
 * Everything is drawn here (no images); text inside the SVG uses the page's fonts.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});

  var NS = "http://www.w3.org/2000/svg";
  var W = 1000, H = 520;
  var DISPLAY = "Fredoka, 'Baloo 2', 'Trebuchet MS', system-ui, sans-serif";
  var MONO = "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace";

  // ------------------------------------------------------------------------------------
  // Catalogue
  // ------------------------------------------------------------------------------------

  /** Paints: base, dark (skirt, shading), light (highlights), ink + inkLine (the name). */
  var PAINTS = [
    { id: "tomato", name: "Tomato red", base: "#E04A32", dark: "#A8331F", light: "#F57E63", ink: "#FFF8EE", inkLine: "#8A2716" },
    { id: "mustard", name: "Mustard", base: "#F2B23B", dark: "#C1850F", light: "#FFD37C", ink: "#3D2A0B", inkLine: "#FFE7AE" },
    { id: "mint", name: "Mint", base: "#55C7A3", dark: "#2C9877", light: "#8FE2C6", ink: "#0E3B2E", inkLine: "#C9F5E6" },
    { id: "sky", name: "Sky blue", base: "#4AA3DF", dark: "#2A77AE", light: "#88C7F0", ink: "#FFFFFF", inkLine: "#1D5A86" },
    { id: "grape", name: "Grape", base: "#8A5EC0", dark: "#623F92", light: "#B691E2", ink: "#FFFFFF", inkLine: "#4A2C74" },
    { id: "bubblegum", name: "Bubblegum", base: "#F27BA9", dark: "#C64E7D", light: "#FFAAC9", ink: "#FFFFFF", inkLine: "#9C3360" },
    { id: "avocado", name: "Avocado", base: "#7DB64A", dark: "#56872C", light: "#A8D877", ink: "#1E330E", inkLine: "#DDF2C6" },
    { id: "cream", name: "Cream", base: "#F1E3C4", dark: "#C9B48A", light: "#FFF7E4", ink: "#5A381C", inkLine: "#FFFFFF" },
    // Garage paints (unlocked with stars: FTT.Progress.GARAGE).
    { id: "gold", name: "Gold leaf", base: "#D9A92E", dark: "#A67A16", light: "#F6D56B", ink: "#3A2806", inkLine: "#FFF0B8", gradient: ["#F7D774", "#C9921C"], garage: true },
    { id: "galaxy", name: "Galaxy", base: "#2E2A6B", dark: "#1B1846", light: "#5A54B8", ink: "#FFE27A", inkLine: "#120F33", gradient: ["#463A9A", "#1C1A4E"], specks: true, garage: true }
  ];

  var BODY_LIST = [
    { id: "classic", name: "Classic truck" },
    { id: "stepvan", name: "Step van" },
    { id: "trailer", name: "Vintage trailer" }
  ];

  var AWNINGS = [
    { id: "stripes", name: "Stripes" },
    { id: "dots", name: "Polka dots" },
    { id: "checks", name: "Checks" },
    { id: "plain", name: "Plain" },
    { id: "scallop", name: "Scallops", garage: true },
    { id: "neon", name: "Neon", garage: true }
  ];

  var STICKERS = [
    { id: "star", name: "Star" }, { id: "taco", name: "Taco" }, { id: "noodles", name: "Noodles" },
    { id: "burger", name: "Burger" }, { id: "coffee", name: "Coffee" }, { id: "sun", name: "Sun" },
    { id: "chilli", name: "Chilli", garage: true }, { id: "crown", name: "Crown", garage: true }
  ];

  var MASCOTS = [
    { id: "", name: "No mascot" },
    { id: "taco", name: "Giant taco", garage: true }
  ];

  /**
   * Garage cosmetics, one every 6 stars (DESIGN §4.5). FTT.Progress.GARAGE is the authority
   * (read at call time); this copy is used only if progress.js failed to load.
   * Each: { id, kind: "paint" | "awning" | "sticker" | "lights" | "mascot", value, label, stars }.
   */
  var FALLBACK_GARAGE = [
    { id: "string-lights", kind: "lights", value: "string", label: "String lights" },
    { id: "paint-gold", kind: "paint", value: "gold", label: "Gold paint" },
    { id: "awning-scallop", kind: "awning", value: "scallop", label: "Scalloped awning" },
    { id: "sticker-chilli", kind: "sticker", value: "chilli", label: "Chilli sticker" },
    { id: "paint-galaxy", kind: "paint", value: "galaxy", label: "Galaxy paint" },
    { id: "awning-neon", kind: "awning", value: "neon", label: "Neon awning" },
    { id: "sticker-crown", kind: "sticker", value: "crown", label: "Crown sticker" },
    { id: "roof-mascot", kind: "mascot", value: "taco", label: "A taco mascot on the roof" }
  ].map(function (item, i) { item.stars = 6 * (i + 1); return item; });

  function garageList() {
    var list = FTT.Progress && Array.isArray(FTT.Progress.GARAGE) ? FTT.Progress.GARAGE : null;
    return list && list.length ? list : FALLBACK_GARAGE;
  }


  var DEFAULT = { name: "The Rolling R", paint: "tomato", body: "classic", awning: "stripes", sticker: "star", lights: "", mascot: "" };

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function cleanTruckName(name) {
    var text = String(name == null ? "" : name).replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
    return Array.from(text).slice(0, 24).join("").trim();
  }

  /** A valid truck object (unknown values fall back to the standard truck). */
  function normalize(t) {
    t = t && typeof t === "object" ? t : {};
    return {
      name: cleanTruckName(t.name) || DEFAULT.name,
      paint: byId(PAINTS, t.paint) ? t.paint : DEFAULT.paint,
      body: byId(BODY_LIST, t.body) ? t.body : DEFAULT.body,
      awning: byId(AWNINGS, t.awning) ? t.awning : DEFAULT.awning,
      sticker: byId(STICKERS, t.sticker) ? t.sticker : DEFAULT.sticker,
      lights: t.lights === true || (typeof t.lights === "string" && /^(string|on|true|yes)$/i.test(t.lights)) ? "string" : "",
      mascot: byId(MASCOTS, t.mascot) ? t.mascot : ""
    };
  }

  // ------------------------------------------------------------------------------------
  // SVG helpers
  // ------------------------------------------------------------------------------------

  function el(tag, attrs, kids) {
    var node = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        node.setAttribute(k, String(v));
      });
    }
    if (kids) (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  }
  function g(attrs, kids) { return el("g", attrs, kids); }
  function rect(x, y, w, hh, attrs) { return el("rect", Object.assign({ x: x, y: y, width: w, height: hh }, attrs || {})); }
  function circle(cx, cy, r, attrs) { return el("circle", Object.assign({ cx: cx, cy: cy, r: r }, attrs || {})); }
  function path(d, attrs) { return el("path", Object.assign({ d: d }, attrs || {})); }
  function text(x, y, str, attrs) { return el("text", Object.assign({ x: x, y: y }, attrs || {}), [String(str)]); }
  function line(x1, y1, x2, y2, attrs) { return el("line", Object.assign({ x1: x1, y1: y1, x2: x2, y2: y2 }, attrs || {})); }

  var idCounter = 0;
  function nextId(prefix) { idCounter += 1; return "ftt-" + prefix + "-" + idCounter; }

  /** Approximate width of Fredoka text in ems (for choosing a font size before it can be measured). */
  function ems(str) {
    var total = 0;
    Array.from(String(str)).forEach(function (ch) {
      if (ch === " ") total += 0.27;
      else if (/[A-Z]/.test(ch)) total += /[MW]/.test(ch) ? 0.86 : /[IJ]/.test(ch) ? 0.3 : 0.66;
      else if (/[a-z]/.test(ch)) total += /[mw]/.test(ch) ? 0.8 : /[ijlft]/.test(ch) ? 0.3 : 0.55;
      else if (/[0-9]/.test(ch)) total += 0.58;
      else total += 0.36;
    });
    return Math.max(total, 0.5);
  }
  function textWidth(str, size) { return ems(str) * size; }

  /** Font size that fits `str` in `maxW` (between min and max). */
  function fitSize(str, maxW, max, min) {
    return Math.max(min, Math.min(max, maxW / ems(str)));
  }

  /**
   * Squeeze any text marked data-max-width that is wider than it may be (measured: the
   * estimate above can't know every glyph). Runs once the SVG is in the page, and again when
   * the fonts have loaded.
   */
  function fitTexts(root) {
    if (!root || !root.querySelectorAll) return;
    Array.prototype.forEach.call(root.querySelectorAll("text[data-max-width]"), function (t) {
      try {
        var max = Number(t.getAttribute("data-max-width"));
        t.removeAttribute("textLength");
        t.removeAttribute("lengthAdjust");
        var wNow = t.getComputedTextLength();
        if (wNow > max) { t.setAttribute("textLength", String(max)); t.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
      } catch (err) { /* not in the page yet */ }
    });
  }
  function scheduleFit(root) {
    var runs = 0;
    function attempt() {
      runs += 1;
      if (root.isConnected) fitTexts(root);
      else if (runs < 20) setTimeout(attempt, 50);
    }
    setTimeout(attempt, 0);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(function () { if (root.isConnected) fitTexts(root); }, 30); }); } catch (err) { /* ignore */ }
  }

  // ------------------------------------------------------------------------------------
  // Bodies: shape, details and where everything goes
  // ------------------------------------------------------------------------------------

  /*
   * Shared layout (all three bodies): the serving window is at x 280–530, y 196–322 with the
   * counter shelf below it; the name is centred under it. Slots give each feature part a
   * box { x, y, w, h } in the 1000 × 520 drawing.
   */
  var WINDOW = { x: 280, y: 196, w: 250, h: 126 };

  var COMMON_SLOTS = {
    "till": { x: 294, y: 280, w: 66, h: 42 },
    "price-gun": { x: 368, y: 296, w: 70, h: 26 },
    "spice-rack": { x: 444, y: 290, w: 54, h: 32 },
    "ticket-printer": { x: 500, y: 282, w: 32, h: 58 },
    "order-rail": { x: 296, y: 204, w: 218, h: 40 },
    "certificate": { x: 296, y: 246, w: 46, h: 34 },
    "dashboard": { x: 456, y: 244, w: 66, h: 44 },
    "menu-board": { x: 126, y: 158, w: 112, h: 102 },
    "stop-map": { x: 132, y: 268, w: 100, h: 66 },
    "side-chart": { x: 124, y: 340, w: 112, h: 40 },
    "planner": { x: 548, y: 160, w: 66, h: 76 },
    "best-seller": { x: 8, y: 340, w: 92, h: 120 },
    "queue-timer": { x: 878, y: 246, w: 84, h: 214 }
  };

  var BODIES = {
    classic: {
      name: "Classic truck",
      shell: "M110 420 V150 Q110 124 136 124 H620 V196 H700 Q716 196 724 210 L768 290 Q774 300 788 302 L806 305 Q824 308 824 326 V420 Z",
      skirtTop: 386,
      wheels: [{ x: 245, y: 420, r: 36 }, { x: 722, y: 420, r: 36 }],
      roofY: 124,
      nameY: 370,
      sticker: { x: 584, y: 288, r: 30 },
      slots: {
        "neon-sign": { x: 262, y: 54, w: 290, h: 70 },
        "combo-sign": { x: 126, y: 40, w: 88, h: 88 },
        "trophy": { x: 556, y: 52, w: 56, h: 72 },
        "ledger": { x: 650, y: 262, w: 58, h: 28 },
        "plan-clipboard": { x: 668, y: 306, w: 50, h: 70 },
        "mascot": { x: 640, y: 120, w: 96, h: 78 }
      },
      details: function (p) {
        return [
          // cab door and side window
          path("M632 212 H702 Q710 212 715 220 L758 296 H632 Z", { fill: "#CFEAF8", stroke: p.dark, "stroke-width": 4, "stroke-linejoin": "round" }),
          path("M648 218 L664 218 L640 262 L632 262 Z M676 218 L686 218 L654 286 L644 286 Z", { fill: "#FFFFFF", opacity: 0.55 }),
          rect(627, 206, 136, 190, { rx: 10, fill: "none", stroke: p.dark, "stroke-width": 3, opacity: 0.55 }),
          rect(640, 312, 22, 7, { rx: 3.5, fill: p.dark }),
          // mirror
          path("M760 254 L776 244", { stroke: "#5B6470", "stroke-width": 4, "stroke-linecap": "round" }),
          rect(772, 232, 12, 26, { rx: 4, fill: "#5B6470" }),
          // headlight, grille, bumper
          circle(814, 334, 10, { fill: "#FFF5C2", stroke: "#C9AE5A", "stroke-width": 3 }),
          path("M800 352 H822 M800 360 H822 M800 368 H822", { stroke: p.dark, "stroke-width": 3, opacity: 0.6 }),
          rect(796, 394, 36, 16, { rx: 5, fill: "#A2ABB5" }),
          // roof vent and rear light
          rect(380, 112, 64, 14, { rx: 5, fill: p.dark }),
          rect(388, 106, 48, 8, { rx: 4, fill: p.light }),
          rect(112, 318, 8, 26, { rx: 3, fill: "#FF5A4E" })
        ];
      }
    },
    stepvan: {
      name: "Step van",
      shell: "M110 420 V150 Q110 126 136 126 H712 Q744 126 752 156 L786 318 Q790 330 790 344 V420 Z",
      skirtTop: 386,
      wheels: [{ x: 240, y: 420, r: 36 }, { x: 682, y: 420, r: 36 }],
      roofY: 126,
      nameY: 370,
      sticker: { x: 584, y: 288, r: 30 },
      slots: {
        "neon-sign": { x: 262, y: 56, w: 290, h: 70 },
        "combo-sign": { x: 126, y: 42, w: 88, h: 88 },
        "trophy": { x: 566, y: 54, w: 56, h: 72 },
        "ledger": { x: 672, y: 220, w: 58, h: 28 },
        "plan-clipboard": { x: 678, y: 268, w: 50, h: 70 },
        "mascot": { x: 646, y: 50, w: 96, h: 78 }
      },
      details: function (p) {
        return [
          path("M664 162 H730 Q742 162 745 174 L762 248 H664 Z", { fill: "#CFEAF8", stroke: p.dark, "stroke-width": 4, "stroke-linejoin": "round" }),
          path("M680 168 L696 168 L672 214 L664 214 Z M706 168 L716 168 L684 236 L674 236 Z", { fill: "#FFFFFF", opacity: 0.55 }),
          rect(654, 152, 114, 244, { rx: 10, fill: "none", stroke: p.dark, "stroke-width": 3, opacity: 0.55 }),
          rect(662, 346, 22, 7, { rx: 3.5, fill: p.dark }),
          circle(782, 352, 10, { fill: "#FFF5C2", stroke: "#C9AE5A", "stroke-width": 3 }),
          rect(770, 394, 34, 16, { rx: 5, fill: "#A2ABB5" }),
          path("M786 250 L800 240", { stroke: "#5B6470", "stroke-width": 4, "stroke-linecap": "round" }),
          rect(796, 226, 12, 26, { rx: 4, fill: "#5B6470" }),
          rect(380, 114, 64, 14, { rx: 5, fill: p.dark }),
          rect(388, 108, 48, 8, { rx: 4, fill: p.light }),
          rect(112, 318, 8, 26, { rx: 3, fill: "#FF5A4E" }),
          // a ribbed roof edge
          path("M136 140 H700", { stroke: p.light, "stroke-width": 4, opacity: 0.7 })
        ];
      }
    },
    trailer: {
      name: "Vintage trailer",
      shell: "M150 420 Q118 420 118 388 V262 Q118 130 262 130 H618 Q762 130 762 262 V388 Q762 420 730 420 Z",
      skirtTop: 390,
      wheels: [{ x: 300, y: 424, r: 32 }],
      fender: true,
      roofY: 130,
      nameY: 368,
      sticker: { x: 584, y: 292, r: 28 },
      slots: {
        "neon-sign": { x: 262, y: 60, w: 290, h: 70 },
        "combo-sign": { x: 150, y: 74, w: 88, h: 88 },
        "trophy": { x: 566, y: 58, w: 56, h: 72 },
        "ledger": { x: 680, y: 236, w: 58, h: 28 },
        "plan-clipboard": { x: 664, y: 288, w: 50, h: 70 },
        "mascot": { x: 640, y: 66, w: 96, h: 78 }
      },
      details: function (p) {
        return [
          // a cream belt line
          path("M120 352 H760", { stroke: "#FFF6E2", "stroke-width": 8, opacity: 0.9 }),
          // the rounded front window
          path("M676 188 Q726 192 744 254 Q746 266 734 266 H676 Q668 266 668 258 V196 Q668 188 676 188 Z", { fill: "#CFEAF8", stroke: p.dark, "stroke-width": 4 }),
          path("M690 194 L702 194 L684 236 L676 236 Z", { fill: "#FFFFFF", opacity: 0.55 }),
          // hitch, jockey wheel and gas bottle
          path("M760 380 L848 404 L760 410 Z", { fill: "#5B6470" }),
          rect(842, 396, 22, 12, { rx: 5, fill: "#3D444D" }),
          rect(818, 406, 8, 30, { fill: "#5B6470" }),
          circle(822, 444, 10, { fill: "#2E2E33" }),
          rect(778, 346, 24, 40, { rx: 10, fill: "#F2F2F2", stroke: "#B9C0C8", "stroke-width": 3 }),
          // roof vent, rear light
          rect(380, 118, 64, 14, { rx: 5, fill: p.dark }),
          rect(388, 112, 48, 8, { rx: 4, fill: p.light }),
          rect(120, 320, 8, 26, { rx: 3, fill: "#FF5A4E" })
        ];
      }
    }
  };

  // ------------------------------------------------------------------------------------
  // Pieces
  // ------------------------------------------------------------------------------------

  function paintFill(defs, p) {
    if (!p.gradient) return p.base;
    var id = nextId("paint");
    defs.appendChild(el("linearGradient", { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, [
      el("stop", { offset: "0", "stop-color": p.gradient[0] }),
      el("stop", { offset: "1", "stop-color": p.gradient[1] })
    ]));
    return "url(#" + id + ")";
  }

  function wheel(w) {
    var r = w.r;
    var lugs = [];
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      lugs.push(circle(w.x + Math.cos(a) * r * 0.34, w.y + Math.sin(a) * r * 0.34, r * 0.07, { fill: "#7C8691" }));
    }
    return g({ class: "truck-wheel" }, [
      circle(w.x, w.y, r, { fill: "#2B2B30" }),
      circle(w.x, w.y, r * 0.84, { fill: "none", stroke: "#3E3E45", "stroke-width": r * 0.12 }),
      circle(w.x, w.y, r * 0.55, { fill: "#D9DFE5" }),
      circle(w.x, w.y, r * 0.55, { fill: "none", stroke: "#B5BEC7", "stroke-width": 3 }),
      g(null, lugs),
      circle(w.x, w.y, r * 0.16, { fill: "#9AA4AE" })
    ]);
  }

  function arch(w) {
    var r = w.r + 9;
    return path("M" + (w.x - r) + " 421 A" + r + " " + r + " 0 0 1 " + (w.x + r) + " 421 Z", { fill: "#2A2421" });
  }

  function awning(defs, kind, p, x, y, w, hh) {
    var parts = [];
    var top = x + 14, topR = x + w - 14;
    var shape = "M" + top + " " + y + " H" + topR + " L" + (x + w) + " " + (y + hh) + " H" + x + " Z";
    var clipId = nextId("awn");
    defs.appendChild(el("clipPath", { id: clipId }, [path(shape)]));
    var white = "#FFF9EF";
    var main = p.id === "cream" ? "#E0573F" : p.base;
    var fill = g({ "clip-path": "url(#" + clipId + ")" });
    if (kind === "neon") {
      fill.appendChild(rect(x, y, w, hh, { fill: "#221C45" }));
      for (var nx = x + 8, k = 0; nx < x + w; nx += 26, k++) {
        fill.appendChild(path("M" + nx + " " + y + " l3 " + hh, { stroke: k % 2 ? "#3DE7FF" : "#FF4FA3", "stroke-width": 5, "stroke-linecap": "round", class: "neon-tube" }));
      }
    }
    if (kind === "stripes" || kind === "scallop" || kind === "plain" || kind === "dots") {
      fill.appendChild(rect(x, y, w, hh, { fill: kind === "stripes" ? white : main }));
    }
    if (kind === "stripes") {
      for (var sx = x; sx < x + w; sx += 36) fill.appendChild(path("M" + sx + " " + y + " h18 l" + 3 + " " + hh + " h-18 Z", { fill: main }));
    } else if (kind === "dots") {
      for (var dy = y + 9, row = 0; dy < y + hh; dy += 14, row++) {
        for (var dx = x + (row % 2 ? 16 : 6); dx < x + w; dx += 20) fill.appendChild(circle(dx, dy, 4, { fill: white }));
      }
    } else if (kind === "checks") {
      fill.appendChild(rect(x, y, w, hh, { fill: white }));
      for (var cy = y, r2 = 0; cy < y + hh; cy += 12, r2++) {
        for (var cx = x + (r2 % 2 ? 12 : 0); cx < x + w; cx += 24) fill.appendChild(rect(cx, cy, 12, 12, { fill: main }));
      }
    }
    // a soft shading towards the top edge
    fill.appendChild(rect(x, y, w, 7, { fill: "#000000", opacity: 0.12 }));
    parts.push(fill);
    parts.push(path(shape, { fill: "none", stroke: "#00000022", "stroke-width": 2 }));
    // the valance: scallops (or a straight trim for "plain")
    var vy = y + hh;
    if (kind === "plain") {
      parts.push(rect(x - 2, vy - 2, w + 4, 9, { rx: 3, fill: p.dark }));
      parts.push(rect(x - 2, vy + 4, w + 4, 3, { fill: white, opacity: 0.6 }));
    } else {
      var n = Math.round(w / 22);
      var step = w / n;
      var d = "M" + x + " " + (vy - 1);
      for (var i = 0; i < n; i++) d += " a" + (step / 2) + " " + (step / 2.2) + " 0 0 0 " + step + " 0";
      d += " Z";
      var valColour = kind === "scallop" ? white : kind === "neon" ? "#FF4FA3" : main;
      parts.push(path(d, kind === "neon" ? { fill: "#221C45", stroke: valColour, "stroke-width": 3, class: "neon-tube" } : { fill: valColour }));
      if (kind === "scallop") {
        // a second, inner row of scallops in the main colour
        var d2 = "M" + x + " " + (vy - 8);
        for (var j = 0; j < n; j++) d2 += " a" + (step / 2) + " " + (step / 3) + " 0 0 0 " + step + " 0";
        parts.push(path(d2 + " Z", { fill: white, opacity: 0.85 }));
      }
    }
    // the bar the awning hangs from
    parts.push(rect(x + 10, y - 6, w - 20, 8, { rx: 4, fill: "#6A737D" }));
    return g({ class: "truck-awning" }, parts);
  }

  function servingWindow(defs, p) {
    var gid = nextId("inside");
    defs.appendChild(el("linearGradient", { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, [
      el("stop", { offset: "0", "stop-color": "#FFE9B0" }),
      el("stop", { offset: "1", "stop-color": "#FFC86A" })
    ]));
    var x = WINDOW.x, y = WINDOW.y, w = WINDOW.w, hh = WINDOW.h;
    return g({ class: "truck-window" }, [
      rect(x - 7, y - 7, w + 14, hh + 14, { rx: 10, fill: "#DCE3E9", stroke: p.dark, "stroke-width": 3 }),
      rect(x, y, w, hh, { rx: 5, fill: "url(#" + gid + ")" }),
      // back-wall tiles and a shelf line
      path("M" + x + " " + (y + 92) + " H" + (x + w), { stroke: "#E8A64A", "stroke-width": 2, opacity: 0.6 }),
      path("M" + (x + 6) + " " + (y + 40) + " H" + (x + w - 6), { stroke: "#FFFFFF", "stroke-width": 2, opacity: 0.35 }),
      // the awning's shadow
      rect(x, y, w, 16, { fill: "#7A4A12", opacity: 0.16 }),
      // a little hanging lamp
      line(x + w / 2, y, x + w / 2, y + 12, { stroke: "#7A5A2A", "stroke-width": 2 }),
      path("M" + (x + w / 2 - 10) + " " + (y + 20) + " Q" + (x + w / 2) + " " + (y + 6) + " " + (x + w / 2 + 10) + " " + (y + 20) + " Z", { fill: "#3E4A57" }),
      circle(x + w / 2, y + 22, 4, { fill: "#FFF7C9" })
    ]);
  }

  function counter(p) {
    return g({ class: "truck-counter" }, [
      rect(WINDOW.x - 14, WINDOW.y + WINDOW.h, WINDOW.w + 28, 13, { rx: 3, fill: "#C9D2DA" }),
      rect(WINDOW.x - 14, WINDOW.y + WINDOW.h + 10, WINDOW.w + 28, 4, { rx: 2, fill: "#97A2AD" }),
      // brackets under the shelf
      path("M" + (WINDOW.x + 4) + " " + (WINDOW.y + WINDOW.h + 13) + " l14 14 M" + (WINDOW.x + WINDOW.w - 4) + " " + (WINDOW.y + WINDOW.h + 13) + " l-14 14", { stroke: "#97A2AD", "stroke-width": 4, "stroke-linecap": "round" })
    ]);
  }

  function nameText(t, p, cx, y, maxW) {
    var size = fitSize(t.name, maxW, 34, 17);
    var attrs = {
      class: "truck-name", "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 600, "font-size": size.toFixed(1),
      fill: p.ink, stroke: p.inkLine, "stroke-width": 5, "stroke-linejoin": "round", "paint-order": "stroke", "letter-spacing": 0.5
    };
    attrs["data-max-width"] = maxW;
    if (textWidth(t.name, size) > maxW) { attrs.textLength = maxW; attrs.lengthAdjust = "spacingAndGlyphs"; }
    return text(cx, y, t.name, attrs);
  }

  function sticker(t, p, spot) {
    var iconName = FTT.Icons ? FTT.Icons.sticker(t.sticker) : null;
    var d = iconName && FTT.Icons.path ? FTT.Icons.path(iconName) : "";
    var r = spot.r;
    var s = (r * 1.25) / 512;
    var ring = p.id === "cream" ? "#E0573F" : p.dark;
    return g({ class: "truck-sticker", transform: "rotate(-9 " + spot.x + " " + spot.y + ")" }, [
      circle(spot.x + 2, spot.y + 3, r, { fill: "#000000", opacity: 0.15 }),
      circle(spot.x, spot.y, r, { fill: "#FFFBF2", stroke: ring, "stroke-width": 4 }),
      circle(spot.x, spot.y, r - 7, { fill: "none", stroke: ring, "stroke-width": 1.5, "stroke-dasharray": "3 4", opacity: 0.6 }),
      d ? path(d, { transform: "translate(" + (spot.x - r * 0.625) + " " + (spot.y - r * 0.625) + ") scale(" + s.toFixed(4) + ")", fill: ring }) : null
    ]);
  }

  function stringLights(b, kind) {
    var x1 = 120, x2 = kind === "classic" ? 616 : kind === "stepvan" ? 706 : 690;
    var y = b.roofY + 10;
    var parts = [];
    var d = "M" + x1 + " " + y;
    var seg = 40;
    var colours = ["#FF5A4E", "#FFD34D", "#5CD6A8", "#59B4FF", "#FF8BD0"];
    var count = 0;
    for (var x = x1; x < x2; x += seg) {
      var nx = Math.min(x2, x + seg);
      d += " Q" + ((x + nx) / 2) + " " + (y + 14) + " " + nx + " " + y;
      var bx = (x + nx) / 2, by = y + 8;
      parts.push(g(null, [
        rect(bx - 2.5, by - 2, 5, 5, { fill: "#4A4A4A" }),
        circle(bx, by + 8, 9, { fill: colours[count % colours.length], opacity: 0.35, class: "bulb-glow" }),
        el("ellipse", { cx: bx, cy: by + 8, rx: 4.5, ry: 6, fill: colours[count % colours.length] })
      ]));
      count++;
    }
    return g({ class: "truck-lights" }, [path(d, { fill: "none", stroke: "#3A3A3A", "stroke-width": 2 })].concat(parts));
  }

  // ------------------------------------------------------------------------------------
  // Feature illustrations (each drawn in its own box, origin at the slot's top-left)
  // ------------------------------------------------------------------------------------

  function chalk(x, y, str, size, attrs) {
    return text(x, y, str, Object.assign({ "font-family": DISPLAY, "font-size": size, fill: "#F6F1E4", "font-weight": 500 }, attrs || {}));
  }

  var DRAW = {
    "till": function () {
      return [
        el("ellipse", { cx: 33, cy: 8, rx: 34, ry: 18, fill: "#C8FF8A", opacity: 0.45, class: "till-glow" }),
        path("M8 0 H54 L58 18 H4 Z", { fill: "#2D343D" }),
        rect(12, 3, 38, 12, { rx: 2, fill: "#86F59F", class: "till-screen" }),
        text(16, 13, "> R", { "font-family": MONO, "font-size": 10, "font-weight": 700, fill: "#14532D" }),
        rect(0, 18, 66, 24, { rx: 4, fill: "#3A4450" }),
        g(null, [0, 1, 2, 3].map(function (i) { return rect(6 + i * 9, 23, 7, 5, { rx: 1, fill: "#C9D2DA" }); })),
        g(null, [0, 1, 2, 3].map(function (i) { return rect(6 + i * 9, 31, 7, 5, { rx: 1, fill: "#C9D2DA" }); })),
        rect(44, 23, 16, 13, { rx: 2, fill: "#E9C46A" }),
        rect(4, 40, 58, 2, { fill: "#232A31" })
      ];
    },
    "menu-board": function () {
      var rows = [["taco", "8.50"], ["noodles", "9.00"], ["falafel", "7.50"], ["burger", "9.50"]];
      var out = [
        rect(0, 0, 112, 102, { rx: 7, fill: "#8C5A2E" }),
        rect(6, 6, 100, 90, { rx: 4, fill: "#2F3B34" }),
        chalk(56, 26, "MENU", 16, { "text-anchor": "middle", "font-weight": 600, "letter-spacing": 2 }),
        path("M30 31 H82", { stroke: "#F6D365", "stroke-width": 2, "stroke-linecap": "round", opacity: 0.9 })
      ];
      rows.forEach(function (r, i) {
        var y = 47 + i * 13;
        out.push(chalk(14, y, r[0], 10.5));
        out.push(path("M" + (16 + r[0].length * 6) + " " + (y - 2) + " H70", { stroke: "#F6F1E4", "stroke-width": 1, "stroke-dasharray": "1 3", opacity: 0.6 }));
        out.push(text(98, y, r[1], { "font-family": MONO, "font-size": 9.5, fill: "#F6D365", "text-anchor": "end" }));
      });
      out.push(path("M90 14 l2 4 4 0.5 -3 3 1 4 -4 -2 -4 2 1 -4 -3 -3 4 -0.5 Z", { fill: "#F6D365", opacity: 0.9 }));
      return out;
    },
    "best-seller": function () {
      return [
        path("M14 30 L4 118 M78 30 L88 118", { stroke: "#7A4A22", "stroke-width": 6, "stroke-linecap": "round" }),
        path("M12 0 H80 L90 92 H2 Z", { fill: "#8C5A2E" }),
        path("M17 6 H75 L83 86 H9 Z", { fill: "#2F3B34" }),
        chalk(46, 26, "BEST", 13, { "text-anchor": "middle", "font-weight": 600, "letter-spacing": 1.5 }),
        chalk(46, 41, "SELLER", 13, { "text-anchor": "middle", "font-weight": 600, "letter-spacing": 1.5 }),
        path("M24 48 H68", { stroke: "#F6D365", "stroke-width": 2, "stroke-linecap": "round" }),
        text(46, 62, "which.max()", { "text-anchor": "middle", "font-family": MONO, "font-size": 8.5, fill: "#9FE3C3" }),
        path("M46 68 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1 Z", { fill: "#F6D365" }),
        rect(30, 92, 32, 5, { rx: 2, fill: "#7A4A22" })
      ];
    },
    "price-gun": function () {
      function card(x, price, tilt) {
        return g({ transform: "rotate(" + tilt + " " + (x + 16) + " 26)" }, [
          path("M" + (x + 3) + " 0 H" + (x + 29) + " L" + (x + 33) + " 26 H" + (x - 1) + " Z", { fill: "#FFFFFF", stroke: "#E6D9C2", "stroke-width": 1 }),
          rect(x + 3, 2, 26, 7, { fill: "#E0573F" }),
          text(x + 16, 8, "TAX IN", { "text-anchor": "middle", "font-family": DISPLAY, "font-size": 5.5, "font-weight": 600, fill: "#FFFFFF" }),
          text(x + 16, 20, price, { "text-anchor": "middle", "font-family": MONO, "font-size": 8, "font-weight": 700, fill: "#2B2118" })
        ]);
      }
      return [card(1, "$9.35", -3), card(36, "$9.90", 3)];
    },
    "spice-rack": function () {
      function jar(x, colour) {
        return g(null, [rect(x, 6, 12, 18, { rx: 3, fill: colour }), rect(x - 1, 2, 14, 6, { rx: 2, fill: "#5B4636" }), rect(x + 2, 10, 4, 10, { rx: 2, fill: "#FFFFFF", opacity: 0.45 })]);
      }
      return [
        rect(0, 24, 54, 5, { rx: 2, fill: "#8C5A2E" }), rect(2, 29, 4, 3, { fill: "#6E4422" }), rect(48, 29, 4, 3, { fill: "#6E4422" }),
        // Mild, medium, hot (yellow, orange, red), left to right: the order shift 2.2 puts the levels in.
        jar(4, "#E7C547"), jar(21, "#F09A2B"), jar(38, "#D8442E")
      ];
    },
    "ticket-printer": function () {
      return [
        path("M8 2 Q20 -4 26 6 L24 30 H10 Z", { fill: "#FFFDF5", stroke: "#E2D6BF", "stroke-width": 1 }),
        path("M12 8 H22 M12 13 H21 M12 18 H19", { stroke: "#9A8A72", "stroke-width": 1.4 }),
        rect(0, 22, 32, 18, { rx: 4, fill: "#56606B" }),
        rect(4, 25, 24, 3, { rx: 1.5, fill: "#2E343B" }),
        circle(26, 35, 2.2, { fill: "#7CF29A" }),
        path("M10 40 H24 V52 l-2.4 3 -2.4 -3 -2.4 3 -2.4 -3 -2.4 3 -2.4 -3 Z", { fill: "#FFFDF5", stroke: "#E2D6BF", "stroke-width": 1 }),
        path("M13 45 H21", { stroke: "#9A8A72", "stroke-width": 1.2 })
      ];
    },
    "neon-sign": function (t) {
      var label = t.name.toUpperCase();
      var size = fitSize(label, 256, 30, 13);
      var attrs = { "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 600, "font-size": size.toFixed(1), "letter-spacing": 1.5, "data-max-width": 256 };
      if (textWidth(label, size) > 256) { attrs.textLength = 256; attrs.lengthAdjust = "spacingAndGlyphs"; }
      return [
        rect(40, 50, 8, 20, { fill: "#4A525C" }), rect(242, 50, 8, 20, { fill: "#4A525C" }),
        rect(0, 0, 290, 54, { rx: 12, fill: "#1E1B2E" }),
        rect(5, 5, 280, 44, { rx: 9, fill: "none", stroke: "#3FE0F0", "stroke-width": 2.5, class: "neon-tube", opacity: 0.9 }),
        text(145, 36, label, Object.assign({ fill: "none", stroke: "#FF4FA3", "stroke-width": 7, opacity: 0.45, class: "neon-glow" }, attrs)),
        text(145, 36, label, Object.assign({ fill: "#FFE3F1", stroke: "#FF4FA3", "stroke-width": 1.4, class: "neon-text" }, attrs))
      ];
    },
    "order-rail": function () {
      var out = [rect(0, 2, 218, 6, { rx: 3, fill: "#AEB8C2" }), rect(0, 7, 218, 2, { fill: "#7D8892" })];
      var tilts = [-4, 3, -2, 5, -3, 2];
      for (var i = 0; i < 6; i++) {
        var x = 10 + i * 35;
        out.push(g({ transform: "rotate(" + tilts[i] + " " + (x + 12) + " 6)" }, [
          rect(x, 5, 24, 32, { fill: "#E9D3A8", stroke: "#CDB07C", "stroke-width": 1 }),
          rect(x + 8, 2, 8, 6, { rx: 1.5, fill: "#5F6B76" }),
          path("M" + (x + 4) + " 15 H" + (x + 20) + " M" + (x + 4) + " 21 H" + (x + 17) + " M" + (x + 4) + " 27 H" + (x + 19), { stroke: "#8D7650", "stroke-width": 1.5 })
        ]));
      }
      return out;
    },
    "certificate": function () {
      return [
        rect(0, 0, 46, 34, { rx: 2, fill: "#C9A13B" }),
        rect(3, 3, 40, 28, { fill: "#FFFBEA" }),
        path("M9 10 H33 M9 15 H28 M9 20 H30", { stroke: "#B8A57A", "stroke-width": 1.6 }),
        circle(34, 23, 7, { fill: "#2F9A63" }),
        path("M30.5 23 l2.5 2.5 4.5 -5", { stroke: "#FFFFFF", "stroke-width": 2, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" })
      ];
    },
    "dashboard": function () {
      return [
        rect(29, 38, 8, 6, { fill: "#4A525C" }),
        rect(0, 0, 66, 40, { rx: 5, fill: "#2B3138" }),
        rect(4, 4, 58, 32, { rx: 3, fill: "#0F2238", class: "screen-glow" }),
        rect(10, 22, 7, 10, { fill: "#4FD1A5" }), rect(20, 16, 7, 16, { fill: "#4FD1A5" }), rect(30, 19, 7, 13, { fill: "#4FD1A5" }), rect(40, 10, 7, 22, { fill: "#F6C945" }),
        path("M9 14 L22 10 L33 12 L52 6", { stroke: "#FF8BD0", "stroke-width": 2, fill: "none", "stroke-linecap": "round" }),
        circle(55, 31, 2, { fill: "#7CF29A" })
      ];
    },
    "plan-clipboard": function () {
      var ticks = [];
      for (var i = 0; i < 5; i++) {
        var y = 26 + i * 8.5;
        ticks.push(path("M10 " + y + " l2.5 2.5 4 -5", { stroke: "#2F9A63", "stroke-width": 1.8, fill: "none", "stroke-linecap": "round" }));
        ticks.push(path("M20 " + (y - 0.5) + " H" + (36 + (i % 2) * 4), { stroke: "#8A97A3", "stroke-width": 1.6 }));
      }
      return [
        path("M24 -4 V4", { stroke: "#5B6470", "stroke-width": 2 }),
        rect(0, 4, 50, 66, { rx: 5, fill: "#B07A43" }),
        rect(5, 10, 40, 56, { rx: 2, fill: "#FFFDF6" }),
        rect(15, 2, 20, 10, { rx: 3, fill: "#C9D2DA", stroke: "#8E99A4", "stroke-width": 1.5 }),
        text(25, 22, "PLAN", { "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 600, "font-size": 8.5, fill: "#2B2118" })
      ].concat(ticks);
    },
    "ledger": function () {
      return [
        rect(0, 18, 58, 10, { rx: 2, fill: "#2E6B4F" }), rect(0, 18, 58, 3, { fill: "#F2E6C9" }),
        rect(4, 9, 50, 10, { rx: 2, fill: "#B23A2A" }), rect(4, 9, 50, 3, { fill: "#F2E6C9" }),
        rect(8, 0, 42, 10, { rx: 2, fill: "#27365A" }), rect(8, 0, 42, 3, { fill: "#F2E6C9" }),
        text(29, 9, "R", { "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 600, "font-size": 7, fill: "#F6D365" }),
        path("M44 10 V22 l2 -2 2 2 V10", { fill: "#F6C945" })
      ];
    },
    "stop-map": function () {
      var pins = [[18, 46], [34, 22], [56, 38], [72, 18], [86, 44]];
      var out = [
        rect(0, 0, 100, 66, { rx: 5, fill: "#7A5530" }),
        rect(4, 4, 92, 58, { rx: 3, fill: "#F4EBD3" }),
        path("M4 50 Q30 40 50 52 T96 46", { stroke: "#8FCBEA", "stroke-width": 6, fill: "none", opacity: 0.9 }),
        path("M20 4 V62 M4 28 H96 M64 4 V62", { stroke: "#E2D3AF", "stroke-width": 3 }),
        path("M18 46 L34 22 L56 38 L72 18 L86 44", { stroke: "#E0573F", "stroke-width": 2, fill: "none", "stroke-dasharray": "4 3" })
      ];
      pins.forEach(function (pt) {
        out.push(path("M" + pt[0] + " " + pt[1] + " c-5 -6 -5 -12 0 -12 c5 0 5 6 0 12 Z", { fill: "#D8442E", stroke: "#8A2716", "stroke-width": 1 }));
        out.push(circle(pt[0], pt[1] - 8, 1.8, { fill: "#FFFFFF" }));
      });
      return out;
    },
    "planner": function () {
      var out = [
        rect(0, 0, 66, 76, { rx: 5, fill: "#5F6B76" }),
        rect(4, 4, 58, 68, { rx: 3, fill: "#FFFFFF" }),
        text(33, 15, "PLANNER", { "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 600, "font-size": 7.5, fill: "#2B2118", "letter-spacing": 0.8 })
      ];
      var colours = ["#E0573F", "#F2B23B", "#55C7A3", "#4AA3DF"];
      for (var c = 0; c < 4; c++) {
        out.push(text(12 + c * 13.5, 26, "W" + (c + 1), { "text-anchor": "middle", "font-family": MONO, "font-size": 5.5, fill: "#5F6B76" }));
        for (var r = 0; r < 4; r++) {
          var on = (c * 3 + r * 5) % 4 !== 0;
          out.push(rect(7 + c * 13.5, 30 + r * 10, 10, 7, { rx: 1.5, fill: on ? colours[(c + r) % 4] : "#E8ECEF" }));
        }
      }
      return out;
    },
    "queue-timer": function () {
      return [
        rect(38, 70, 8, 144, { fill: "#8A949E" }),
        el("ellipse", { cx: 42, cy: 212, rx: 24, ry: 6, fill: "#5B6470" }),
        rect(0, 0, 84, 74, { rx: 8, fill: "#22262B" }),
        rect(5, 5, 74, 64, { rx: 5, fill: "#111417" }),
        text(42, 22, "MEDIAN", { "text-anchor": "middle", "font-family": MONO, "font-weight": 700, "font-size": 9, fill: "#FF9F43", "letter-spacing": 1 }),
        text(42, 40, "ORDER", { "text-anchor": "middle", "font-family": MONO, "font-weight": 700, "font-size": 9, fill: "#FF9F43", "letter-spacing": 1 }),
        text(42, 61, "$11.80", { "text-anchor": "middle", "font-family": MONO, "font-weight": 700, "font-size": 15, fill: "#FFD34D", class: "led" })
      ];
    },
    "combo-sign": function () {
      var pts = [];
      var n = 14;
      for (var i = 0; i < n * 2; i++) {
        var a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
        var r = i % 2 ? 33 : 44;
        pts.push((44 + Math.cos(a) * r).toFixed(1) + "," + (44 + Math.sin(a) * r).toFixed(1));
      }
      return [
        el("polygon", { points: pts.join(" "), fill: "#FFD23F", stroke: "#E0573F", "stroke-width": 3, "stroke-linejoin": "round" }),
        circle(44, 44, 27, { fill: "#FFE680", opacity: 0.8 }),
        text(44, 42, "COMBO", { "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 700, "font-size": 13, fill: "#B3261E" }),
        text(44, 57, "DEAL!", { "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 700, "font-size": 13, fill: "#B3261E" })
      ];
    },
    "side-chart": function (t, p) {
      var ink = p.id === "cream" || p.id === "mustard" || p.id === "mint" || p.id === "avocado" || p.id === "gold" ? p.dark : "#FFF3D6";
      var bars = [16, 30, 22, 36];
      var out = [path("M6 2 V38 H108", { stroke: ink, "stroke-width": 3, fill: "none", "stroke-linecap": "round" })];
      bars.forEach(function (bh, i) {
        out.push(rect(16 + i * 23, 38 - bh, 16, bh, { rx: 2, fill: ink, opacity: i === 3 ? 1 : 0.75 }));
      });
      return out;
    },
    "trophy": function () {
      return [
        el("ellipse", { cx: 28, cy: 30, rx: 30, ry: 30, fill: "#FFE58A", opacity: 0.35, class: "trophy-glow" }),
        path("M10 8 Q-2 8 2 20 Q6 30 16 30 M46 8 Q58 8 54 20 Q50 30 40 30", { stroke: "#D4A017", "stroke-width": 4, fill: "none" }),
        path("M10 2 H46 V18 Q46 40 28 42 Q10 40 10 18 Z", { fill: "#F4C430" }),
        path("M15 6 H22 V20 Q22 32 17 34 Q15 28 15 20 Z", { fill: "#FFF0B0", opacity: 0.7 }),
        rect(24, 42, 8, 12, { fill: "#D4A017" }),
        rect(14, 54, 28, 8, { rx: 2, fill: "#8C5A2E" }),
        rect(10, 62, 36, 10, { rx: 2, fill: "#6E4422" }),
        path("M28 12 l2.6 5.4 6 0.8 -4.3 4.1 1 5.9 -5.3 -2.8 -5.3 2.8 1 -5.9 -4.3 -4.1 6 -0.8 Z", { fill: "#FFFFFF", opacity: 0.85 })
      ];
    }
  };

  /** Tooltips for parts that aren't the feature itself. */
  var PART_TITLES = { "spice-rack": "Spice rack: mild, medium, hot" };

  /** Each feature's parts: [{ slot, draw }]. Slots come from the body (or the shared table). */
  var PARTS = {
    "till": ["till"], "menu-board": ["menu-board"], "best-seller": ["best-seller"], "price-gun": ["price-gun"],
    "ticket-printer": ["ticket-printer"], "neon-sign": ["neon-sign", "spice-rack"], "order-rail": ["order-rail"],
    "plan-clipboard": ["plan-clipboard"], "ledger": ["ledger"], "stop-map": ["stop-map"], "dashboard": ["dashboard"],
    "planner": ["planner"], "queue-timer": ["queue-timer"], "combo-sign": ["combo-sign"], "side-chart": ["side-chart"],
    "certificate": ["certificate"], "trophy": ["trophy"]
  };

  function slotFor(body, part) {
    return body.slots[part] || COMMON_SLOTS[part] || null;
  }

  // ------------------------------------------------------------------------------------
  // Mascots (garage)
  // ------------------------------------------------------------------------------------

  var MASCOT_DRAW = {
    taco: function () {
      return [
        path("M6 70 Q8 10 48 8 Q88 10 90 70 Z", { fill: "#F4C24D", stroke: "#C9902A", "stroke-width": 3 }),
        path("M12 66 Q14 22 48 18 Q82 22 84 66", { fill: "none", stroke: "#E9A93A", "stroke-width": 3 }),
        path("M14 40 q6 -10 12 -2 q6 -12 12 -2 q6 -12 12 -2 q6 -12 12 -2 q6 -10 12 2", { fill: "none", stroke: "#5DBB46", "stroke-width": 7, "stroke-linecap": "round" }),
        circle(30, 36, 5, { fill: "#E0473A" }), circle(52, 30, 5, { fill: "#E0473A" }), circle(70, 38, 5, { fill: "#E0473A" }),
        circle(36, 52, 3.5, { fill: "#2B2118" }), circle(60, 52, 3.5, { fill: "#2B2118" }),
        path("M40 60 Q48 66 56 60", { fill: "none", stroke: "#2B2118", "stroke-width": 2.5, "stroke-linecap": "round" }),
        rect(40, 70, 16, 8, { fill: "#6A737D" })
      ];
    }
  };

  // ------------------------------------------------------------------------------------
  // The scene
  // ------------------------------------------------------------------------------------

  function scene(defs) {
    var sky = nextId("sky");
    defs.appendChild(el("linearGradient", { id: sky, x1: 0, y1: 0, x2: 0, y2: 1 }, [
      el("stop", { offset: "0", "stop-color": "#8FD3F4" }),
      el("stop", { offset: "0.72", "stop-color": "#FFE7BE" }),
      el("stop", { offset: "1", "stop-color": "#FFD9A0" })
    ]));
    var rays = [];
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2;
      rays.push(path("M" + (880 + Math.cos(a) * 56) + " " + (76 + Math.sin(a) * 56) + " L" + (880 + Math.cos(a) * 76) + " " + (76 + Math.sin(a) * 76), { stroke: "#FFD34D", "stroke-width": 6, "stroke-linecap": "round", opacity: 0.8 }));
    }
    var buildings = [
      [0, 250, 90, 175, "#F3C9A0"], [86, 210, 70, 215, "#E8B48A"], [150, 262, 110, 163, "#F6D7B0"],
      [256, 196, 76, 229, "#EDBE95"], [328, 238, 96, 187, "#F3C9A0"], [420, 220, 84, 205, "#E9B990"],
      [500, 256, 120, 169, "#F6D7B0"], [616, 204, 80, 221, "#EDBE95"], [692, 240, 104, 185, "#F3C9A0"],
      [792, 214, 86, 211, "#E8B48A"], [874, 248, 126, 177, "#F6D7B0"]
    ];
    var bld = buildings.map(function (b) {
      var wins = [];
      for (var wy = b[1] + 18; wy < 400; wy += 34) {
        for (var wx = b[0] + 14; wx < b[0] + b[2] - 18; wx += 26) wins.push(rect(wx, wy, 12, 16, { rx: 2, fill: "#FFFFFF", opacity: 0.45 }));
      }
      return g(null, [rect(b[0], b[1], b[2], b[3], { fill: b[4] }), rect(b[0], b[1], b[2], 6, { fill: "#000000", opacity: 0.05 })].concat(wins));
    });
    var tiles = [];
    for (var tx = -20; tx < W; tx += 56) tiles.push(path("M" + tx + " 446 L" + (tx - 30) + " 520", { stroke: "#D9C4A1", "stroke-width": 2 }));
    return g({ class: "truck-scene", "aria-hidden": "true" }, [
      rect(0, 0, W, H, { fill: "url(#" + sky + ")" }),
      g({ class: "scene-sun" }, rays.concat([circle(880, 76, 44, { fill: "#FFD34D" }), circle(880, 76, 34, { fill: "#FFE57F" })])),
      el("ellipse", { cx: 160, cy: 88, rx: 56, ry: 16, fill: "#FFFFFF", opacity: 0.75 }),
      el("ellipse", { cx: 196, cy: 78, rx: 36, ry: 14, fill: "#FFFFFF", opacity: 0.75 }),
      el("ellipse", { cx: 560, cy: 60, rx: 46, ry: 12, fill: "#FFFFFF", opacity: 0.6 }),
      g({ opacity: 0.55 }, bld),
      rect(0, 420, W, 26, { fill: "#C8B08A" }),
      rect(0, 420, W, 5, { fill: "#B39A72" }),
      rect(0, 446, W, 74, { fill: "#EBDDC2" }),
      g(null, tiles),
      rect(0, 444, W, 4, { fill: "#D6C29E" })
    ]);
  }

  // ------------------------------------------------------------------------------------
  // Locked outlines
  // ------------------------------------------------------------------------------------

  function lockedOutline(box, label, withLabel) {
    var out = [rect(box.x, box.y, box.w, box.h, { rx: 8, fill: "#FFFFFF", "fill-opacity": 0.14, stroke: "#3B2F2F", "stroke-opacity": 0.4, "stroke-width": 2, "stroke-dasharray": "6 5" })];
    if (withLabel && label) {
      var pw = Math.max(30, String(label).length * 7.4 + 14);
      var px = box.x + box.w / 2 - pw / 2, py = box.y + box.h / 2 - 11;
      out.push(g({ class: "lock-tag" }, [
        rect(px, py, pw, 22, { rx: 11, fill: "#FFFDF7", stroke: "#3B2F2F", "stroke-opacity": 0.35, "stroke-width": 1.5, opacity: 0.92 }),
        text(px + pw / 2, py + 15.5, label, { "text-anchor": "middle", "font-family": DISPLAY, "font-weight": 600, "font-size": 13, fill: "#4A3B32" })
      ]));
    }
    return out;
  }

  // ------------------------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------------------------

  function featureList() {
    return (FTT.content && FTT.content.FEATURES) || [];
  }

  function featureLabel(f) {
    if (!f) return "";
    return f.shift ? f.shift : f.round === "inspection" ? "Inspection" : f.round === "festival" ? "Festival" : "";
  }

  function drawBody(defs, t, p, body, opts) {
    var fill = paintFill(defs, p);
    var clip = nextId("shell");
    defs.appendChild(el("clipPath", { id: clip }, [path(body.shell)]));
    var shade = nextId("shade");
    defs.appendChild(el("linearGradient", { id: shade, x1: 0, y1: 0, x2: 0, y2: 1 }, [
      el("stop", { offset: "0", "stop-color": "#000000", "stop-opacity": 0 }),
      el("stop", { offset: "1", "stop-color": "#000000", "stop-opacity": 0.12 })
    ]));
    var parts = [
      path(body.shell, { fill: fill }),
      g({ "clip-path": "url(#" + clip + ")" }, [
        // the skirt and a chrome trim line
        rect(0, body.skirtTop, W, 40, { fill: p.dark }),
        rect(0, body.skirtTop - 5, W, 5, { fill: "#E6ECF1", opacity: 0.85 }),
        // a soft top highlight and a shade towards the bottom
        rect(0, body.roofY, W, 10, { fill: "#FFFFFF", opacity: 0.18 }),
        rect(0, 300, W, body.skirtTop - 305, { fill: "url(#" + shade + ")" })
      ]),
      path(body.shell, { fill: "none", stroke: p.dark, "stroke-width": 3, "stroke-linejoin": "round", opacity: 0.7 })
    ];
    if (p.specks) parts.splice(2, 0, g({ "clip-path": "url(#" + clip + ")", class: "paint-specks" }, specks()));
    parts = parts.concat(body.details(p));
    if (opts.simple) return g({ class: "truck-body" }, parts);
    return g({ class: "truck-body" }, parts);
  }

  /** Tiny stars for the galaxy paint (a fixed pattern, so every render matches). */
  function specks() {
    var out = [];
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var i = 0; i < 70; i++) {
      var x = 20 + rnd() * 940, y = 70 + rnd() * 330, r = 0.8 + rnd() * 1.8;
      out.push(circle(x.toFixed(1), y.toFixed(1), r.toFixed(2), { fill: i % 7 === 0 ? "#FFE27A" : "#FFFFFF", opacity: (0.45 + rnd() * 0.5).toFixed(2) }));
    }
    return out;
  }

  function drawWheels(body) {
    var out = [];
    body.wheels.forEach(function (w) {
      if (body.fender) {
        var fr = w.r + 10;
        out.push(path("M" + (w.x - fr) + " 421 A" + fr + " " + fr + " 0 0 1 " + (w.x + fr) + " 421 Z", { fill: "#2A2421" }));
        out.push(wheel(w));
        out.push(path("M" + (w.x - fr - 4) + " 421 A" + (fr + 4) + " " + (fr + 4) + " 0 0 1 " + (w.x + fr + 4) + " 421", { fill: "none", stroke: "#DCE3E9", "stroke-width": 6, "stroke-linecap": "round" }));
      } else {
        out.push(arch(w));
        out.push(wheel(w));
      }
    });
    return g({ class: "truck-wheels" }, out);
  }

  /** A smaller, simpler truck (the second truck, parked behind): body, awning, wheels, name. */
  function secondTruck(defs, t, opts) {
    var paints = PAINTS.filter(function (p) { return !p.garage; });
    var idx = Math.max(0, paints.map(function (p) { return p.id; }).indexOf(t.paint));
    var p = paints[(idx + 2) % paints.length];
    var body = BODIES[t.body] || BODIES.classic;
    var inner = g({ class: "second-truck-art" }, [
      drawBody(defs, t, p, body, { simple: true }),
      awning(defs, t.awning === "plain" ? "stripes" : t.awning, p, WINDOW.x - 14, WINDOW.y - 40, WINDOW.w + 28, 40),
      servingWindow(defs, p),
      counter(p),
      nameText({ name: t.name + " 2" }, p, WINDOW.x + WINDOW.w / 2, body.nameY, 300),
      drawWheels(body)
    ]);
    var haze = nextId("haze");
    defs.appendChild(el("filter", { id: haze, "color-interpolation-filters": "sRGB" }, [
      el("feColorMatrix", { type: "matrix", values: "0.72 0 0 0 0.27  0 0.72 0 0 0.25  0 0 0.72 0 0.21  0 0 0 1 0" })
    ]));
    inner.setAttribute("filter", "url(#" + haze + ")");
    return inner;
  }

  /**
   * The truck as an <svg>. opts: { features: [ids], locked: bool | [ids] (outlines for locked
   * features: all of them, or only these),
   * labels: bool (session tags on outlines), scene: bool, highlight: id, title, className }.
   */
  function render(truckIn, opts) {
    opts = opts || {};
    var t = normalize(truckIn);
    var p = byId(PAINTS, t.paint) || PAINTS[0];
    var body = BODIES[t.body] || BODIES.classic;
    var have = {};
    (opts.features || []).forEach(function (id) { have[id] = true; });
    var titleId = nextId("title");
    var descId = nextId("desc");
    var root = el("svg", {
      viewBox: "0 0 " + W + " " + H, class: "truck-svg" + (opts.className ? " " + opts.className : ""),
      role: "img", "aria-labelledby": titleId + " " + descId, focusable: "false",
      "data-body": t.body, "data-paint": t.paint
    });
    var defs = el("defs");
    root.appendChild(defs);
    root.appendChild(el("title", { id: titleId }, [opts.title || t.name]));
    root.appendChild(el("desc", { id: descId }, [describe(t, opts.features || [])]));
    var glow = nextId("glow");
    defs.appendChild(el("filter", { id: glow, x: "-30%", y: "-60%", width: "160%", height: "220%" }, [
      el("feGaussianBlur", { stdDeviation: 3.2, result: "b" }),
      el("feMerge", null, [el("feMergeNode", { in: "b" }), el("feMergeNode", { in: "SourceGraphic" })])
    ]));

    if (opts.scene) root.appendChild(scene(defs));

    var world = g({ class: "truck-world", transform: opts.scene ? null : null });
    root.appendChild(world);

    // shadow
    world.appendChild(el("ellipse", { cx: 470, cy: 452, rx: 400, ry: 13, fill: "#3B2A1A", opacity: 0.18 }));

    var features = featureList();
    var lockedIds = Array.isArray(opts.locked) ? opts.locked : null;
    function showLocked(id) { return lockedIds ? lockedIds.indexOf(id) >= 0 : !!opts.locked; }
    var withLabels = opts.labels !== false;

    // 1) the second truck, behind everything
    if (have["second-truck"]) {
      var st = g({ class: "feat feat-second-truck" + (opts.highlight === "second-truck" ? " feat-new" : ""), "data-feature": "second-truck", transform: "translate(318 -34) scale(0.72)" },
        [el("title", null, ["A second truck parked behind"]), secondTruck(defs, t, opts)]);
      world.appendChild(st);
    } else if (showLocked("second-truck") && features.some(function (f) { return f.id === "second-truck"; })) {
      var f2 = features.filter(function (f) { return f.id === "second-truck"; })[0];
      world.appendChild(g({ class: "feat-locked", "data-feature": "second-truck" }, [el("title", null, [f2.name + " — unlocks in shift " + f2.shift])].concat(
        lockedOutline({ x: 640, y: 40, w: 300, h: 150 }, featureLabel(f2), withLabels))));
    }

    // 2) ground items behind the body? (none) — body
    world.appendChild(drawBody(defs, t, p, body, {}));
    world.appendChild(servingWindow(defs, p));

    // 3) window and counter features (drawn before the counter so the shelf sits in front)
    var windowParts = { "order-rail": 1, "certificate": 1, "dashboard": 1, "till": 1, "price-gun": 1, "spice-rack": 1 };
    var layers = { window: g({ class: "truck-layer-window" }), side: g({ class: "truck-layer-side" }), front: g({ class: "truck-layer-front" }) };
    world.appendChild(layers.window);
    world.appendChild(counter(p));
    world.appendChild(awning(defs, t.awning, p, WINDOW.x - 14, WINDOW.y - 40, WINDOW.w + 28, 40));
    world.appendChild(nameText(t, p, WINDOW.x + WINDOW.w / 2, body.nameY, 296));
    world.appendChild(sticker(t, p, body.sticker));
    world.appendChild(layers.side);
    world.appendChild(drawWheels(body));
    if (t.lights) world.appendChild(stringLights(body, t.body));
    if (t.mascot && MASCOT_DRAW[t.mascot]) {
      var ms = body.slots.mascot;
      world.appendChild(g({ class: "truck-mascot", transform: "translate(" + ms.x + " " + ms.y + ")" }, MASCOT_DRAW[t.mascot]()));
    }
    world.appendChild(layers.front);

    features.forEach(function (f) {
      if (f.id === "second-truck") return;
      var parts = PARTS[f.id];
      if (!parts) return;
      var unlocked = !!have[f.id];
      if (!unlocked && !showLocked(f.id)) return;
      parts.forEach(function (part, i) {
        var box = slotFor(body, part);
        if (!box || !DRAW[part]) return;
        var layer = windowParts[part] ? layers.window : (part === "best-seller" || part === "queue-timer" || part === "ticket-printer") ? layers.front : layers.side;
        var titleText = (unlocked && PART_TITLES[part]) || f.name + (unlocked ? "" : f.shift ? " — unlocks in shift " + f.shift : " — unlocks with 80% in the " + (f.round === "inspection" ? "health inspection" : "food truck festival"));
        if (unlocked) {
          var art = g({ transform: "translate(" + box.x + " " + box.y + ")" }, DRAW[part](t, p));
          var cls = "feat feat-" + f.id + (opts.highlight === f.id ? " feat-new" : "");
          if (part === "neon-sign" || part === "till" || part === "dashboard" || part === "queue-timer") art.setAttribute("filter", "url(#" + glow + ")");
          layer.appendChild(g({ class: cls, "data-feature": f.id, "data-part": part }, [el("title", null, [titleText]), art]));
        } else {
          layer.appendChild(g({ class: "feat-locked", "data-feature": f.id, "data-part": part },
            [el("title", null, [titleText])].concat(lockedOutline(box, lockedIds && lockedIds.length === 1 ? "Next: " + f.name : featureLabel(f), withLabels && i === 0))));
        }
      });
    });

    if (opts.highlight && have[opts.highlight]) {
      // sparkles around the new feature
      var target = opts.highlight === "second-truck" ? { x: 700, y: 60, w: 200, h: 120 } : slotFor(body, (PARTS[opts.highlight] || [])[0]);
      if (target) {
        var sp = [];
        [[-14, -10], [target.w + 10, -6], [-10, target.h + 8], [target.w + 14, target.h + 2], [target.w / 2, -18]].forEach(function (o, i) {
          var cx = target.x + o[0], cy = target.y + o[1];
          sp.push(path("M" + cx + " " + (cy - 10) + " Q" + cx + " " + cy + " " + (cx + 10) + " " + cy + " Q" + cx + " " + cy + " " + cx + " " + (cy + 10) + " Q" + cx + " " + cy + " " + (cx - 10) + " " + cy + " Q" + cx + " " + cy + " " + cx + " " + (cy - 10) + " Z",
            { fill: i % 2 ? "#FFD34D" : "#FFFFFF", stroke: "#E0A400", "stroke-width": 1, class: "sparkle", style: "animation-delay:" + (0.35 + i * 0.12) + "s" }));
        });
        world.appendChild(g({ class: "truck-sparkles", "aria-hidden": "true" }, sp));
      }
    }
    scheduleFit(root);
    return root;
  }

  /** "The Rolling R: a tomato red classic truck with a striped awning and a star sticker; 3 of 18 features." */
  function describe(truckIn, featureIds) {
    var t = normalize(truckIn);
    var p = byId(PAINTS, t.paint);
    var b = byId(BODY_LIST, t.body);
    var a = byId(AWNINGS, t.awning);
    var s = byId(STICKERS, t.sticker);
    var list = featureList();
    var names = list.filter(function (f) { return (featureIds || []).indexOf(f.id) >= 0; }).map(function (f) { return f.name.toLowerCase(); });
    var text = t.name + ": a " + (p ? p.name.toLowerCase() : "") + " " + (b ? b.name.toLowerCase() : "truck") +
      " with a " + (a ? a.name.toLowerCase() : "") + " awning and a " + (s ? s.name.toLowerCase() : "") + " sticker";
    if (t.lights) text += ", string lights";
    var m = byId(MASCOTS, t.mascot);
    if (t.mascot && m) text += ", and a " + m.name.toLowerCase() + " on the roof";
    text += ".";
    if (list.length) text += " " + names.length + " of " + list.length + " features" + (names.length ? ": " + names.join(", ") : "") + ".";
    return text;
  }

  /**
   * What the player may choose: { paint: {id: true}, awning, sticker, mascot, lights: bool,
   * items: [garage ids owned] }. ownedIds (FTT.Progress.garage(profile).owned) wins when given;
   * otherwise every garage item at or below `stars` counts as owned.
   */
  function ownedAt(stars, ownedIds) {
    var out = { paint: {}, awning: {}, sticker: {}, mascot: { "": true }, lights: false, items: [] };
    PAINTS.forEach(function (x) { if (!x.garage) out.paint[x.id] = true; });
    AWNINGS.forEach(function (x) { if (!x.garage) out.awning[x.id] = true; });
    STICKERS.forEach(function (x) { if (!x.garage) out.sticker[x.id] = true; });
    garageList().forEach(function (item) {
      var owned = Array.isArray(ownedIds) ? ownedIds.indexOf(item.id) >= 0 : (Number(stars) || 0) >= item.stars;
      if (!owned) return;
      out.items.push(item.id);
      if (item.kind === "lights") out.lights = true;
      else if (out[item.kind]) out[item.kind][item.value] = true;
    });
    return out;
  }

  /** The garage item that unlocks a cosmetic (kind "paint", id "gold"), or null if it's standard. */
  function unlockFor(kind, id) {
    var list = garageList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].kind === kind && (kind === "lights" || list[i].value === id)) return list[i];
    }
    return null;
  }

  /** A short name for a garage item's cosmetic ("Gold leaf paint"). */
  function cosmeticName(item) {
    if (!item) return "";
    var list = item.kind === "paint" ? PAINTS : item.kind === "awning" ? AWNINGS : item.kind === "sticker" ? STICKERS : item.kind === "mascot" ? MASCOTS : null;
    var found = list ? byId(list, item.value) : null;
    return item.label || (found ? found.name : item.id);
  }

  UI.truck = {
    render: render,
    describe: describe,
    normalize: normalize,
    cleanName: cleanTruckName,
    fitTexts: fitTexts,
    ownedAt: ownedAt,
    unlockFor: unlockFor,
    PAINTS: PAINTS,
    BODIES: BODY_LIST,
    AWNINGS: AWNINGS,
    STICKERS: STICKERS,
    MASCOTS: MASCOTS,
    garage: garageList,
    cosmeticName: cosmeticName,
    DEFAULT: DEFAULT,
    paint: function (id) { return byId(PAINTS, id); }
  };
})(typeof window !== "undefined" ? window : globalThis);
