#!/usr/bin/env node
/*
 * Browser test: the whole course, with the real content and real R (webR from tools/.cache/webr).
 *
 *   node tools/e2e/ui-content.js            (needs: bash tools/fetch_webr.sh, and Playwright)
 *   node tools/e2e/ui-content.js 3.2 4.3    (only these shifts; the rounds and finale are skipped)
 *
 * A new player plays every shift from its idea board to its close, right first time: quick
 * questions and What breaks items from the content's answers, every till task by typing the
 * content's solution and pressing Check (so each solution must pass the real checks in the
 * browser). Each close must show three stars and the shift's feature; then the lot shows every
 * feature, the finale plays, both practice rounds are passed (their features unlock) and the
 * progress report lists every shift as done. Each close screen, the finale and the report get a
 * WCAG AA colour-contrast check. Any console error fails the test.
 */
"use strict";
const L = require("./lib");

function assert(cond, msg) { if (!cond) throw new Error(msg); }
const plain = (s) => String(s || "").replace(/\*\*|`|\*/g, "").replace(/\s+/g, " ").trim();

const C = L.content();
const picked = process.argv.slice(2).filter((a) => /^\d\.\d$/.test(a));
const SHIFTS = picked.length ? C.shifts().filter((s) => picked.includes(s.id)) : C.shifts();
const results = [];

async function main() {
  if (!L.hasLocalWebR()) {
    console.error("webR isn't in tools/.cache/webr — run: bash tools/fetch_webr.sh");
    process.exit(2);
  }
  const game = await L.openGame({ expectFailures: [L.EDITOR_URLS] });
  const { page } = game;
  let failed = false;

  async function step(name, fn) {
    if (failed) { results.push({ name, ok: false, skipped: true }); return; }
    const t0 = Date.now();
    try {
      await fn();
      results.push({ name, ok: true });
      console.log("  ok   " + name + "  (" + ((Date.now() - t0) / 1000).toFixed(1) + " s)");
    } catch (err) {
      failed = true;
      results.push({ name, ok: false, error: err.message });
      console.log("  FAIL " + name + "\n       " + String(err.message).split("\n").join("\n       "));
      try { await page.screenshot({ path: require("path").join(require("os").tmpdir(), "ftt-content-failure.png"), fullPage: true }); } catch (e) { /* ignore */ }
    }
  }

  async function contrast(where) {
    await page.waitForTimeout(150);
    const bad = await L.contrastProblems(page, "body", 6);
    assert(!bad.length, "low contrast on " + where + ":\n" + bad.map((b) => "\"" + b.text + "\" " + b.ratio + ":1 (needs " + b.need + ":1) " + b.fg + " on " + b.bg + " [" + b.where + "]").join("\n"));
  }

  /** Solve the till on screen with the content's solution; explain what went wrong if it fails. */
  async function solveTill(shift, item) {
    await L.setCode(page, item.solution);
    await page.click(".item-stage .btn-check");
    await L.waitIdle(page);
    if (await page.$(".item-stage .item.is-solved")) return;
    const feedback = plain(await page.textContent(".item-stage .feedback").catch(() => ""));
    const consoleText = plain(await page.textContent(".item-stage .console-body").catch(() => "")).slice(-400);
    throw new Error("the solution of " + shift.id + " " + item.id + " didn't pass Check.\n" + feedback + "\nConsole: " + consoleText);
  }

  console.log("Food Truck Tycoon: every shift with the real content (" + SHIFTS.length + " shifts, " + SHIFTS.reduce((n, s) => n + s.items.length, 0) + " items)");

  await step("a new game", async () => {
    await L.newGame(page, "Robin Okafor");
  });

  for (const shift of SHIFTS) {
    await step("shift " + shift.id + ": " + shift.title, async () => {
      await L.openShift(page, shift.id, { restart: true });
      assert(await L.waitForR(page), "R is ready");
      await L.startShift(page);
      for (let i = 0; i < shift.items.length; i++) {
        const item = shift.items[i];
        await page.waitForSelector('.item-stage .item[data-item="' + item.id + '"]', { timeout: 10000 });
        if (item.type === "till") await solveTill(shift, item);
        else await L.solveItem(page, item);
        await page.waitForSelector(".item-stage .item.is-solved");
        await L.next(page);
      }
      await page.waitForSelector(".shift-close .close-title");
      const rec = await page.evaluate((id) => FTT.Save.shiftRecord(id), shift.id);
      assert(rec && rec.done && rec.bestStars === 3, "the shift is done with three stars: " + JSON.stringify(rec && { done: rec.done, stars: rec.bestStars }));
      const feature = C.featureForShift ? C.featureForShift(shift.id) : null;
      if (feature) {
        assert(plain(await page.textContent(".shift-close")).includes(feature.name), "the close names the new feature: " + feature.name);
        assert(await page.$('.close-truck svg [data-feature="' + feature.id + '"]'), "the close draws the new feature");
      }
      await contrast("the close of shift " + shift.id);
    });
  }

  if (!picked.length) {
    await step("the lot with every shift done, and the finale", async () => {
      await page.evaluate(() => FTT.UI.app.go("lot"));
      await page.waitForSelector(".screen-lot");
      assert(!(await page.$(".lot-truck svg .feat-locked")), "nothing left to unlock from the shifts");
      const done = await page.$$eval(".shift-card.is-done", (els) => els.length);
      assert(done === C.SESSIONS.length, "every shift card is done (" + done + ")");
      await page.click(".screen-lot button:has-text('See the finale')");
      await page.waitForSelector(".screen-finale .dlg-next");
      await contrast("the finale");
      for (let i = 0; i < 30 && (await page.$(".screen-finale")); i++) {
        await page.click(".screen-finale .dlg-next");
        await page.waitForTimeout(40);
      }
      await page.waitForSelector(".screen-lot");
      assert(await page.evaluate(() => FTT.Save.hasSeen("finale")), "the finale is marked as seen");
    });

    for (const round of C.ROUNDS) {
      await step("practice round: " + round.id, async () => {
        await page.evaluate((id) => FTT.UI.app.go("round", { id }), round.id);
        await page.waitForSelector(".btn-start-round");
        await page.click(".btn-start-round");
        let n = 0;
        for (; n < 100 && !(await page.$(".round-results")); n++) {
          await page.waitForSelector(".round-play .option, .round-results");
          if (await page.$(".round-results")) break;
          const { shift: sid, item: iid } = await page.$eval(".round-play", (el) => ({ shift: el.getAttribute("data-shift"), item: el.getAttribute("data-item") }));
          const it = C.shift(sid).items.find((x) => x.id === iid);
          const value = it.type === "truefalse" ? String(it.answer) : String(it.options.findIndex((o) => o.correct));
          await page.click('.round-play .option[data-value="' + value + '"]');
          await page.click(".btn-round-next");
        }
        await page.waitForSelector(".round-results .round-score.is-passed");
        const rec = await page.evaluate((id) => FTT.Save.roundRecord(id), round.id);
        assert(rec && rec.best === rec.of && rec.of === n, "a perfect round is recorded: " + JSON.stringify(rec));
        assert(await page.evaluate((f) => FTT.Progress.features(FTT.Save.current()).includes(f), round.feature), "the round's feature is unlocked: " + round.feature);
        await contrast("the results of the " + round.id + " round");
      });
    }

    await step("the progress report lists every shift as done", async () => {
      await page.evaluate(() => FTT.UI.app.go("report"));
      await page.waitForSelector(".report-sheet");
      const rep = await page.evaluate(() => FTT.Progress.report(FTT.Save.current()));
      const shifts = rep.weeks.reduce((all, w) => all.concat(w.shifts), []);
      assert(shifts.length === C.SESSIONS.length && shifts.every((s) => s.done), "every shift is done in the report");
      const text = plain(await page.textContent(".report-sheet"));
      assert(text.includes("Robin Okafor"), "the report names the player");
      await contrast("the progress report");
    });
  }

  await step("no console errors", async () => {
    assert(!game.errors.length, "console errors:\n" + game.errors.join("\n"));
  });

  await game.close();
  const bad = results.filter((r) => !r.ok);
  console.log(bad.length ? "\nFAILED: " + bad.length + " of " + results.length + " steps did not pass." : "\nAll " + results.length + " steps passed.");
  process.exit(bad.length ? 1 : 0);
}

main().catch((err) => { console.error(err); process.exit(1); });
