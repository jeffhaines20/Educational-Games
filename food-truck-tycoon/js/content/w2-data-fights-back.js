/*
 * Food Truck Tycoon — Week 2: the lunch rush (the data starts fighting back).
 * Sessions 2.1–2.4. Format: docs/DESIGN.md §6; course rules: docs/COURSE-MAP.md.
 * Shift 2.3 is the worked example for every content writer.
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------------------
  // 2.3 The order rail — lists at work
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "2.3", week: 2, order: 3,
    title: "The order rail",
    story: "The lunch rush is over and the order rail is crowded with tickets from different stops. Before closing, Rosa wants a quick total for each stop — and a check that nothing in her records is quietly wrong.",
    idea: {
      title: "Run a function over every item in a list",
      body: [
        "A list can hold one vector per stop. `lapply()` runs a function on every item and hands back a **list**; `sapply()` does the same and **simplifies** the answer to a vector when it can.",
        "Hand the function over by its name, without brackets: `sapply(tickets, sum)`."
      ],
      examples: [
        { code: "tickets <- list(market = c(12.5, 9.75, 14), campus = c(8.5, 10.25))\nlapply(tickets, sum)\nsapply(tickets, sum)" }
      ]
    },
    newToday: ["lapply()", "seq_along()", "seq_len()", "complete.cases()"],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "What does this print?",
        code: "tickets <- list(market = c(12.5, 9.75, 14), campus = c(8.5, 10.25))\nsapply(tickets, length)",
        options: [
          { text: "market campus \n     3      2 ", correct: true, why: "Yes: `length()` runs on each item, and `sapply()` simplifies the two answers to a named vector." },
          { text: "$market\n[1] 3\n\n$campus\n[1] 2", why: "That's what `lapply()` prints: a list, one item per stop. `sapply()` simplifies it to a vector." },
          { text: "[1] 5", why: "`sapply()` runs `length()` on each stop separately; it doesn't count all five tickets together." },
          { text: "market campus \n 36.25  18.75 ", why: "Those are the totals from `sum()`. This code asks for `length()` — how many tickets each stop has." }
        ],
        hints: ["`length()` counts the values in one vector. What happens when `sapply()` runs it on each stop?"],
        explain: "`sapply(tickets, length)` counts the tickets at each stop. The names come along for free, so the answer says which count belongs to which stop."
      },
      {
        id: "q2", type: "choice", kind: "function",
        prompt: "Which function always hands back a list, with one item for each item it was given?",
        options: [
          { text: "`lapply()`", correct: true, why: "Right — the *l* is for list. However simple the answers are, `lapply()` keeps them in a list." },
          { text: "`sapply()`", why: "`sapply()` simplifies: when every answer is one number, you get a plain vector instead of a list." },
          { text: "`sum()`", why: "`sum()` adds one vector's values together. It doesn't run anything over a list." },
          { text: "`seq_along()`", why: "`seq_along()` gives the positions 1, 2, 3 … of a vector or list; it doesn't run a function." }
        ],
        hints: ["One of these two cousins keeps the answers in a list; the other simplifies them."],
        explain: "`lapply()` always returns a list. Use `sapply()` when you want a tidy vector — it simplifies whenever every answer has the same length."
      },
      {
        id: "q3", type: "choice", kind: "predict",
        prompt: "The park stop was rained off, so it has no tickets at all. What does the second line print?",
        code: "rained_off <- c()\n1:length(rained_off)",
        breaks: { line: 2, fix: "seq_along(rained_off)" },
        options: [
          { text: "[1] 1 0", correct: true, why: "Yes — `length(rained_off)` is 0, so `1:0` counts *down* from 1 to 0: two positions that don't exist." },
          { text: "integer(0)", why: "That's what `seq_along(rained_off)` gives — no positions at all. `1:length()` isn't that clever." },
          { text: "[1] 0", why: "`length()` alone would print 0, but `1:` builds a sequence from 1 to that number." },
          { text: "[1] 1", why: "The sequence runs from 1 to 0, so it has two values, not one." }
        ],
        hints: ["Work out `length(rained_off)` first, then think about what `1:` does with it."],
        explain: [
          "`1:length(x)` looks harmless, but on an empty vector it gives `1 0` — two positions that don't exist. Anything that uses them goes quietly wrong.",
          "`seq_along(x)` gives exactly the positions that exist: none, for an empty vector. Use `seq_along()` and `seq_len()` instead of `1:length()`."
        ]
      },
      {
        id: "q4", type: "truefalse",
        statement: "This prints `integer(0)`: an empty vector has no positions, so there is nothing to visit.",
        code: "rained_off <- c()\nseq_along(rained_off)",
        answer: true,
        why: "`seq_along()` returns one position per value. With no values, the answer is an empty integer vector, which R prints as `integer(0)`.",
        hints: ["How many values does `rained_off` hold?"],
        explain: "`seq_along()` and `seq_len()` are safe with empty vectors; `1:length()` is not."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "How many of Rosa's orders are **complete**, with nothing missing in any column?",
          "Use `complete.cases()`: it gives `TRUE` for each row with no `NA`. Store the count in `complete_count`, then print it."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# Rows with nothing missing\ncomplete_count <- ___\ncomplete_count",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "complete_count", fail: "Store the count in `complete_count`." },
          { r: "isTRUE(all.equal(complete_count, 285))", fail: "Not quite: count the `TRUE` values that `complete.cases(orders)` gives back." },
          { uses: ["complete.cases"], fail: "Use `complete.cases()` for this one." },
          { output: "[1] 285", fail: "Print `complete_count` so the answer shows in the console." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# Rows with nothing missing\ncomplete_count <- sum(complete.cases(orders))\ncomplete_count",
        hints: [
          "`complete.cases(orders)` gives one `TRUE` or `FALSE` per row.",
          "`sum()` counts the `TRUE` values: wrap it around `complete.cases(orders)`."
        ],
        explain: [
          "`sum(complete.cases(orders))` is 285, so 15 of the 300 orders have something missing: the 15 order totals the card reader lost.",
          { tip: "Dropping incomplete rows is a decision. Count them first, then write down what you dropped and why." }
        ]
      },
      {
        id: "q5", type: "choice", kind: "message",
        prompt: "A customer left without rating their meal. Why did R stop on the second line?",
        code: "rating <- NA\nif (rating > 3) cat(\"Happy customer\\n\")",
        breaks: { line: 2, fix: "if (!is.na(rating) & rating > 3) cat(\"Happy customer\\n\")" },
        options: [
          { text: "`rating > 3` is `NA`, and `if` needs a plain `TRUE` or `FALSE`", correct: true, why: "Yes: R can't say whether an unknown rating beats 3, so the comparison is `NA` — and `if` can't decide on `NA`." },
          { text: "`cat()` can't print the `\\n` at the end", why: "`\\n` just starts a new line; `cat()` is happy with it. The problem comes before `cat()` runs." },
          { text: "`rating` holds more than one value", why: "That gives a different message: `the condition has length > 1`. Here `rating` is a single `NA`." },
          { text: "`rating` was never created", why: "The first line created it. If it didn't exist, R would say `object 'rating' not found`." }
        ],
        hints: ["What is `NA > 3`? Try to say whether an unknown number is bigger than 3."],
        explain: [
          "Anything compared with `NA` is `NA`. `if` needs a single `TRUE` or `FALSE`, so it stops with `missing value where TRUE/FALSE needed`.",
          "Check for `NA` first: `!is.na(rating) & rating > 3` is `FALSE` for a missing rating, so nothing is printed and the script carries on."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "Rosa wrote `-1` in the rating column when a customer didn't rate their meal. That isn't a rating — it means *not rated*.",
          "Replace every `-1` with `NA`, then look at the summary: the smallest rating should now be a real one."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# -1 means \"not rated\"\norders$rating[orders$rating == -1] <- ___\nsummary(orders$rating)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { r: "sum(is.na(orders$rating)) == 3", fail: "The three `-1` ratings should now be `NA`." },
          { r: "min(orders$rating, na.rm = TRUE) >= 1", fail: "There's still a rating below 1 in `orders$rating`." },
          { outputMatches: "NA's", fail: "Print `summary(orders$rating)` so you can see the `NA's` count." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# -1 means \"not rated\"\norders$rating[orders$rating == -1] <- NA\nsummary(orders$rating)",
        hints: [
          "Which value means *missing* in R?",
          "Put `NA` in the blank: every rating equal to `-1` becomes `NA`."
        ],
        explain: [
          "Before the fix, `summary()` showed a minimum of -1, which no customer could give. After it, the minimum is a real rating and `NA's` counts the three customers who didn't rate.",
          { tip: "Always look at the minimum and maximum of every numeric column. Impossible values are clues." }
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry is proud of his new script: it works out the average lunch and dinner order on his burger bus. But the lunch average comes out as `NA`. Which line is quietly wrong?",
        code: "bus_tickets <- list(lunch = c(9.5, 11, NA), dinner = c(14, 12.5))\nlunch_mean <- mean(bus_tickets$lunch)\ndinner_mean <- mean(bus_tickets$dinner)\ncat(\"Lunch average:\", lunch_mean, \"\\n\")\ncat(\"Dinner average:\", dinner_mean, \"\\n\")",
        broken: 2,
        fixes: [
          { text: "lunch_mean <- mean(bus_tickets$lunch, na.rm = TRUE)", correct: true, why: "Yes: `na.rm = TRUE` tells `mean()` to leave the missing ticket out." },
          { text: "lunch_mean <- mean(bus_tickets[[\"lunch\"]])", why: "`[[\"lunch\"]]` picks out the same vector as `$lunch`, `NA` and all, so the mean is still `NA`." },
          { text: "lunch_mean <- sum(bus_tickets$lunch) / 3", why: "`sum()` of a vector with an `NA` is also `NA`, so this is still `NA`." },
          { text: "lunch_mean <- mean(bus_tickets$lunch == NA)", why: "`== NA` gives `NA` for every value, so this can't work either. Use `is.na()` to find missing values." }
        ],
        hints: ["Which ticket has something missing, and what does `mean()` do with an `NA`?"],
        explain: [
          "One lunch ticket is `NA`, and `mean()` of anything with an `NA` is `NA`. Barry's script didn't stop or warn him — it just printed a useless average.",
          "`mean(bus_tickets$lunch, na.rm = TRUE)` averages the two real tickets. Using `na.rm = TRUE` is a decision: it's worth saying how many values were left out."
        ]
      }
    ],
    wrap: "The rail is clear, every stop is totalled, and an empty stop or a missing rating can't fool you any more. Rosa pins your summary above the till."
  });

  // ---------------------------------------------------------------------------------------
  // 2.4 The business plan — what data analysis is for
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "2.4", week: 2, order: 4,
    title: "The business plan",
    story: "Ms Okoye, an investor, has heard about the truck. Before she'll talk about a second one, she wants a plan: what you'll ask of Rosa's receipts, and how you'll get from a shoebox to an answer.",
    idea: {
      title: "Five stages take you from a question to an answer",
      body: [
        "Every analysis runs through the same five stages: **ask** a clear question, **get** the data, **clean** it, **summarise** it, and **communicate** the answer.",
        { table: { head: ["Stage", "On Rosa's receipts"], rows: [
          ["Ask", "Does the combo deal raise the average order?"],
          ["Get", "`orders <- read.csv(\"truck_orders.csv\")`"],
          ["Clean", "`orders$deal <- trimws(tolower(orders$deal))`"],
          ["Summarise", "`mean(orders$order_total, na.rm = TRUE)`"],
          ["Communicate", "One plain sentence for Ms Okoye, printed with `cat()`"]
        ] } },
        "In the file, each **row** is one observation (one order) and each **column** is one variable. A variable is either a **measurement**, a number you can average like `order_total`, or a **category**, a label you count like `stop`.",
        { tip: "Leaving rows out is a decision. Count them, and write down how many and why." }
      ],
      examples: [
        { code: "orders <- read.csv(\"truck_orders.csv\")\nnrow(orders)\nncol(orders)\nnames(orders)", files: ["truck_orders.csv"] },
        { code: "mean(orders$order_total, na.rm = TRUE)\ntable(orders$stop)", setup: "orders <- read.csv(\"truck_orders.csv\")", files: ["truck_orders.csv"] }
      ]
    },
    newToday: ["nrow()", "ncol()", "names()", "table()", "cat()"],
    items: [
      {
        id: "q1", type: "choice", kind: "concept",
        prompt: "Which of the five stages is the second line?",
        code: "orders <- read.csv(\"truck_orders.csv\")\norders$deal <- trimws(tolower(orders$deal))",
        files: ["truck_orders.csv"],
        options: [
          { text: "Get", why: "Getting the data is the first line, `read.csv()`. The second line works on data you already have." },
          { text: "Clean", correct: true, why: "Yes: it turns nine spellings of three deals into one spelling each, so R can count them properly." },
          { text: "Summarise", why: "A summary boils the data down to a few numbers, like a mean or a count. This line changes the `deal` column but boils nothing down." },
          { text: "Communicate", why: "Communicating means telling someone the answer. This line prints nothing and reports nothing." }
        ],
        hints: ["What happens to `\" None \"` and `\"NONE\"` when this line runs?"],
        explain: "Cleaning fixes the data's problems before you summarise it. After this line, `\" None \"`, `\"NONE\"` and `\"None\"` are all `\"none\"`, so a count of each deal is finally right."
      },
      {
        id: "q2", type: "choice", kind: "concept",
        prompt: "`truck_orders.csv` has 300 rows. What does one row describe?",
        options: [
          { text: "One stop and all of its orders", why: "Then the file would have just 5 rows. Each stop turns up on 60 rows, one for each of its orders." },
          { text: "One week of trading", why: "There are only 4 weeks but 300 rows. The week is a column, recorded for every order." },
          { text: "One order", correct: true, why: "Yes: each row is one observation, here one order, and each column records one thing about it." },
          { text: "One item on the menu", why: "The menu has four items, but there are 300 rows: each item appears on many rows, once per order." }
        ],
        hints: ["Is there anything Rosa had exactly 300 of?"],
        explain: "A row is one **observation**: here, one order. A column is one **variable**: one thing recorded about every order, such as its `stop` or its `order_total`. That's why `str(orders)` reports 300 *obs.* of 8 *variables*."
      },
      {
        id: "q3", type: "choice", kind: "concept",
        prompt: "The **ask** stage comes first. Which of these questions can Rosa's orders file answer?",
        options: [
          { text: "Why do customers choose the combo deal?", why: "The file records *which* deal each customer chose, not *why*. You would have to ask them." },
          { text: "How many people walked past without buying?", why: "The file holds orders only. Someone who didn't buy left no row at all." },
          { text: "How long did each customer wait for their food?", why: "No column records waiting times, so no R code can find them." },
          { text: "Which stop has the highest average order?", correct: true, why: "Yes: every row has a `stop` and an `order_total`, which is all this question needs." }
        ],
        hints: ["The columns are `stop`, `item`, `deal`, `week_text`, `order_total`, `rating` and `spice`. Which question could you answer from those alone?"],
        explain: "A good question is one your variables can answer. Before you write any R, check that the file has a column for every part of the question; if it doesn't, change the question or get more data."
      },
      {
        id: "q4", type: "choice", kind: "message",
        prompt: "Rosa tried to summarise where she sold with `mean()`. What went wrong?",
        code: "orders <- read.csv(\"truck_orders.csv\")\nmean(orders$stop)",
        files: ["truck_orders.csv"],
        breaks: { line: 2, fix: "table(orders$stop)" },
        options: [
          { text: "`$` only works on lists, not on data frames", why: "A data frame *is* a list of columns, so `$` works: `orders$stop` is the stop column." },
          { text: "`stop` holds missing values, so it needs `na.rm = TRUE`", why: "`na.rm = TRUE` only leaves out `NA`s. It can't turn stop names into numbers, so R would still warn." },
          { text: "`stop` is a category, not a number", correct: true, why: "Yes: names like `\"park\"` can't be averaged. You average a measurement and count a category: `table(orders$stop)` counts the orders at each stop." },
          { text: "The file wasn't read, so `orders` doesn't exist", why: "Then R would stop with `object 'orders' not found`. The first line read the file." }
        ],
        hints: ["What kind of values does `orders$stop` hold? Could you add them up?"],
        explain: [
          "A **measurement** is a number you can average, like `order_total`. A **category** is a label you count, like `stop`. Use `mean()` on measurements and `table()` on categories.",
          "R didn't stop here: it printed `NA` with a warning and carried on. Always read warnings, because they're often the only clue."
        ]
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Run four of the stages on Rosa's question *Which deal do customers choose most?*",
          "The script already gets the data and summarises it. Fill in the **clean** step, so that each deal has one spelling."
        ],
        files: ["truck_orders.csv"],
        starter: "# Ask: which deal do customers choose most?\n# Get\norders <- read.csv(\"truck_orders.csv\")\n# Clean: one spelling for each deal\norders$deal <- ___\n# Summarise\ntable(orders$deal)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { r: "length(table(orders$deal)) == 3", fail: "There should be exactly three deals left. Remove the spaces and the capitals." },
          { r: "all(orders$deal %in% c(\"none\", \"sauce\", \"combo\"))", fail: "Some deals still have capitals or spaces: make every spelling lower case, with no spaces." },
          { outputMatches: "^combo +none +sauce", fail: "Keep the `table()` line, so the counts print." }
        ],
        solution: "# Ask: which deal do customers choose most?\n# Get\norders <- read.csv(\"truck_orders.csv\")\n# Clean: one spelling for each deal\norders$deal <- trimws(tolower(orders$deal))\n# Summarise\ntable(orders$deal)",
        hints: [
          "Two text functions from Session 2.2 do the job: one removes spaces at the ends, one turns capitals into lower case.",
          "Put one inside the other, around `orders$deal`."
        ],
        explain: [
          "After cleaning, `table()` finds exactly 100 orders for each deal. So the answer to Rosa's question is that no deal is more popular: customers choose each one equally often.",
          "Saying that in one plain sentence is the fifth stage, **communicate**."
        ]
      },
      {
        id: "q5", type: "truefalse",
        statement: "`na.rm = TRUE` makes this average use all 300 of Rosa's orders.",
        code: "orders <- read.csv(\"truck_orders.csv\")\nmean(orders$order_total, na.rm = TRUE)",
        files: ["truck_orders.csv"],
        answer: false,
        why: "`na.rm = TRUE` *removes* the 15 orders with no total, so this average comes from 285 orders, not 300.",
        hints: ["What do the letters *rm* in `na.rm` stand for?"],
        explain: [
          "Every `na.rm = TRUE` leaves rows out of that calculation. That's often the right call, but it is a decision, so report it.",
          { quote: "Average order 11.65 dollars, from the 285 orders that have a total.", by: "Your report to Ms Okoye" }
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "Ms Okoye wants to know how many orders the averages leave out.",
          "Count the orders with no `order_total` and store the count in `n_dropped`. The last line records the decision in plain words."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# Orders with no total are left out of every average\nn_dropped <- ___\ncat(\"Left out\", n_dropped, \"of\", nrow(orders), \"orders: no total\\n\")",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "n_dropped", fail: "Store the count in `n_dropped`." },
          { r: "isTRUE(all.equal(n_dropped, 15))", fail: "Not quite: count the missing values in `orders$order_total`." },
          { output: "Left out 15 of 300 orders: no total", fail: "Keep the `cat()` line, so the decision is printed." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# Orders with no total are left out of every average\nn_dropped <- sum(is.na(orders$order_total))\ncat(\"Left out\", n_dropped, \"of\", nrow(orders), \"orders: no total\\n\")",
        hints: [
          "Which Week 1 function says `TRUE` for every missing value?",
          "`is.na()` marks each missing total `TRUE`, and `sum()` counts the `TRUE`s."
        ],
        explain: [
          "15 of the 300 orders have no total (the card reader failed), so every average of `order_total` rests on 285 orders.",
          { tip: "Record every row you drop where readers will see it: how many, and why. A printed line like this one, or a comment in the script, does the job." }
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry has been peeking at Rosa's books. His script says her truck took just 8 orders in four weeks. Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        code: "rosa_orders <- read.csv(\"truck_orders.csv\")\nn_orders <- length(rosa_orders)\ncat(\"Rosa's truck took\", n_orders, \"orders\\n\")\ncat(\"That is\", n_orders / 4, \"orders a week\\n\")",
        broken: 2,
        fixes: [
          { text: "n_orders <- ncol(rosa_orders)", why: "`ncol()` counts columns, the 8 variables: exactly what `length()` was already doing." },
          { text: "n_orders <- nrow(rosa_orders)", correct: true, why: "Yes: `nrow()` counts rows, and each row is one order: 300 orders, 75 a week." },
          { text: "n_orders <- length(names(rosa_orders))", why: "`names()` gives the 8 column names, so this still counts variables, not orders." },
          { text: "n_orders <- sum(rosa_orders$order_total)", why: "That adds up money, not orders, and with 15 totals missing the answer is `NA` anyway." }
        ],
        hints: ["A data frame is a list of columns. What does `length()` count for a list?"],
        explain: [
          "A data frame is a list of columns, so `length()` counts its columns: 8 variables. Barry wanted the number of observations, which is the number of rows.",
          "Use `nrow()` for rows (observations) and `ncol()` for columns (variables)."
        ]
      }
    ],
    wrap: "The business plan hangs on a clipboard by the till: five stages, with every dropped row written down. Ms Okoye promises to come back for the numbers."
  });
})();
