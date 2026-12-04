/*
 * Food Truck Tycoon — UI utilities (FTT.UI.util).
 *
 * Builds DOM without innerHTML (every string becomes a text node), plus small helpers the
 * screens share: formatting (money, stars), screen-reader announcements, clipboard and
 * downloads (wrapped in try/catch: sandboxed LMS frames throw), a seeded shuffle, and safe
 * accessors for the engine (FTT.Save, FTT.Progress, FTT.config, FTT.R) and the content.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var UI = (FTT.UI = FTT.UI || {});

  var GAME_NAME = "Food Truck Tycoon";
  var SVG_NS = "http://www.w3.org/2000/svg";

  // Properties that must be set as DOM properties rather than attributes.
  var PROPS = { value: 1, checked: 1, disabled: 1, hidden: 1, selected: 1, readOnly: 1, open: 1, indeterminate: 1 };

  function append(parent, child) {
    if (child === null || child === undefined || child === false || child === true) return;
    if (Array.isArray(child)) {
      for (var i = 0; i < child.length; i++) append(parent, child[i]);
      return;
    }
    if (typeof child === "object" && typeof child.nodeType === "number") {
      parent.appendChild(child);
      return;
    }
    parent.appendChild(document.createTextNode(String(child)));
  }

  function setProps(el, props) {
    Object.keys(props).forEach(function (key) {
      var value = props[key];
      if (value === undefined || value === null || value === false) return;
      if (key === "class") {
        el.setAttribute("class", Array.isArray(value) ? value.filter(Boolean).join(" ") : String(value));
      } else if (key === "text") {
        el.textContent = String(value);
      } else if (key === "style") {
        if (typeof value === "string") {
          el.style.cssText = value;
        } else {
          Object.keys(value).forEach(function (name) {
            if (value[name] === null || value[name] === undefined) return;
            if (name.indexOf("-") >= 0) el.style.setProperty(name, String(value[name]));
            else el.style[name] = value[name];
          });
        }
      } else if (key === "on") {
        Object.keys(value).forEach(function (type) { el.addEventListener(type, value[type]); });
      } else if (key === "dataset") {
        Object.keys(value).forEach(function (k) { if (value[k] !== null && value[k] !== undefined) el.dataset[k] = String(value[k]); });
      } else if (PROPS[key]) {
        el[key] = value;
      } else {
        el.setAttribute(key, value === true ? "" : String(value));
      }
    });
  }

  /** h("div", { class: "x", on: { click: fn } }, "text", child, [more]) — never parses HTML. */
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) setProps(el, props);
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  /** Same as h() for SVG elements (attributes only; "class" works as usual). */
  function svg(tag, props) {
    var el = document.createElementNS(SVG_NS, tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        var value = props[key];
        if (value === undefined || value === null || value === false) return;
        if (key === "on") Object.keys(value).forEach(function (type) { el.addEventListener(type, value[type]); });
        else if (key === "text") el.textContent = String(value);
        else if (key === "style" && typeof value === "object") Object.keys(value).forEach(function (n) { el.style.setProperty(n, String(value[n])); });
        else el.setAttribute(key, value === true ? "" : String(value));
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  function clear(el) {
    if (!el) return el;
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  }

  function remove(el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  /** Run fn, returning fallback (and logging a warning) if it throws. */
  function safe(fn, fallback) {
    try {
      return fn();
    } catch (err) {
      if (global.console && console.warn) console.warn("[Food Truck Tycoon UI]", err);
      return fallback;
    }
  }

  /**
   * An icon (inline game-icons.net <svg>, see js/ui/icons.js): a UI key ("hint") or an icon
   * name ("food-truck"). Decorative (aria-hidden) unless opts.label is given. Null if unknown.
   */
  function icon(value, opts) {
    if (value === null || value === undefined || value === "") return null;
    opts = typeof opts === "string" ? { label: opts } : (opts || {});
    var I = FTT.Icons;
    if (!I || !I.svg) return null;
    var name = I.nameFor(value);
    return name ? I.svg(name, { label: opts.label, className: "icon" + (opts.className ? " " + opts.className : "") }) : null;
  }

  /** A <button type="button">. opts: { kind, icon, size, title, onClick, class, ariaLabel, id, dataset, disabled, after } */
  function button(label, opts) {
    opts = opts || {};
    var classes = ["btn"];
    if (opts.kind) classes.push("btn-" + opts.kind);
    if (opts.size) classes.push("btn-" + opts.size);
    if (opts.class) classes.push(opts.class);
    var props = {
      type: opts.type || "button",
      class: classes.join(" "),
      title: opts.title,
      "aria-label": opts.ariaLabel,
      "aria-describedby": opts.describedBy,
      disabled: opts.disabled,
      id: opts.id
    };
    if (opts.onClick) props.on = { click: opts.onClick };
    if (opts.dataset) props.dataset = opts.dataset;
    return h("button", props,
      opts.icon ? icon(opts.icon, { className: "btn-icon" }) : null,
      label ? h("span", { class: "btn-label" }, label) : null,
      opts.after ? icon(opts.after, { className: "btn-icon btn-icon-after" }) : null);
  }

  /** Change a button's visible label (keeps its icon). */
  function setLabel(btn, text) {
    if (!btn) return;
    var label = btn.querySelector(".btn-label");
    if (label) label.textContent = text;
    else btn.appendChild(h("span", { class: "btn-label" }, text));
  }

  var uidCounter = 0;
  function uid(prefix) {
    uidCounter += 1;
    return (prefix || "ftt") + "-" + uidCounter;
  }

  function plural(count, word, many) {
    return count + " " + (count === 1 ? word : (many || word + "s"));
  }

  /** Takings: "$1,250". */
  function money(value) {
    var n = Math.round(Number(value) || 0);
    var sign = n < 0 ? "-" : "";
    var digits = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return sign + "$" + digits;
  }

  function toTime(value) {
    if (typeof value === "number") return value;
    var t = Date.parse(value);
    return isFinite(t) ? t : null;
  }

  /** "just now", "5 minutes ago" … (relative only: the game shows no calendar dates). */
  function relativeTime(value) {
    var t = toTime(value);
    if (t === null) return "";
    var diff = Date.now() - t;
    var minute = 60000, hour = 60 * minute, day = 24 * hour;
    if (diff < minute) return "just now";
    if (diff < hour) return plural(Math.round(diff / minute), "minute") + " ago";
    if (diff < day) return plural(Math.round(diff / hour), "hour") + " ago";
    if (diff < 30 * day) return plural(Math.round(diff / day), "day") + " ago";
    return "a while ago";
  }

  /** ★★☆ with an accessible label. */
  function stars(count, max, size) {
    max = max || 3;
    count = Math.max(0, Math.min(max, Math.round(count || 0)));
    var el = h("span", {
      class: "stars" + (size ? " stars-" + size : ""),
      role: "img",
      "aria-label": count + " of " + max + " stars"
    });
    for (var i = 0; i < max; i++) {
      el.appendChild(h("span", { class: "star " + (i < count ? "on" : "off"), "aria-hidden": "true" }, "★"));
    }
    return el;
  }

  /** A progress bar. fraction 0..1 */
  function progressBar(fraction, label, extraClass) {
    var pct = Math.max(0, Math.min(100, Math.round((fraction || 0) * 100)));
    return h("div", {
      class: "bar" + (extraClass ? " " + extraClass : ""),
      role: "progressbar",
      "aria-valuemin": "0",
      "aria-valuemax": "100",
      "aria-valuenow": String(pct),
      "aria-label": label || "Progress"
    }, h("span", { class: "bar-fill", style: { width: pct + "%" } }));
  }

  var liveTimers = {};
  /** Speak a message to screen-reader users through the page's aria-live regions. */
  function announce(message, assertive) {
    var id = assertive ? "sr-alert" : "sr-live";
    var region = document.getElementById(id);
    if (!region) return;
    region.textContent = "";
    clearTimeout(liveTimers[id]);
    liveTimers[id] = setTimeout(function () { region.textContent = String(message || ""); }, 80);
  }

  var FOCUSABLE = 'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
    'select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

  function focusables(root) {
    if (!root) return [];
    return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (el) {
      if (el.closest("[inert]")) return false;
      if (el.getAttribute("tabindex") === "-1") return false;
      var style = global.getComputedStyle ? getComputedStyle(el) : null;
      if (style && (style.visibility === "hidden" || style.display === "none")) return false;
      return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
    });
  }

  function focusEl(el, opts) {
    if (!el) return;
    if (!el.hasAttribute("tabindex") && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT|SUMMARY)$/.test(el.tagName)) el.setAttribute("tabindex", "-1");
    try { el.focus({ preventScroll: !!(opts && opts.preventScroll) }); } catch (err) { try { el.focus(); } catch (e) { /* ignore */ } }
  }

  function reducedMotion() {
    try {
      if (document.documentElement.classList.contains("reduce-motion")) return true;
      return !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (err) {
      return false;
    }
  }

  /** Scroll an element into view (smoothly unless motion is reduced). */
  /** True on a touch-first device (no hover, coarse pointer): focusing a text field there
   *  would pop up the on-screen keyboard. */
  function touchFirst() {
    try { return !!(global.matchMedia && global.matchMedia("(hover: none) and (pointer: coarse)").matches); } catch (e) { return false; }
  }

  function scrollIntoView(el, block) {
    if (!el || !el.scrollIntoView) return;
    try { el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: block || "start" }); } catch (err) { el.scrollIntoView(); }
  }

  /**
   * Scroll the window just enough to bring `el` into view, without pushing `keep` (default:
   * `el`) up under the sticky shift bar: new feedback, a hint, Next or a chart below the fold,
   * while the button that was pressed stays on screen. Smooth unless motion is reduced.
   * Returns true when `el` and `keep` both fit on screen together.
   */
  function reveal(el, keep) {
    if (!el || !el.getBoundingClientRect || el.isConnected === false) return true;
    keep = keep && keep.isConnected !== false ? keep : el;
    var vh = global.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 0;
    if (!vh) return true;
    var bar = document.querySelector(".shift-bar");
    var top = (bar ? bar.offsetHeight : 0) + 8;
    var bottom = vh - 12;
    var r = el.getBoundingClientRect();
    var k = keep.getBoundingClientRect();
    if (!r.height && !r.width) return true;   // not displayed
    var first = Math.min(r.top, k.top);
    var fits = Math.max(r.bottom, k.bottom) - first <= bottom - top;
    var delta = 0;
    if (first < top) delta = first - top;
    else if (r.bottom > bottom) delta = Math.min(r.bottom - bottom, first - top);
    if (Math.abs(delta) >= 2) {
      try { global.scrollBy({ top: delta, behavior: reducedMotion() ? "auto" : "smooth" }); } catch (err) { try { global.scrollBy(0, delta); } catch (e) { /* ignore */ } }
    }
    return fits;
  }

  /** Copy text to the clipboard. Resolves true on success (never rejects). */
  function copyText(text) {
    return new Promise(function (resolve) {
      var active = document.activeElement;
      function fallback() {
        try {
          var ta = h("textarea", { class: "sr-only", readonly: true, "aria-hidden": "true" });
          ta.value = String(text);
          document.body.appendChild(ta);
          ta.select();
          var ok = document.execCommand("copy");
          remove(ta);
          if (active && active.focus) focusEl(active);
          resolve(!!ok);
        } catch (err) {
          resolve(false);
        }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText && global.isSecureContext !== false) {
          navigator.clipboard.writeText(String(text)).then(function () { resolve(true); }, fallback);
        } else {
          fallback();
        }
      } catch (err) {
        fallback();
      }
    });
  }

  /** Offer text as a downloaded file. Returns false if the browser blocks it. */
  function downloadText(filename, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = h("a", { href: url, download: filename, class: "sr-only", tabindex: "-1" });
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } remove(a); }, 1500);
      return true;
    } catch (err) {
      return false;
    }
  }

  /** True when the game runs inside a frame (an LMS page, a course site…). */
  function isFramed() {
    try { return global.self !== global.top; } catch (err) { return true; }
  }

  /** "Last, First" or "First Last" → "First". */
  function firstName(name) {
    if (!name) return "";
    var text = String(name).trim();
    if (text.indexOf(",") >= 0) text = text.split(",").slice(1).join(",").trim() || text.split(",")[0].trim();
    return text.split(/\s+/)[0] || "";
  }

  /** Tidy a name typed by the player: no control characters, single spaces, at most `max` characters. */
  function cleanName(name, max) {
    var text = String(name || "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
    return Array.from(text).slice(0, max || 40).join("").trim();
  }

  /** URL query parameters (lower-case keys). */
  function query() {
    var out = {};
    try {
      String(global.location.search || "").replace(/^\?/, "").split("&").forEach(function (pair) {
        if (!pair) return;
        var i = pair.indexOf("=");
        var k = decodeURIComponent((i < 0 ? pair : pair.slice(0, i)).replace(/\+/g, " ")).toLowerCase();
        var v = i < 0 ? "" : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, " "));
        out[k] = v;
      });
    } catch (err) { /* ignore */ }
    return out;
  }

  // ------------------------------------------------------------------------------------
  // Seeded randomness (deterministic option order per shift + item)
  // ------------------------------------------------------------------------------------

  /** A 32-bit FNV-1a hash of a string. */
  function hash(text) {
    var hval = 0x811c9dc5;
    var s = String(text);
    for (var i = 0; i < s.length; i++) {
      hval ^= s.charCodeAt(i);
      hval = Math.imul(hval, 0x01000193) >>> 0;
    }
    return hval >>> 0;
  }

  /** mulberry32: a small seeded generator → function returning [0, 1). */
  function rng(seed) {
    var a = (typeof seed === "number" ? seed : hash(seed)) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Indices 0..n-1 in a seeded random order. */
  function shuffledIndices(n, seed) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(i);
    return shuffle(out, rng(seed));
  }

  /** Shuffle a copy of a list (Fisher–Yates) with `rand` (default Math.random). */
  function shuffle(list, rand) {
    var out = list.slice();
    var r = rand || Math.random;
    for (var j = out.length - 1; j > 0; j--) {
      var k = Math.floor(r() * (j + 1));
      var tmp = out[j]; out[j] = out[k]; out[k] = tmp;
    }
    return out;
  }

  // ------------------------------------------------------------------------------------
  // Engine and content accessors (defensive: any engine or content file may be missing)
  // ------------------------------------------------------------------------------------

  function config() {
    return FTT.config || {};
  }

  function profile() {
    return safe(function () { return FTT.Save && FTT.Save.current ? FTT.Save.current() : null; }, null);
  }

  function settings() {
    var defaults = { sound: true, reduceMotion: false, textSize: "md", plainEditor: false };
    var p = profile();
    var s = p && p.settings ? p.settings : null;
    if (!s) s = safe(function () { return FTT.Save && FTT.Save.settings ? FTT.Save.settings() : null; }, null);
    return Object.assign({}, defaults, s || {});
  }

  function content() {
    return FTT.content || null;
  }

  function weeks() {
    var c = content();
    return c && c.weeks ? safe(function () { return c.weeks(); }, []) : [];
  }

  function shifts(week) {
    var c = content();
    return c && c.shifts ? safe(function () { return c.shifts(week); }, []) : [];
  }

  function getShift(id) {
    var c = content();
    return c && c.shift ? safe(function () { return c.shift(id); }, null) : null;
  }

  function shiftRecord(id) {
    var p = profile();
    return (p && p.shifts && p.shifts[id]) || null;
  }

  function hintsOn() {
    return config().hints !== false;
  }

  function revealAfter() {
    var n = Number(config().revealAfter);
    return isFinite(n) && n >= 0 ? Math.floor(n) : 2;
  }

  function character(id) {
    var c = content();
    var ch = c && c.character ? safe(function () { return c.character(id); }, null) : null;
    return ch || { name: "", role: "" };
  }

  /** The feature a shift (or round) unlocks, from the registry. */
  function featureFor(shiftId) {
    var c = content();
    return c && c.featureForShift ? safe(function () { return c.featureForShift(shiftId); }, null) : null;
  }

  function features() {
    var c = content();
    return (c && c.FEATURES) || [];
  }

  function rounds() {
    var c = content();
    return (c && c.ROUNDS) || [];
  }

  /** Total stars possible (3 per shift that exists). */
  function maxStars() {
    return shifts().length * 3;
  }

  UI.util = {
    GAME_NAME: GAME_NAME,
    h: h,
    svg: svg,
    append: append,
    clear: clear,
    remove: remove,
    safe: safe,
    icon: icon,
    button: button,
    setLabel: setLabel,
    uid: uid,
    plural: plural,
    money: money,
    relativeTime: relativeTime,
    stars: stars,
    progressBar: progressBar,
    announce: announce,
    focusables: focusables,
    focusEl: focusEl,
    reducedMotion: reducedMotion,
    scrollIntoView: scrollIntoView,
    reveal: reveal,
    touchFirst: touchFirst,
    copyText: copyText,
    downloadText: downloadText,
    isFramed: isFramed,
    firstName: firstName,
    cleanName: cleanName,
    query: query,
    hash: hash,
    rng: rng,
    shuffle: shuffle,
    shuffledIndices: shuffledIndices,
    config: config,
    profile: profile,
    settings: settings,
    content: content,
    weeks: weeks,
    shifts: shifts,
    getShift: getShift,
    shiftRecord: shiftRecord,
    hintsOn: hintsOn,
    revealAfter: revealAfter,
    character: character,
    featureFor: featureFor,
    features: features,
    rounds: rounds,
    maxStars: maxStars
  };
})(typeof window !== "undefined" ? window : globalThis);
