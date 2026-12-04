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
})();
