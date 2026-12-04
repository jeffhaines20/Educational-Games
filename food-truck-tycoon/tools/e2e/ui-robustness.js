#!/usr/bin/env node
/*
 * Browser test: the game copes when things go wrong. Each case runs in a fresh browser.
 *
 *   node tools/e2e/ui-robustness.js            (Playwright; the ?editor=plain case also runs R
 *                                               from tools/.cache/webr when it is there)
 *   node tools/e2e/ui-robustness.js storage    (only the cases whose name contains "storage")
 *
 *   storage blocked    localStorage and sessionStorage throw: a warning offers the save code,
 *                      and the game plays on in memory
 *   file://            opened from disk with no network: title, new game, a quick question,
 *                      the plain editor and the till's RStudio fallback
 *   R unavailable      webR can't be downloaded: "R couldn't start", quick questions work, the
 *                      till's console says R isn't available, the till offers Try it in RStudio
 *                      (a script to download), Rosa's answer and "I've done it in RStudio" (no
 *                      takings), and the shift can be closed
 *   mock SCORM         an LMS (SCORM 1.2 API) on the page: no save slots, the learner's name,
 *                      score and status reach the LMS, settings without switching player or
 *                      importing a code, and the profile comes back from suspend_data
 *   ?hints=off         no "Ask Rosa" on any kind of item
 *   ?editor=plain      a plain text area (CodeMirror is never requested); Run and Check work
 *   compressing CDN    R from a server that sends webR's on-demand files brotli-compressed, as
 *                      jsDelivr does (the dev server's /webr-br/): saving a chart with png()
 *                      still works (the runner repairs the files; see LAZY_FILES in runner.js)
 *   corrupt save       an unreadable slot (cleared from the slots screen), a profile with
 *                      wrong types, and a garbled shift in progress
 *   missing content    a shift file 404s: a quiet notice names it, its shifts show as missing,
 *                      the rest plays normally
 *   missing engine     save.js 404s: the "truck won't start" screen names it
 *   every item, 360 px on a narrow touch phone: a till task opens on the task (no keyboard
 *                      popping up), and every shift's idea board and every item (unsolved and
 *                      solved) render with no horizontal scroll and WCAG AA text contrast
 * Most cases also check the colour contrast of what they show (L.contrastProblems).
 * Unexpected console errors fail a case. Answers come from the content, never from the page.
 */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const L = require("./lib");

