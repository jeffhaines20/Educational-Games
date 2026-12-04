/*
 * Food Truck Tycoon — Week 2: the lunch rush (the data starts fighting back).
 * Sessions 2.1–2.4. Format: docs/DESIGN.md §6; course rules: docs/COURSE-MAP.md.
 * Shift 2.3 is the worked example for every content writer.
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------------------
  // 2.1 The lunch rush — vectors that lie
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "2.1", week: 2, order: 1,
    title: "The lunch rush",
    story: "The lunch rush hits, and order tickets pour out of the new printer. In a rush, Rosa warns, vectors can lie: R sometimes hands you a wrong answer without stopping.",
    idea: {
      title: "When two vectors differ in length, R recycles the shorter one",
      body: [
        "Arithmetic on two vectors works value by value: first with first, second with second. If one vector is shorter, R **recycles** it, starting again from its first value. `order_totals + 1` is recycling too: the single 1 is reused for every ticket.",
        "When the longer length isn't a multiple of the shorter one, R prints a **warning**. A warning doesn't stop the script: the next lines run on, using the odd answer. Only an **error** stops it.",
        { warn: "Read every warning. It's often the only sign that an answer is wrong." }
      ],
      examples: [
        { code: "order_totals <- c(11.5, 9, 14.25, 8)\norder_totals + 1\nc(1, 2, 3, 4) + c(10, 20)" }
      ]
    },
    newToday: ["ifelse()", "any()", "all()", "as.numeric()"],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "Tickets 2 and 4 are take-away, which adds 50 cents for the box. What does the second line print?",
        code: "order_totals <- c(11.5, 9, 14.25, 8)\norder_totals + c(0, 0.5)",
        options: [
          { text: "[1] 11.5  9.5", why: "R doesn't stop when the shorter vector runs out: it starts it again, so all four tickets get an answer." },
          { text: "[1] 11.50  9.50 14.25  8.00", why: "That uses `c(0, 0.5)` once and then adds nothing. R recycles it, so ticket 4 gets the 50 cents too." },
          { text: "[1] 12.00  9.50 14.75  8.50", why: "That adds 50 cents to every ticket. The 0 in `c(0, 0.5)` means tickets 1 and 3 get nothing." },
          { text: "[1] 11.50  9.50 14.25  8.50", correct: true, why: "Yes: `c(0, 0.5)` is recycled to `0, 0.5, 0, 0.5`, so tickets 2 and 4 each gain 50 cents." }
        ],
        hints: ["Write `c(0, 0.5)` out again and again until it's as long as the four tickets."],
        explain: "R recycles the shorter vector from its start: `c(0, 0.5)` becomes `0, 0.5, 0, 0.5`. Four divides by two, so there's no warning, and here it's exactly what Rosa wanted."
      },
      {
        id: "q2", type: "choice", kind: "predict",
        prompt: "What do the last two lines print?",
        code: "order_totals <- c(11.5, 9, 14.25, 8)\nany(order_totals > 14)\nall(order_totals > 8)",
        options: [
          { text: "[1] TRUE\n[1] TRUE", why: "Look at the last ticket: 8 is not *more than* 8, so not every total passes." },
          { text: "[1] FALSE FALSE  TRUE FALSE\n[1]  TRUE  TRUE  TRUE FALSE", why: "Those are the two comparisons on their own. `any()` and `all()` boil each one down to a single answer." },
          { text: "[1] TRUE\n[1] FALSE", correct: true, why: "Yes: one total, 14.25, is over 14, so `any()` is `TRUE`. But 8 is not more than 8, so `all()` is `FALSE`." },
          { text: "[1] FALSE\n[1] TRUE", why: "That's the wrong way round: one total is over 14, and one isn't more than 8." }
        ],
        hints: ["`any()` asks *is at least one `TRUE`?* and `all()` asks *is every one `TRUE`?* Check the last ticket carefully."],
        explain: "`any()` and `all()` turn a whole vector of `TRUE` and `FALSE` into one answer, which is just what `if` needs. Watch the edges: `>` means *more than*, so `8 > 8` is `FALSE`. Use `>=` for *at least*."
      },
      {
        id: "q3", type: "choice", kind: "message",
        prompt: "Rosa wants a shout when a big order comes in. Why did R stop?",
        code: "order_totals <- c(11.5, 9, 14.25, 8)\nif (order_totals > 12) cat(\"Big order!\\n\")",
        breaks: { line: 2, fix: "if (any(order_totals > 12)) cat(\"Big order!\\n\")" },
        options: [
          { text: "`cat()` can't print an exclamation mark inside its quotes", why: "It can: `cat()` prints any text. R stopped before `cat()` ran." },
          { text: "`if` needs one `TRUE` or `FALSE`, but it got four", correct: true, why: "Yes: `order_totals > 12` gives one answer per ticket, and `if` can only make one decision." },
          { text: "One of the four order totals is missing", why: "All four totals are there. A missing value gives a different message: `missing value where TRUE/FALSE needed`." },
          { text: "12 should be written as 12.00", why: "12 and 12.00 are the same number to R." }
        ],
        hints: ["How many `TRUE` or `FALSE` values does `order_totals > 12` give?"],
        explain: [
          "`if` makes one decision, so its condition must be a single `TRUE` or `FALSE`. For one decision about the whole vector, wrap the condition in `any()` or `all()`.",
          "For one decision per ticket, use `ifelse()` instead: it gives back one answer for every value."
        ]
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "The printer marks each ticket for the kitchen: `\"big\"` if its total is over 12 dollars, `\"small\"` if not.",
          "`if` makes only one decision, but `ifelse()` makes one for every value. Use `ifelse()` to store the labels in `sizes`. The last line prints them."
        ],
        setup: "order_totals <- c(11.5, 9, 14.25, 8, 13)",
        starter: "# One label per ticket\nsizes <- ___\nsizes",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "sizes", fail: "Store the labels in `sizes`." },
          { r: "identical(unname(sizes), c(\"small\", \"small\", \"big\", \"small\", \"big\"))", fail: "Not quite: each total over 12 should be `\"big\"`, and the rest `\"small\"`." },
          { uses: ["ifelse"], fail: "Use `ifelse()` for this one." },
          { outputMatches: "^(\\[1\\] )?\"?small\"? +\"?small\"? +\"?big\"? +\"?small\"? +\"?big\"?\\s*$", fail: "Keep the last line, so the labels print." }
        ],
        solution: "# One label per ticket\nsizes <- ifelse(order_totals > 12, \"big\", \"small\")\nsizes",
        hints: [
          "`ifelse()` takes three things: a condition, the answer where it's `TRUE`, and the answer where it's `FALSE`.",
          "The condition is `order_totals > 12`."
        ],
        explain: [
          "`ifelse(order_totals > 12, \"big\", \"small\")` checks every ticket and gives back one label each: five tickets, five labels.",
          "Use `if` for one decision, such as whether to print a message, and `ifelse()` for a decision about every value."
        ]
      },
      {
        id: "q4", type: "truefalse",
        statement: "The second line prints `[1] 4`: R turns the text `\"3\"` into a number for you.",
        code: "tickets_waiting <- \"3\"\ntickets_waiting + 1",
        breaks: { line: 2, fix: "as.numeric(tickets_waiting) + 1" },
        answer: false,
        why: "R stops with `non-numeric argument to binary operator`: it won't do arithmetic on text. `as.numeric()` turns the text into a number first.",
        hints: ["With quotes around it, is `\"3\"` a number or text?"],
        explain: [
          "Arithmetic on text is an **error**: the script stops right there. Recycling only gives a warning, and the script carries on.",
          "`as.numeric(tickets_waiting)` gives the number 3, and then `+ 1` gives 4."
        ]
      },
      {
        id: "q5", type: "choice", kind: "predict",
        prompt: "Rosa rounds three tips to whole dollars. What does this print?",
        code: "round(c(1.5, 2.5, 3.5))",
        options: [
          { text: "[1] 2 3 4", why: "That's rounding as taught at school, where a half always goes up. R sends an exact half to the even neighbour." },
          { text: "[1] 1 2 3", why: "That's always rounding down. R rounds to the nearest whole number, and an exact half goes to the even one." },
          { text: "[1] 2 2 4", correct: true, why: "Yes: R rounds an exact half to the **even** neighbour, so 1.5 and 2.5 both become 2, and 3.5 becomes 4." },
          { text: "[1] 1.5 2.5 3.5", why: "With no `digits =`, `round()` rounds to whole numbers, so every value changes." }
        ],
        hints: ["R's rule for an exact half: go to the nearest **even** number."],
        explain: [
          "`round(2.5)` is 2, not 3. R rounds an exact half to the even neighbour, so halves don't all push totals upwards.",
          "When you report money, use `sprintf(\"%.2f\", x)`, which always shows two decimal places."
        ]
      },
      {
        id: "q6", type: "choice", kind: "message",
        prompt: "Rosa wanted the average ticket. Why did R stop?",
        code: "order_totals <- c(11.5, 9, 14.25, 8)\nmean[order_totals]",
        breaks: { line: 2, fix: "mean(order_totals)" },
        options: [
          { text: "`order_totals` is empty, so there's nothing to average", why: "It holds four totals. The problem is the kind of brackets." },
          { text: "`mean()` can't average numbers with decimal places", why: "It averages any numbers: `mean(order_totals)` gives 10.6875." },
          { text: "`order_totals` should be written in quotes", why: "Quotes would turn it into text, which can't be averaged. The problem is the brackets." },
          { text: "`mean` needs round brackets, not square ones", correct: true, why: "Yes: `mean[...]` tries to pick values out of `mean` itself, but `mean` is a function, not a vector. Round brackets call it." }
        ],
        hints: ["Compare the brackets after `mean` with the brackets you use for `sum()` or `c()`."],
        explain: [
          "*Closure* is R's word for a function, and *not subsettable* means you can't pick values out of it. So `object of type 'closure' is not subsettable` means square brackets were used on a function's name.",
          "Round brackets call a function: `mean(order_totals)`. Square brackets pick values out of a vector: `order_totals[1]`."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry sold 12 burgers, 20 hot dogs, 8 fries and 15 drinks at lunch. His script printed a warning but finished, so he ignored it. Which line is quietly wrong?",
        code: "# Burger, hot dog, fries, drink\nbus_prices <- c(9, 7.5, 4, 3)\nbus_sold <- c(12, 20, 8)\nbus_takings <- sum(bus_prices * bus_sold)\ncat(\"Lunch takings:\", bus_takings, \"\\n\")",
        broken: 3,
        fixes: [
          { text: "bus_sold <- c(12, 20, 8, 12)", why: "That's exactly what recycling did behind Barry's back: it reused the burger count, 12, for the drinks." },
          { text: "bus_sold <- c(15, 12, 20, 8)", why: "Four counts, but in the wrong order: they must line up with the prices, burger first and drink last." },
          { text: "bus_sold <- c(12, 20, 8, 15)", correct: true, why: "Yes: one count per item, in the same order as the prices. No recycling, no warning, and the takings come to 335." },
          { text: "bus_sold <- c(12, 20, 8) + 15", why: "That adds 15 to each of the three counts. There are still only three, so R still recycles." }
        ],
        hints: ["Count the prices, then count the numbers sold. How did R make the two lengths match?"],
        explain: [
          "`bus_prices` has 4 values but `bus_sold` only 3, so R recycled `bus_sold` from its start: the drinks were counted as 12, the burger count. R warned, then carried on, and the takings came out 9 dollars short.",
          "A warning doesn't stop a script, so it's easy to ignore. Read it, then check the `length()` of both vectors."
        ]
      }
    ],
    wrap: "The ticket printer chatters through the rush, and every ticket comes out labelled. Recycling, text and rounding can't fool you now, and you read every warning."
  });

  // ---------------------------------------------------------------------------------------
  // 2.2 The shoebox — factors, text, then lists
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "2.2", week: 2, order: 2,
    title: "The shoebox",
    story: "At last Rosa opens the shoebox and types four weeks of receipts into one file. The labels are a mess, with spice levels in the wrong order, deals spelled nine ways and weeks written as text. Time to tidy them.",
    idea: {
      title: "A factor stores categories, and you choose their order",
      body: [
        "`factor()` turns labels into a **factor**: a fixed set of categories called **levels**. `levels()` lists them, `nlevels()` says how many there are, and `table()` counts how often each one appears.",
        "Unless you say otherwise, R sorts the levels **alphabetically**: hot, medium, mild. Worse, `as.numeric()` on a factor gives each value's **position** in `levels()`, with no error and no warning, so mild becomes 3. This is **the factor trap**.",
        "The fix is one line, written once, straight after the data is read: `factor(spice, levels = c(\"mild\", \"medium\", \"hot\"))`."
      ],
      examples: [
        { code: "spice <- c(\"mild\", \"hot\", \"medium\", \"mild\")\nspice_levels <- factor(spice, levels = c(\"mild\", \"medium\", \"hot\"))\nlevels(spice_levels)\ntable(spice_levels)\nas.numeric(spice_levels)" }
      ]
    },
    newToday: ["factor()", "levels()", "table()", "tolower()", "[["],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "Rosa wants a heat score: 1 for mild, 2 for medium, 3 for hot. What does the second line print?",
        code: "spice <- c(\"mild\", \"hot\", \"medium\", \"mild\")\nas.numeric(factor(spice))",
        breaks: { line: 2, fix: "as.numeric(factor(spice, levels = c(\"mild\", \"medium\", \"hot\")))" },
        options: [
          { text: "[1] 1 3 2 1", why: "That's the score Rosa wanted, but it needs the levels in the order mild, medium, hot. R sorted them alphabetically." },
          { text: "[1] NA NA NA NA", why: "That's what `as.numeric()` does to plain text. A factor gives its level positions instead." },
          { text: "[1] 3 1 2 3", correct: true, why: "Yes: the levels are hot, medium, mild, so mild gets its position, 3, and hot gets 1. No error, no warning: just wrong scores." },
          { text: "[1] 1 2 3 1", why: "That numbers the values in the order they first appear. `as.numeric()` uses each value's position in `levels()`." }
        ],
        hints: ["Work out `levels(factor(spice))` first. Which position does `\"mild\"` have in it?"],
        explain: [
          "This is the factor trap. Without `levels =`, R sorts the levels alphabetically (hot, medium, mild), and `as.numeric()` gives each value's position in them. So mild scores 3 and hot scores 1, and R says nothing.",
          "Set the levels once, in the order that means something. With `levels = c(\"mild\", \"medium\", \"hot\")`, the scores come out 1, 3, 2, 1."
        ]
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Set up the spice rack. Make the `spice` column of Rosa's orders a factor, with its levels in heat order: mild, medium, hot.",
          "The last line counts the orders at each spice level."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# Spice levels in heat order\norders$spice <- ___\ntable(orders$spice)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { r: "is.factor(orders$spice)", fail: "Make `orders$spice` a factor, with `factor()`." },
          { r: "!any(is.na(orders$spice))", fail: "Some spice values became `NA`: list all three levels, each spelled exactly as in the file, in lower case." },
          { r: "identical(as.character(orders$spice), read.csv(\"truck_orders.csv\")$spice)", fail: "Each order should keep its own spice level. Give the heat order with `levels =`; `labels =` renames the levels instead." },
          { r: "identical(levels(orders$spice), c(\"mild\", \"medium\", \"hot\"))", fail: "The levels should be in heat order: `\"mild\"`, `\"medium\"`, `\"hot\"`." },
          { outputMatches: "^ +mild +medium +hot", fail: "Keep the `table()` line, so the counts print." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# Spice levels in heat order\norders$spice <- factor(orders$spice, levels = c(\"mild\", \"medium\", \"hot\"))\ntable(orders$spice)",
        hints: [
          "Use `factor()` on `orders$spice`, and add `levels =` with the three levels from mildest to hottest.",
          "The three levels go inside `c()`, each in quotes, mildest first."
        ],
        explain: [
          "Now `table()` lists mild, medium and hot in heat order, 100 orders each, and `as.numeric(orders$spice)` would score them 1, 2 and 3.",
          { tip: "Set a factor's levels once, straight after reading the file. Every table and chart after that gets the order right." }
        ]
      },
      {
        id: "q2", type: "choice", kind: "predict",
        prompt: "The neon sign needs the truck's name in one piece. What do the two lines print?",
        code: "paste(\"The Rolling\", \"R\")\npaste0(\"The Rolling\", \"R\")",
        options: [
          { text: "[1] \"The RollingR\"\n[1] \"The Rolling R\"", why: "That's the wrong way round. `paste()` puts a space between the pieces; `paste0()` puts nothing." },
          { text: "[1] \"The Rolling R\"\n[1] \"The Rolling R\"", why: "`paste0()` doesn't add a space: it joins the pieces with nothing in between." },
          { text: "[1] \"The Rolling R\"\n[1] \"The RollingR\"", correct: true, why: "Yes: `paste()` puts a space between the pieces, and `paste0()` puts nothing, so its sign would read *The RollingR*." },
          { text: "[1] \"The Rolling\" \"R\"\n[1] \"The Rolling\" \"R\"", why: "That's two separate pieces of text, as `c()` would give. `paste()` and `paste0()` both join their pieces into one." }
        ],
        hints: ["Both lines join the pieces into one piece of text. The difference is what goes in between."],
        explain: "`paste()` joins pieces of text with a space between them; `paste0()` joins them with nothing in between. Use `paste()` for words, and `paste0()` for codes: `paste0(\"TR-\", \"0042\")` gives `\"TR-0042\"`."
      },
      {
        id: "q3", type: "choice", kind: "predict",
        prompt: "Four receipts, four spellings of two deals. What does the second line print?",
        code: "deals <- c(\" none \", \"NONE\", \"Combo \", \"combo\")\ntrimws(tolower(deals))",
        options: [
          { text: "[1] \" none \" \"none\"   \"combo \" \"combo\"", why: "That's `tolower()` alone: the capitals are gone, but the spaces are still there. `trimws()` removes them." },
          { text: "[1] \"none\"  \"none\"  \"combo\" \"combo\"", correct: true, why: "Yes: `tolower()` removes the capitals, then `trimws()` removes the spaces at each end. Two deals, one spelling each." },
          { text: "[1] \"none\"  \"NONE\"  \"Combo\" \"combo\"", why: "That's `trimws()` alone: the spaces are gone, but `\"NONE\"` and `\"Combo\"` still have capitals." },
          { text: "[1] \"NONE\"  \"NONE\"  \"COMBO\" \"COMBO\"", why: "That's what `toupper()` would give. This line uses `tolower()`, which makes letters small." }
        ],
        hints: ["Work from the inside out: `tolower()` first, then `trimws()` on its answer."],
        explain: "`tolower()` removes the capitals and `trimws()` removes the spaces at both ends. Together they turn the shoebox's nine spellings of the deals into three: none, sauce and combo."
      },
      {
        id: "q4", type: "choice", kind: "function",
        prompt: "Rosa's weeks are written `\"W01\"` to `\"W04\"`, in `week_text`. Which line turns them into the numbers 1 to 4?",
        options: [
          { text: "`as.integer(week_text)`", why: "R can't read `\"W01\"` as a number: you'd get `NA`s and a warning. Take the letter off first." },
          { text: "`sub(\"W\", \"\", week_text)`", why: "Close: the `W` is gone, but the answer is still text, `\"01\"` to `\"04\"`. It needs `as.integer()` around it." },
          { text: "`as.integer(sub(\"W\", \"\", week_text))`", correct: true, why: "Yes: `sub()` swaps the `W` for nothing, leaving `\"01\"` to `\"04\"`, and `as.integer()` turns that text into whole numbers." },
          { text: "`tolower(week_text)`", why: "That only makes the `W` small: `\"w01\"` is still text." }
        ],
        hints: ["Two steps: take the letter off, then turn the text that's left into a number."],
        explain: [
          "A number wearing a letter is still text. `sub(\"W\", \"\", week_text)` replaces the first `W` in each value with nothing, and `as.integer()` reads what's left as a whole number.",
          "`sub()` changes only the first match; `gsub()` changes every one. `sub(\"a\", \"\", \"falafel\")` gives `\"flafel\"`, but `gsub(\"a\", \"\", \"falafel\")` gives `\"flfel\"`."
        ]
      },
      {
        id: "q5", type: "choice", kind: "predict",
        prompt: "Rosa's order ids look like `\"TR-0042\"`. What does this print?",
        code: "substr(\"TR-0042\", 4, 7)",
        options: [
          { text: "[1] \"TR-\"", why: "Those are characters 1 to 3, the part this call leaves out. `substr()` keeps the characters from position 4 to position 7." },
          { text: "[1] \"0042\"", correct: true, why: "Yes: counting from 1, characters 4 to 7 are the four digits after `TR-`." },
          { text: "[1] 42", why: "`substr()` cuts text and gives back text, in quotes. Wrap it in `as.integer()` to get the number 42." },
          { text: "[1] \"042\"", why: "`substr()` keeps both ends: characters 4, 5, 6 *and* 7. That's four characters, not three." }
        ],
        hints: ["Number the characters of `\"TR-0042\"` from 1. Which ones sit at positions 4 to 7?"],
        explain: [
          "`substr(text, start, stop)` keeps the characters from position `start` to position `stop`, counting from 1 and keeping both ends.",
          "The answer is still text. `as.integer(substr(\"TR-0042\", 4, 7))` gives the number 42."
        ]
      },
      {
        id: "q6", type: "choice", kind: "predict",
        prompt: "Rosa keeps the truck's details in a list. What do the last two lines print?",
        code: "truck <- list(name = \"The Rolling R\", prices = c(8.5, 9, 7.5, 9.5))\nclass(truck[\"prices\"])\nclass(truck[[\"prices\"]])",
        options: [
          { text: "[1] \"numeric\"\n[1] \"numeric\"", why: "Only `[[` reaches inside. Single brackets keep the list wrapping, so their class is `\"list\"`." },
          { text: "[1] \"list\"\n[1] \"list\"", why: "`[[` reaches inside the list, so it gives the prices themselves: a numeric vector." },
          { text: "[1] \"list\"\n[1] \"numeric\"", correct: true, why: "Yes: single brackets give back a smaller list; double brackets reach inside and give the thing itself." },
          { text: "[1] \"numeric\"\n[1] \"list\"", why: "That's the wrong way round: `[` gives a list, and `[[` gives what's inside it." }
        ],
        hints: ["Think of a list as a box of boxes. `[` hands you a smaller box; `[[` hands you what's inside it."],
        explain: [
          "`truck[\"prices\"]` is a list holding one item, so `mean(truck[\"prices\"])` won't work. `truck[[\"prices\"]]` and `truck$prices` are the prices themselves, ready for `mean()`.",
          "A vector holds one type; a list holds anything. `names(truck)` lists the items' names, and `str(truck)` shows what each one holds."
        ]
      },
      {
        id: "q7", type: "choice", kind: "predict",
        prompt: "Rosa's file has 300 orders (rows) and 8 columns. What do the last two lines print?",
        code: "orders <- read.csv(\"truck_orders.csv\")\nlength(orders)\nlength(orders$stop)",
        files: ["truck_orders.csv"],
        options: [
          { text: "[1] 300\n[1] 300", why: "`length()` of a data frame counts columns, not rows. `nrow(orders)` gives the 300 orders." },
          { text: "[1] 8\n[1] 300", correct: true, why: "Yes: a data frame is a list of columns, so `length(orders)` counts its 8 columns. One column holds one value per order: 300." },
          { text: "[1] 2400\n[1] 300", why: "2400 is 300 times 8, the number of cells. `length()` of a data frame counts its columns." },
          { text: "[1] 300\n[1] 8", why: "That's the wrong way round: the whole data frame has 8 columns, and one column has 300 values." }
        ],
        hints: ["A data frame is a list. What does `length()` count for a list?"],
        explain: [
          "A data frame is a **list of columns of equal length**. `length()` of a list counts its items, so for a data frame it counts the columns.",
          "To count rows, use `nrow()`: `nrow(orders)` is 300."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry says his customers love it hot: their average heat score is 2.4 out of 3. But most of them order mild. Which line is quietly wrong?",
        code: "bus_orders <- c(\"mild\", \"hot\", \"mild\", \"medium\", \"mild\")\nbus_spice <- factor(bus_orders)\nheat <- as.numeric(bus_spice)\ncat(\"Average heat (1 = mild, 3 = hot):\", mean(heat), \"\\n\")",
        broken: 2,
        fixes: [
          { text: "bus_spice <- factor(bus_orders, levels = c(\"hot\", \"medium\", \"mild\"))", why: "That's the alphabetical order R had already chosen, so mild still scores 3." },
          { text: "bus_spice <- factor(bus_orders, levels = c(\"mild\", \"medium\", \"hot\"))", correct: true, why: "Yes: with the levels in heat order, mild scores 1 and hot scores 3, and the average drops to 1.6." },
          { text: "bus_spice <- bus_orders", why: "Then `as.numeric()` gets plain text, which gives `NA`s and a warning, so the average is `NA`." },
          { text: "bus_spice <- factor(toupper(bus_orders))", why: "Capitals don't change the sorting: HOT, MEDIUM, MILD is still alphabetical, so mild still scores 3." }
        ],
        hints: ["What are the levels of `bus_spice`, and in what order? Which number does `\"mild\"` get?"],
        explain: [
          "`factor()` sorted the levels alphabetically, hot, medium, mild, so `as.numeric()` scored every mild order 3. Barry's mostly mild customers looked like chilli lovers, with no error and no warning.",
          "Setting the levels once, in the order that means something, fixes every step that comes after."
        ]
      }
    ],
    wrap: "Your truck's name now glows in neon above the hatch, every space in its place, and a spice rack sits beside it: mild, medium, hot, in that order at last."
  });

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
        explain: "`lapply()` always returns a list. Use `sapply()` when you want a tidy vector — it gives you one whenever every answer is a single value."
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
        statement: "This prints `integer(0)`: with nothing in `rained_off`, there are no positions to count.",
        code: "rained_off <- c()\nseq_len(length(rained_off))",
        answer: true,
        why: "`length(rained_off)` is 0, and `seq_len(0)` gives no positions at all: an empty vector of whole numbers, which R prints as `integer(0)`.",
        hints: ["What is `length(rained_off)`? What does `seq_len()` count up to?"],
        explain: "`seq_len(n)` counts 1, 2, … up to `n`, and gives nothing when `n` is 0. `seq_along(x)` gives the positions of `x` directly. Both are safe with empty vectors; `1:length()` is not."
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
          { r: "isTRUE(all.equal(as.vector(complete_count), 285))", fail: "Not quite: count the `TRUE` values that `complete.cases(orders)` gives back." },
          { uses: ["complete.cases"], fail: "Use `complete.cases()` for this one." },
          { outputMatches: "^ *(\\[1\\] )?285\\s*$", fail: "Print `complete_count` so the answer shows in the console." }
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
          { r: "is.numeric(orders$rating)", fail: "`orders$rating` has turned into text: write R's missing value, `NA`, without quotes." },
          { r: "sum(is.na(orders$rating)) == 3", fail: "The three `-1` ratings should now be `NA`." },
          { r: "min(orders$rating, na.rm = TRUE) >= 1", fail: "There's still a rating below 1 in `orders$rating`." },
          { outputMatches: "NA's", fail: "Print `summary(orders$rating)` so you can see the `NA's` count." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# -1 means \"not rated\"\norders$rating[orders$rating == -1] <- NA\nsummary(orders$rating)",
        hints: [
          "Which value means *missing* in R?",
          "R's value for *missing* is two capital letters, with no quotes around it."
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
    wrap: "Every ticket on the order rail is totalled by stop, and an empty stop or a missing rating can't fool you any more. Rosa pins your summary above the till."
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
    newToday: ["nrow()", "ncol()", "names()"],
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
        hints: ["What happens to `\" none \"` and `\"NONE\"` when this line runs?"],
        explain: "Cleaning fixes the data's problems before you summarise it. After this line, `\" none \"`, `\"NONE\"` and `\"None\"` are all `\"none\"`, so a count of each deal is finally right."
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
        prompt: "The **ask** stage comes first. Rosa's orders file records each order's stop, item, deal, week, total, rating and spice level. Which question can it answer?",
        options: [
          { text: "Why do customers choose the combo deal?", why: "The file records *which* deal each customer chose, not *why*. You would have to ask them." },
          { text: "How many people walked past without buying?", why: "The file holds orders only. Someone who didn't buy left no row at all." },
          { text: "How long did each customer wait for their food?", why: "No column records waiting times, so no R code can find them." },
          { text: "Which stop has the highest average order?", correct: true, why: "Yes: every row has a `stop` and an `order_total`, which is all this question needs." }
        ],
        hints: ["For each question, ask: which column would hold the answer?"],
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
          { r: "all(trimws(tolower(orders$deal)) %in% c(\"none\", \"sauce\", \"combo\"))", fail: "Some deals no longer read `none`, `sauce` or `combo`: clean the column itself, `orders$deal`, with no quotes around it." },
          { r: "length(table(orders$deal)) == 3", fail: "There should be exactly three deals left. Remove the spaces and the capitals." },
          { r: "all(tolower(orders$deal) %in% c(\"none\", \"sauce\", \"combo\"))", fail: "Some deals still have spaces at the ends: remove them with `trimws()`." },
          { outputMatches: "^(combo|COMBO) +(none|NONE) +(sauce|SAUCE)", fail: "Keep the `table()` line, so the counts print." }
        ],
        solution: "# Ask: which deal do customers choose most?\n# Get\norders <- read.csv(\"truck_orders.csv\")\n# Clean: one spelling for each deal\norders$deal <- trimws(tolower(orders$deal))\n# Summarise\ntable(orders$deal)",
        hints: [
          "Two text functions from Shift 2.2 do the job: one removes spaces at the ends, one turns capitals into lower case.",
          "Put one inside the other, around `orders$deal`."
        ],
        explain: [
          "After cleaning, `table()` finds exactly 100 orders for each deal. So the answer to Rosa's question is that no deal is more popular: customers choose each one equally often.",
          "Saying that in one plain sentence is the fifth stage, **communicate**."
        ]
      },
      {
        id: "q5", type: "truefalse",
        statement: "Rosa has 300 orders, and 15 of them have no `order_total`. With `na.rm = TRUE`, this average still uses all 300.",
        code: "orders <- read.csv(\"truck_orders.csv\")\nmean(orders$order_total, na.rm = TRUE)",
        files: ["truck_orders.csv"],
        answer: false,
        why: "`na.rm = TRUE` *removes* the 15 missing totals before averaging, so this average comes from 285 orders, not 300.",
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
          { r: "length(n_dropped) != 1 || !is.na(n_dropped)", fail: "`n_dropped` is `NA`: anything worked out from a missing value is missing too, `== NA` included. Mark the missing totals with `is.na()`, then count the `TRUE`s." },
          { r: "isTRUE(all.equal(as.vector(n_dropped), 15))", fail: "Not quite: count the missing values in `orders$order_total`." },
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
