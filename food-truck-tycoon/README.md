# 🚚 Food Truck Tycoon

*Run the truck. Read the receipts. Write real R.*

**Food Truck Tycoon** is a browser game that gives students in an introductory **base R**
course extra practice. Rosa is retiring and hands her food truck to the player. The truck's till
runs R, and Rosa's shoebox of receipts holds the data. Each shift is one session of the course:

* a sentence of truck life;
* *today's idea* with worked examples;
* short questions and coding tasks.

Barry, who runs the burger bus across the street, keeps writing scripts that are quietly
wrong, and the player finds and fixes his mistakes.

* **Real R in the browser.** The coding tasks run **R 4.3.3** (through webR) in an
  RStudio-style script and console, with nothing to install. Every output the game shows was
  produced by R itself, exactly as R prints it.
* **16 shifts, one for each session (1.1–4.4)**, with **137 questions and coding tasks**. Every
  shift is open from the start, so students can practise any session at any time. Two practice
  rounds mix questions from many shifts.
* **Gentle for beginners.** There is one idea at a time and the questions are short. Each
  answer gets an explanation. Hints come from Rosa, and mistakes are shown only in labelled
  *What breaks* panels, always with the fix.
* **A truck that grows.** Students can paint and name their truck, or take the standard one
  and start straight away. Each finished shift adds a feature, such as a menu board, a sales
  screen or a second truck. Stars unlock extra paint and decorations in the garage.
* **Progress saves automatically**, and a save code moves it to another computer.
* **Easy to use in a course.** Post a link in Blackboard or any LMS. You can also embed the
  game, hand out a single HTML file, or upload a **SCORM package** that stores progress in the
  LMS and sends a score to the gradebook.

---

## What students practise

| Week | Shifts | Topics |
|---|---|---|
| 1 · Opening day | 1.1 Turn the key · 1.2 Write the menu · 1.3 The first week's takings · 1.4 The price machine | scripts and comments, reading errors, `<-` and vectors, types and coercion, indexing and logical subsets, `NA` and `na.rm = TRUE`, writing functions, packages |
| 2 · The lunch rush | 2.1 The lunch rush · 2.2 The shoebox · 2.3 The order rail · 2.4 The business plan | recycling, `ifelse()`, `any()`/`all()`, the factor trap, cleaning text, lists and `[[`, `lapply()`/`sapply()`, `seq_along()`, missing values, the five stages of an analysis |
| 3 · Two stops | 3.1 Reading the books · 3.2 A second stop · 3.3 Which stop pays best? · 3.4 The weekly planner | `read.csv()` and the four questions for a new file, `df[i, j]`, `subset()`, `order()`, `merge()`, `write.csv()`, `aggregate()`, `tapply()`, `table()`/`xtabs()`/`prop.table()`, long and wide tables |
| 4 · Growing the business | 4.1 The typical order · 4.2 Sunshine and lemonade · 4.3 Paint the side panel · 4.4 The investor pitch | `summary()`, median against mean, `IQR()`, `hist()` and `boxplot()`, `cor()`, `lm()`, reading `t.test()`, choosing and labelling charts, `png()`/`dev.off()`, the whole pipeline |

**The data.** The truck's data is three small CSV files in [`data/`](data/): 300 orders, 5
stops and 28 days of takings. They contain the same five problems as the class dataset:
* 9 spellings of three deals;
* a week written as `"W03"`;
* missing totals;
* `-1` meaning "not rated";
* spice levels that sort alphabetically into the wrong order.

So students practise the same one-line fixes on new data. In Week 4 the data answers a real
question: are combo orders bigger on average? (Clearly, yes. The free-sauce deal's small
difference is not significant at 0.05, which is the p-value lesson. Customers choose their own
deal, so the game is careful not to claim that the deal *causes* bigger orders.)

### How a shift works

1. **The situation and today's idea.** One idea from the session, explained in plain words,
   with examples shown as console output.
2. **6–9 items**, of three kinds:
   * **Quick questions:** predict what R prints, read an error message, pick the function,
     choose a chart, or true/false.
   * **Coding tasks at the till:** students write real R in an RStudio-style script.
     **Run** is free and shows the console and any chart; **Check** marks the work.
   * **One of Barry's scripts:** find the line that breaks, pick the fix, then see the
     broken and fixed versions side by side with their output.
