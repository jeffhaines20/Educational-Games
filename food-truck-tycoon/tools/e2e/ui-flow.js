#!/usr/bin/env node
/*
 * Browser test: the whole player journey, with real R (webR from tools/.cache/webr).
 *
 *   node tools/e2e/ui-flow.js                 (needs: bash tools/fetch_webr.sh, and Playwright)
 *   node tools/e2e/ui-flow.js --shots DIR     (also saves screenshots of the main screens to DIR)
 *
 * New game → customise the truck → intro → the lot → shift 2.3 with right and wrong answers,
 * a hint (costs the tip, not a strike), Show me, a till task (Run, a failed Check marked out
 * of date by an edit, a passing Check, the style reminder) and the What breaks bug → reload
 * mid-shift and carry on → close with the strikes explained and the feature unlocked →
 * garage → a practice round (reloaded halfway and carried on) → settings (save code export
 * and import, text size, motion) →
 * a second save slot with the standard truck → the lot with every feature → responsive pass at
 * 1440×900, 1024×768 and 390×844 (no horizontal scroll). Each screen on the way gets a WCAG AA
 * colour-contrast check (L.contrastProblems). Any console error fails the test.
 * Answers come from the content (tools/validate_content.js), never from the page.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const L = require("./lib");

const SHIFT = "2.3";
const args = process.argv.slice(2);
const shotsAt = args.indexOf("--shots");
const SHOTS = shotsAt >= 0 ? path.resolve(args[shotsAt + 1] || "e2e-shots") : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

function assert(cond, msg) { if (!cond) throw new Error(msg); }
const plain = (s) => String(s || "").replace(/\*\*|`|\*/g, "").replace(/\s+/g, " ").trim();

/** Text below WCAG AA contrast, per screen checked (see L.contrastProblems). */
const contrastIssues = [];
async function checkContrast(page, name) {
  const bad = await L.contrastProblems(page, "body", 8);
  if (bad.length) {
    contrastIssues.push(name + ": " + bad.map((b) => "\"" + b.text + "\" " + b.ratio + ":1 (needs " + b.need + ":1) " + b.fg + " on " + b.bg + " [" + b.where + "]").join("; "));
  }
}

/** Every screen worth a screenshot also gets a contrast check (screenshots only with --shots). */
async function shot(page, name, opts = {}) {
  await page.waitForTimeout(opts.wait || (SHOTS ? 350 : 200));
  await checkContrast(page, name);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: !!opts.full });
}

/** The saved state of item `index` of the shift in progress (what the UI persisted). */
async function savedItem(page, shiftId, index) {
  return page.evaluate(({ id, i }) => {
    const r = FTT.Save.shiftRecord(id);
    return r && r.current && r.current.answers ? r.current.answers[i] || null : null;
  }, { id: shiftId, i: index });
}

async function gainedText(page) {
  await page.waitForSelector(".item-nav .gained");
  return plain(await page.textContent(".item-nav .gained"));
}

async function expectItem(page, id) {
  await page.waitForSelector('.item-stage .item[data-item="' + id + '"]', { timeout: 10000 });
}

async function overflowReport(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    document.querySelectorAll("body *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= vw + 1) return;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if ((ox === "auto" || ox === "hidden" || ox === "scroll" || ox === "clip") && p.getBoundingClientRect().right <= vw + 1) return;
      }
      out.push(el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : "") + " (right " + Math.round(r.right) + ")");
    });
    return out.slice(0, 6);
  });
}

