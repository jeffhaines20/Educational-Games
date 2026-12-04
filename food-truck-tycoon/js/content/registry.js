/*
 * Food Truck Tycoon — content registry (FTT.content).
 *
 * Content files call FTT.defineShift / FTT.defineStory. This file defines the weeks, the
 * characters, the truck features each shift unlocks and the practice rounds; it checks every
 * shift's shape as it is defined and keeps the lists the UI reads. The format is in
 * docs/DESIGN.md §6. The course's rules (vocabulary by week, house style, outputs) are
 * checked by tools/validate_content.js, which needs R.
 *
 * A shift with errors is NOT registered (a missing shift is better than a broken screen); the
 * problems are kept in FTT.content.errors.
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});

  var WEEKS = [
    { week: 1, title: "Opening day", subtitle: "Build the language" },
    { week: 2, title: "The lunch rush", subtitle: "The data starts fighting back" },
    { week: 3, title: "Two stops", subtitle: "The whole table at once" },
    { week: 4, title: "Growing the business", subtitle: "Describe it, picture it, test it" }
  ];

  var SESSIONS = ["1.1", "1.2", "1.3", "1.4", "2.1", "2.2", "2.3", "2.4",
                  "3.1", "3.2", "3.3", "3.4", "4.1", "4.2", "4.3", "4.4"];

  /** The truck's features: which shift (or practice round) unlocks each, and a label. */
  var FEATURES = [
    { id: "till", shift: "1.1", name: "The till", label: "The till lights up" },
    { id: "menu-board", shift: "1.2", name: "Menu board", label: "A menu board with your prices" },
    { id: "best-seller", shift: "1.3", name: "Best-seller board", label: "A chalkboard naming the best seller" },
    { id: "price-gun", shift: "1.4", name: "Price tags", label: "Tax-in price tags" },
    { id: "ticket-printer", shift: "2.1", name: "Ticket printer", label: "An order-ticket printer" },
    { id: "neon-sign", shift: "2.2", name: "Neon sign", label: "Your truck's name in neon, and a spice rack" },
    { id: "order-rail", shift: "2.3", name: "Order rail", label: "An order rail full of tickets" },
    { id: "plan-clipboard", shift: "2.4", name: "Business plan", label: "The business plan on a clipboard" },
    { id: "ledger", shift: "3.1", name: "Ledger", label: "Rosa's books on the dashboard" },
    { id: "stop-map", shift: "3.2", name: "Map of stops", label: "A map of your stops on the side" },
    { id: "dashboard", shift: "3.3", name: "Sales screen", label: "A sales screen in the window" },
    { id: "planner", shift: "3.4", name: "Weekly planner", label: "A weekly planner board" },
    { id: "queue-timer", shift: "4.1", name: "Order display", label: "A display showing the typical order" },
    { id: "combo-sign", shift: "4.2", name: "Combo sign", label: "A combo-deal sign" },
    { id: "side-chart", shift: "4.3", name: "Side-panel chart", label: "A bar chart painted on the side" },
    { id: "second-truck", shift: "4.4", name: "Second truck", label: "A second truck parked behind" },
    { id: "certificate", round: "inspection", name: "Inspection certificate", label: "A health-inspection certificate in the window" },
    { id: "trophy", round: "festival", name: "Festival trophy", label: "The festival trophy on the roof" }
  ];

  /** Practice rounds: drawn from the shifts' own quick questions (DESIGN §4.6). */
  var ROUNDS = [
    { id: "inspection", title: "Health inspection", subtitle: "Review of sessions 1.1–2.2", from: "1.1", to: "2.2", count: 25, pass: 0.8, feature: "certificate" },
    { id: "festival", title: "Food truck festival", subtitle: "Review of the whole course", from: "1.1", to: "4.4", count: 40, pass: 0.8, feature: "trophy" }
  ];

  var CHARACTERS = {
    rosa: { name: "Rosa", role: "Ran the truck for twenty years; your mentor" },
    barry: { name: "Barry", role: "Runs the burger bus across the street; his scripts keep breaking" },
    investor: { name: "Ms Okoye", role: "An investor thinking about funding a second truck" },
    narrator: { name: "", role: "" }
  };

  var RULES = {
    itemTypes: ["choice", "truefalse", "till", "bug"],
    choiceKinds: ["predict", "message", "function", "chart", "concept"],
    checkKeys: ["r", "exists", "output", "outputMatches", "uses", "noError", "plot"],
    files: ["truck_orders.csv", "truck_stops.csv", "truck_days.csv"],
    speakers: ["rosa", "barry", "investor", "narrator"],
    itemsPerShift: [6, 9]
  };

  var content = {
    WEEKS: WEEKS, SESSIONS: SESSIONS, FEATURES: FEATURES, ROUNDS: ROUNDS,
    CHARACTERS: CHARACTERS, RULES: RULES,
    shiftList: [], story: null,
    errors: [], warnings: [], files: [],
    _shifts: {}, _finalized: false
  };
  FTT.content = content;

  // ------------------------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------------------------

  function currentFile() {
    try {
      var script = typeof document !== "undefined" ? document.currentScript : null;
      var src = script && (script.getAttribute("data-inlined") || script.src);
      if (src) { src = src.split("?")[0]; return src.slice(src.lastIndexOf("/") + 1); }
    } catch (e) { /* ignore */ }
    return global.__FTT_FILE__ || "?";
  }
  function noteFile() { var f = currentFile(); if (content.files.indexOf(f) < 0) content.files.push(f); return f; }
  function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
  function isStr(v) { return typeof v === "string" && v.trim().length > 0; }

  /** FNV-1a (32-bit) hex hash — the key of a snippet in FTT.OUTPUTS (also used by tools/render_outputs.js). */
  function hash(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ("0000000" + h.toString(16)).slice(-8);
  }
  /** The key for a snippet: its setup, its files and its code. */
  function snippetKey(code, setup, files) {
    return hash(JSON.stringify([setup || "", (files || []).slice().sort(), code || ""]));
  }

  var TAG_RE = /<\/?[a-z][a-z0-9-]*(\s[^>]*)?>/i;
  var BANNED_RE = /\b(all|none) of the above\b/i;

  function Checker(where) { this.where = where; this.errors = []; this.warnings = []; }
  Checker.prototype.err = function (p, m) { this.errors.push({ where: this.where + (p ? " → " + p : ""), message: m }); };
  Checker.prototype.warn = function (p, m) { this.warnings.push({ where: this.where + (p ? " → " + p : ""), message: m }); };
  Checker.prototype.flush = function () {
    Array.prototype.push.apply(content.errors, this.errors);
    Array.prototype.push.apply(content.warnings, this.warnings);
    return this.errors.length === 0;
  };

  function checkInline(c, p, v, required) {
    if (v === undefined || v === null || v === "") { if (required) c.err(p, "is required (text)"); return; }
    if (typeof v !== "string") { c.err(p, "must be text"); return; }
    if (TAG_RE.test(v)) c.err(p, "must not contain HTML tags");
    if (/\bTODO\b|lorem ipsum/i.test(v)) c.err(p, "contains placeholder text");
    if ((v.match(/\*\*/g) || []).length % 2) c.warn(p, "has an unmatched ** (bold)");
    if ((v.match(/`/g) || []).length % 2) c.err(p, "has an unmatched ` (inline code)");
  }

  function checkRich(c, p, v, required) {
    if (v === undefined || v === null || (Array.isArray(v) && !v.length)) { if (required) c.err(p, "is required (RichText)"); return; }
    var blocks = Array.isArray(v) ? v : [v];
    blocks.forEach(function (b, i) {
      var bp = p + (Array.isArray(v) ? "[" + i + "]" : "");
      if (typeof b === "string") { checkInline(c, bp, b, true); return; }
      if (!isObj(b)) { c.err(bp, "must be a string or a block"); return; }
      if (b.list !== undefined || b.olist !== undefined) {
        var items = b.list !== undefined ? b.list : b.olist;
        if (!Array.isArray(items) || !items.length) c.err(bp, "list must be a non-empty array");
        else items.forEach(function (it, j) { checkInline(c, bp + ".list[" + j + "]", it, true); });
      } else if (b.tip !== undefined) checkInline(c, bp + ".tip", b.tip, true);
      else if (b.warn !== undefined) checkInline(c, bp + ".warn", b.warn, true);
      else if (b.quote !== undefined) { checkInline(c, bp + ".quote", b.quote, true); if (b.by !== undefined) checkInline(c, bp + ".by", b.by, true); }
      else if (b.table !== undefined) {
        var t = b.table;
        if (!isObj(t) || !Array.isArray(t.head) || !Array.isArray(t.rows) || !t.rows.length) c.err(bp + ".table", "must be { head: [...], rows: [[...]] }");
        else t.rows.forEach(function (row, r) { if (!Array.isArray(row) || row.length !== t.head.length) c.err(bp + ".table.rows[" + r + "]", "must have " + t.head.length + " cells"); });
      } else c.err(bp, "unknown block (use list, olist, tip, warn, quote or table)");
    });
  }

  function checkCode(c, p, code, required) {
    if (code === undefined || code === null) { if (required) c.err(p, "is required (R code)"); return; }
    if (typeof code !== "string" || !code.trim()) { c.err(p, "must be non-empty R code"); return; }
    if (/\t/.test(code)) c.err(p, "must not contain tab characters (use spaces)");
    code.split("\n").forEach(function (line, i) {
      if (line.length > 79) c.err(p, "line " + (i + 1) + " is " + line.length + " characters (at most 79)");
    });
  }

  function checkFiles(c, p, files) {
    if (files === undefined) return;
    if (!Array.isArray(files)) { c.err(p, "must be an array of file names"); return; }
    files.forEach(function (f) { if (RULES.files.indexOf(f) < 0) c.err(p, "unknown file \"" + f + "\" (use " + RULES.files.join(", ") + ")"); });
  }

  function checkOptions(c, p, opts) {
    if (!Array.isArray(opts) || opts.length !== 4) { c.err(p, "needs exactly 4 options"); return; }
    var seen = {}, right = 0;
    opts.forEach(function (o, i) {
      var op = p + "[" + i + "]";
      if (!isObj(o)) { c.err(op, "must be { text, correct?, why }"); return; }
      if (typeof o.text !== "string" || !o.text.length) c.err(op + ".text", "is required");
      checkInline(c, op + ".why", o.why, true);
      if (o.correct === true) right++;
      else if (o.correct !== undefined) c.err(op + ".correct", "must be true or left out");
      if (typeof o.text === "string") {
        if (seen[o.text]) c.err(op + ".text", "duplicates another option");
        seen[o.text] = true;
        if (BANNED_RE.test(o.text)) c.err(op + ".text", "don't use \"all/none of the above\"");
      }
    });
    if (right !== 1) c.err(p, "needs exactly one correct option (has " + right + ")");
  }

  function checkBreaks(c, p, b, code) {
    if (b === undefined) return;
    if (!isObj(b) || typeof b.line !== "number" || typeof b.fix !== "string") { c.err(p, "must be { line: n, fix: \"replacement line\" }"); return; }
    var n = (code || "").split("\n").length;
    if (b.line < 1 || b.line > n) c.err(p + ".line", "must be a line of the code (1–" + n + ")");
    checkCode(c, p + ".fix", b.fix, true);
  }

  function checkCheck(c, p, ch) {
    if (!isObj(ch)) { c.err(p, "must be an object"); return; }
    var keys = Object.keys(ch).filter(function (k) { return k !== "fail"; });
    if (keys.length !== 1 || RULES.checkKeys.indexOf(keys[0]) < 0) { c.err(p, "must have exactly one of " + RULES.checkKeys.join(", ") + " (plus fail)"); return; }
    checkInline(c, p + ".fail", ch.fail, true);
    var k = keys[0], v = ch[k];
    if ((k === "r" || k === "exists" || k === "output" || k === "outputMatches") && !isStr(v)) c.err(p + "." + k, "must be text");
    if (k === "uses" && (!Array.isArray(v) || !v.length)) c.err(p + ".uses", "must be a non-empty array of function names");
    if ((k === "noError" || k === "plot") && v !== true) c.err(p + "." + k, "must be true");
    if (k === "outputMatches") { try { new RegExp(v); } catch (e) { c.err(p + ".outputMatches", "is not a valid regular expression"); } }
  }

  function checkItem(c, p, it, ids) {
    if (!isObj(it)) { c.err(p, "must be an object"); return; }
    if (!isStr(it.id)) c.err(p + ".id", "is required");
    else if (ids[it.id]) c.err(p + ".id", "\"" + it.id + "\" is used twice in this shift");
    else ids[it.id] = true;
    if (RULES.itemTypes.indexOf(it.type) < 0) { c.err(p + ".type", "must be one of " + RULES.itemTypes.join(", ")); return; }
    if (!Array.isArray(it.hints) || it.hints.length < 1 || it.hints.length > 2) c.err(p + ".hints", "needs 1–2 hints");
    else it.hints.forEach(function (h, i) { checkInline(c, p + ".hints[" + i + "]", h, true); });
    checkRich(c, p + ".explain", it.explain, true);
    if (it.setup !== undefined) checkCode(c, p + ".setup", it.setup, true);
    checkFiles(c, p + ".files", it.files);

    if (it.type === "choice") {
      if (RULES.choiceKinds.indexOf(it.kind) < 0) c.err(p + ".kind", "must be one of " + RULES.choiceKinds.join(", "));
      checkRich(c, p + ".prompt", it.prompt, true);
      if (it.code !== undefined || it.kind === "predict" || it.kind === "message") checkCode(c, p + ".code", it.code, true);
      checkOptions(c, p + ".options", it.options);
      if (it.kind === "message" && it.breaks === undefined) c.err(p + ".breaks", "a \"message\" question needs breaks: { line, fix }");
      checkBreaks(c, p + ".breaks", it.breaks, it.code);
    } else if (it.type === "truefalse") {
      checkRich(c, p + ".statement", it.statement, true);
      if (typeof it.answer !== "boolean") c.err(p + ".answer", "must be true or false");
      checkInline(c, p + ".why", it.why, true);
      if (it.code !== undefined) checkCode(c, p + ".code", it.code, true);
      checkBreaks(c, p + ".breaks", it.breaks, it.code);
    } else if (it.type === "till") {
      checkRich(c, p + ".prompt", it.prompt, true);
      checkCode(c, p + ".starter", it.starter, true);
      checkCode(c, p + ".solution", it.solution, true);
      if (typeof it.solution === "string" && /___/.test(it.solution)) c.err(p + ".solution", "still contains a ___ blank");
      if (!Array.isArray(it.checks) || !it.checks.length) c.err(p + ".checks", "needs at least one check");
      else {
        it.checks.forEach(function (ch, i) { checkCheck(c, p + ".checks[" + i + "]", ch); });
        var kinds = it.checks.map(function (ch) { return Object.keys(ch).filter(function (k) { return k !== "fail"; })[0]; });
        if (kinds.indexOf("noError") < 0) c.warn(p + ".checks", "should include { noError: true }");
        if (!kinds.some(function (k) { return k === "r" || k === "output" || k === "outputMatches" || k === "plot"; })) c.err(p + ".checks", "needs a check of the result (r, output, outputMatches or plot), not only uses/exists");
      }
    } else if (it.type === "bug") {
      checkRich(c, p + ".story", it.story, true);
      checkCode(c, p + ".code", it.code, true);
      if (typeof it.code === "string") {
        var n = it.code.split("\n").length;
        if (n < 2 || n > 8) c.err(p + ".code", "a What breaks script should be 2–8 lines (has " + n + ")");
        if (typeof it.broken !== "number" || it.broken < 1 || it.broken > n) c.err(p + ".broken", "must be the 1-based line that breaks (1–" + n + ")");
      }
      if (it.loud !== undefined && typeof it.loud !== "boolean") c.err(p + ".loud", "must be true or false");
      checkOptions(c, p + ".fixes", it.fixes);
    }
  }

  // ------------------------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------------------------

  function defineShift(def) {
    var file = noteFile();
    var id = def && def.id;
    var c = new Checker("shift " + (id || "(no id)") + " [" + file + "]");
    if (!isObj(def)) { c.err("", "defineShift needs an object"); c.flush(); return null; }
    if (SESSIONS.indexOf(id) < 0) c.err("id", "must be a session id (" + SESSIONS.join(", ") + ")");
    if (id && content._shifts[id]) c.err("id", "\"" + id + "\" is defined twice");
    if (typeof id === "string" && (def.week !== +id.charAt(0) || def.order !== +id.charAt(2))) c.err("week/order", "must match the id (week " + id.charAt(0) + ", order " + id.charAt(2) + ")");
    checkInline(c, "title", def.title, true);
    checkRich(c, "story", def.story, true);
    if (!isObj(def.idea)) c.err("idea", "is required: { title, body, examples }");
    else {
      checkInline(c, "idea.title", def.idea.title, true);
      checkRich(c, "idea.body", def.idea.body, true);
      if (!Array.isArray(def.idea.examples) || def.idea.examples.length < 1 || def.idea.examples.length > 3) c.err("idea.examples", "needs 1–3 examples");
      else def.idea.examples.forEach(function (ex, i) {
        if (!isObj(ex)) { c.err("idea.examples[" + i + "]", "must be { code, setup?, files? }"); return; }
        checkCode(c, "idea.examples[" + i + "].code", ex.code, true);
        if (ex.setup !== undefined) checkCode(c, "idea.examples[" + i + "].setup", ex.setup, true);
        checkFiles(c, "idea.examples[" + i + "].files", ex.files);
      });
    }
    if (!Array.isArray(def.newToday) || !def.newToday.length) c.err("newToday", "needs the session's new functions, e.g. [\"lapply()\"]");
    var ids = {};
    if (!Array.isArray(def.items)) c.err("items", "is required");
    else {
      if (def.items.length < RULES.itemsPerShift[0] || def.items.length > RULES.itemsPerShift[1]) c.err("items", "needs " + RULES.itemsPerShift.join("–") + " items (has " + def.items.length + ")");
      def.items.forEach(function (it, i) { checkItem(c, "items[" + i + "] (" + (it && it.id) + ")", it, ids); });
      var count = function (t) { return def.items.filter(function (it) { return it && it.type === t; }).length; };
      if (count("choice") + count("truefalse") < 4) c.err("items", "needs at least 4 quick questions (choice or truefalse)");
      if (count("till") < 1 || count("till") > 2) c.err("items", "needs 1–2 till tasks");
      if (count("bug") !== 1) c.err("items", "needs exactly one bug (What breaks) item");
    }
    checkRich(c, "wrap", def.wrap, true);
    if (!c.flush()) return null;
    def._file = file;
    content._shifts[id] = def;
    content.shiftList.push(def);
    content.shiftList.sort(function (a, b) { return SESSIONS.indexOf(a.id) - SESSIONS.indexOf(b.id); });
    content._finalized = false;
    return def;
  }

  function defineStory(def) {
    noteFile();
    var c = new Checker("story");
    if (!isObj(def)) { c.err("", "defineStory needs { intro, finale }"); c.flush(); return null; }
    ["intro", "finale"].forEach(function (k) {
      if (!Array.isArray(def[k]) || !def[k].length) { c.err(k, "needs at least one panel"); return; }
      def[k].forEach(function (panel, i) {
        if (!isObj(panel) || RULES.speakers.indexOf(panel.speaker) < 0) c.err(k + "[" + i + "]", "must be { speaker: " + RULES.speakers.join(" | ") + ", text }");
        else checkRich(c, k + "[" + i + "].text", panel.text, true);
      });
    });
    if (!c.flush()) return null;
    content.story = def;
    return def;
  }

  /** Cross-checks once every content file has run (the app and the validator call it). */
  function finalize() {
    if (content._finalized) return content;
    content._finalized = true;
    return content;
  }

  function inRange(id, from, to) {
    var i = SESSIONS.indexOf(id);
    return i >= SESSIONS.indexOf(from) && i <= SESSIONS.indexOf(to);
  }

  content.shift = function (id) { return content._shifts[id] || null; };
  content.shifts = function (week) { return content.shiftList.filter(function (s) { return !week || s.week === week; }); };
  content.weeks = function () {
    return WEEKS.map(function (w) { return { week: w.week, title: w.title, subtitle: w.subtitle, shifts: content.shifts(w.week) }; });
  };
  content.feature = function (id) { return FEATURES.filter(function (f) { return f.id === id; })[0] || null; };
  content.featureForShift = function (shiftId) { return FEATURES.filter(function (f) { return f.shift === shiftId; })[0] || null; };
  content.round = function (id) { return ROUNDS.filter(function (r) { return r.id === id; })[0] || null; };
  /** Every quick question (choice / truefalse) a round can draw from: [{ shift, item }]. */
  content.roundPool = function (roundId) {
    var r = content.round(roundId);
    if (!r) return [];
    var out = [];
    content.shiftList.forEach(function (s) {
      if (!inRange(s.id, r.from, r.to)) return;
      (s.items || []).forEach(function (it) { if (it.type === "choice" || it.type === "truefalse") out.push({ shift: s.id, item: it }); });
    });
    return out;
  };
  content.character = function (id) { return CHARACTERS[id] || CHARACTERS.narrator; };
  content.snippetKey = snippetKey;
  /** The R 4.3.3 transcript for a snippet (from js/content/outputs.js), or null if not rendered yet. */
  content.output = function (code, setup, files) {
    var all = FTT.OUTPUTS || {};
    return all[snippetKey(code, setup, files)] || null;
  };
  content.finalize = finalize;

  FTT.defineShift = defineShift;
  FTT.defineStory = defineStory;
})(typeof window !== "undefined" ? window : globalThis);