3. **Ask Rosa** for a hint whenever you like: it costs only that question's tip. After two
   wrong tries, **Show me** reveals the answer. Each wrong pick, failed Check or Show me is a
   strike.
4. **Closing the shift.** Students earn takings and stars:
   * **Takings:** $10 for a quick question, $20 for one of Barry's scripts and $30 for a
     coding task, with a 50 % tip for each one solved with no strike and no hint.
   * **Stars:** ★★★ for a shift with no strikes, fewer with more. The close screen says where
     the strikes came from.

   The new truck feature then appears.

**Style reminders.** The course writes `<-` and `TRUE`/`FALSE`. If a student's coding task
uses `x = 5`, `T` or `F`, the code still runs and the task still passes. Rosa then adds a
friendly reminder of the course style, with no penalty.

**Practice rounds.** The *Health inspection* is 25 questions drawn from Sessions 1.1–2.2. The
*Food truck festival* is 40 questions from all 16 sessions. Each draws a fresh mix every time.
A score of 80 % earns the inspection certificate or the festival trophy for the truck.

**Truck levels.** The truck grows every 4 shifts: Rosa's old van, *Open for business*, *Two
stops*, *A second truck on order* and finally *Two trucks*, when the player becomes a Food Truck
Tycoon. The garage unlocks one extra paint or decoration for every 6 stars.

---

## Saving progress

Progress saves in the browser automatically after every answer, in one of three save slots.
A student can leave in the middle of a shift and pick up at the same question. Code typed in a
coding task is kept as a draft.

To move to another computer or browser, use **Settings → Save code**. Copy the code, then paste
it on the title screen of the other computer with *I have a save code*. On shared computers,
each student should use their own slot. Clearing browser data erases saved progress, but save
codes don't expire.

---

## What it needs

* **A recent browser:** Chrome, Edge, Firefox or Safari. Phones and tablets work, but typing
  code is easier with a keyboard.
