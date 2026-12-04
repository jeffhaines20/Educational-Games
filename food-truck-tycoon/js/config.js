/*
 * Food Truck Tycoon — configuration (FTT.config). Contract: docs/DESIGN.md §5.1.
 *
 * Values are applied in this order:
 *   1. the defaults below,
 *   2. window.FTT_CONFIG — an object defined *before* this file loads (tools/build.py bakes
 *      values in this way, and teachers who wrap the game in their own page can too),
 *   3. URL parameters: ?hints=off, ?editor=plain and ?localWebR=1.
 *      (?sound=off and ?motion=reduce belong to the UI; FTT.parseQuery() reads them.)
 *
 * Every known FTT_CONFIG value is validated: a value of the wrong type or out of range keeps
 * the default (on/off switches also take "on"/"off", "yes"/"no", 1/0). Unknown keys are
 * copied as they are (for wrappers and other modules).
 * URL parameters only work one way round: ?hints=off hides the hints, and nothing in a URL
 * can turn them back on when the page or the build turned them off.
 * ?localWebR=1 is for development only: it is honoured only when the page is served from
 * localhost / 127.0.0.1 (tools/dev_server.js serves tools/.cache/webr at /webr/), and then
 * R is loaded from "/webr/" instead of the CDNs, so the tests run offline.
 *
 * Keys (docs/DESIGN.md §5.1):
 *   title, version, storageKey, saveSlots, revealAfter, hints,
 *   webr: { version, urls: [base URLs tried in order], loadTimeoutMs },
 *   runTimeoutMs        a run with no prompt back from R within this long restarts R,
 *   codeEditor          "auto" (CodeMirror 5 from cdnjs, textarea fallback) | "plain",
 *   scorm: { enabled, completionThreshold, allowImport }, scormRequired.
 * Extras (beyond DESIGN.md §5.1):
 *   codeMirror: { version, url }      where the UI loads CodeMirror 5 from (cdnjs).
 *   FTT.parseQuery(search?)              → { key: value } with lower-case keys; without an
 *                                          argument it reads this page's URL. Never throws.
 *   FTT.buildConfig(overrides, location) → a fresh config built from the defaults, an
 *                                          overrides object (like FTT_CONFIG) and a location
 *                                          ({ search, hostname }); for tests and wrappers.
 *   FTT.webrUrls(version)                → the default CDN base URLs for a webR version.
 *
 * Classic script (no modules): works from file://, in LMS iframes, and in Node.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});

  var WEBR_VERSION = "0.3.3";                 // = R 4.3.3, the course's R
  var CODEMIRROR_VERSION = "5.65.16";

  /**
   * The CDN base URLs for a webR version, tried in order. webR's own host comes first: it
   * sends the files webR fetches on demand (the graphics library behind png(), fonts) as
   * they are. jsDelivr compresses them, which the runner has to repair before png() works
   * (see "On-demand files" in js/engine/runner.js), so it is only the fallback.
   */
  function webrUrls(version) {
    return [
      "https://webr.r-wasm.org/v" + version + "/",
      "https://cdn.jsdelivr.net/npm/webr@" + version + "/dist/"
    ];
  }

  function defaults() {
    return {
      title: "Food Truck Tycoon",
      version: "1.0.0",                       // shown in About
      storageKey: "food-truck-tycoon",        // prefix for localStorage keys
      saveSlots: 3,
      revealAfter: 2,                         // wrong tries before "Show me"
      hints: true,                            // "Ask Rosa"; ?hints=off hides the hints
      webr: { version: WEBR_VERSION, urls: webrUrls(WEBR_VERSION), loadTimeoutMs: 120000 },
      runTimeoutMs: 15000,                    // no prompt back from R in time: restart R
      codeEditor: "auto",                     // ?editor=plain: a plain text area
      codeMirror: {
        version: CODEMIRROR_VERSION,
        url: "https://cdnjs.cloudflare.com/ajax/libs/codemirror/" + CODEMIRROR_VERSION + "/"
      },
      // completionThreshold = share of the shifts done for "completed"/"passed" in an LMS.
      // Importing a save code is off in an LMS (it would change the gradebook) unless allowImport.
      scorm: { enabled: true, completionThreshold: 1.0, allowImport: false },
      // true in the SCORM package (tools/build.py): warn the player if no LMS can be reached.
      scormRequired: false
    };
  }

  // ---------------------------------------------------------------------------
  // FTT_CONFIG: each known value is validated; a bad value keeps the default.
  // ---------------------------------------------------------------------------

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function number(min, max, integer) {
    return function (value, fallback) {
      var n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
      if (typeof n !== "number" || !isFinite(n)) return fallback;
      if (integer) n = Math.round(n);
      return Math.min(max, Math.max(min, n));
    };
  }

  var TRUE_WORDS = { "true": true, "on": true, "yes": true, "1": true, "all": true };
  var FALSE_WORDS = { "false": true, "off": true, "no": true, "0": true, "none": true };

  /** true/false, or the words a teacher might write ("off", "no", "on", "yes", 0, 1). */
  function bool(value, fallback) {
    if (typeof value === "boolean") return value;
    if (typeof value === "number" && (value === 0 || value === 1)) return value === 1;
    if (typeof value === "string") {
      var word = value.trim().toLowerCase();
      if (TRUE_WORDS[word] === true) return true;
      if (FALSE_WORDS[word] === true) return false;
    }
    return fallback;
  }

  function text(maxLength) {
    return function (value, fallback) {
      return typeof value === "string" && value.trim() !== "" && value.length <= maxLength ? value : fallback;
    };
  }

  function oneOf(words) {
    return function (value, fallback) {
      if (typeof value !== "string") return fallback;
      var word = value.trim().toLowerCase();
      return words.indexOf(word) !== -1 ? word : fallback;
    };
  }

  /** A list of base URLs (a single string is a list of one); each ends with "/". */
  function urlList(value, fallback) {
    if (typeof value === "string") value = [value];
    if (!Array.isArray(value)) return fallback;
    var list = [];
    value.forEach(function (url) {
      if (typeof url !== "string") return;
      url = url.trim();
      if (!url || url.length > 2000 || /[\s"'<>\\]/.test(url)) return;
      if (/^(javascript|data|vbscript):/i.test(url)) return;
      if (url.charAt(url.length - 1) !== "/") url += "/";
      if (list.indexOf(url) === -1) list.push(url);
    });
    return list.length ? list : fallback;
  }

  var VALIDATORS = {
    title: text(200),
    version: text(40),
    storageKey: text(64),
    saveSlots: number(1, 10, true),
    revealAfter: number(0, 99, true),
    hints: bool,
    runTimeoutMs: number(1000, 600000, true),
    codeEditor: oneOf(["auto", "plain", "codemirror"]),
    scormRequired: bool
  };

  var VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
  var FORBIDDEN_KEYS = { "__proto__": true, "constructor": true, "prototype": true };

  function applyWebr(config, value) {
    if (!isObject(value)) return;
    var webr = config.webr;
    var hasUrls = Object.prototype.hasOwnProperty.call(value, "urls");
    if (typeof value.version === "string" && VERSION_RE.test(value.version.trim())) {
      var version = value.version.trim();
      if (version !== webr.version && !hasUrls) webr.urls = webrUrls(version);
      webr.version = version;
    }
    if (hasUrls) webr.urls = urlList(value.urls, webr.urls);
    webr.loadTimeoutMs = number(5000, 1800000, true)(value.loadTimeoutMs, webr.loadTimeoutMs);
  }

  function applyOverrides(config, overrides) {
    if (!isObject(overrides)) return config;
    Object.keys(overrides).forEach(function (key) {
      if (FORBIDDEN_KEYS[key]) return;
      var value = overrides[key];
      if (key === "scorm") {
        if (typeof value === "boolean") {
          config.scorm.enabled = value;
        } else if (isObject(value)) {
          config.scorm.enabled = bool(value.enabled, config.scorm.enabled);
          config.scorm.allowImport = bool(value.allowImport, config.scorm.allowImport);
          var threshold = number(0, 1, false)(value.completionThreshold, config.scorm.completionThreshold);
          if (threshold > 0) config.scorm.completionThreshold = threshold;
        }
      } else if (key === "webr") {
        applyWebr(config, value);
      } else if (key === "codeMirror") {
        if (isObject(value)) {
          if (typeof value.version === "string" && VERSION_RE.test(value.version.trim())) config.codeMirror.version = value.version.trim();
          config.codeMirror.url = urlList(value.url, [config.codeMirror.url])[0];
        }
      } else if (Object.prototype.hasOwnProperty.call(VALIDATORS, key)) {
        config[key] = VALIDATORS[key](value, config[key]);
      } else {
        config[key] = value;                  // extra keys for wrappers and other modules
      }
    });
    return config;
  }

  // ---------------------------------------------------------------------------
  // URL parameters
  // ---------------------------------------------------------------------------

  function readLocation() {
    try {
      var loc = global.location;
      return loc ? { search: String(loc.search || ""), hostname: String(loc.hostname || "") } : null;
    } catch (e) {
      return null;
    }
  }

  /** Parse "?a=1&B=two" into { a: "1", b: "two" } (keys lower-cased; never throws). */
  function parseQuery(search) {
    var params = {};
    if (search === undefined) {
      var loc = readLocation();
      search = loc ? loc.search : "";
    }
    String(search || "").replace(/^\?/, "").split("&").forEach(function (pair) {
      if (!pair) return;
      var eq = pair.indexOf("=");
      var rawKey = eq === -1 ? pair : pair.slice(0, eq);
      var rawValue = eq === -1 ? "" : pair.slice(eq + 1);
      try {
        var key = decodeURIComponent(rawKey.replace(/\+/g, " ")).toLowerCase();
        if (!key || FORBIDDEN_KEYS[key]) return;
        params[key] = decodeURIComponent(rawValue.replace(/\+/g, " "));
      } catch (e) {
        // malformed escape sequence: ignore this parameter
      }
    });
    return params;
  }

  var OFF = { "off": true, "0": true, "false": true, "no": true, "none": true };
  var ON = { "1": true, "true": true, "yes": true, "on": true };
  var LOCAL_HOSTS = { "localhost": true, "127.0.0.1": true, "[::1]": true, "::1": true };

  function applyUrlParams(config, loc) {
    if (!loc) return config;
    var params = parseQuery(String(loc.search || ""));
    var flag = function (name) {
      return Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]).trim().toLowerCase() : null;
    };
    if (OFF[flag("hints")] === true) config.hints = false;
    if (flag("editor") === "plain") config.codeEditor = "plain";
    // Development only: R from tools/.cache/webr, served by tools/dev_server.js at /webr/.
    if (ON[flag("localwebr")] === true && LOCAL_HOSTS[String(loc.hostname || "").toLowerCase()] === true) {
      config.webr.urls = ["/webr/"];
    }
    return config;
  }

  /**
   * A configuration built from the defaults, then `overrides` (like FTT_CONFIG), then the
   * URL parameters of `location` ({ search, hostname }). Exposed for tests and wrappers.
   */
  function buildConfig(overrides, location) {
    var config = defaults();
    applyOverrides(config, overrides);
    applyUrlParams(config, location || null);
    return config;
  }

  var pageOverrides = null;
  try { pageOverrides = global.FTT_CONFIG; } catch (e) { pageOverrides = null; }

  FTT.config = buildConfig(pageOverrides, readLocation());
  FTT.buildConfig = buildConfig;
  FTT.parseQuery = parseQuery;
  FTT.webrUrls = webrUrls;
})(typeof window !== "undefined" ? window : globalThis);