function assert(cond, msg) { if (!cond) throw new Error(msg); }
const plain = (s) => String(s || "").replace(/\*\*|`|\*/g, "").replace(/\s+/g, " ").trim();

const C = L.content();
const FIRST = C.shifts()[0];
assert(FIRST, "the content has no shifts");
const firstOf = (shift, type) => shift.items.findIndex((x) => x.type === type);

const only = process.argv.slice(2).filter((a) => !a.startsWith("-")).map((a) => a.toLowerCase());
const results = [];

async function closeModals(page) {
  for (let i = 0; i < 4 && (await page.$(".modal-overlay")); i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(120);
  }
  await L.waitForModalGone(page);
}

/** Fail if any text on the page is below WCAG AA contrast (see L.contrastProblems). */
async function expectContrast(page, where) {
  await page.waitForTimeout(150);
  const bad = await L.contrastProblems(page, "body", 6);
  assert(!bad.length, "low contrast on " + where + ":\n" + bad.map((b) => "\"" + b.text + "\" " + b.ratio + ":1 (needs " + b.need + ":1) " + b.fg + " on " + b.bg + " [" + b.where + "]").join("\n"));
}

async function startFirstShift(page) {
  await L.openShift(page, FIRST.id);
  await L.startShift(page);
}

/** Solve items from the one on screen up to (not including) the first of `type`. */
async function solveUntil(page, shift, type) {
  for (let i = 0; i < shift.items.length; i++) {
    const cur = await L.currentItem(page);
    const item = shift.items.find((x) => x.id === cur.id);
    if (item.type === type) return item;
    await L.solveItem(page, item);
    await L.next(page);
    await page.waitForSelector(".item-stage .item[data-item]:not(.is-solved), .shift-close");
  }
  throw new Error("no " + type + " item in shift " + shift.id);
}

/** Run one case in its own browser. opts go to L.openGame; opts.allowErrors skips the error check. */
async function runCase(name, opts, fn) {
  if (only.length && !only.some((o) => name.toLowerCase().includes(o))) return;
  const t0 = Date.now();
  let game = null;
  try {
    game = await L.openGame(opts);
    await fn(game, game.page);
    if (!opts.allowErrors) assert(!game.errors.length, "console errors:\n" + game.errors.join("\n"));
    results.push({ name, ok: true });
    console.log("  ok   " + name + "  (" + ((Date.now() - t0) / 1000).toFixed(1) + " s)");
  } catch (err) {
    results.push({ name, ok: false, error: err.message });
    console.log("  FAIL " + name + "\n       " + String(err.message).split("\n").join("\n       "));
    if (game) {
      const file = path.join(os.tmpdir(), "ftt-robust-" + name.replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".png");
      try { await game.page.screenshot({ path: file, fullPage: true }); console.log("       screenshot: " + file); } catch (e) { /* ignore */ }
    }
  } finally {
    if (game) await game.close();
  }
}

async function main() {
  console.log("Food Truck Tycoon: robustness");

  // -------------------------------------------------------------------------------------
  await runCase("storage blocked", { blockStorage: true }, async (game, page) => {
    await page.waitForSelector("#notices .notice-warn");
    assert(/blocking saved games/.test(plain(await page.textContent("#notices .notice-warn"))), "the title warns that saving is blocked");
    await expectContrast(page, "the title with the storage warning");
    await L.newGame(page, "Robin");
    await page.waitForSelector("#notices .notice-warn button");
    await page.click("#notices .notice-warn button");
    await page.waitForSelector(".modal textarea.save-code");
    assert(/^FTT1\./.test(await page.inputValue(".modal textarea.save-code")), "the warning leads to a save code");
    await expectContrast(page, "the save code dialog");
    await closeModals(page);
    await startFirstShift(page);
    await L.solveItem(page, FIRST.items[0]);
    const saved = await page.evaluate((id) => { const r = FTT.Save.shiftRecord(id); return r && r.current && r.current.answers[0]; }, FIRST.id);
    assert(saved && saved.ok, "progress is kept in memory");
    await L.next(page);
    await page.waitForSelector('.item-stage .item[data-item="' + FIRST.items[1].id + '"]');
  });

  // -------------------------------------------------------------------------------------
  await runCase("file:// with no network", {
    file: true,
    routes: L.blockRoutes(/^https?:\/\//),
    expectFailures: [/https?:\/\//]
  }, async (game, page) => {
    assert((await page.evaluate(() => location.protocol)) === "file:", "opened from disk");
    await page.waitForSelector(".screen-title .btn-new");
    await L.newGame(page, "Kit", { customise: true });
    await startFirstShift(page);
    await L.solveItem(page, FIRST.items[0]);
    const till = await L.openAtItem(page, FIRST.id, firstOf(FIRST, "till"));
    await page.waitForSelector('.item-stage [data-editor="plain"] textarea.plain-input');
    assert(!(await page.$(".item-stage .CodeMirror")), "no CodeMirror without the network");
    await page.waitForSelector(".item-stage .till-fallback .fallback-box", { timeout: 60000 });
    await page.click(".item-stage .btn-fallback-done");
    await page.waitForSelector('.item-stage .item.is-solved[data-item="' + till.id + '"]');
    assert(/RStudio/.test(plain(await page.textContent(".item-nav .gained"))), "done in RStudio, with no takings");
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return ["Fredoka", "Inter", "JetBrains Mono"].filter((f) => document.fonts.check("16px \"" + f + "\""));
    });
    assert(fonts.length === 3, "the self-hosted fonts load from disk (loaded: " + fonts.join(", ") + ")");
  });

  // -------------------------------------------------------------------------------------
  await runCase("R unavailable", {
    routes: L.blockRoutes(L.WEBR_URLS),
    expectFailures: [L.WEBR_URLS, L.EDITOR_URLS]
  }, async (game, page) => {
    await L.newGame(page, "Lee");
    await startFirstShift(page);
    await page.waitForSelector('.shift-bar .rchip[data-status="failed"]', { timeout: 60000 });
    assert(/couldn't start/.test(plain(await page.textContent(".shift-bar .rchip"))), "the R chip says R couldn't start");
    await expectContrast(page, "a shift with R not started");
    const till = await solveUntil(page, FIRST, "till");
    await page.waitForSelector(".item-stage .till-fallback .fallback-box");
    await expectContrast(page, "the till's RStudio fallback");
    const consoleSays = plain(await page.textContent(".item-stage .console-body"));
    assert(/R isn't available in this browser/.test(consoleSays) && /Try it in RStudio/.test(consoleSays),
      "the console says R isn't available and points to Try it in RStudio: " + consoleSays);
    // Run is harmless.
    await page.click(".item-stage .btn-run");
    await page.waitForTimeout(300);
    assert(await page.$(".item-stage .till-fallback .fallback-box"), "the fallback stays after Run");
    // Try it in RStudio: a script to download.
    await page.click(".item-stage .btn-fallback-rstudio");
    await page.waitForSelector(".modal-rstudio .dl-buttons button");
    await expectContrast(page, "the Try it in RStudio dialog");
    const buttons = await page.$$(".modal-rstudio .dl-buttons button");
    assert(buttons.length === (till.files || []).length + 1, "a download for each data file and the script");
    const [download] = await Promise.all([page.waitForEvent("download"), buttons[buttons.length - 1].click()]);
    assert(/\.R$/.test(download.suggestedFilename()), "the script is an .R file: " + download.suggestedFilename());
    const script = fs.readFileSync(await download.path(), "utf8");
    const starterLine = String(till.starter || "").split("\n").map((s) => s.trim()).find((s) => s && !s.startsWith("#"));
    assert(!starterLine || script.includes(starterLine), "the script holds the starter code");
    await closeModals(page);
    await page.click(".item-stage .btn-fallback-answer");
    await page.waitForSelector(".item-stage .fallback-solution:not([hidden])");
    await expectContrast(page, "Rosa's answer in the fallback");
    await page.click(".item-stage .btn-fallback-done");
    await page.waitForSelector(".item-stage .item.is-solved");
    const st = await page.evaluate(({ id, i }) => FTT.Save.shiftRecord(id).current.answers[i], { id: FIRST.id, i: FIRST.items.indexOf(till) });
    assert(st && st.ok && st.rs === 1 && st.t === 0, "saved as done in RStudio with no takings: " + JSON.stringify(st));
    // The rest of the shift, tills included, can still be finished.
    await L.next(page);
    for (let i = 0; i < 20; i++) {
      await page.waitForSelector(".item-stage .item[data-item]:not(.is-solved), .shift-close");
      if (await page.$(".shift-close")) break;
      const cur = await L.currentItem(page);
      const item = FIRST.items.find((x) => x.id === cur.id);
      if (item.type === "till") {
        await page.waitForSelector(".item-stage .btn-fallback-done");
        await page.click(".item-stage .btn-fallback-done");
        await page.waitForSelector(".item-stage .item.is-solved");
      } else {
        await L.solveItem(page, item);
      }
      await L.next(page);
    }
    await page.waitForSelector(".shift-close");
    assert(await page.evaluate((id) => FTT.Save.shiftRecord(id).done, FIRST.id), "the shift is recorded as done");
  });

  // -------------------------------------------------------------------------------------
  await runCase("mock SCORM (1.2)", { init: L.scormMockScript() }, async (game, page) => {
    assert(await page.evaluate(() => FTT.Save.isScorm()), "the game found the LMS");
    assert(!(await page.$(".screen-title .btn-code")), "no save-code import in an LMS");
    if (await page.$(".screen-title .btn-continue")) {
      await page.click(".screen-title .btn-continue");
    } else {
      await page.click(".screen-title .btn-new");
      await page.waitForSelector(".modal-prompt input");
      assert((await page.inputValue(".modal-prompt input")) === "Ada", "the name comes from the LMS");
      await page.keyboard.press("Enter");
    }
    assert(!(await page.$(".screen-slots")), "no save slots in an LMS");
    await page.waitForSelector(".screen-setup .choice-standard");
    await page.click(".choice-standard");
    await page.waitForSelector(".screen-story .dlg-skip");
    await page.click(".dlg-skip");
    await page.waitForSelector(".screen-lot");
    assert(/^Ada\b/.test(await page.evaluate(() => FTT.Save.current().name)), "the profile has the learner's name");
    await L.recordShifts(page, [FIRST.id]);
    await page.evaluate(() => FTT.Save.flush && FTT.Save.flush());
    const lms = await page.evaluate(() => JSON.parse(JSON.stringify(window.__lms)));
    const total = C.SESSIONS ? C.SESSIONS.length : 16;
    assert(lms.data["cmi.core.score.raw"] === String(Math.round(100 / total)), "score reaches the LMS: " + lms.data["cmi.core.score.raw"]);
    assert(lms.data["cmi.core.lesson_status"] === "incomplete", "status is incomplete: " + lms.data["cmi.core.lesson_status"]);
    assert(lms.data["cmi.suspend_data"] && lms.data["cmi.suspend_data"].length <= 4096, "the profile is in suspend_data");
    assert(lms.commits >= 1, "a finished shift is committed");
    await page.click(".topbar .btn-settings");
    await page.waitForSelector(".modal .btn-save-code");
    await expectContrast(page, "settings in an LMS");
    assert(!(await page.$(".modal .btn-switch-player")), "no switching player in an LMS");
    assert(!(await page.$(".modal .btn-use-code")), "no importing a save code in an LMS");
    await closeModals(page);
    // Next launch, with this browser's copy gone: the profile comes back from the LMS.
    await page.evaluate(() => { localStorage.clear(); });
    await page.reload();
    await page.waitForSelector(".screen-title .btn-continue");
    assert(/Ada/.test(plain(await page.textContent(".screen-title .btn-continue"))), "Continue as the learner");
    assert(!(await page.$(".screen-title .btn-new")), "no new game while the course has one");
    await page.click(".screen-title .btn-continue");
    await page.waitForSelector(".screen-lot");
    assert(await page.evaluate((id) => (FTT.Save.shiftRecord(id) || {}).done, FIRST.id), "the finished shift came back from suspend_data");
  });

  // -------------------------------------------------------------------------------------
  await runCase("?hints=off", { query: "?hints=off", expectFailures: [L.EDITOR_URLS] }, async (game, page) => {
    assert(await page.evaluate(() => FTT.config.hints === false), "hints are off in the config");
    await L.newGame(page, "Mo");
    const checked = [];
    for (const type of ["choice", "truefalse", "till", "bug"]) {
      const shift = C.shifts().find((s) => s.items.some((x) => x.type === type && (x.hints || []).length));
      if (!shift) continue;
      const item = await L.openAtItem(page, shift.id, shift.items.findIndex((x) => x.type === type && (x.hints || []).length));
      await page.waitForTimeout(100);
      assert(!(await page.$(".item-stage .btn-hint, .item-stage .hint-list")), "no Ask Rosa on " + item.id + " (" + type + ")");
      checked.push(type);
    }
    assert(checked.length >= 3, "items with hints were checked: " + checked.join(", "));
  });

  // -------------------------------------------------------------------------------------
  await runCase("?editor=plain", { query: "?editor=plain" }, async (game, page) => {
    await L.newGame(page, "Ash");
    const till = await L.openAtItem(page, FIRST.id, firstOf(FIRST, "till"));
    await page.waitForSelector('.item-stage [data-editor="plain"] textarea.plain-input');
    assert(!(await page.$(".item-stage .CodeMirror")), "no CodeMirror");
    await page.click(".topbar .btn-settings");
    await page.waitForSelector('.modal input[data-setting="plainEditor"]');
    assert(await page.isChecked('.modal input[data-setting="plainEditor"]'), "settings show the plain editor as on");
    await closeModals(page);
    if (L.hasLocalWebR()) {
      assert(await L.waitForR(page), "R is ready");
      await page.fill(".item-stage textarea.plain-input", till.solution);
      await page.click(".item-stage .btn-check");
      await L.waitIdle(page);
      await page.waitForSelector(".item-stage .item.is-solved", { timeout: 60000 });
    } else {
      console.log("       (no tools/.cache/webr: Run and Check not tried)");
    }
    assert(!game.requests.some((u) => /codemirror/i.test(u)), "CodeMirror was never downloaded");
  });

  // -------------------------------------------------------------------------------------
  // jsDelivr sends webR's on-demand files (the cairo library behind png() and its fonts)
  // brotli-compressed, with the compressed length, which webR takes as each file's size; the
  // dev server's /webr-br/ does the same. Without the runner's repair, png() can't load cairo.
  const isPngTill = (x) => x.type === "till" && /\bpng\(/.test(x.solution || "");
  const PANEL = C.shifts().find((s) => s.items.some(isPngTill));
  await runCase("compressing CDN: png() still works", {
    localWebR: false,
    config: { webr: { urls: ["/webr-br/"] } }
  }, async (game, page) => {
    if (!L.hasLocalWebR()) { console.log("       (no tools/.cache/webr: not tried)"); return; }
    assert(PANEL, "a till task saves a chart with png()");
    await L.newGame(page, "Kit");
    const till = await L.openAtItem(page, PANEL.id, PANEL.items.findIndex(isPngTill));
    assert(await L.waitForR(page), "R is ready");
    await L.setCode(page, till.solution);
    await page.click(".item-stage .btn-check");
    await L.waitIdle(page);
    const shown = plain(await page.textContent(".item-stage .console-transcript"));
    assert(!/cairo|Warning/.test(shown), "png() worked; the console shows: " + shown.slice(0, 400));
    await page.waitForSelector(".item-stage .item.is-solved", { timeout: 60000 });
    assert(game.requests.some((u) => /\/webr-br\/vfs\//.test(u)), "the on-demand files came from /webr-br/");
  });

  // -------------------------------------------------------------------------------------
  const garbled = {
    v: 1, name: 42, truck: { paint: "neon-pink", body: 7, awning: ["x"] },
    seen: { intro: true, truck: true }, settings: { textSize: {}, sound: "loud" },
    shifts: {
      [FIRST.id]: { done: "yes", bestStars: 99, current: { v: 1, phase: "items", item: 99, salt: "x", answers: ["x", null, { s: "lots", w: "nope", wl: 3, sty: "bad", ok: "yes" }, [1, 2]] } },
      "9.9": { done: true }
    },
    rounds: "none", drafts: { [FIRST.id + "/" + FIRST.items[firstOf(FIRST, "till")].id]: 12 }
  };
  await runCase("corrupt save", {
    expectFailures: [L.EDITOR_URLS],
    init: "(() => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');" +
      "localStorage.setItem('food-truck-tycoon:slot:0', '{not json');" +
      "localStorage.setItem('food-truck-tycoon:slot:1', " + JSON.stringify(JSON.stringify(garbled)) + ");" +
      "localStorage.setItem('food-truck-tycoon:lastSlot', '0'); })();"
  }, async (game, page) => {
    // Continue skips the unreadable slot and offers the readable one.
    await page.waitForSelector(".screen-title .btn-continue");
    await page.click(".screen-title .btn-new");
    await page.waitForSelector(".screen-slots .slot-card.is-damaged");
    assert(/Unreadable save/.test(plain(await page.textContent(".slot-card.is-damaged"))), "the damaged slot says so");
    assert(await page.$(".screen-slots .slot-card.is-empty"), "an empty slot is still offered");
    await expectContrast(page, "the slots screen with a damaged slot");
    await page.click(".slot-card.is-damaged button");
    await page.waitForSelector(".modal-confirm .btn-danger");
    await expectContrast(page, "the delete confirmation");
    await page.click(".modal-confirm .btn-danger");
    await page.waitForFunction(() => !document.querySelector(".slot-card.is-damaged"));
    assert(await page.evaluate(() => localStorage.getItem("food-truck-tycoon:slot:0") === null), "clearing removes the damaged data");
    await page.evaluate(() => FTT.UI.app.go("title"));
    await page.click(".screen-title .btn-continue");
    await page.waitForSelector(".screen-lot");
    const p = await page.evaluate(() => FTT.Save.current());
    assert(typeof p.name === "string" && p.name.length, "the profile's name was replaced: " + p.name);
    // The garbled shift in progress opens on a real item.
    await L.openShift(page, FIRST.id);
    if (await page.$(".btn-start-shift")) await L.startShift(page);
    await page.waitForSelector(".item-stage .item[data-item]");
    const counter = plain(await page.textContent(".item-stage .item-counter"));
    assert(new RegExp("^\\d+ of " + FIRST.items.length + "$").test(counter), "a real item is shown: " + counter);
    await page.evaluate(() => FTT.UI.app.go("lot"));
    await page.evaluate(() => FTT.UI.app.go("garage"));
    await page.waitForSelector(".screen-garage");
  });

  // -------------------------------------------------------------------------------------
  const dropped = "js/content/w3-whole-table.js";
  const droppedShifts = C.shifts().filter((s) => /^3\./.test(s.id)).map((s) => s.id);
  await runCase("missing content file", {
    routes: [{ url: "**/" + dropped, handler: (route) => route.fulfill({ status: 404, body: "not found" }) }],
    expectFailures: [/w3-whole-table\.js/, L.EDITOR_URLS]
  }, async (game, page) => {
    const notice = plain(await page.textContent("#notices"));
    assert(notice.includes(path.basename(dropped)), "the notice names the missing file: " + notice);
    await L.newGame(page, "Dee");
    for (const id of droppedShifts) {
      assert(!(await page.evaluate((sid) => !!FTT.content.shift(sid), id)), "shift " + id + " is not registered");
    }
    const missingCards = await page.$$eval(".shift-card.is-missing", (els) => els.length);
    assert(missingCards >= droppedShifts.length, "the lot shows the missing shifts (" + missingCards + ")");
    await expectContrast(page, "the lot with missing shifts");
    await startFirstShift(page);
    await L.solveItem(page, FIRST.items[0]);
    await page.evaluate(() => FTT.UI.app.go("report"));
    await page.waitForSelector(".report-sheet");
    await page.evaluate(() => FTT.UI.app.go("garage"));
    await page.waitForSelector(".screen-garage");
  });

  // -------------------------------------------------------------------------------------
  await runCase("missing engine file", {
    allowErrors: true,
    routes: [{ url: "**/js/engine/save.js", handler: (route) => route.fulfill({ status: 404, body: "not found" }) }]
  }, async (game, page) => {
    await page.waitForSelector(".screen-fatal");
    assert(/save\.js/.test(plain(await page.textContent(".screen-fatal"))), "the fatal screen names save.js");
    await expectContrast(page, "the fatal screen");
    const pageErrors = game.allErrors.filter((e) => e.startsWith("pageerror"));
    assert(!pageErrors.length, "no uncaught errors:\n" + pageErrors.join("\n"));
  });

  // -------------------------------------------------------------------------------------
  await runCase("every item, 360 px", {
    viewport: { width: 360, height: 740 },
    contextOptions: { isMobile: true, hasTouch: true },
    expectFailures: [L.EDITOR_URLS]
  }, async (game, page) => {
    await L.newGame(page, "Pat");
    // A touch-first phone: opening a till task must not pop up the keyboard over the task.
    await L.openAtItem(page, FIRST.id, firstOf(FIRST, "till"));
    await page.waitForTimeout(100);
    assert(await page.evaluate(() => matchMedia("(hover: none) and (pointer: coarse)").matches), "the phone is touch-first");
    assert(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains("item-prompt")),
      "on a phone the till task opens on the task, not in the editor");
    const problems = [];
    const overflow = async (what) => {
      const over = await L.horizontalOverflow(page);
      if (over > 0) problems.push(what + ": " + over + " px too wide");
    };
    const contrast = async (what) => {
      const bad = await L.contrastProblems(page, "#main", 4);
      if (bad.length) problems.push(what + ": low contrast " + bad.map((b) => "\"" + b.text + "\" " + b.ratio + ":1 " + b.fg + " on " + b.bg + " [" + b.where + "]").join("; "));
    };
    let count = 0;
    for (const shift of C.shifts()) {
      await page.evaluate((id) => FTT.UI.app.go("shift", { id, restart: true }), shift.id);
      await page.waitForSelector('.screen-shift[data-shift="' + shift.id + '"] .btn-start-shift');
      await overflow("shift " + shift.id + " idea board");
      await contrast("shift " + shift.id + " idea board");
      for (let i = 0; i < shift.items.length; i++) {
        const item = await L.openAtItem(page, shift.id, i);
        assert(!(await page.$(".screen-error")), "shift " + shift.id + " item " + item.id + " couldn't be shown");
        const what = "shift " + shift.id + " " + item.id + " (" + item.type + ")";
        await overflow(what);
        await contrast(what);
        if (item.type !== "till") {
          await L.solveItem(page, item);
          await overflow(what + ", solved");
          await contrast(what + ", solved");
        }
        count++;
      }
      await page.evaluate((id) => FTT.Save.clearShiftProgress(id), shift.id);
    }
    assert(!problems.length, "at 360 px:\n" + problems.join("\n"));
    assert(count === C.shifts().reduce((n, s) => n + s.items.length, 0), "every item was opened");
  });

  const bad = results.filter((r) => !r.ok);
  console.log(bad.length ? "\nFAILED: " + bad.length + " of " + results.length + " cases." : "\nAll " + results.length + " cases passed.");
  process.exit(bad.length ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