* **An internet connection, the first time R is used.** The game downloads R (webR, about
  15 MB) the first time a student opens a shift, and the browser keeps it after that. It comes
  from `webr.r-wasm.org` (webR's own site), or `cdn.jsdelivr.net` if that fails. The code
  editor comes from `cdnjs.cloudflare.com`. If a school network blocks these, ask IT to allow
  them.
* **Without R, students can still do most of the game.** Every question still works, because
  the outputs are stored in the game. Each coding task offers **Try it in RStudio**, which
  downloads a starter script and the data files. *I've done it in RStudio* then lets the
  student move on, without takings for that task.

---

## For instructors

### Recommended: post a link (simplest)

Once the repository is published with GitHub Pages (see the repository README), the game is at:

`https://jeffhaines20.github.io/Educational-Games/food-truck-tycoon/`

In Blackboard, use **Build Content → Web Link** (or *Create → Link* in Ultra), paste the
address, and choose to open it in a new window. Progress is kept in each student's browser.

### Optional: SCORM package (progress stored in the LMS, plus a gradebook score)

Upload [`dist/food-truck-tycoon-scorm.zip`](dist/food-truck-tycoon-scorm.zip) as a SCORM 1.2
package (in Blackboard: **Build Content → Content Package (SCORM)**). The LMS then stores each
student's progress, and the game reports a score: the percentage of the 16 shifts finished.
The activity counts as complete when every shift is finished. Turn on grading in the package
settings if you want the score in the gradebook.

### Optional: embed it, or hand out one file

* Embed the game's address in an `<iframe>` on any page (allow at least 1000 × 700 pixels).
* [`dist/food-truck-tycoon.html`](dist/food-truck-tycoon.html) is the whole game in one file.
  Upload it or share it, and students open it in their browser. R still needs the internet
  connection described above.

### Customising

Add these to the game's address (link and embed only):

| Parameter | Effect |
|---|---|
| `?hints=off` | No hints from Rosa. |
| `?editor=plain` | A plain text box instead of the code editor (for screen readers or older devices). |
| `?sound=off` | Start with sound effects off. |
| `?motion=reduce` | Turn off animations. The game also follows the device's *reduce motion* setting. |

Combine them with `&`, for example `…/food-truck-tycoon/?hints=off&sound=off`. For an uploaded
SCORM package or single file, rebuild with `python3 tools/build.py --hints off`.

### How the game follows the course

The sessions, rules and vocabulary the game follows are in
[`docs/COURSE-MAP.md`](docs/COURSE-MAP.md).

* **Base R only, R 4.3.3.** Each shift uses only the functions of its own week and earlier
  weeks, so a Week 1 shift never needs something from Week 3.
* **The course's code style throughout:**
  * `<-` for assignment, with `=` only to name an argument;
  * `TRUE`/`FALSE` written in full;
  * `snake_case` names;
  * no `setwd()`;
  * a `#` comment above every function;
  * `return()` only to leave early;
  * lines of at most 79 characters.
* **House style:** British spelling, no calendar dates or weekdays, no pair or group work.
  Every question is new; none comes from an exam.
* **Every output is real.** The game's outputs and the expected results of its coding tasks
  are produced by running R 4.3.3, and an automatic checker runs all of them again whenever the
  content changes.

The browser's R behaves like RStudio's, with two small differences:
1. **Text sorting.** Browser R sorts text with capital letters before lowercase, so the game
   avoids any output whose order would depend on that.
2. **A missing file.** When `read.csv()` can't find a file, RStudio prints one extra line,
   `In file(file, "rt") :`, above the warning. The question that shows this mistake says so.

### Privacy and accessibility

* **Privacy.** There are no accounts, no analytics and no tracking. The only network requests
  load R and the code editor from the public CDNs above, and no student data is sent anywhere.
  Progress stays in the student's browser, or in the LMS with SCORM.
* **Accessibility.** The game is keyboard-playable and works with screen readers. It respects
  *reduce motion* settings and is designed for readable contrast on phones, tablets and
  desktops.

---

## For developers

Everything is plain HTML, CSS and JavaScript, and no build step is needed to play.

```
index.html            the game
css/, assets/         styles, self-hosted fonts
js/config.js          settings (and URL parameters)
js/engine/            saving (slots, save codes, SCORM), progress rules, the R runner (runner.js),
                      the data files (data-files.js, generated)
js/content/           the shifts, one file per week; story.js; outputs.js (generated R output)
js/ui/                screens, the truck, the code editor and console, dialogs
data/                 the truck's CSV files (generated by tools/make_data.py)
tools/                content validator, build script, dev server, tests
docs/DESIGN.md        architecture, content format and authoring guide
docs/COURSE-MAP.md    the course's sessions, code rules and vocabulary by week
dist/                 ready-made single-file and SCORM builds
```

* **Get webR for the tools (once):** `bash tools/fetch_webr.sh`. This puts webR 0.3.3 in
  `tools/.cache/`, which git ignores.
* **Add or edit a shift:** follow [docs/DESIGN.md](docs/DESIGN.md) §6, then run
  `node tools/validate_content.js 2.3 --write`, giving the shift ids you changed. It checks the
  format, the vocabulary and style rules and the house style. It runs every snippet through the
  game's own R runner (webR in Node), checks predict answers and coding-task solutions, and
  writes the outputs to `js/content/outputs.js`. Run it without ids before committing; it exits
  non-zero on errors.
* **Change the data:** edit `tools/make_data.py` and run it, then run
  `node tools/build_data.js` and `node tools/validate_content.js --write --prune`.
* **Run locally:** `node tools/dev_server.js 8000`, then open `http://localhost:8000/`. Add
  `?localWebR=1` to use the webR copy in `tools/.cache/` instead of the CDN.
* **Rebuild the bundles:** `python3 tools/build.py`.
* **Tests:**
  * `node tools/test_engine.js`;
  * `node tools/test_runner.js`, which runs real R;
  * the Playwright browser suites `node tools/e2e/ui-flow.js`, `node tools/e2e/ui-robustness.js`
    and `node tools/e2e/ui-content.js`. The last one plays every shift.

### Credits

The shifts and data were written for this game from the course's session plan. R runs in the
browser through [webR](https://docs.r-wasm.org/webr/) (R is free software under the GNU GPL).
The code editor is [CodeMirror 5](https://codemirror.net/5/) (MIT licence). Icons are by the
game-icons.net contributors (Lorc, Delapouite and others), licensed under
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Fonts are listed with their licences
in `assets/fonts/`.
