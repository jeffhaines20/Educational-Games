/*
 * Food Truck Tycoon — FTT.Progress: takings, stars, truck levels and ranks, features, the
 * garage, statistics and "what next". Contract: docs/DESIGN.md §4.5, §4.6 and §5.3.
 *
 * Pure, deterministic functions over FTT.content (read when a function runs: the registry and
 * the shifts load after this file) and a profile (FTT.Save.current()). No DOM, no storage, no
 * clock. Every function accepts a missing or partial profile and any amount of content (even
 * none), and never throws for unknown ids.
 *
 * The course has 16 sessions, 1.1 to 4.4 (FTT.content.SESSIONS; the same list is built in
 * here in case the registry is missing). Shift records count by session id, so a shift whose
 * content file failed to load still counts as done for levels, stars, takings and the LMS
 * score; it just can't be offered as the next shift.
 *
 * Rules:
 *   * Takings per item when solved: quick question / true–false 10, What breaks 20, till task
 *     30; solved with no strike and no hint on that item adds a tip of 50 % (15, 30, 45).
 *   * Stars per shift: 0 strikes → 3; strikes ≤ ⌈items ÷ 3⌉ → 2; otherwise 1. Strikes are wrong
 *     picks, failed Checks and uses of Show me; a hint is not a strike (it only costs the tip).
 *   * Truck level and rank by shifts done (LEVELS): 0, 4, 8, 12, 16.
 *   * Features: each done shift's feature (FTT.content.FEATURES), plus a practice round's
 *     feature once its best score is at least its pass mark (80 %).
 *   * Garage cosmetics (GARAGE): one more every 6 stars, up to 48 (16 shifts × 3).
 *   * Total takings = the sum of each shift's best takings (a replay never lowers it).
 *
 * API (docs/DESIGN.md §5.3):
 *   takingsFor(itemType, cleanSolve) → number   (0 for an unknown item type)
 *   starsFor(strikes, itemCount) → 1..3
 *   LEVELS → [{ index, title, rank, minShifts }]
 *   levelFor(profile | shiftsDone) → { index, title, rank, minShifts, next }
 *       next: { index, title, rank, minShifts, needed } | null (at the top level)
 *   features(profile) → [featureId] in FTT.content.FEATURES order
 *   garage(profile) → { stars, owned: [id], next: { id, kind, value, label, stars, needed } | null,
 *                       items: [{ id, kind, value, label, stars, owned }] }
 *   weekStats(profile, week) → { week, done, total, stars, maxStars, takings, inProgress, complete }
 *   overall(profile) → { done, total, stars, maxStars, takings, complete }
 *                      (+ inProgress, percent, maxTakings: the most the loaded shifts can earn)
 *   nextShift(profile) → shift definition | null: the most recently played undone shift that
 *       is in progress; else the first undone shift in course order; else a done shift being
 *       replayed (most recent first); else null (every shift is done). Only loaded shifts.
 *   nextAfter(shiftId[, profile]) → shift definition | null: the "Next shift" button after
 *       closing shiftId — the next loaded shift in course order (null after 4.4). With a
 *       profile: the next undone shift after it (then wrapping round to the start), never
 *       shiftId itself, else null.
 *
 * Extras:
 *   TAKINGS { choice: 10, truefalse: 10, bug: 20, till: 30 }, TIP_RATE 0.5, GARAGE, STARS_PER_GARAGE_ITEM 6
 *   SESSIONS()                      the session ids in course order
 *   shiftsDone(profile)             number of sessions done
 *   totalTakings(profile)           the sum of the best takings of done sessions
 *   totalStars(profile)
 *   maxTakingsFor(shift | id)       the most a loaded shift can earn (every item clean)
 *   shiftState(profile, id)         "done" | "in-progress" | "new" | null (not a session id)
 *   isDone(profile, id)  inProgress(profile, id)  bestStars(profile, id)  bestTakings(profile, id)
 *   roundPassed(profile, roundId)   the best score reaches the round's pass mark
 *   report(profile)                 data for the printable progress report:
 *       { name, truckName, level, overall, weeks: [{ week, title, subtitle, stats, shifts: [{ id,
 *         title, loaded, state, done, stars, takings, plays, firstDoneAt, lastPlayedAt,
 *         inProgress }] }], rounds: [{ id, title, best, of, plays, percent, passed }] }
 */