async function main() {
  if (!L.hasLocalWebR()) {
    console.error("webR isn't in tools/.cache/webr — run: bash tools/fetch_webr.sh");
    process.exit(2);
  }
  const C = L.content();
  const shift = C.shift(SHIFT);
  assert(shift, "content has no shift " + SHIFT);
  const items = shift.items;
  const idx = (id) => items.findIndex((x) => x.id === id);
  const byType = (type, kind) => items.filter((x) => x.type === type && (!kind || x.kind === kind));

  // The code editor comes from cdnjs; offline, the till falls back to a plain text area.
  const game = await L.openGame({ expectFailures: [L.EDITOR_URLS] });
  const { page } = game;
  const results = [];
  let failed = false;

  async function closeModals() {
    for (let i = 0; i < 4 && (await page.$(".modal-overlay")); i++) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(120);
    }
    await L.waitForModalGone(page);
  }

  async function step(name, fn) {
    if (failed) { results.push({ name, status: "skipped" }); return; }
    const t0 = Date.now();
    try {
      await fn();
      results.push({ name, status: "ok", ms: Date.now() - t0 });
      console.log("  ok   " + name + "  (" + ((Date.now() - t0) / 1000).toFixed(1) + " s)");
    } catch (err) {
      failed = true;
      results.push({ name, status: "FAILED", error: err.message });
      console.log("  FAIL " + name + "\n       " + String(err.message).split("\n").join("\n       "));
      try { await page.screenshot({ path: path.join(SHOTS || require("os").tmpdir(), "ftt-flow-failure.png"), fullPage: true }); } catch (e) { /* ignore */ }
    }
  }

  console.log("Food Truck Tycoon: UI flow (" + game.url + ")");

  // ---------------------------------------------------------------------------------------
  await step("title screen", async () => {
    await page.waitForSelector(".screen-title .btn-new");
    assert(!(await page.$(".btn-continue")), "a fresh browser shows no Continue button");
    assert(/Food Truck Tycoon/.test(await page.title()), "page title names the game");
    const missing = L.missingContentFiles();
    if (missing.length) {
      const notice = plain(await page.textContent("#notices"));
      assert(missing.some((m) => notice.includes(path.basename(m))), "a quiet notice names the missing content file(s): " + missing.join(", "));
    }
    await shot(page, "01-title");
  });

  await step("new game: name, then customise the truck", async () => {
    await page.click(".btn-new");
    await page.waitForSelector(".modal-prompt input");
    await page.fill(".modal-prompt input", "Sam Rivera");
    await page.keyboard.press("Enter");
    await page.waitForSelector(".screen-setup .choice-custom");
    await shot(page, "02-truck-setup");
    await page.click(".choice-custom");
    await page.waitForSelector(".customiser");
    await page.fill(".cz-name input", "Taco Time");
    for (const [group, value] of [["paint", "sky"], ["awning", "dots"], ["sticker", "taco"], ["body", "stepvan"]]) {
      await page.click(".cz-group-" + group + ' input[value="' + value + '"] + label');
    }
    await page.waitForSelector('.customiser .cz-preview-wrap svg[data-paint="sky"][data-body="stepvan"]');
    const lockedGarage = await page.$$eval(".cz-group-paint input", (els) => els.map((e) => e.value));
    assert(!lockedGarage.includes("gold"), "garage paints are not offered before they are earned");
    await shot(page, "03-customise");
    await page.click(".btn-open-business");
    await page.waitForSelector(".screen-story");
    const truck = await page.evaluate(() => FTT.Save.current().truck);
    assert(truck.name === "Taco Time" && truck.paint === "sky" && truck.awning === "dots" && truck.sticker === "taco" && truck.body === "stepvan",
      "the customised truck is saved: " + JSON.stringify(truck));
  });

  await step("intro story, read to the end", async () => {
    assert(await page.$(".screen-story .dlg-next"), "the story has a Next button");
    for (let i = 0; i < 30 && (await page.$(".screen-story")); i++) {
      await page.click(".dlg-next");
      await page.waitForTimeout(40);
    }
    await page.waitForSelector(".screen-lot");
    assert(await page.evaluate(() => FTT.Save.hasSeen("intro")), "the intro is marked as seen");
  });

  await step("the lot", async () => {
    assert(plain(await page.textContent(".pc-name")) === "Sam Rivera", "the player card shows the name");
    assert(await page.$('.lot-truck svg[data-paint="sky"][data-body="stepvan"]'), "the lot shows the customised truck");
    const first = C.shifts()[0].id;
    const label = plain(await page.textContent(".btn-next-shift"));
    assert(label.includes("Next shift: " + first), "the big button offers the first shift (" + first + "): " + label);
    assert(await page.$('.lot-truck svg .feat-locked[data-feature="' + C.featureForShift(first).id + '"]'), "the next feature is outlined on the truck");
    assert(await page.$('.shift-card[data-shift="' + SHIFT + '"]'), "shift " + SHIFT + " has a card");
    for (const id of C.SESSIONS) {
      if (!C.shift(id)) assert(await page.$('.shift-card[data-shift="' + id + '"].is-missing'), "missing shift " + id + " is shown as not available");
    }
    await shot(page, "04-lot-early");
    await page.click('.shift-card[data-shift="' + SHIFT + '"]');
    await page.waitForSelector('.screen-shift[data-shift="' + SHIFT + '"] .btn-start-shift');
  });

  await step("shift " + SHIFT + ": the situation and today's idea", async () => {
    assert(plain(await page.textContent(".ticket-title")) === shift.title, "the ticket shows the shift title");
    assert(await page.$(".idea-board .cb-title"), "the chalkboard shows today's idea");
    assert(await page.$(".idea-board .console-transcript, .idea-board .snippet"), "the idea has an example");
    await shot(page, "05-shift-idea");
    await L.startShift(page);
    assert(plain(await page.textContent(".item-counter")).startsWith("1 of " + items.length), "the counter says 1 of " + items.length);
  });

  // q1 — wrong, then right
  const quick = items.slice(0, idx(byType("till")[0].id)).filter((x) => x.type === "choice" || x.type === "truefalse");
  assert(quick.length >= 4, "shift " + SHIFT + " has at least 4 quick questions before its first till task");
  const [qa, qb, qc, qd] = quick;

  await step("quick question: a wrong answer, then the right one", async () => {
    await expectItem(page, qa.id);
    const wrong = await L.freshWrongValue(page);
    await L.pick(page, wrong);
    await page.waitForSelector(".item-stage .feedback-bad");
    assert(await page.$('.item-stage .option.is-wrong[data-value="' + wrong + '"]'), "the wrong pick is marked");
    if (SHOTS && qa.kind === "predict") await shot(page, "06-predict-wrong", { full: true });
    await L.pickCorrect(page);
    await page.waitForSelector(".item-stage .item.is-solved .feedback-ok");
    const st = await savedItem(page, SHIFT, idx(qa.id));
    assert(st && st.ok && st.s === 1 && st.id === qa.id, "one strike is saved for the wrong answer, with the item's id: " + JSON.stringify(st));
    assert((await gainedText(page)) === "+$10 (no tip after a strike)", "a solve with a strike earns $10 and says why there's no tip");
    await shot(page, "07-predict-feedback", { full: true });
    await L.next(page);
  });

  await step("quick question: ask Rosa for a hint", async () => {
    await expectItem(page, qb.id);
    assert(qb.hints && qb.hints.length, qb.id + " has hints");
    const note = plain(await page.textContent(".item-stage .hint-note"));
    assert(/tip/.test(note) && !/strike/.test(note), "Ask Rosa says a hint costs the tip, not a strike: " + note);
    await page.click(".item-stage .btn-hint");
    await page.waitForSelector(".item-stage .hint-list .rosa-says");
    const hint = plain(await page.textContent(".item-stage .hint-list .rosa-says"));
    assert(hint.includes(plain(qb.hints[0]).slice(0, 24)), "the first hint is shown: " + hint);
    await L.pickCorrect(page);
    await page.waitForSelector(".item-stage .item.is-solved");
    const st = await savedItem(page, SHIFT, idx(qb.id));
    assert(st.h === 1 && st.s === 0, "a hint is not a strike: " + JSON.stringify(st));
    assert((await gainedText(page)) === "+$10 (no tip after a hint)", "a hint costs the tip");
    await L.next(page);
  });

  await step("quick question: two wrong answers, then Show me", async () => {
    await expectItem(page, qc.id);
    await L.pick(page, await L.freshWrongValue(page));
    await page.waitForSelector(".item-stage .feedback-bad");
    assert(!(await page.$(".item-stage .btn-showme")), "Show me waits for a second wrong answer");
    await L.pick(page, await L.freshWrongValue(page));
    await page.waitForSelector(".item-stage .btn-showme");
    await page.click(".item-stage .btn-showme");
    await page.waitForSelector('.item-stage .option.is-shown[data-correct="1"]');
    assert(plain(await page.textContent(".item-stage .option.is-shown .opt-state")) === "Right answer", "the shown answer is labelled");
    await L.pickCorrect(page);
    await page.waitForSelector(".item-stage .item.is-solved");
    const st = await savedItem(page, SHIFT, idx(qc.id));
    assert(st.s === 3 && st.sm === 1, "two wrong answers and Show me are three strikes: " + JSON.stringify(st));
    await L.next(page);
  });

  await step("quick question: right first time earns a tip", async () => {
    await expectItem(page, qd.id);
    await L.pickCorrect(page);
    await page.waitForSelector(".item-stage .item.is-solved");
    assert((await gainedText(page)) === "+$15 ($10 and a $5 tip)", "a clean solve earns $15 with the tip");
    await L.next(page);
  });

  const till = byType("till")[0];
  await step("till task: Run, a failed Check, a passing Check and the style reminder", async () => {
    await expectItem(page, till.id);
    assert(await L.waitForR(page), "R starts (webR from tools/.cache/webr)");
    assert(plain(await page.textContent(".item-stage .rchip")).includes("R ready"), "the R chip says R ready");
    // Run the starter with its blank: a gentle message, no strike.
    await page.click(".item-stage .btn-run");
    await L.waitIdle(page);
    assert(plain(await page.textContent(".item-stage .console-body")).includes("blank"), "running a ___ blank says so");
    // Run a wrong answer: real output in the console, still no strike.
    const wrongCode = till.starter.replace("___", "nrow(orders)");
    await L.setCode(page, wrongCode);
    await page.click(".item-stage .btn-run");
    await L.waitIdle(page);
    await page.waitForSelector(".item-stage .console-body .c-in");
    let st = await savedItem(page, SHIFT, idx(till.id));
    assert(!st || !st.s, "Run never costs a strike: " + JSON.stringify(st));
    // Check it: a failed check is a strike, with the check's own message.
    await page.click(".item-stage .btn-check");
    await L.waitIdle(page);
    await page.waitForSelector(".item-stage .feedback-bad");
    const failText = plain(await page.textContent(".item-stage .feedback-bad"));
    const expected = till.checks.filter((c) => c.fail).map((c) => plain(c.fail));
    assert(expected.some((t) => failText.includes(t.slice(0, 20))), "the failed check explains itself: " + failText);
    st = await savedItem(page, SHIFT, idx(till.id));
    assert(st && st.s === 1 && st.fc === 1, "a failed Check is one strike: " + JSON.stringify(st));
    // The right answer, written with = instead of <-: it passes, and Rosa mentions <-.
    const withEquals = till.solution.replace(/^(\s*[A-Za-z_.][A-Za-z0-9_.]*)\s*<-\s*/m, "$1 = ");
    assert(withEquals !== till.solution, "the solution has an assignment to rewrite with =");
    await L.setCode(page, withEquals);
    // Editing the script marks the failed verdict as out of date (it's about the old script).
    await page.waitForSelector(".item-stage .feedback-bad.is-stale .feedback-stale-note");
    await page.click(".item-stage .btn-check");
    await L.waitIdle(page);
    await page.waitForSelector(".item-stage .item.is-solved .feedback-ok", { timeout: 60000 });
    const reminder = plain(await page.textContent(".item-stage .style-holder"));
    assert(reminder.includes("<-"), "Rosa's style reminder mentions <-: " + reminder);
    assert((await gainedText(page)) === "+$30 (no tip after a strike)", "a till solve with a strike earns $30");
    // The script is kept as a draft (written a moment after the last edit).
    await page.waitForFunction(({ k, code }) => FTT.Save.draft(k) === code, { k: SHIFT + "/" + till.id, code: withEquals }, { timeout: 3000 })
      .catch(() => { throw new Error("the script is saved as a draft"); });
    await shot(page, "08-till-console", { full: true });
    await L.next(page);
  });

  const afterTill = items[idx(till.id) + 1];
  await step("reload mid-shift, then carry on from the lot", async () => {
    await expectItem(page, afterTill.id);
    await page.reload();
    await page.waitForSelector(".screen-title .btn-continue");
    assert(plain(await page.textContent(".btn-continue")).includes("Sam"), "Continue names the player");
    await page.click(".btn-continue");
    await page.waitForSelector(".screen-lot");
    const label = plain(await page.textContent(".btn-next-shift"));
    assert(label.includes("Carry on: shift " + SHIFT), "the lot offers to carry on: " + label);
    await page.click(".btn-next-shift");
    await expectItem(page, afterTill.id);
    const counter = plain(await page.textContent(".item-counter"));
    assert(counter.startsWith((idx(afterTill.id) + 1) + " of " + items.length), "the shift resumes where it was: " + counter);
    assert((await page.$$(".sb-dot.is-done")).length === idx(afterTill.id), "earlier items stay done");
    await page.waitForSelector("#toast-root .toast");
  });

  await step("What breaks: an error message question", async () => {
    const item = items[idx(afterTill.id)];
    if (item.type === "choice") {
      await page.waitForSelector(".item-stage .breaks-panel .breaks-head");
      if (item.kind === "message") assert(await page.$(".item-stage .breaks-panel .console-transcript"), "the error output is shown up front");
      await shot(page, "09-what-breaks", { full: true });
      await L.pickCorrect(page);
      await page.waitForSelector(".item-stage .item.is-solved");
      if (item.fixed) await page.waitForSelector(".item-stage .fixed-pair");
      await L.next(page);
    } else {
      await L.solveItem(page, item);
      await L.next(page);
    }
  });

  await step("the rest of the shift up to Barry's script", async () => {
    for (let i = 0; i < items.length; i++) {
      const cur = await L.currentItem(page);
      if (!cur || cur.type === "bug") break;
      await L.solveItem(page, items.find((x) => x.id === cur.id));
      await L.next(page);
      await page.waitForSelector(".shift-close, .item-stage .item[data-item]:not(.is-solved)");
    }
    await page.waitForSelector(".item-stage .item-bug");
  });

  const bug = byType("bug")[0];
  await step("What breaks: find and fix Barry's line", async () => {
    await page.waitForSelector(".item-stage .bug-story");
    const lines = bug.code.split("\n").length;
    assert((await page.$$(".item-stage .code-line-pick")).length === lines, "every line of Barry's script can be picked");
    const wrongLine = bug.broken === 1 ? 2 : 1;
    await page.click('.item-stage .code-line-pick[data-line="' + wrongLine + '"]');
    await page.waitForSelector(".item-stage .feedback-bad");
    await shot(page, "10-bug-step1", { full: true });
    await page.click('.item-stage .code-line-pick[data-line="' + bug.broken + '"]');
    await page.waitForSelector(".item-stage .bug-step .option");
    assert((await page.$$(".item-stage .bug-step .option")).length === bug.fixes.length, "every fix is offered");
    const wrongFix = await page.$('.item-stage .bug-step .option:not([data-correct])');
    if (wrongFix) {
      await wrongFix.click();
      await page.waitForSelector('.item-stage .bug-step .option.is-wrong');
    }
    await L.pickCorrect(page, ".item-stage .bug-step");
    await page.waitForSelector(".item-stage .item.is-solved .fixed-pair");
    await shot(page, "11-bug-fixed", { full: true });
  });

  const feature = C.featureForShift(SHIFT);
  await step("close the shift: stars, takings and the new feature", async () => {
    const before = await page.evaluate(() => FTT.Save.current().shifts);
    assert(!before[SHIFT] || !before[SHIFT].done, "the shift isn't done before closing");
    // What the close should say about strikes, from the answers saved so far.
    const answers = (before[SHIFT].current.answers || []).filter(Boolean);
    const count = (f) => answers.reduce((n, a) => n + f(a), 0);
    const wrong = count((a) => (a.w || []).length + (a.wl || []).length);
    const failedChecks = count((a) => a.fc || 0);
    const showMe = count((a) => (a.sm ? 1 : 0) + (a.sm2 ? 1 : 0));
    const hints = count((a) => a.h || 0);
    const strikes = wrong + failedChecks + showMe;
    const pl = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    const expected = pl(strikes, "strike") + ": " + [wrong && pl(wrong, "wrong pick"), failedChecks && pl(failedChecks, "failed Check"), showMe && (showMe === 1 ? "1 Show me" : showMe + " uses of Show me")].filter(Boolean).join(", ") + ".";
    assert(strikes > 0 && hints === 1, "the shift so far has strikes and one hint: " + JSON.stringify(answers));
    await page.click(".btn-next-item");
    await page.waitForSelector(".shift-close .close-card");
    const said = plain(await page.textContent(".close-strikes"));
    assert(said === expected, "the close explains the strikes: \"" + said + "\" (expected \"" + expected + "\")");
    const rule = plain(await page.textContent(".close-rule"));
    assert(rule.includes("A shift with no strikes earns 3 stars") && rule.includes("You asked Rosa for 1 hint: hints cost tips, never stars."), "the close says what earns more stars and that hints don't cost them: " + rule);
    const stars = await page.evaluate(({ s, n }) => FTT.Progress.starsFor(s, n), { s: strikes, n: items.length });
    const featureText = plain(await page.textContent(".close-feature"));
    assert(featureText.includes(feature.name), "the close names the new feature: " + featureText);
    assert(await page.$('.close-truck svg [data-feature="' + feature.id + '"]'), "the close shows the feature on the truck");
    const rec = await page.evaluate((id) => FTT.Save.shiftRecord(id), SHIFT);
    assert(rec.done && !rec.current, "the shift is recorded as done and its progress cleared");
    assert(rec.bestStars === stars, "the stars count strikes but not hints (" + stars + "): " + JSON.stringify(rec));
    const chip = plain(await page.textContent(".topbar .chip-takings .chip-value"));
    assert(chip !== "$0", "the top bar shows the new takings: " + chip);
    await shot(page, "12-close", { wait: 2600 });
    assert(await page.$(".close-actions .btn-next-shift"), "the close offers the next shift");
    await page.click(".close-actions .btn-to-lot");
    await page.waitForSelector(".screen-lot");
    assert(await page.$('.lot-truck svg .feat[data-feature="' + feature.id + '"]'), "the lot truck shows the new feature");
  });

  await step("garage: change the sticker; locked items stay locked", async () => {
    await page.click('.topbar .nav-btn[data-screen="garage"]');
    await page.waitForSelector(".screen-garage .customiser");
    assert(await page.$eval('.cz-group-paint input[value="gold"]', (el) => el.disabled), "gold paint is locked with few stars");
    await page.click('.cz-group-sticker input[value="coffee"] + label');
    await page.waitForFunction(() => FTT.Save.current().truck.sticker === "coffee", null, { timeout: 3000 });
    await shot(page, "13-garage", { full: true });
    await page.click('.topbar .nav-btn[data-screen="lot"]');
    await page.waitForSelector(".screen-lot");
  });

  await step("practice round: play, review and unlock", async () => {
    const round = C.ROUNDS.find((r) => C.roundPool(r.id).length >= 4);
    assert(round, "a practice round has enough questions");
    await page.click('.round-card[data-round="' + round.id + '"] .btn-round-start');
    await page.waitForSelector(".btn-start-round");
    await page.click(".btn-start-round");
    const where = () => page.$eval(".round-play", (el) => el.getAttribute("data-shift") + "/" + el.getAttribute("data-item"));
    let n = 0;
    for (; n < 80; n++) {
      if (await page.$(".round-results")) break;
      await page.waitForSelector(".round-play .option");
      if (n === 3) {
        // A reload in the middle of the round: the lot shows it in progress, and it carries
        // on from the same question.
        const was = await where();
        await page.reload();
        await page.waitForSelector(".screen-title .btn-continue");
        await page.click(".btn-continue");
        await page.waitForSelector(".screen-lot");
        const card = plain(await page.textContent('.round-card[data-round="' + round.id + '"]'));
        assert(card.includes("In progress: 3 of"), "the lot shows the round in progress: " + card);
        await page.click('.round-card[data-round="' + round.id + '"] .btn-round-start');
        await page.click(".btn-resume-round");
        await page.waitForSelector(".round-play .option");
        assert((await where()) === was, "the round carries on at the same question");
        assert(plain(await page.textContent(".round-count")).startsWith("Question 4 of"), "the round carries on at question 4");
      }
      const { shift: sid, item: iid } = await page.$eval(".round-play", (el) => ({ shift: el.getAttribute("data-shift"), item: el.getAttribute("data-item") }));
      const it = C.shift(sid).items.find((x) => x.id === iid);
      let value;
      if (n === 0) value = it.type === "truefalse" ? String(!it.answer) : String(it.options.findIndex((o) => !o.correct));
      else value = it.type === "truefalse" ? String(it.answer) : String(it.options.findIndex((o) => o.correct));
      await page.click('.round-play .option[data-value="' + value + '"]');
      if (n === 1) await shot(page, "14-round-question");
      await page.click(".btn-round-next");
    }
    await page.waitForSelector(".round-results .round-score.is-passed");
    assert((await page.$$(".review-list > li")).length === n, "every question is in the review");
    assert((await page.$$(".review-list > li.is-wrong")).length === 1, "the one wrong answer is marked");
    await page.click("label[for=review-only-wrong]");
    assert((await page.$$(".review-list > li:visible")).length === 1, "the filter shows only the missed question");
    const rec = await page.evaluate((id) => FTT.Save.current().rounds[id], round.id);
    assert(rec && rec.best === n - 1 && rec.of === n, "the round score is saved: " + JSON.stringify(rec));
    assert((await page.evaluate((id) => FTT.Save.draft("round/" + id), round.id)) === null, "a finished round is no longer kept as in progress");
    assert(await page.$('.round-art svg [data-feature="' + round.feature + '"]'), "the round's feature appears on the truck");
    await shot(page, "15-round-results");
    await page.click('.topbar .nav-btn[data-screen="lot"]');
    await page.waitForSelector(".screen-lot");
  });

  let code = "";
  await step("settings: export a save code, then import it", async () => {
    await page.click(".topbar .btn-settings");
    await page.waitForSelector(".modal-settings");
    await shot(page, "16-settings");
    await page.click(".modal-settings .btn-save-code");
    await page.waitForSelector("textarea.save-code");
    code = await page.$eval("textarea.save-code", (el) => el.value);
    assert(/^FTT1\./.test(code), "the save code starts with FTT1.");
    await closeModals();
    // Change something, then bring the game back with the code.
    await page.evaluate(() => FTT.Save.rename("Someone Else"));
    await page.click(".topbar .btn-settings");
    await page.click(".modal-settings .btn-use-code");
    await page.waitForSelector(".modal-prompt textarea");
    await page.fill(".modal-prompt textarea", "not a code");
    await page.click(".modal-prompt .modal-actions .btn-primary");
    await page.waitForSelector(".modal-prompt .field-error:not(:empty)");
    await page.fill(".modal-prompt textarea", "  " + code + "  ");
    await page.click(".modal-prompt .modal-actions .btn-primary");
    await L.waitForModalGone(page);
    await page.waitForSelector(".screen-lot");
    assert((await page.evaluate(() => FTT.Save.current().name)) === "Sam Rivera", "the imported code brings the name back");
    assert(await page.evaluate((id) => FTT.Save.shiftRecord(id).done, SHIFT), "the imported code keeps the finished shift");
  });

  await step("settings: text size, reduced motion, plain editor", async () => {
    await page.click(".topbar .btn-settings");
    await page.waitForSelector(".modal-settings");
    await page.click('input[data-setting="textSize"][value="lg"] + label');
    await page.waitForFunction(() => document.documentElement.getAttribute("data-text-size") === "lg");
    await page.click('input[data-setting="reduceMotion"] + label');
    await page.waitForFunction(() => document.documentElement.classList.contains("reduce-motion"));
    await page.click('input[data-setting="plainEditor"] + label');
    await page.waitForFunction(() => FTT.Save.settings().plainEditor === true);
    // and back
    await page.click('input[data-setting="textSize"][value="md"] + label');
    await page.click('input[data-setting="reduceMotion"] + label');
    await page.click('input[data-setting="plainEditor"] + label');
    await page.waitForFunction(() => !document.documentElement.classList.contains("reduce-motion") && FTT.Save.settings().plainEditor === false);
    await closeModals();
  });

  await step("a second save slot with the standard truck", async () => {
    await page.click(".topbar .btn-settings");
    await page.click(".modal-settings .btn-switch-player");
    await page.waitForSelector(".screen-slots .btn-slot-use");
    await page.click(".screen-slots .btn-slot-use");
    await page.waitForSelector(".modal-prompt input");
    await page.fill(".modal-prompt input", "Jo");
    await page.keyboard.press("Enter");
    await page.waitForSelector(".screen-setup .choice-standard");
    await page.click(".choice-standard");
    await page.waitForSelector(".screen-story .dlg-skip");
    await page.click(".dlg-skip");
    await page.waitForSelector(".screen-lot");
    const info = await page.evaluate(() => ({ slot: FTT.Save.currentSlot(), truck: FTT.Save.current().truck, name: FTT.Save.current().name }));
    assert(info.slot === 1 && info.name === "Jo", "the second slot is in use: " + JSON.stringify(info));
    assert(info.truck.name === "The Rolling R" && info.truck.paint === "tomato", "the standard truck: " + JSON.stringify(info.truck));
    // back to the first player
    await page.click(".topbar .btn-settings");
    await page.click(".modal-settings .btn-switch-player");
    await page.waitForSelector(".screen-slots .slot-card");
    await page.click(".screen-slots .slot-card:not(.is-empty) .btn-slot-play >> nth=0");
    await page.waitForSelector(".screen-lot");
    assert((await page.evaluate(() => FTT.Save.current().name)) === "Sam Rivera", "switched back to the first player");
  });

  await step("the lot with every shift done", async () => {
    const ids = C.shifts().map((s) => s.id);
    await L.recordShifts(page, ids, 3);
    await page.evaluate(() => FTT.UI.app.go("lot"));
    await page.waitForSelector(".screen-lot");
    const shown = await page.$$eval(".lot-truck svg .feat[data-feature]", (els) => new Set(els.map((e) => e.getAttribute("data-feature"))).size);
    const have = await page.evaluate(() => FTT.Progress.features(FTT.Save.current()).length);
    assert(shown === have && have >= ids.length, "every unlocked feature is drawn (" + shown + " of " + have + ")");
    assert(!(await page.$(".lot-truck svg .feat-locked")), "no outline once every shift here is done");
    await shot(page, "17-lot-many-features");
  });

  await step("a shift in progress is matched to its items by id", async () => {
    // As if the shift's items had changed since it was saved: one answer is for an item that
    // has moved, one for an item that has gone, and the item on screen has gone too.
    const s = C.shifts().find((x) => x.id !== SHIFT);
    const quickOnes = s.items.filter((x) => x.type === "choice" || x.type === "truefalse");
    const moved = quickOnes[1];
    const kept = [s.items[0].id, moved.id];
    const first = s.items.findIndex((x) => !kept.includes(x.id));
    await page.evaluate(({ id, cur }) => FTT.Save.saveShiftProgress(id, cur), { id: s.id, cur: {
      v: 2, phase: "items", item: 0, itemId: "no-such-item", salt: 3,
      answers: [{ id: moved.id, s: 0, h: 0, ok: 1, t: 15 }, { id: "no-such-item", s: 1, ok: 1, t: 10 }, { id: s.items[0].id, s: 0, h: 0, ok: 1, t: 15 }]
    } });
    await L.openShift(page, s.id);
    await expectItem(page, s.items[first].id);
    const counter = plain(await page.textContent(".item-counter"));
    assert(counter.startsWith((first + 1) + " of " + s.items.length), "it opens on the first item not yet done: " + counter);
    assert((await page.$$(".sb-dot.is-done")).length === 2, "the two answers that still fit are kept");
    assert(plain(await page.textContent(".sb-takings-value")) === "$30", "their takings are kept, the dropped one's aren't");
    // The next save writes ids and leaves out what isn't needed.
    await L.solveItem(page, s.items[first]);
    const cur = await page.evaluate((id) => FTT.Save.shiftRecord(id).current, s.id);
    assert(cur.v === 2 && cur.itemId === s.items[first].id, "the save names the item on screen: " + JSON.stringify(cur).slice(0, 200));
    assert(cur.answers.filter(Boolean).every((a) => typeof a.id === "string"), "every saved answer has its item's id");
    assert(!cur.answers.some((a) => a && a.id === "no-such-item"), "the unknown answer is dropped");
    assert(JSON.stringify(cur).length < 600, "the saved shift stays small: " + JSON.stringify(cur).length + " characters");
  });

  // A shift saved at its till task opens straight onto it (used for the till screens below).
  async function openAtTill(shiftId, which = 0) {
    const s = C.shift(shiftId);
    const tills = s.items.map((x, i) => (x.type === "till" ? i : -1)).filter((i) => i >= 0);
    return L.openAtItem(page, shiftId, tills[which]);
  }

  await step("a till task that draws a chart", async () => {
    const withPlot = C.shifts().find((s) => s.items.some((x) => x.type === "till" && /\b(plot|hist|barplot|boxplot)\(/.test(x.solution)));
    assert(withPlot, "the content has a till task with a chart");
    const tills = withPlot.items.filter((x) => x.type === "till");
    const which = tills.findIndex((x) => /\b(plot|hist|barplot|boxplot)\(/.test(x.solution));
    const item = await openAtTill(withPlot.id, which);
    assert(await L.waitForR(page), "R is ready");
    await L.setCode(page, item.solution);
    await page.click(".item-stage .btn-run");
    await L.waitIdle(page);
    await page.waitForSelector(".item-stage .pane-plots:not([hidden]) img[src^='data:image/']");
    assert(!(await page.$(".item-stage .console-body img")), "charts go to the Plots pane, not the console");
    await shot(page, "18-till-plot", { full: true });
  });

  await step("keyboard only: start, answer, Next, and the till's shortcuts", async () => {
    const active = () => page.evaluate(() => {
      const a = document.activeElement;
      return a ? { cls: String(a.className || ""), tag: a.tagName, correct: a.getAttribute("data-correct") === "1", inEditor: !!a.closest(".editor-shell"), item: (a.closest(".item[data-item]") || { getAttribute: () => null }).getAttribute("data-item") } : {};
    });
    const tabTo = async (test, what, max = 40) => {
      for (let i = 0; i < max; i++) {
        if (test(await active())) return;
        await page.keyboard.press("Tab");
      }
      throw new Error("Tab never reached " + what + " (stopped on " + JSON.stringify(await active()) + ")");
    };
    await L.openShift(page, SHIFT, { restart: true });
    await tabTo((a) => a.cls.includes("btn-start-shift"), "Start the shift");
    await page.keyboard.press("Enter");
    await expectItem(page, items[0].id);
    await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains("item-prompt"));
    await tabTo((a) => a.correct, "the right answer");
    await page.keyboard.press("Enter");
    await page.waitForSelector(".item-stage .item.is-solved");
    await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains("btn-next-item"));
    await page.keyboard.press("Enter");
    await expectItem(page, items[1].id);
    await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains("item-prompt"));
    // A till task opens with the cursor in the script; Ctrl+Enter runs it; Esc then Tab leaves.
    const tillItem = await L.openAtItem(page, SHIFT, idx(byType("till")[0].id));
    await page.waitForFunction(() => document.activeElement && !!document.activeElement.closest(".editor-shell"));
    assert(await L.waitForR(page), "R is ready");
    await L.setCode(page, tillItem.solution);
    assert((await active()).inEditor, "the cursor is still in the script");
    await page.keyboard.press("Control+Enter");
    await L.waitIdle(page);
    await page.waitForSelector(".item-stage .console-body .c-in");
    assert((await active()).inEditor, "Run keeps the cursor in the script");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Tab");
    let a = await active();
    assert(a.cls.includes("btn-run"), "Esc then Tab goes to Run: " + JSON.stringify(a));
    await page.keyboard.press("Enter");
    await L.waitIdle(page);
    a = await active();
    assert(a.cls.includes("btn-run"), "focus stays on Run once it has run: " + JSON.stringify(a));
    // Back in the script, Ctrl+Shift+Enter checks it.
    await page.keyboard.press("Shift+Tab");
    assert((await active()).inEditor, "Shift+Tab goes back to the script");
    await page.keyboard.press("Control+Shift+Enter");
    await page.waitForSelector(".item-stage .item.is-solved .feedback-ok", { timeout: 60000 });
  });

  await step("responsive pass: 1440×900, 1024×768, 390×844", async () => {
    const shiftB = C.shifts().find((s) => s.id !== SHIFT) || shift;
    const screens = [
      ["title", () => page.evaluate(() => FTT.UI.app.go("title"))],
      ["lot", () => page.evaluate(() => FTT.UI.app.go("lot"))],
      ["garage", () => page.evaluate(() => FTT.UI.app.go("garage"))],
      ["report", () => page.evaluate(() => FTT.UI.app.go("report"))],
      ["round", () => page.evaluate((id) => FTT.UI.app.go("round", { id }), C.ROUNDS.find((r) => C.roundPool(r.id).length >= 4).id)],
      ["shift intro", () => page.evaluate((id) => FTT.UI.app.go("shift", { id, restart: true }), shiftB.id)],
      ["quick question", async () => { await page.evaluate((id) => FTT.UI.app.go("shift", { id, restart: true }), shiftB.id); await L.startShift(page); }],
      ["till", () => openAtTill(shiftB.id, 0)],
      ["bug", () => L.openAtItem(page, shiftB.id, shiftB.items.findIndex((x) => x.type === "bug"), 3)]
    ];
    const problems = [];
    for (const vp of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp);
      for (const [name, open] of screens) {
        await open();
        await page.waitForTimeout(150);
        const over = await L.horizontalOverflow(page);
        if (over > 0) problems.push(vp.width + "px " + name + ": " + over + "px too wide — " + (await overflowReport(page)).join(", "));
        if (vp.width === 390) await checkContrast(page, "390px " + name);
        if (vp.width === 390 && SHOTS && (name === "lot" || name === "till")) await shot(page, "19-phone-" + name.replace(/\s+/g, "-"), { full: true });
      }
    }
    assert(!problems.length, "horizontal scroll:\n" + problems.join("\n"));
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await step("colour contrast meets WCAG AA on every screen checked", async () => {
    assert(!contrastIssues.length, "low contrast:\n" + contrastIssues.join("\n"));
  });

  await step("no console errors", async () => {
    assert(!game.errors.length, "console errors:\n" + game.errors.join("\n"));
  });

  await game.close();
  const bad = results.filter((r) => r.status !== "ok");
  console.log(bad.length ? "\nFAILED: " + bad.length + " of " + results.length + " steps did not pass." : "\nAll " + results.length + " steps passed.");
  if (SHOTS) console.log("Screenshots: " + SHOTS);
  process.exit(bad.length ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
