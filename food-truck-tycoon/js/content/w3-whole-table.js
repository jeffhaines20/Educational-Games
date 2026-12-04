/*
 * Food Truck Tycoon — Week 3: two stops (the whole table at once).
 * Sessions 3.1–3.4. Format: docs/DESIGN.md §6; course rules: docs/COURSE-MAP.md.
 * clean_orders() (Week 2's five fixes in one function) is shown to players in 3.2 and then
 * reused unchanged in hidden setups; CLEAN_ORDERS below is its single source.
 */
(function () {
  "use strict";

  // Week 2's five fixes in one function: shown in 3.2 (q3), then a hidden setup.
  var CLEAN_ORDERS = [
    "# Fix the five known problems in Rosa's orders.",
    "# Missing totals stay NA: each summary decides what to do with them.",
    "clean_orders <- function(orders) {",
    "  orders$deal <- trimws(tolower(orders$deal))",
    "  orders$week <- as.integer(sub(\"W\", \"\", orders$week_text))",
    "  orders$week_text <- NULL",
    "  orders$rating[orders$rating == -1] <- NA",
    "  orders$spice <- factor(orders$spice, levels = c(\"mild\", \"medium\", \"hot\"))",
    "  orders",
    "}"
  ].join("\n");
  // The function plus Rosa's orders, already cleaned. Visible code can't call clean_orders()
  // (the validator only knows the course's own functions), so the call lives in setups.
  var CLEAN_SETUP = CLEAN_ORDERS + "\norders <- clean_orders(read.csv(\"truck_orders.csv\"))";
  // ...plus the long weekly summary that 3.4 builds (the planner's source).
  var WEEKLY_SETUP = CLEAN_SETUP + "\nweekly <- aggregate(order_total ~ stop + week, data = orders, FUN = sum)";

  // ---------------------------------------------------------------------------------------
  // 3.1 Reading the books — reading and looking
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "3.1", week: 3, order: 1,
    title: "Reading the books",
    story: "Rosa has typed up her shoebox as one file, and her stops as another. Before you trust a single number from them, she wants you to read each file properly: its size, its columns, and anything that looks wrong.",
    idea: {
      title: "Read a file, then look at the whole table",
      body: [
        "Put `str()` on the line straight after `read.csv()`. Then ask four questions of every new file: its **shape** (`dim()` gives rows, then columns), its **contents** (`str()`, `names()`), its **top and bottom** (`head()`, `tail()`: a quick look, not a fair sample), and anything **impossible** (`summary()`).",
        "A data frame has rows and columns, so you reach into it with two positions: `orders[i, j]` is **row first, column second**. Leave a side empty to keep all of it: `orders[, \"stop\"]` is the whole `stop` column, as a plain vector. Add `drop = FALSE` to keep it a data frame.",
        { warn: "Copy column names from `names()`. A wrong name inside `[ , ]` stops R with an error, but a wrong name after `$` quietly gives `NULL`." }
      ],
      examples: [
        { code: "orders <- read.csv(\"truck_orders.csv\")\nstr(orders)", files: ["truck_orders.csv"] },
        { code: "head(orders$stop, 3)\ntail(orders$stop, 3)\nsummary(orders$rating)", setup: "orders <- read.csv(\"truck_orders.csv\")", files: ["truck_orders.csv"] },
        { code: "orders[1:3, c(\"stop\", \"item\", \"order_total\")]\norders[300, \"stop\"]", setup: "orders <- read.csv(\"truck_orders.csv\")", files: ["truck_orders.csv"] }
      ]
    },
    newToday: ["dim()", "tail()", "str()", "drop = FALSE"],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "`orders` holds Rosa's 300 orders, with 8 columns. What does `dim(orders)` print?",
        setup: "orders <- read.csv(\"truck_orders.csv\")",
        files: ["truck_orders.csv"],
        code: "dim(orders)",
        options: [
          { text: "[1]   8 300", why: "`dim()` always gives rows first, then columns. These are the wrong way round." },
          { text: "[1] 300   8", correct: true, why: "Yes: rows first, then columns. 300 orders, 8 variables." },
          { text: "[1] 2400", why: "That's 300 × 8, the number of cells. `dim()` gives the two sizes separately." },
          { text: "[1] 8", why: "That's what `ncol(orders)` gives: the columns only. `dim()` gives rows and columns." }
        ],
        hints: ["Think of `orders[i, j]`. Which comes first there, the row or the column?"],
        explain: "`dim()` answers the **shape** question in one go: rows, then columns. `nrow()` and `ncol()` give the same two numbers one at a time."
      },
      {
        id: "q2", type: "choice", kind: "function",
        prompt: "You've just read a new file. Which function shows the smallest and largest value of every numeric column, and counts the `NA`s?",
        options: [
          { text: "`head()`", why: "`head()` shows only the first six rows. The smallest or largest value could be anywhere in the file." },
          { text: "`dim()`", why: "`dim()` answers the shape question: how many rows and columns. It says nothing about the values." },
          { text: "`summary()`", correct: true, why: "Yes: `summary(orders)` describes every column at once. Each numeric column gets its minimum, quartiles, mean and maximum, plus `NA's` when values are missing." },
          { text: "`names()`", why: "`names()` lists the column names. That's the contents question, not the values inside." }
        ],
        hints: ["Which of the four questions is this: shape, contents, the top, or anything impossible?"],
        explain: "`summary()` answers the fourth question, *is anything impossible?* Rosa's ratings, for example, show a minimum of -1, which no customer can give."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Rosa's second file, `truck_stops.csv`, lists her five stops with their pitch fees and foot traffic.",
          "Read it into `stops`, then look at it on the very next line with `str()`."
        ],
        files: ["truck_stops.csv"],
        starter: "# Rosa's list of stops\nstops <- ___\n# Look at it straight away\n___",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "stops", fail: "Store the file in `stops`." },
          { r: "identical(dim(stops), c(5L, 4L))", fail: "`stops` should have 5 rows and 4 columns. Read `truck_stops.csv`, with the file name in quotes." },
          { uses: ["str"], fail: "Look at `stops` with `str()` on the next line." },
          { outputMatches: "5 obs\\. of +4 variables", fail: "Hand `str()` the whole table, `stops`, with no quotes around it, so its shape and columns show in the console." }
        ],
        solution: "# Rosa's list of stops\nstops <- read.csv(\"truck_stops.csv\")\n# Look at it straight away\nstr(stops)",
        hints: [
          "You read `truck_orders.csv` the same way. The file name goes in quotes.",
          "`str()` shows the shape and every column's type in one go."
        ],
        explain: [
          "`str(stops)` answers two of the four questions at once: the shape (5 rows, 4 columns) and the contents (each column's name, type and first values).",
          "Both files have a `stop` column. That shared column will let you join them in the next shift."
        ]
      },
      {
        id: "q3", type: "choice", kind: "function",
        prompt: "Which line gives the `item` of the second order?",
        options: [
          { text: "`orders[\"item\", 2]`", why: "That asks for a *row* called `item`, in column 2. There's no row with that name, so R gives `NA`." },
          { text: "`orders[, \"item\"]`", why: "With the row slot empty you get every row: all 300 items." },
          { text: "`orders[2, ]`", why: "With the column slot empty you get every column of row 2: the whole order, not just its item." },
          { text: "`orders[2, \"item\"]`", correct: true, why: "Yes: row 2 first, then the column `item`. It gives `\"noodles\"`." }
        ],
        hints: ["Inside `[ , ]`, which comes first: the row or the column?"],
        explain: "`orders[i, j]` reads as *row i, column j*. Each side can be a number, a name in quotes, or left empty to mean *all of them*."
      },
      {
        id: "q4", type: "choice", kind: "predict",
        prompt: "What do these two lines print?",
        setup: "orders <- read.csv(\"truck_orders.csv\")",
        files: ["truck_orders.csv"],
        code: "class(orders[, \"stop\"])\nclass(orders[, \"stop\", drop = FALSE])",
        options: [
          { text: "[1] \"data.frame\"\n[1] \"data.frame\"", why: "R simplifies one column to a plain vector by default; only the second line keeps a data frame." },
          { text: "[1] \"character\"\n[1] \"character\"", why: "`drop = FALSE` is exactly what stops R simplifying, so the second answer stays a data frame." },
          { text: "[1] \"data.frame\"\n[1] \"character\"", why: "That's the wrong way round: R simplifies by default, and `drop = FALSE` turns that off." },
          { text: "[1] \"character\"\n[1] \"data.frame\"", correct: true, why: "Yes: one column on its own is simplified to a plain vector, unless you say `drop = FALSE`." }
        ],
        hints: ["By default, R hands back the simplest thing it can. Which line asks it not to?"],
        explain: "`orders[, \"stop\"]` gives a plain character vector, ready for `table()`. When the next step needs a data frame, with its column name and its rows, add `drop = FALSE`."
      },
      {
        id: "q5", type: "choice", kind: "message",
        prompt: "Rosa asked for a summary of her order totals. Why did R stop?",
        code: "orders <- read.csv(\"truck_orders.csv\")\nsummary(orders[, \"total\"])",
        files: ["truck_orders.csv"],
        breaks: { line: 2, fix: "summary(orders[, \"order_total\"])" },
        options: [
          { text: "`summary()` can't handle a column with `NA`s", why: "It can: `summary()` counts the `NA`s for you. R stopped before `summary()` even started." },
          { text: "No column is called `total`; it's `order_total`", correct: true, why: "Yes: `[ , ]` stops when a column name doesn't exist. Copy names from `names(orders)`." },
          { text: "The row and the column inside the brackets are the wrong way round", why: "The row slot is empty (every row) and the column comes second, which is right. The problem is the name itself." },
          { text: "`orders` was never created", why: "Then the message would be `object 'orders' not found`. The first line created it." }
        ],
        hints: ["Compare `\"total\"` with the names that `names(orders)` prints."],
        explain: [
          "`undefined columns selected` means you asked for a column that isn't there. Check the name letter by letter against `names(orders)`.",
          "With the right name, `summary()` describes the totals, and `NA's` counts the 15 that are missing."
        ]
      },
      {
        id: "q6", type: "choice", kind: "predict",
        prompt: "What does the second line print?",
        code: "orders <- read.csv(\"truck_orders.csv\")\nhead(orders$ordr_total)",
        files: ["truck_orders.csv"],
        breaks: { line: 2, fix: "head(orders$order_total)" },
        options: [
          { text: "NULL", correct: true, why: "Yes: `$` with a name that isn't there quietly gives `NULL`, which means *nothing*. No error, no warning." },
          { text: "Error: object 'ordr_total' not found", why: "That message is for a name on its own. After `$`, R looks for a column inside `orders`, and a missing column is just `NULL`." },
          { text: "Error in `[.data.frame`(orders, , \"ordr_total\") : \n  undefined columns selected", why: "That's what `orders[, \"ordr_total\"]` would say. `$` doesn't check the name for you." },
          { text: "[1]    NA 10.89    NA  9.01 12.31    NA", why: "That's what the correct name, `order_total`, prints. R doesn't guess what you meant." }
        ],
        hints: ["Read the column name letter by letter. Is there really a column called that?"],
        explain: [
          "A misspelled name after `$` gives `NULL` without a word. One step later, `mean(orders$ordr_total)` gives `NA` and a warning, and the real cause is hidden.",
          "Copy names from `names(orders)`. When something is `NULL`, or unexpectedly `NA`, check the spelling first."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "The file is written stop by stop, so the market's orders start at row 61.",
          "Pick rows 61 to 63, with only the columns `stop`, `item` and `order_total`. Store them in `market_start`. The last line prints them."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# Rows 61 to 63; columns stop, item and order_total\nmarket_start <- orders[___, ___]\nmarket_start",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "market_start", fail: "Store the rows in `market_start`." },
          { r: "is.data.frame(market_start) && ncol(market_start) == 3 && setequal(names(market_start), c(\"stop\", \"item\", \"order_total\"))", fail: "Keep just the columns `stop`, `item` and `order_total`." },
          { r: "nrow(market_start) == 3", fail: "You should get exactly 3 rows: 61, 62 and 63." },
          { r: "isTRUE(all.equal(market_start$order_total, c(NA, 12.09, 8.13)))", fail: "Those aren't rows 61 to 63. The rows go before the comma." },
          { outputMatches: "^61 ", fail: "Print `market_start`, so it shows in the console." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# Rows 61 to 63; columns stop, item and order_total\nmarket_start <- orders[61:63, c(\"stop\", \"item\", \"order_total\")]\nmarket_start",
        hints: [
          "Rows go before the comma, columns after it.",
          "Use `:` for a run of rows, and `c()` with the column names in quotes."
        ],
        explain: [
          "`orders[61:63, c(\"stop\", \"item\", \"order_total\")]` keeps three rows and three columns. The row names 61, 62 and 63 come along, so you can always tell where a row came from.",
          "And look: the very first market order is one of the missing totals."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry is telling everyone that half of Rosa's card payments go missing. He worked it out from her own file. Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        code: "rosa_orders <- read.csv(\"truck_orders.csv\")\ntotals <- head(rosa_orders$order_total)\nshare_missing <- sum(is.na(totals)) / length(totals)\ncat(\"Share of totals missing:\", share_missing, \"\\n\")",
        broken: 2,
        fixes: [
          { text: "totals <- head(rosa_orders)$order_total", why: "That's the same six rows, picked another way, so the answer is still 0.5." },
          { text: "totals <- head(rosa_orders$order_total, 60)", why: "Still the top of the file: the first 60 rows are all station orders, where the card reader failed most (a share of 0.15)." },
          { text: "totals <- rosa_orders$order_total", correct: true, why: "Yes: use all 300 totals. 15 are missing, a share of 0.05." },
          { text: "totals <- tail(rosa_orders$order_total)", why: "The bottom six rows are all park orders: another look at one stop, not the whole file." }
        ],
        hints: ["Which stop are the first six rows from? Is the top of this file a fair picture of all of it?"],
        explain: [
          "`head()` shows the first six rows, and this file is written stop by stop, so all six are station orders, where the card reader kept failing. Three of those six totals are missing, but only 15 of all 300 are.",
          "`head()` is for a quick look, not a sample. To describe the whole file, use all of it: `summary()`, `table()` or the whole column."
        ]
      }
    ],
    wrap: "Rosa's books sit open on the dashboard, and you know how to read them: shape, contents, top and bottom, and anything impossible. Barry's scary number won't fool you again."
  });

  // ---------------------------------------------------------------------------------------
  // 3.2 A second stop — changing the shape
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "3.2", week: 3, order: 2,
    title: "A second stop",
    story: "Rosa is deciding where to park next. Her orders say what sold where; her stops file says what each pitch costs. Today you pick out the rows you need, and bring the two tables together.",
    idea: {
      title: "Choose rows with a condition, and join a second table",
      body: [
        "Put a condition before the comma to keep the rows where it is `TRUE`: `orders[orders$stop == \"park\", ]` keeps the 60 park orders. If the column has missing values, guard the condition with `!is.na()`, or use `subset()`, which leaves out `NA` rows by itself and picks columns with `select =`.",
        "`merge(orders, stops, by = \"stop\")` adds each stop's details to every order from that stop. Compare `nrow()` before and after: an order whose stop isn't in `stops` disappears without a warning, unless you add `all.x = TRUE`.",
        { tip: "To add a column, assign to a new name after `$`. To remove a column, assign `NULL` to it." }
      ],
      examples: [
        { code: "park_orders <- orders[orders$stop == \"park\", ]\nnrow(park_orders)\nsubset(orders, order_total > 17, select = c(stop, item, order_total))", setup: "orders <- read.csv(\"truck_orders.csv\")", files: ["truck_orders.csv"] },
        { code: "nrow(orders)\nwith_stops <- merge(orders, stops, by = \"stop\")\nnrow(with_stops)\nwith_stops[1:3, c(\"stop\", \"item\", \"pitch_fee\")]", setup: "orders <- read.csv(\"truck_orders.csv\")\nstops <- read.csv(\"truck_stops.csv\")", files: ["truck_orders.csv", "truck_stops.csv"] }
      ]
    },
    newToday: ["subset()", "order()", "merge()", "write.csv()"],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "`subset()` keeps the rows where the condition is `TRUE`, and `select =` picks the columns. What does this print?",
        setup: "stops <- read.csv(\"truck_stops.csv\")",
        files: ["truck_stops.csv"],
        code: "subset(stops, pitch_fee < 30, select = c(stop, pitch_fee))",
        options: [
          { text: "    stop pitch_fee\n2 campus        20\n3 office        30\n4   park        25", why: "`30 < 30` is `FALSE`, so the office stays out. You'd need `<=` to keep it." },
          { text: "     stop pitch_fee\n1  market        35\n5 station        40", why: "Those are the stops paying *more* than 30. `subset()` keeps the rows where the condition is `TRUE`." },
          { text: "    stop pitch_fee\n2 campus        20\n4   park        25", correct: true, why: "Yes: only campus (20) and park (25) pay less than 30, and `select =` keeps just those two columns." },
          { text: "    stop       area pitch_fee foot_traffic\n2 campus university        20          340\n4   park  riverside        25          180", why: "Those are the right rows, but `select = c(stop, pitch_fee)` keeps only those two columns." }
        ],
        hints: ["Which stops have a pitch fee below 30? Then look at what `select =` asks for."],
        explain: "`subset(stops, pitch_fee < 30, select = c(stop, pitch_fee))` reads almost like a sentence: from `stops`, the rows where `pitch_fee < 30`, with the columns `stop` and `pitch_fee`. Inside `subset()`, column names need no `stops$` in front."
      },
      {
        id: "q2", type: "choice", kind: "predict",
        prompt: "`order()` gives the *positions* of the values, from the smallest to the largest. What does it print here?",
        code: "pitch_fees <- c(35, 20, 30, 25, 40)\norder(pitch_fees)",
        options: [
          { text: "[1] 20 25 30 35 40", why: "Those are the fees themselves, sorted. `order()` gives *where* each one sits: the smallest, 20, is at position 2." },
          { text: "[1] 2 4 3 1 5", correct: true, why: "Yes: the smallest fee (20) is at position 2, the next (25) at position 4, then positions 3, 1 and 5." },
          { text: "[1] 4 1 3 2 5", why: "That says how each fee ranks (35 is the 4th smallest, and so on). `order()` starts with the *position* of the smallest fee." },
          { text: "[1] 5 1 3 4 2", why: "That runs from the largest fee down. `order()` starts from the smallest." }
        ],
        hints: ["Find the smallest fee. Which position is it in?"],
        explain: "`order()` hands back positions, not values. Put them in the row slot, `stops[order(stops$pitch_fee), ]`, and the rows come out sorted, cheapest pitch first."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Rosa wants her stops listed from the cheapest pitch to the dearest.",
          "Sort `stops` by `pitch_fee`, with `order()` in the row slot, and store the sorted table as `by_fee`. The last line prints it."
        ],
        files: ["truck_stops.csv"],
        starter: "stops <- read.csv(\"truck_stops.csv\")\n# Cheapest pitch first\nby_fee <- stops[___, ]\nby_fee",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "by_fee", fail: "Store the sorted table as `by_fee`." },
          { r: "is.data.frame(by_fee)", fail: "`by_fee` should be the whole table, sorted, not just the row positions: put `order()` in the row slot of `stops[ , ]`." },
          { r: "identical(as.character(by_fee$stop), c(\"campus\", \"park\", \"office\", \"market\", \"station\"))", fail: "The stops should run from the lowest `pitch_fee` to the highest: campus first, station last." },
          { r: "ncol(by_fee) == 4", fail: "Keep every column: leave the column slot empty." },
          { uses: ["order"], fail: "Use `order()` to get the row positions." },
          { outputMatches: "^2 +campus", fail: "Print `by_fee`, so the sorted table shows." }
        ],
        solution: "stops <- read.csv(\"truck_stops.csv\")\n# Cheapest pitch first\nby_fee <- stops[order(stops$pitch_fee), ]\nby_fee",
        hints: [
          "`order(stops$pitch_fee)` gives row positions. Which slot do row positions go in?",
          "Rows go before the comma, so `order()` does too."
        ],
        explain: [
          "`order(stops$pitch_fee)` is `2 4 3 1 5`, so the rows come out as campus, park, office, market and station.",
          "The row names keep their old numbers. They tell you where each row sat in the file."
        ]
      },
      {
        id: "q3", type: "choice", kind: "concept",
        prompt: "Rosa has packed the fixes from Week 2 into one function. Her next box of receipts will have exactly the same problems. What should she do with it?",
        code: CLEAN_ORDERS,
        options: [
          { text: "Copy its lines into a new script and edit them to fit", why: "Copies drift apart: fix a mistake in one and the other keeps it. One function, reused, stays the same everywhere." },
          { text: "Write a new cleaning function for each new file", why: "The problems are the same, so the fix is the same. A second function is just more code that could be wrong." },
          { text: "Fix the new file by hand in a spreadsheet first", why: "Hand edits leave no record and are easy to get wrong. The function records every fix and runs in a second." },
          { text: "Run the same function on the new file, unchanged", correct: true, why: "Yes: the problems haven't changed, so `clean_orders(read.csv(...))` cleans the new file in one line." }
        ],
        hints: ["Are the new file's problems any different from the old ones?"],
        explain: [
          "Write the cleaning once, as a function, and reuse it unchanged: `orders <- clean_orders(read.csv(\"truck_orders.csv\"))`. Every number you report then starts from the same clean data.",
          "Look inside, too: `orders$week <- ...` adds a column, and `orders$week_text <- NULL` removes one. From now on, `clean_orders()` is ready in your session."
        ]
      },
      {
        id: "q6", type: "choice", kind: "predict",
        prompt: "Rosa's stops file has the columns `stop`, `area`, `pitch_fee` and `foot_traffic`. She adds a column marking the busy stops, and removes one she doesn't need. What does the last line print?",
        files: ["truck_stops.csv"],
        code: "stops <- read.csv(\"truck_stops.csv\")\nstops$busy <- stops$foot_traffic > 250\nstops$area <- NULL\nnames(stops)",
        options: [
          { text: "[1] \"stop\"         \"area\"         \"pitch_fee\"    \"foot_traffic\" \"busy\"        ", why: "Assigning `NULL` to a column removes it, so `area` is gone." },
          { text: "[1] \"stop\"         \"pitch_fee\"    \"foot_traffic\"", why: "Line 2 added a column: assign to a name that isn't there yet, and R makes a new column." },
          { text: "[1] \"stop\"         \"pitch_fee\"    \"foot_traffic\" \"busy\"        ", correct: true, why: "Yes: `busy` is a new column, added at the end, and `NULL` removed `area`." },
          { text: "[1] \"busy\"         \"stop\"         \"pitch_fee\"    \"foot_traffic\"", why: "A new column goes on the end, after the ones already there." }
        ],
        hints: ["Is there a column called `busy` before line 2 runs? And what does `NULL` mean?"],
        explain: [
          "Assign to a new name after `$` and R adds a column, one value per row: here `TRUE` for the three stops with more than 250 people passing an hour. Assign `NULL` to a column and it's gone.",
          "`clean_orders()` does both: `orders$week <- ...` adds the week as a number, and `orders$week_text <- NULL` removes the old text version."
        ]
      },
      {
        id: "q4", type: "choice", kind: "predict",
        prompt: "Rosa's stops file has lost its `station` row, so `stops` in your session has only four stops. 60 of her 300 orders are from the station. What does the last line print?",
        setup: "stops <- read.csv(\"truck_stops.csv\")\nstops <- stops[stops$stop != \"station\", ]",
        files: ["truck_orders.csv", "truck_stops.csv"],
        code: "orders <- read.csv(\"truck_orders.csv\")\nwith_stops <- merge(orders, stops, by = \"stop\")\nnrow(with_stops)",
        breaks: { line: 2, fix: "with_stops <- merge(orders, stops, by = \"stop\", all.x = TRUE)" },
        options: [
          { text: "[1] 300", why: "That's what `all.x = TRUE` gives: every order kept, with `NA` for the station's details." },
          { text: "[1] 4", why: "4 is how many rows `stops` has now. `merge()` gives one row for each matched order." },
          { text: "[1] 240", correct: true, why: "Yes: the 60 station orders find no match in `stops`, so they're dropped without a word." },
          { text: "[1] 60", why: "60 is how many orders were *lost*: the station's. The merge keeps the other 240." }
        ],
        hints: ["How many orders were at the station, and can they find a match in `stops`?"],
        explain: [
          "`merge()` keeps only rows whose key is in both tables, and says nothing about the rest. Always compare `nrow()` before and after a merge.",
          "`all.x = TRUE` keeps every row of the first table: the station's orders stay, with `NA` for `pitch_fee` and `foot_traffic`."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "`orders` is already in your session, cleaned by `clean_orders()`. Give every order its stop's details: join `stops` to `orders` by their shared `stop` column, and store the result as `with_stops`.",
          "The last two lines print the row counts before and after, so you can see whether any order went missing."
        ],
        setup: CLEAN_SETUP,
        files: ["truck_orders.csv", "truck_stops.csv"],
        starter: "stops <- read.csv(\"truck_stops.csv\")\n# Add each stop's details to its orders\nwith_stops <- ___\nnrow(orders)\nnrow(with_stops)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "with_stops", fail: "Store the joined table as `with_stops`." },
          { r: "all(c(\"pitch_fee\", \"foot_traffic\") %in% names(with_stops))", fail: "`with_stops` should have the stops' columns too: `pitch_fee` and `foot_traffic`." },
          { r: "nrow(with_stops) == 300", fail: "Every order should still be there: 300 rows." },
          { r: "all(with_stops$pitch_fee == c(market = 35, campus = 20, office = 30, park = 25, station = 40)[as.character(with_stops$stop)])", fail: "Each order should get its own stop's details. `merge()` matches the rows by their shared `stop` column; setting the tables side by side doesn't." },
          { output: "[1] 300", fail: "Keep the two `nrow()` lines, so you can compare the counts." }
        ],
        solution: "stops <- read.csv(\"truck_stops.csv\")\n# Add each stop's details to its orders\nwith_stops <- merge(orders, stops, by = \"stop\")\nnrow(orders)\nnrow(with_stops)",
        hints: [
          "`merge()` needs both tables, and the name of the column they share.",
          "The shared column goes in `by =`, in quotes."
        ],
        explain: [
          "300 rows before and 300 after: every order found its stop, and now carries that stop's `pitch_fee` and `foot_traffic`.",
          "`merge()` matches rows by a key. Its plainer cousins match nothing: `rbind()` stacks tables with the same columns one under the other, `cbind()` sets columns side by side, and `do.call(rbind, ...)` stacks a whole list of tables."
        ]
      },
      {
        id: "q5", type: "choice", kind: "predict",
        prompt: "`write.csv()` saves a table to a file, and unless you tell it otherwise, it saves the row numbers too. Rosa saves her stops, then reads the file back. What does the last line print?",
        files: ["truck_stops.csv"],
        code: "stops <- read.csv(\"truck_stops.csv\")\nwrite.csv(stops, \"stops_copy.csv\")\nnames(read.csv(\"stops_copy.csv\"))",
        breaks: { line: 2, fix: "write.csv(stops, \"stops_copy.csv\", row.names = FALSE)" },
        options: [
          { text: "[1] \"X\"            \"stop\"         \"area\"         \"pitch_fee\"    \"foot_traffic\"", correct: true, why: "Yes: the row numbers were saved as an extra first column, and reading the file back names that column `X`." },
          { text: "[1] \"stop\"         \"area\"         \"pitch_fee\"    \"foot_traffic\"", why: "That's what you get with `row.names = FALSE`. Without it, the row numbers are saved as well." },
          { text: "[1] 4", why: "`names()` lists the column names; it doesn't count them." },
          { text: "[1] \"stop\"         \"area\"         \"pitch_fee\"    \"foot_traffic\" \"X\"", why: "The row numbers are written in *front* of the other columns, not at the end." }
        ],
        hints: ["What does `write.csv()` save besides the four columns, unless you tell it not to?"],
        explain: [
          "Without `row.names = FALSE`, `write.csv()` saves the row numbers 1 to 5 as an extra column, which comes back as `X`. Save and reload again, and you get another one.",
          "Write `write.csv(stops, \"stops_copy.csv\", row.names = FALSE)`, then read the file back to check it."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry wants to know how many of Rosa's orders came to more than 15 dollars. His count looks high, and his table is full of `NA`. Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        code: "orders <- read.csv(\"truck_orders.csv\")\nbig_orders <- orders[orders$order_total > 15, ]\ncat(\"Orders over 15 dollars:\", nrow(big_orders), \"\\n\")\nhead(big_orders[, c(\"stop\", \"order_total\")], 4)",
        broken: 2,
        fixes: [
          { text: "big_orders <- orders[orders$order_total >= 15, ]", why: "`>=` moves the cut-off, but a missing total still gives `NA`, so the `NA` rows still sneak in." },
          { text: "big_orders <- orders[orders$order_total > 15 & !is.na(orders$stop), ]", why: "The guard is on the wrong column: `stop` has no missing values; `order_total` does." },
          { text: "big_orders <- orders[!is.na(orders$order_total) & orders$order_total > 15, ]", correct: true, why: "Yes: a missing total now gives `FALSE`, so only the real big orders are kept: 25 of them." },
          { text: "big_orders <- orders[orders$order_total > 15, na.rm = TRUE]", why: "`[ ]` has no `na.rm` argument: R would stop with `unused argument (na.rm = TRUE)`." }
        ],
        hints: ["What is `NA > 15`? And what does `[ ]` do with an `NA` in the row slot?"],
        explain: [
          "A missing total makes the condition `NA`, and an `NA` in the row slot gives back a row full of `NA`. Barry's count of 40 includes all 15 of them.",
          "Guard the condition with `!is.na(...) &`, or use `subset(orders, order_total > 15)`, which leaves out `NA` rows by itself."
        ]
      }
    ],
    wrap: "A map of your stops goes up on the side of the truck, each pin labelled with its pitch fee and foot traffic. Every order now knows where it was sold."
  });

  // ---------------------------------------------------------------------------------------
  // 3.3 Which stop pays best? — one number per group
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "3.3", week: 3, order: 3,
    title: "Which stop pays best?",
    story: "Ms Okoye is back with one question: which of Rosa's five stops pays best? One average per stop will answer it, as long as nothing goes quietly missing on the way.",
    idea: {
      title: "One number per group: split, apply, combine",
      body: [
        "To get one number per group, R **splits** the rows by group, **applies** a function to each piece, and **combines** the answers. `aggregate(order_total ~ item, data = orders, FUN = mean)` reads: *order total by item, using the mean*. What you summarise goes on the left of `~`; the groups go on the right, joined by `+` when there are two.",
        "`tapply()` does the same job for one column and hands back a named vector. To *count* the rows in each group, use `table()`, or `xtabs()` with nothing on the left of `~`; give either two columns for a two-way count. `prop.table()` turns counts into shares (`margin = 1` makes each row add up to 1), and `apply()` runs a function over every row or column of a table.",
        { warn: "`aggregate()` quietly leaves out every row with an `NA` in the columns it uses. With `order_total` on the left, that's 285 of Rosa's 300 orders, and it never says so." }
      ],
      examples: [
        { code: "aggregate(order_total ~ item, data = orders, FUN = mean)", setup: CLEAN_SETUP, files: ["truck_orders.csv"] },
        { code: "round(tapply(orders$order_total, orders$item, mean, na.rm = TRUE), 2)", setup: CLEAN_SETUP, files: ["truck_orders.csv"] },
        { code: "xtabs(~ stop + rating, data = orders)", setup: CLEAN_SETUP, files: ["truck_orders.csv"] }
      ]
    },
    newToday: ["aggregate()", "tapply()", "xtabs()", "prop.table()", "apply()"],
    items: [
      {
        id: "q1", type: "choice", kind: "function",
        prompt: "Rosa wants the average order for every pair of stop and deal. Which line does it?",
        options: [
          { text: "`aggregate(order_total ~ stop + deal, data = orders, FUN = length)`", why: "`FUN = length` counts the orders in each pair. To average them, use `FUN = mean`." },
          { text: "`aggregate(stop + deal ~ order_total, data = orders, FUN = mean)`", why: "The sides are swapped: what you summarise goes on the left of `~`, the groups on the right." },
          { text: "`aggregate(order_total ~ stop + deal, data = orders, FUN = mean)`", correct: true, why: "Yes: `order_total` on the left, both groups on the right joined by `+`, and `FUN = mean`." },
          { text: "`aggregate(order_total ~ stop, data = orders, FUN = mean)`", why: "That's one average per stop. The deal isn't used at all." }
        ],
        hints: ["What goes on the left of `~`, and how do you name two groups on the right?"],
        explain: "Join two groups with `+`: `order_total ~ stop + deal` gives one row for every pair, 15 rows here (5 stops × 3 deals). That's a long table, one row per group; the next shift turns tables like it wide."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Ms Okoye's question: which stop pays best? `orders` is already in your session, cleaned by `clean_orders()`.",
          "Use `aggregate()` to work out the average `order_total` at each stop, and store it as `stop_means`. The last line prints it."
        ],
        setup: CLEAN_SETUP,
        files: ["truck_orders.csv"],
        starter: "# Average order total at each stop\nstop_means <- ___\nstop_means",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "stop_means", fail: "Store the averages as `stop_means`." },
          { uses: ["aggregate"], fail: "Use `aggregate()` for this one." },
          { r: "is.data.frame(stop_means) && nrow(stop_means) == 5", fail: "You should get one row per stop: 5 rows. Put the groups, `stop`, on the right of `~`." },
          { r: "!anyNA(stop_means[[ncol(stop_means)]])", fail: "Some averages are `NA`, because some totals are missing. Add `na.rm = TRUE`, or use the formula `order_total ~ stop`, which leaves them out." },
          { r: "isTRUE(all.equal(stop_means[[ncol(stop_means)]][stop_means[[1]] == \"office\"], 12.56237, tolerance = 1e-6))", fail: "Not quite: average `order_total`, using `FUN = mean`." },
          { outputMatches: "office +12\\.56", fail: "Print `stop_means`, so the averages show." }
        ],
        solution: "# Average order total at each stop\nstop_means <- aggregate(order_total ~ stop, data = orders, FUN = mean)\nstop_means",
        hints: [
          "What you average goes on the left of `~`; the groups go on the right.",
          "Don't forget `data = orders` and `FUN = mean`."
        ],
        explain: [
          "The office pays best, at about 12.56 dollars an order; campus pays least, at about 10.27.",
          "`aggregate()` dropped the 15 orders with no total before averaging, so each mean uses only the orders that have one. Say so when you report it.",
          { tip: "`orders$order_total ~ orders$stop` gives the same averages, but `order_total ~ stop` with `data = orders` is easier to read, and it names the result's columns `stop` and `order_total`." }
        ]
      },
      {
        id: "q2", type: "truefalse",
        statement: "`orders` has 300 rows, and 15 of them have no `order_total`. This prints `[1] 300`, because `aggregate()` counts every row.",
        setup: CLEAN_SETUP,
        files: ["truck_orders.csv"],
        code: "stop_counts <- aggregate(order_total ~ stop, data = orders, FUN = length)\nsum(stop_counts$order_total)",
        answer: false,
        why: "It prints `[1] 285`. `aggregate()` quietly drops the 15 rows with no total before it does anything else.",
        hints: ["What does `aggregate()` do with a row whose `order_total` is `NA`?"],
        explain: [
          "`FUN = length` counts the rows that `aggregate()` really used in each group: all 60 at campus, but only 51 at the station, where most totals went missing.",
          "Count first, then report: *averages from 285 of 300 orders*."
        ]
      },
      {
        id: "q3", type: "choice", kind: "predict",
        prompt: "`orders` is cleaned, so `deal` holds just `combo`, `none` and `sauce`. `tapply()` gives one number per group, as a named vector. What does this print?",
        setup: CLEAN_SETUP,
        files: ["truck_orders.csv"],
        code: "round(tapply(orders$order_total, orders$deal, mean, na.rm = TRUE), 2)",
        options: [
          { text: "combo  none sauce \n13.47 10.49 10.96 ", correct: true, why: "Yes: one mean per deal, named by the deal. Combo orders average about 3 dollars more than orders with no deal." },
          { text: "combo  none sauce \n  100   100   100 ", why: "Those are counts, what `table(orders$deal)` gives. `tapply()` applies `mean` to each deal's totals." },
          { text: "[1] 11.65", why: "That's one average for all the orders together. `tapply()` gives one for each deal." },
          { text: "combo  none sauce \n   NA    NA    NA ", why: "That's what you'd get without `na.rm = TRUE`. Here it's handed on to `mean()`, so the missing totals are left out." }
        ],
        hints: ["Is `mean` run once on everything, or once for each deal?"],
        explain: "`tapply(values, groups, function)` splits `orders$order_total` by deal, applies `mean` to each piece and combines the answers. Extra arguments, such as `na.rm = TRUE`, are handed on to the function. Whether the combo's lead is real is a question for Week 4."
      },
      {
        id: "q4", type: "choice", kind: "predict",
        prompt: "`prop.table()` turns counts into shares of the total. What does this print?",
        setup: CLEAN_SETUP,
        files: ["truck_orders.csv"],
        code: "round(prop.table(xtabs(~ rating, data = orders)), 2)",
        options: [
          { text: "rating\n  2   3   4   5 \n 19  70 110  98 ", why: "Those are the counts that `xtabs()` makes. `prop.table()` turns them into shares." },
          { text: "rating\n   2    3    4    5 \n0.06 0.24 0.37 0.33 ", correct: true, why: "Yes: each count divided by the 297 ratings. The shares add up to 1." },
          { text: "rating\n 2  3  4  5 \n 6 24 37 33 ", why: "Those are percentages. `prop.table()` gives shares that add up to 1; multiply by 100 for percentages." },
          { text: "[1] 1", why: "The shares do add up to 1, but `prop.table()` shows each rating's share, not their sum." }
        ],
        hints: ["Each share is one count divided by the total number of ratings."],
        explain: "`prop.table()` divides every count by the total, so the shares add up to 1: 0.37 of the rated orders got 4 stars. The three missing ratings (the old `-1`s) aren't counted, because `xtabs()` leaves out `NA`."
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "Which stop has the happiest customers? `rating_counts` counts each rating at each stop.",
          "Turn the counts into shares *within each stop*, so that every row adds up to 1. Store them as `rating_shares`. The last line prints them, rounded."
        ],
        setup: CLEAN_SETUP,
        files: ["truck_orders.csv"],
        starter: "rating_counts <- table(orders$stop, orders$rating)\n# Shares within each stop: every row adds up to 1\nrating_shares <- ___\nround(rating_shares, 2)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "rating_shares", fail: "Store the shares as `rating_shares`." },
          { r: "isTRUE(all.equal(as.vector(apply(rating_shares, 1, sum)), rep(1, 5)))", fail: "Each stop's row should add up to 1. Which `margin` means rows?" },
          { r: "isTRUE(all.equal(as.vector(rating_shares), local({ o <- read.csv(\"truck_orders.csv\"); o$rating[o$rating == -1] <- NA; as.vector(prop.table(table(o$stop, o$rating), 1)) })))", fail: "Not quite: each share should be a count divided by its own stop's total." },
          { outputMatches: "^ *market +0\\.10 +0\\.14 +0\\.37 +0\\.39", fail: "Keep the last line, so the rounded shares print." }
        ],
        solution: "rating_counts <- table(orders$stop, orders$rating)\n# Shares within each stop: every row adds up to 1\nrating_shares <- prop.table(rating_counts, margin = 1)\nround(rating_shares, 2)",
        hints: [
          "`prop.table()` takes a `margin`: 1 for rows, 2 for columns.",
          "Each row is a stop, and you want each stop's shares to add up to 1."
        ],
        explain: [
          "With `margin = 1`, each stop's counts are divided by that stop's own total. The market has the biggest share of 5-star ratings (0.39), and the office the smallest (0.29).",
          "Without a margin, every count is divided by the grand total, so it's the whole table that adds up to 1, not each row."
        ]
      },
      {
        id: "q5", type: "choice", kind: "predict",
        prompt: "`apply()` runs a function over the rows (`1`) or the columns (`2`) of a table. What does this print?",
        setup: "stops <- read.csv(\"truck_stops.csv\")",
        files: ["truck_stops.csv"],
        code: "apply(stops[, c(\"pitch_fee\", \"foot_traffic\")], 2, mean)",
        options: [
          { text: "[1] 147.5 180.0 120.0 102.5 210.0", why: "That's what `1` gives: one mean per row, mixing a fee with a head count. `2` means columns." },
          { text: "   pitch_fee foot_traffic \n          30          274 ", correct: true, why: "Yes: one mean per column, named by the column. The average pitch costs 30 dollars." },
          { text: "[1] 152", why: "That's one mean of all ten numbers together. `apply()` gives one answer per column." },
          { text: "   pitch_fee foot_traffic \n         150         1370 ", why: "Those are the column totals, what `sum` would give. This applies `mean`." }
        ],
        hints: ["Is `2` the rows or the columns?"],
        explain: "`apply(table, 2, mean)` applies `mean` to each column, and `apply(table, 1, mean)` to each row. Use it on columns that are all numbers, as here."
      },
      {
        id: "bug", type: "bug",
        story: "Barry has an answer ready for Ms Okoye: campus pays best, says his script. But campus orders are the smallest on average! Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        code: "orders <- read.csv(\"truck_orders.csv\")\nstop_means <- tapply(orders$order_total, orders$stop, mean)\nround(stop_means, 2)\ncat(\"Best stop:\", names(which.max(stop_means)), \"\\n\")",
        broken: 2,
        fixes: [
          { text: "stop_means <- tapply(orders$order_total, orders$stop, max)", why: "`max()` with an `NA` is `NA` too, and the single biggest order isn't the best average anyway." },
          { text: "stop_means <- tapply(orders$stop, orders$order_total, mean)", why: "The arguments are swapped: the values to average come first, then the groups." },
          { text: "stop_means <- table(orders$stop)", why: "`table()` counts orders: 60 at every stop, so `which.max()` just picks the first, campus, again." },
          { text: "stop_means <- tapply(orders$order_total, orders$stop, mean, na.rm = TRUE)", correct: true, why: "Yes: every stop now gets a real average, and `which.max()` names the office." }
        ],
        hints: ["Look at the averages Barry printed. How many of them can `which.max()` actually compare?"],
        explain: [
          "Every stop except campus has a missing total, so its mean is `NA`. `which.max()` skips `NA`s without a word, so it picked the only stop left: campus, the worst.",
          "With `na.rm = TRUE`, the office comes out on top, at about 12.56 dollars an order."
        ]
      }
    ],
    wrap: "A sales screen lights up in the truck's window: one average per stop, with the office on top. Ms Okoye takes a photo of it for her notes."
  });

  // ---------------------------------------------------------------------------------------
  // 3.4 The weekly planner — long and wide
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "3.4", week: 3, order: 4,
    title: "The weekly planner",
    story: "Rosa plans her weeks on a board in the truck: stops down the side, weeks across the top, takings in every square. Your summaries come out long, one row per stop per week. Today you build the weekly table and learn to turn it either way.",
    idea: {
      title: "The same numbers, long or wide",
      body: [
        "A **long** table has one row per observation and one column per variable: `weekly` has a row for each stop in each week, with the columns `stop`, `week` and `order_total`. It's the shape that `aggregate()`, `merge()` and Week 4's charts work with.",
        "A **wide** table spreads one variable across the top: one row per stop and one column per week, like Rosa's planner. It's the shape for reading across.",
        "Long to wide: `xtabs(order_total ~ stop + week, data = weekly)`, `tapply()` with two groups, or `unstack()`. Wide to long: `stack()` piles columns into one `values` column, with an `ind` column naming the column each value came from, and `as.data.frame(as.table(...))` turns a grid back into rows.",
        { tip: "A long table grows downwards. `rbind()` puts the rows of a second table, with the same columns, underneath the first; `cbind()` sets tables side by side." }
      ],
      examples: [
        { code: "head(weekly, 4)", setup: WEEKLY_SETUP, files: ["truck_orders.csv"] },
        { code: "tapply(weekly$order_total, list(weekly$stop, weekly$week), sum)", setup: WEEKLY_SETUP, files: ["truck_orders.csv"] }
      ]
    },
    newToday: ["stack()", "unstack()", "as.data.frame()", "as.table()"],
    items: [
      {
        id: "q1", type: "truefalse",
        statement: "Rosa's planner board, with one row per stop and one column per week, is a **long** table.",
        answer: false,
        why: "It's **wide**: the weeks are spread across the top as columns. The long version has a row for every stop in every week: 20 rows.",
        hints: ["In which shape does each week get a row of its own?"],
        explain: [
          "**Wide** tables are made for reading: one stop's four weeks sit side by side. **Long** tables are made for R: `aggregate()`, `merge()` and Week 4's charts want one row per observation and one column per variable.",
          "Neither shape is wrong. Pick the one the next job needs."
        ]
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Build the long table behind Rosa's planner: her total takings for each stop in each week.",
          "First turn `week_text` into a number, then use `aggregate()` with two groups and `FUN = sum`. Store the result as `weekly`. The last two lines show its shape and first rows."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# 1. The week as a number: \"W03\" becomes 3\norders$week <- ___\n# 2. Total takings for each stop in each week\nweekly <- ___\ndim(weekly)\nhead(weekly, 3)",
        checks: [
          { r: "!exists(\"orders\") || is.null(orders$week) || !anyNA(orders$week)", fail: "Some weeks became `NA`: take the `W` off with `sub()` first, then turn the text into a number." },
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { r: "is.numeric(orders$week) & all(orders$week %in% 1:4)", fail: "`orders$week` should hold the numbers 1 to 4, not text such as \"W03\" or \"03\"." },
          { exists: "weekly", fail: "Store the summary as `weekly`." },
          { r: "is.data.frame(weekly) && nrow(weekly) == 20", fail: "You should get one row per stop per week, 20 rows: put both groups, `stop` and `week`, on the right of `~`." },
          { r: "!anyNA(weekly[[ncol(weekly)]])", fail: "Some totals are `NA`, because some order totals are missing. Add `na.rm = TRUE`, or use the formula `order_total ~ stop + week`, which leaves them out." },
          { r: "isTRUE(all.equal(sum(weekly[[ncol(weekly)]]), 3321.25))", fail: "Each row should hold that week's total takings: use `FUN = sum`." },
          { output: "[1] 20  3", fail: "Keep the `dim(weekly)` line, so you can see the shape." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# 1. The week as a number: \"W03\" becomes 3\norders$week <- as.integer(sub(\"W\", \"\", orders$week_text))\n# 2. Total takings for each stop in each week\nweekly <- aggregate(order_total ~ stop + week, data = orders, FUN = sum)\ndim(weekly)\nhead(weekly, 3)",
        hints: [
          "Step 1 is a fix from Week 2: take the letter off with `sub()`, then turn the text into a whole number.",
          "Step 2 is `aggregate()` with the takings on the left of `~`, both groups on the right, and `FUN = sum`."
        ],
        explain: [
          "`weekly` is the long summary: 20 rows, one per stop per week, with the takings in `order_total`. The planner's grid is built from it.",
          "As always, `aggregate()` left out the 15 orders with no total, so these takings count only the orders that have one."
        ]
      },
      {
        id: "q2", type: "choice", kind: "predict",
        prompt: "`weekly` is already in your session: Rosa's takings in the long shape, 20 rows (5 stops × 4 weeks) with the columns `stop`, `week` and `order_total`. `unstack()` spreads `order_total` into one column per week. What does this print?",
        setup: WEEKLY_SETUP,
        files: ["truck_orders.csv"],
        code: "dim(unstack(weekly, order_total ~ week))",
        options: [
          { text: "[1] 4 5", why: "Rows and columns are swapped. Each week becomes a column, so there are 4 columns, and `dim()` gives the rows first." },
          { text: "[1] 20  3", why: "That's the shape of `weekly` itself. `unstack()` reshapes it: the same 20 numbers in fewer rows and more columns." },
          { text: "[1] 5 4", correct: true, why: "Yes: one row per stop and one column per week. The same 20 numbers, now wide." },
          { text: "[1] 20  4", why: "The rows shrink too. With the weeks spread across the top, each stop needs only one row." }
        ],
        hints: ["Each week becomes a column. What is left to make the rows?"],
        explain: [
          "The same 20 numbers in two shapes: 20 × 3 long, 5 × 4 wide.",
          "`unstack()` names its new columns `X1` to `X4` and drops the stop names, so for a planner `xtabs()` is usually handier."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "Now fill in Rosa's planner: one row per stop, one column per week. `weekly` is already in your session.",
          "Use `xtabs()` with the takings on the left of `~`, and store the grid as `planner`. The last line prints it."
        ],
        setup: WEEKLY_SETUP,
        files: ["truck_orders.csv"],
        starter: "# Rosa's planner: stops down the side, weeks across the top\nplanner <- ___\nplanner",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "planner", fail: "Store the grid as `planner`." },
          { r: "identical(as.vector(dim(planner)), c(5L, 4L))", fail: "The planner should have 5 rows (the stops) and 4 columns (the weeks): `stop` first, then `week`." },
          { r: "isTRUE(all.equal(as.vector(planner[\"office\", \"2\"]), 196.66))", fail: "Each square should hold that stop's takings for that week: put `order_total` on the left of `~`." },
          { outputMatches: "^ *office +182\\.68 +196\\.66", fail: "Print `planner`, so the grid shows." }
        ],
        solution: "# Rosa's planner: stops down the side, weeks across the top\nplanner <- xtabs(order_total ~ stop + week, data = weekly)\nplanner",
        hints: [
          "The takings go on the left of `~`; on the right, the rows' group comes first, then the columns' group.",
          "The data is `weekly`, so finish with `data = weekly`."
        ],
        explain: [
          "The same 20 numbers, now in a 5 × 4 grid. Reading across is easy: the office's best week was week 2 (196.66), and the park's worst was week 4 (135.00).",
          "`tapply()` with two groups builds the same grid; `unstack()` does too, but it drops the stop names."
        ]
      },
      {
        id: "q3", type: "choice", kind: "function",
        prompt: "Week 5's takings arrive as `week_5`: five rows, one per stop, with the same three columns as `weekly`. Which line adds them under the other 20 rows, so `weekly` stays long?",
        options: [
          { text: "`weekly <- cbind(weekly, week_5)`", why: "`cbind()` sets tables side by side: it adds columns, not rows." },
          { text: "`weekly <- rbind(weekly, week_5)`", correct: true, why: "Yes: `rbind()` stacks tables with the same columns, one under the other. `weekly` now has 25 rows." },
          { text: "`weekly <- merge(weekly, week_5, by = \"stop\")`", why: "`merge()` matches rows by `stop` and puts their columns side by side. It doesn't add rows underneath." },
          { text: "`weekly <- stack(week_5)`", why: "`stack()` piles the columns of one table into a single column. It can't join two tables, and this line throws the first four weeks away." }
        ],
        hints: ["One of these adds rows, one adds columns, one matches on a key, and one reshapes a single table."],
        explain: [
          "`rbind()` binds rows: it puts a table with the same columns under another. `cbind()` binds columns: it sets tables side by side.",
          "A long table grows downwards: each new week is five more rows, and nothing else changes. To stack a whole list of tables at once, use `do.call(rbind, ...)`."
        ]
      },
      {
        id: "q4", type: "choice", kind: "predict",
        prompt: "The market's row of `stops` is wide: its pitch fee and foot traffic sit side by side. What does `stack()` make of it?",
        setup: "stops <- read.csv(\"truck_stops.csv\")",
        files: ["truck_stops.csv"],
        code: "stack(stops[1, c(\"pitch_fee\", \"foot_traffic\")])",
        options: [
          { text: "  pitch_fee foot_traffic\n1        35          260", why: "That's the wide row you started with. `stack()` turns its two columns into two rows." },
          { text: "  values          ind\n1     35    pitch_fee\n2    260 foot_traffic", correct: true, why: "Yes: one row per value, with `ind` saying which column each one came from." },
          { text: "[1]  35 260", why: "`stack()` keeps track of where each value came from, so you get a table with an `ind` column, not a bare vector." },
          { text: "  values ind\n1     35   1\n2    260   2", why: "`ind` holds the *names* of the old columns, not their positions." }
        ],
        hints: ["Each of the two values becomes a row. What does R need to remember about each one?"],
        explain: "`stack()` turns columns into rows: the numbers go in `values`, and `ind` records which column each came from. That's the long shape: one row per number, one column per variable."
      },
      {
        id: "q5", type: "truefalse",
        statement: "The second line turns the wide planner back into a long table, with one row for each stop in each week.",
        setup: WEEKLY_SETUP,
        files: ["truck_orders.csv"],
        code: "planner <- xtabs(order_total ~ stop + week, data = weekly)\nlong_again <- as.data.frame(as.table(planner))\nhead(long_again, 3)",
        answer: true,
        why: "`as.data.frame(as.table(...))` lists every square of the grid as a row: 20 rows, each with its `stop`, its `week` and its value.",
        hints: ["A grid has a stop and a week for every square. What happens when each square becomes a row?"],
        explain: [
          "`as.data.frame(as.table(planner))` is the way back from a grid to the long shape: one row per square. R calls the value column `Freq`, because it expects counts; here it holds takings.",
          "Long to wide and back again, without losing a single number."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry offers to fill in your planner. According to his script, every stop took exactly 15 dollars in every week. Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        code: "orders <- read.csv(\"truck_orders.csv\")\norders$week <- as.integer(sub(\"W\", \"\", orders$week_text))\nplanner <- table(orders$stop, orders$week)\nplanner",
        broken: 3,
        fixes: [
          { text: "planner <- xtabs(order_total ~ stop + week, data = orders)", correct: true, why: "Yes: with `order_total` on the left, `xtabs()` adds up the takings in each square instead of counting orders." },
          { text: "planner <- xtabs(~ stop + week, data = orders)", why: "With nothing on the left of `~`, `xtabs()` counts rows, just like `table()`: still 15 in every square." },
          { text: "planner <- xtabs(~ stop + week + order_total, data = orders)", why: "On the right of `~`, `order_total` becomes a third group to count by: a huge three-way table of counts, mostly 0s, and still no sums." },
          { text: "planner <- prop.table(table(orders$stop, orders$week))", why: "That turns the counts into shares of all 300 orders (0.05 in every square). It still never looks at the money." }
        ],
        hints: ["Does `table()` ever look at `order_total`?"],
        explain: [
          "`table()` counts rows: every stop served 15 orders a week, so every square says 15. Barry's planner shows orders, not dollars.",
          "`xtabs()` with a column on the left of `~` adds that column up in each square, which gives the takings grid Rosa wanted."
        ]
      }
    ],
    wrap: "The weekly planner board is full at last: five stops, four weeks, takings in every square. Ms Okoye likes what she sees, but before she backs a second truck she wants the numbers described, pictured and tested."
  });
})();