(function (global) {
  "use strict";
  var FTT = (global.FTT = global.FTT || {});
  var hasOwn = Object.prototype.hasOwnProperty;

  var DEFAULT_SESSIONS = ["1.1", "1.2", "1.3", "1.4", "2.1", "2.2", "2.3", "2.4",
                          "3.1", "3.2", "3.3", "3.4", "4.1", "4.2", "4.3", "4.4"];

  var TAKINGS = Object.freeze({ choice: 10, truefalse: 10, bug: 20, till: 30 });
  var TIP_RATE = 0.5;

  var LEVELS = Object.freeze([
    { index: 0, title: "Rosa's old van", rank: "New owner", minShifts: 0 },
    { index: 1, title: "Open for business", rank: "Street-food regular", minShifts: 4 },
    { index: 2, title: "Two stops", rank: "Local favourite", minShifts: 8 },
    { index: 3, title: "A second truck on order", rank: "Fleet manager", minShifts: 12 },
    { index: 4, title: "Two trucks", rank: "Food Truck Tycoon", minShifts: 16 }
  ].map(function (l) { return Object.freeze(l); }));

  // Garage cosmetics: one every 6 stars. `kind` is the truck field it goes in (paint, awning,
  // sticker) or an extra one (lights, mascot); `value` is what that field holds.
  var STARS_PER_GARAGE_ITEM = 6;
  var GARAGE = Object.freeze([
    { id: "string-lights", kind: "lights", value: "string", label: "String lights" },
    { id: "paint-gold", kind: "paint", value: "gold", label: "Gold paint" },
    { id: "awning-scallop", kind: "awning", value: "scallop", label: "Scalloped awning" },
    { id: "sticker-chilli", kind: "sticker", value: "chilli", label: "Chilli sticker" },
    { id: "paint-galaxy", kind: "paint", value: "galaxy", label: "Galaxy paint" },
    { id: "awning-neon", kind: "awning", value: "neon", label: "Neon awning" },
    { id: "sticker-crown", kind: "sticker", value: "crown", label: "Crown sticker" },
    { id: "roof-mascot", kind: "mascot", value: "taco", label: "A taco mascot on the roof" }
  ].map(function (g, i) {
    g.stars = STARS_PER_GARAGE_ITEM * (i + 1);
    return Object.freeze(g);
  }));

  // ---------------------------------------------------------------------------
  // Content helpers (FTT.content is read at call time)
  // ---------------------------------------------------------------------------

  function content() {
    var c = FTT.content;
    return c && typeof c === "object" ? c : null;
  }

  function sessions() {
    var c = content();
    var list = c && Array.isArray(c.SESSIONS) ? c.SESSIONS.filter(function (s) { return typeof s === "string" && s; }) : [];
    return list.length ? list.slice() : DEFAULT_SESSIONS.slice();
  }

  function weekOf(id) {
    var n = parseInt(String(id), 10);
    return isFinite(n) ? n : null;
  }

  function weeks() {
    var c = content();
    var list = c && Array.isArray(c.WEEKS) ? c.WEEKS.filter(function (w) { return w && typeof w.week === "number"; }) : [];
    if (list.length) return list;
    var seen = {};
    return sessions().map(weekOf).filter(function (w) {
      if (w === null || seen[w]) return false;
      seen[w] = true;
      return true;
    }).map(function (w) { return { week: w, title: "Week " + w, subtitle: "" }; });
  }

  /** A loaded shift definition from an id (or the definition itself); null if not loaded. */
  function getShift(idOrShift) {
    if (idOrShift && typeof idOrShift === "object") return typeof idOrShift.id === "string" ? idOrShift : null;
    if (typeof idOrShift !== "string" || !idOrShift) return null;
    var c = content();
    if (!c || typeof c.shift !== "function") return null;
    try {
      var s = c.shift(idOrShift);
      return s && typeof s === "object" && s.id === idOrShift ? s : null;
    } catch (e) {
      return null;
    }
  }

  function featureList() {
    var c = content();
    return c && Array.isArray(c.FEATURES) ? c.FEATURES.filter(function (f) { return f && typeof f.id === "string"; }) : [];
  }

  function roundList() {
    var c = content();
    return c && Array.isArray(c.ROUNDS) ? c.ROUNDS.filter(function (r) { return r && typeof r.id === "string"; }) : [];
  }

  function roundDef(id) {
    var list = roundList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // ---------------------------------------------------------------------------
  // Profile helpers
  // ---------------------------------------------------------------------------

  function wholeNumber(value) {
    var n = Math.floor(Number(value));
    return isFinite(n) ? n : 0;
  }

  function record(profile, id) {
    var all = profile && typeof profile === "object" ? profile.shifts : null;
    if (!all || typeof all !== "object" || Array.isArray(all) || typeof id !== "string" || !hasOwn.call(all, id)) return null;
    var rec = all[id];
    return rec && typeof rec === "object" ? rec : null;
  }

  function isDone(profile, id) {
    var rec = record(profile, id);
    return !!(rec && rec.done === true);
  }

  function inProgress(profile, id) {
    var rec = record(profile, id);
    return !!(rec && rec.current && typeof rec.current === "object");
  }

  /** Saved best stars for a shift (0 if not done). */
  function bestStars(profile, id) {
    var rec = record(profile, id);
    if (!rec || rec.done !== true) return 0;
    var stars = Math.floor(Number(rec.bestStars));
    if (!isFinite(stars)) return 1;
    return Math.min(3, Math.max(1, stars));
  }

  /** Saved best takings for a shift (0 if not done). */
  function bestTakings(profile, id) {
    var rec = record(profile, id);
    if (!rec || rec.done !== true) return 0;
    return Math.max(0, wholeNumber(rec.bestTakings));
  }

  function playedAt(profile, id) {
    var rec = record(profile, id);
    var t = rec && typeof rec.lastPlayedAt === "string" ? Date.parse(rec.lastPlayedAt) : NaN;
    return isFinite(t) ? t : -Infinity;
  }

  function shiftsDone(profile) {
    return sessions().filter(function (id) { return isDone(profile, id); }).length;
  }

  function totalStars(profile) {
    var n = 0;
    sessions().forEach(function (id) { n += bestStars(profile, id); });
    return n;
  }

  function totalTakings(profile) {
    var n = 0;
    sessions().forEach(function (id) { n += bestTakings(profile, id); });
    return n;
  }

  /** "done" | "in-progress" | "new" (null for an id that isn't a session). */
  function shiftState(profile, id) {
    if (sessions().indexOf(id) === -1) return null;
    if (isDone(profile, id)) return "done";
    return inProgress(profile, id) ? "in-progress" : "new";
  }

  // ---------------------------------------------------------------------------
  // Takings, stars, levels
  // ---------------------------------------------------------------------------

  /** Takings for one solved item: 10 / 20 / 30, plus a 50 % tip when solved cleanly (no strike, no hint). */
  function takingsFor(itemType, cleanSolve) {
    if (typeof itemType !== "string" || !hasOwn.call(TAKINGS, itemType)) return 0;
    var base = TAKINGS[itemType];
    return cleanSolve === true ? Math.round(base * (1 + TIP_RATE)) : base;
  }

  /** The most a loaded shift can earn (every item solved cleanly); 0 if not loaded. */
  function maxTakingsFor(shift) {
    var s = getShift(shift);
    if (!s || !Array.isArray(s.items)) return 0;
    var n = 0;
    s.items.forEach(function (it) { if (it) n += takingsFor(it.type, true); });
    return n;
  }

  /** Stars for a shift: 0 strikes → 3; strikes ≤ ⌈items ÷ 3⌉ → 2; otherwise 1. */
  function starsFor(strikes, itemCount) {
    var s = Math.max(0, wholeNumber(strikes));
    if (itemCount && typeof itemCount === "object" && Array.isArray(itemCount.items)) itemCount = itemCount.items.length;
    var items = Math.max(1, wholeNumber(itemCount));
    if (s === 0) return 3;
    if (s <= Math.ceil(items / 3)) return 2;
    return 1;
  }

  function levelCopy(l) {
    return { index: l.index, title: l.title, rank: l.rank, minShifts: l.minShifts };
  }

  /** The truck level for a profile (or a number of shifts done), with the next level. */
  function levelFor(profileOrCount) {
    var done = typeof profileOrCount === "number" || typeof profileOrCount === "string"
      ? Math.max(0, wholeNumber(profileOrCount))
      : shiftsDone(profileOrCount);
    var index = 0;
    for (var i = 0; i < LEVELS.length; i++) if (done >= LEVELS[i].minShifts) index = i;
    var out = levelCopy(LEVELS[index]);
    var nxt = LEVELS[index + 1];
    out.next = nxt ? { index: nxt.index, title: nxt.title, rank: nxt.rank, minShifts: nxt.minShifts, needed: nxt.minShifts - done } : null;
    out.shiftsDone = done;
    return out;
  }

  // ---------------------------------------------------------------------------
  // Features, rounds and the garage
  // ---------------------------------------------------------------------------

  function roundRecord(profile, id) {
    var all = profile && typeof profile === "object" ? profile.rounds : null;
    if (!all || typeof all !== "object" || Array.isArray(all) || !hasOwn.call(all, id)) return null;
    var r = all[id];
    return r && typeof r === "object" ? r : null;
  }

  /** The round's best score reaches its pass mark (80 % unless the registry says otherwise). */
  function roundPassed(profile, roundId) {
    var r = roundRecord(profile, roundId);
    if (!r) return false;
    var best = Math.max(0, wholeNumber(r.best));
    var of = Math.max(0, wholeNumber(r.of));
    if (!of || !best) return false;
    var def = roundDef(roundId);
    var pass = def && typeof def.pass === "number" && def.pass > 0 && def.pass <= 1 ? def.pass : 0.8;
    return best / of >= pass - 1e-9;
  }

  /** Feature ids the profile has unlocked, in FTT.content.FEATURES order. */
  function features(profile) {
    var out = [];
    featureList().forEach(function (f) {
      if (typeof f.shift === "string" ? isDone(profile, f.shift) : typeof f.round === "string" ? roundPassed(profile, f.round) : false) {
        out.push(f.id);
      }
    });
    return out;
  }

  function garage(profile) {
    var stars = totalStars(profile);
    var owned = [];
    var next = null;
    var items = GARAGE.map(function (g) {
      var have = stars >= g.stars;
      if (have) owned.push(g.id);
      else if (!next) next = { id: g.id, kind: g.kind, value: g.value, label: g.label, stars: g.stars, needed: g.stars - stars };
      return { id: g.id, kind: g.kind, value: g.value, label: g.label, stars: g.stars, owned: have };
    });
    return { stars: stars, owned: owned, next: next, items: items };
  }

  // ---------------------------------------------------------------------------
  // Statistics and navigation
  // ---------------------------------------------------------------------------

  function statsOf(ids, profile) {
    var done = 0, stars = 0, takings = 0, busy = 0;
    ids.forEach(function (id) {
      if (isDone(profile, id)) done++;
      if (inProgress(profile, id)) busy++;
      stars += bestStars(profile, id);
      takings += bestTakings(profile, id);
    });
    return { done: done, total: ids.length, stars: stars, maxStars: ids.length * 3, takings: takings, inProgress: busy };
  }

  function weekStats(profile, week) {
    var w = wholeNumber(week);
    var ids = sessions().filter(function (id) { return weekOf(id) === w; });
    var s = statsOf(ids, profile);
    return {
      week: w, done: s.done, total: s.total, stars: s.stars, maxStars: s.maxStars, takings: s.takings,
      inProgress: s.inProgress, complete: s.total > 0 && s.done === s.total
    };
  }

  function overall(profile) {
    var ids = sessions();
    var s = statsOf(ids, profile);
    var maxTakings = 0;
    ids.forEach(function (id) { maxTakings += maxTakingsFor(id); });
    return {
      done: s.done, total: s.total, stars: s.stars, maxStars: s.maxStars, takings: s.takings,
      complete: s.total > 0 && s.done === s.total,
      inProgress: s.inProgress,
      percent: s.total ? Math.round((100 * s.done) / s.total) : 0,
      maxTakings: maxTakings
    };
  }

  function loadedShifts() {
    var out = [];
    sessions().forEach(function (id) {
      var s = getShift(id);
      if (s) out.push(s);
    });
    return out;
  }

  /** The most recently played shift in `list` that is in progress (ties: course order). */
  function mostRecent(profile, list) {
    var best = null, bestAt = -Infinity;
    list.forEach(function (s) {
      if (!inProgress(profile, s.id)) return;
      var at = playedAt(profile, s.id);
      if (best === null || at > bestAt) { best = s; bestAt = at; }
    });
    return best;
  }

  function nextShift(profile) {
    var list = loadedShifts();
    var busy = mostRecent(profile, list.filter(function (s) { return !isDone(profile, s.id); }));
    if (busy) return busy;
    for (var i = 0; i < list.length; i++) if (!isDone(profile, list[i].id)) return list[i];
    return mostRecent(profile, list);
  }

  function isProfile(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function nextAfter(shiftId, profile) {
    if (isProfile(shiftId) && typeof profile === "string") {   // nextAfter(profile, id) also works
      var swap = shiftId; shiftId = profile; profile = swap;
    }
    var order = sessions();
    var at = order.indexOf(shiftId);
    var after = at === -1 ? order : order.slice(at + 1);
    var i, s;
    if (!isProfile(profile)) {
      if (at === -1) return null;
      for (i = 0; i < after.length; i++) {
        s = getShift(after[i]);
        if (s) return s;
      }
      return null;
    }
    var candidates = at === -1 ? order : after.concat(order.slice(0, at));
    for (i = 0; i < candidates.length; i++) {
      if (candidates[i] === shiftId || isDone(profile, candidates[i])) continue;
      s = getShift(candidates[i]);
      if (s) return s;
    }
    return null;
  }

  function dateOrNull(value) {
    return typeof value === "string" && isFinite(Date.parse(value)) ? value : null;
  }

  function report(profile) {
    var p = isProfile(profile) ? profile : null;
    return {
      name: p && typeof p.name === "string" ? p.name : "",
      truckName: p && p.truck && typeof p.truck.name === "string" ? p.truck.name : "",
      level: levelFor(p),
      overall: overall(p),
      weeks: weeks().map(function (w) {
        return {
          week: w.week, title: w.title, subtitle: w.subtitle || "",
          stats: weekStats(p, w.week),
          shifts: sessions().filter(function (id) { return weekOf(id) === w.week; }).map(function (id) {
            var s = getShift(id);
            var rec = record(p, id);
            return {
              id: id,
              title: s && typeof s.title === "string" ? s.title : "",
              loaded: !!s,
              state: shiftState(p, id),
              done: isDone(p, id),
              stars: bestStars(p, id),
              takings: bestTakings(p, id),
              plays: rec ? Math.max(0, wholeNumber(rec.plays)) : 0,
              firstDoneAt: rec && rec.done === true ? dateOrNull(rec.firstDoneAt) : null,
              lastPlayedAt: rec ? dateOrNull(rec.lastPlayedAt) : null,
              inProgress: inProgress(p, id)
            };
          })
        };
      }),
      rounds: roundList().map(function (r) {
        var rec = roundRecord(p, r.id);
        var best = rec ? Math.max(0, wholeNumber(rec.best)) : 0;
        var of = rec ? Math.max(0, wholeNumber(rec.of)) : 0;
        return {
          id: r.id, title: r.title || r.id, best: best, of: of || (typeof r.count === "number" ? r.count : 0),
          plays: rec ? Math.max(0, wholeNumber(rec.plays)) : 0,
          percent: of ? Math.round((100 * best) / of) : 0,
          passed: roundPassed(p, r.id)
        };
      })
    };
  }

  FTT.Progress = {
    LEVELS: LEVELS,
    GARAGE: GARAGE,
    TAKINGS: TAKINGS,
    TIP_RATE: TIP_RATE,
    STARS_PER_GARAGE_ITEM: STARS_PER_GARAGE_ITEM,
    takingsFor: takingsFor,
    starsFor: starsFor,
    levelFor: levelFor,
    features: features,
    garage: garage,
    weekStats: weekStats,
    overall: overall,
    nextShift: nextShift,
    nextAfter: nextAfter,
    // Extras.
    SESSIONS: sessions,
    shiftsDone: shiftsDone,
    totalTakings: totalTakings,
    totalStars: totalStars,
    maxTakingsFor: maxTakingsFor,
    shiftState: shiftState,
    isDone: isDone,
    inProgress: inProgress,
    bestStars: bestStars,
    bestTakings: bestTakings,
    roundPassed: roundPassed,
    getShift: getShift,
    report: report
  };
})(typeof window !== "undefined" ? window : globalThis);
