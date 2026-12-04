/*
 * Food Truck Tycoon — Week 1: opening day (build the language).
 * Sessions 1.1–1.4. Format: docs/DESIGN.md §6; course rules: docs/COURSE-MAP.md.
 * These are the first shifts a new player meets, so they stay gentle: small vectors typed
 * in the code, one idea at a time. Week 1 has no `$`, `[[`, names() or table().
 * The prices match the truck's menu board (taco 8.50, noodles 9.00, falafel 7.50,
 * burger 9.50) and the 10% tax matches its price tags (9.35, 9.90).
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------------------
  // 1.1 Turn the key — getting R to run something
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "1.1", week: 1, order: 1,
    title: "Turn the key",
    story: "Rosa turns the key, and the till flickers on with a single `>`: R is waiting for you. Before the first customer arrives, she wants to see you make R add up some takings, and read what it says when something goes wrong.",
    idea: {
      title: "Write your lines in a script, then run them from the top",
      body: [
        "**R** is the language; **RStudio** is where you write it. A line typed in the **console** runs once and is gone. Lines saved in a **script**, a `.R` file, can be fixed and run again: all of them, in order, from the top.",
        "R skips everything after a `#`: that's a **comment**, a note for people. `<-` stores an answer under a name, so a later line can use it. A name on its own prints what it holds.",
        { warn: "When R stops, read the first red line. It starts with `Error`, and the words after the colon say what went wrong." }
      ],
      examples: [
        { code: "# Two tacos and a noodle box\nfirst_order <- 8.5 + 8.5 + 9\nfirst_order\n# Change from a 50-dollar note\n50 - first_order" }
      ]
    },
    newToday: ["<-", "getwd()", "read.csv()"],
    items: [
      {
        id: "q1", type: "choice", kind: "concept",
        prompt: "Rosa adds up the takings with the same few lines after every shift. Why should she keep them in a script, rather than type them into the console each time?",
        options: [
          { text: "R works faster from a script than from the console", why: "R runs a line at the same speed wherever it comes from. The difference is what's kept afterwards." },
          { text: "She can save them and run them all again", correct: true, why: "Yes: a script is a saved file. Open it, run it, and every line runs again in order, exactly as written." },
          { text: "The console can't do arithmetic, only a script can", why: "It can: type `8.5 + 9` in the console and R answers at once. But the line isn't saved in a file." },
          { text: "A script never stops with an error", why: "A script can stop with an error too. The difference is that you can fix the line and run the whole script again." }
        ],
        hints: ["Think about the next shift. Which way leaves Rosa's lines ready to use again?"],
        explain: "The console is for trying a line once. A script is the record of your work: you can save it, fix it and run all of it again whenever you need the answer."
      },
      {
        id: "q2", type: "choice", kind: "predict",
        prompt: "What does this print?",
        code: "morning <- 120\n# morning <- 200\nmorning",
        options: [
          { text: "[1] 200", why: "That would need R to run the second line. It starts with `#`, so it's a comment, and R skips it." },
          { text: "[1] 320", why: "Nothing here adds the two numbers, and the second line never runs at all." },
          { text: "[1] 120", correct: true, why: "Yes: the second line is a comment, so R skips it. `morning` still holds 120." },
          { text: "Error: object 'morning' not found", why: "The first line stored 120 under the name `morning`, so R can find it." }
        ],
        hints: ["What does R do with a line that starts with `#`?"],
        explain: "R skips everything after a `#`. Comments are notes for people: use them to say what the next lines are for, like `# Takings before lunch`. A `#` in front of a line is also a quick way to switch that line off."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Your first three customers paid 8.50, 9.00 and 7.50 dollars.",
          "Add them up and store the answer in `takings`. The last line prints it."
        ],
        starter: "# Takings from the first three customers\ntakings <- ___\ntakings",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "takings", fail: "Store the answer in `takings`." },
          { r: "is.numeric(takings)", fail: "`takings` should be a number: type the amounts without quotes, so R adds them up." },
          { r: "isTRUE(all.equal(as.vector(takings), 25))", fail: "Not quite: add up the three amounts, 8.5, 9 and 7.5." },
          { outputMatches: "^(\\[1\\] )?25\\s*$", fail: "Keep the last line, `takings`, so the answer prints." }
        ],
        solution: "# Takings from the first three customers\ntakings <- 8.5 + 9 + 7.5\ntakings",
        hints: [
          "R adds with `+`, just like a calculator.",
          "Type it the way you would on a calculator: three amounts, with a plus sign between each."
        ],
        explain: [
          "`takings <- 8.5 + 9 + 7.5` adds up the three amounts and stores 25 under the name `takings`. Storing prints nothing; the last line, the name on its own, prints it.",
          { tip: "Read `<-` as *gets*: `takings` gets 8.5 + 9 + 7.5." }
        ]
      },
      {
        id: "q3", type: "truefalse",
        statement: "R stops at the second line with `object 'Takings' not found`, because R is case-sensitive.",
        code: "takings <- 25\nTakings",
        breaks: { line: 2, fix: "takings" },
        answer: true,
        why: "To R, `Takings` and `takings` are different names, and only `takings` holds a value. So the second line stops with `Error: object 'Takings' not found`.",
        hints: ["Compare the two names letter by letter, capitals included. Was anything stored under the second one?"],
        explain: "`object '...' not found` means nothing is stored under that exact name. Check the spelling and the capitals: to R, `takings`, `Takings` and `totl` are three different names. Copy the name exactly, and the second line prints `[1] 25`."
      },
      {
        id: "q4", type: "choice", kind: "concept",
        prompt: "Rosa's script `takings.R` works when she runs it one line at a time. How can she run the whole file, top to bottom, in one go?",
        options: [
          { text: "Type `getwd()` in the console", why: "`getwd()` prints the folder R is working in. It doesn't run anything." },
          { text: "Put a `#` at the start of every line, then run the last one", why: "A `#` turns a line into a comment, so R would skip every line it's in front of." },
          { text: "Click **Source** in RStudio, or run `Rscript takings.R`", correct: true, why: "Yes: both run every line of the file, in order, from the top. `Rscript` is typed in a terminal, outside R." },
          { text: "Copy the last line of the script into the console and run it", why: "That runs only the last line. The names it uses come from earlier lines, which wouldn't run." }
        ],
        hints: ["She wants every line, in order, without running them one at a time."],
        explain: "Running the whole file from the top, with **Source** or `Rscript takings.R`, is the real test of a script: it proves the lines work in order. `Rscript` goes one step further and starts a fresh R, so nothing is left over from earlier tries in the console."
      },
      {
        id: "q5", type: "choice", kind: "message",
        prompt: "Rosa's file is called `truck_orders.csv`. Read the warning under the error: why did R stop?",
        code: "orders <- read.csv(\"truck_order.csv\")",
        files: ["truck_orders.csv"],
        breaks: { line: 1, fix: "orders <- read.csv(\"truck_orders.csv\")" },
        options: [
          { text: "The file is too big for R to open in one go", why: "Size isn't the problem: R reads much bigger files than Rosa's. The warning says R couldn't find the file at all." },
          { text: "File names must be written without quotes around them", why: "The quotes are right: a file name is text. Without them, R would look for a stored value instead." },
          { text: "No file called `truck_order.csv` is in R's working folder", correct: true, why: "Yes: the warning names the file R looked for, and it doesn't exist. Rosa's file is `truck_orders.csv`, with an `s`." },
          { text: "The name `orders` is already being used by something else in the session", why: "`<-` simply replaces whatever a name held before. R stopped before anything was stored." }
        ],
        hints: ["The error line is vague. Which file does the warning say R tried to open?"],
        explain: [
          "When R can't open a file, the error only says `cannot open the connection`. The warning underneath names the file R looked for: here `truck_order.csv`, which doesn't exist.",
          "Check the name letter by letter, and check that the file is in the folder `getwd()` shows.",
          { tip: "In RStudio the warning has one extra line, `In file(file, \"rt\") :`, just above the message. It names the function that gave the warning; the message itself is the same." }
        ]
      },
      {
        id: "q6", type: "choice", kind: "concept",
        prompt: "What is `getwd()` for?",
        options: [
          { text: "It reads a file from the folder into R", why: "That's `read.csv()`. `getwd()` only tells you where R is looking." },
          { text: "It clears everything stored in the session so far", why: "Nothing is cleared: `getwd()` just prints the path of a folder." },
          { text: "It prints the version of R that you're running", why: "The version is in `sessionInfo()`. `getwd()` prints the path of a folder." },
          { text: "It shows the folder where R looks for files", correct: true, why: "Yes: *get working directory*. `read.csv(\"truck_orders.csv\")` looks for the file in this folder." }
        ],
        hints: ["The name is short for *get working directory*."],
        explain: "`getwd()` prints the folder R is working in, its *working directory*. A file you name on its own, like `\"truck_orders.csv\"`, must be in that folder, so when R can't find a file, `getwd()` is the first thing to check."
      },
      {
        id: "bug", type: "bug",
        story: "Barry has just switched his burger bus over to R. His first script should print the day's takings, but it stops with an error. Which line is wrong?",
        code: "# Barry's takings for the day\nburger_sales <- 340\ndrink_sales <- 85.5\nburger_sales + drnk_sales",
        loud: true,
        broken: 4,
        fixes: [
          { text: "burger_sales + Drink_sales", why: "A capital letter makes yet another name. R is case-sensitive, so it still finds nothing stored under `Drink_sales`." },
          { text: "burger_sales + drinks_sales", why: "Line 3 stored `drink_sales`, without the extra `s`. Every letter has to match." },
          { text: "burger_sales + drink_sales", correct: true, why: "Yes: `drink_sales` is the name line 3 stored. Now R finds both values and prints 425.5." },
          { text: "burger_sales + drnk_sales + 0", why: "Adding 0 changes nothing: `drnk_sales` is still a name R can't find." }
        ],
        hints: ["The error names what R couldn't find. Compare that name, letter by letter, with the names Barry stored."],
        explain: [
          "`object 'drnk_sales' not found` means nothing is stored under that exact name. Barry stored `drink_sales` on line 3, then typed `drnk_sales` on line 4.",
          "R doesn't guess what you meant. Read the name in the error, then find the line where you stored it."
        ]
      }
    ],
    wrap: "The till lights up for good. It adds, stores and prints, and when R complains, you read the first red line. Your first customers are on their way."
  });

  // ---------------------------------------------------------------------------------------
  // 1.2 Write the menu — values and vectors
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "1.2", week: 1, order: 2,
    title: "Write the menu",
    story: "The menu board is still blank. Rosa reads out her four prices, and she wants them in R, where one line can average them, change them all, or print them neatly for the board.",
    idea: {
      title: "A vector holds many values under one name",
      body: [
        "`c()` combines values into a **vector**: `prices <- c(8.5, 9, 7.5, 9.5)`. Arithmetic then works on every value at once, and `sum()`, `mean()`, `min()` and `max()` boil the whole vector down to one number.",
        "A vector holds **one type** of value: numbers are `\"numeric\"` (or `\"integer\"`, for whole numbers made with `:`), text in quotes is `\"character\"`, and `TRUE` and `FALSE` are `\"logical\"`. `class()` names the type, `length()` counts the values, and `str()` shows both.",
        "Three shortcuts build a vector for you: `:` counts in steps of 1, `seq()` counts in any step you give it with `by =`, and `rep()` repeats a value.",
        "`<-` stores a value under a name. `=` only names an argument inside a call, as in `round(8.625, digits = 1)`."
      ],
      examples: [
        { code: "prices <- c(8.5, 9, 7.5, 9.5)\nprices + 0.5\nmean(prices)\nlength(prices)" },
        { code: "items <- c(\"taco\", \"noodles\", \"falafel\", \"burger\")\nclass(items)\nstr(items)" },
        { code: "1:4\nseq(10, 20, by = 5)\nrep(\"taco\", 2)" }
      ]
    },
    newToday: ["c()", "class()", "length()", "mean()", "cat()"],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "Happy hour: a dollar off everything. What does the second line print?",
        code: "prices <- c(8.5, 9, 7.5, 9.5)\nprices - 1",
        options: [
          { text: "[1] 7.5", why: "That's only the first price. Arithmetic on a vector works on every value, so you get four answers." },
          { text: "[1] 7.5 8.0 6.5 8.5", correct: true, why: "Yes: R takes 1 off every price in one go. The whole vector changes at once." },
          { text: "[1] 33.5", why: "That's the total, 34.5, minus 1. `prices - 1` keeps all four prices and changes each one." },
          { text: "[1] 7.5 9.0 7.5 9.5", why: "Only the first price changed here. R works on every value in the vector, not just the first." }
        ],
        hints: ["Take 1 off each of the four prices, one by one."],
        explain: "Arithmetic on a vector works value by value: `prices - 1` takes 1 off each price, and `prices * 2` would double each one. One line changes the whole menu."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Rosa's menu: taco 8.50, noodles 9.00, falafel 7.50 and burger 9.50 dollars.",
          "Store the four prices in `prices` with `c()`, in that order. The last line prints their average."
        ],
        starter: "# Taco, noodles, falafel, burger\nprices <- ___\nmean(prices)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "prices", fail: "Store the four prices in `prices`." },
          { r: "is.numeric(prices)", fail: "Type the prices as numbers, without quotes." },
          { r: "isTRUE(all.equal(unname(prices), c(8.5, 9, 7.5, 9.5)))", fail: "`prices` should hold 8.5, 9, 7.5 and 9.5, in that order." },
          { outputMatches: "^(\\[1\\] )?8\\.625\\s*$", fail: "Keep the `mean(prices)` line, so the average prints." }
        ],
        solution: "# Taco, noodles, falafel, burger\nprices <- c(8.5, 9, 7.5, 9.5)\nmean(prices)",
        hints: [
          "Inside `c()`, put a comma between each price.",
          "8.50 and 8.5 are the same number to R, so either is fine."
        ],
        explain: [
          "`c(8.5, 9, 7.5, 9.5)` makes one vector of four prices, and `mean()` averages all four in one go: 34.5 / 4 = 8.625.",
          "`length(prices)` would count them: 4."
        ]
      },
      {
        id: "q2", type: "choice", kind: "predict",
        prompt: "Rosa typed one price in quotes. What does the second line print?",
        code: "prices <- c(8.5, \"9\", 7.5, 9.5)\nclass(prices)",
        breaks: { line: 1, fix: "prices <- c(8.5, 9, 7.5, 9.5)" },
        options: [
          { text: "[1] \"numeric\"", why: "Three of the four are numbers, but a vector can't mix types. One piece of text turns them all into text." },
          { text: "[1] \"logical\"", why: "Logical means `TRUE` and `FALSE`. These are prices, and one of them is text." },
          { text: "[1] \"character\"", correct: true, why: "Yes: a vector holds one type, so the one piece of text turns every price into text: `\"8.5\" \"9\" \"7.5\" \"9.5\"`." },
          { text: "[1] \"numeric\"   \"character\" \"numeric\"   \"numeric\"", why: "`class()` describes the whole vector with one answer, not each value." }
        ],
        hints: ["Can one vector hold numbers and text at the same time?"],
        explain: [
          "A vector holds one type only. When `c()` meets numbers and text together, it turns everything into text, and text can't be added up or averaged.",
          "Type numbers without quotes. Quotes are for text, like `\"taco\"`."
        ]
      },
      {
        id: "q3", type: "choice", kind: "concept",
        prompt: "In `round(8.625, digits = 1)`, what does the `=` do?",
        options: [
          { text: "It stores 1 under a new name, `digits`", why: "Storing is the job of `<-`. Inside a call, `=` only says which argument gets which value; nothing is stored." },
          { text: "It checks whether `digits` is equal to 1, giving `TRUE` or `FALSE`", why: "Checking whether two things are equal is `==`, with two signs." },
          { text: "Nothing: R ignores `digits = 1`", why: "R uses it: without `digits = 1`, `round()` rounds to a whole number and gives 9." },
          { text: "It names an argument: `digits` is 1 for this call", correct: true, why: "Yes: `digits = 1` hands the value 1 to the argument of `round()` called `digits`, so the answer is 8.6." }
        ],
        hints: ["Which sign does the course use to store a value under a name?"],
        explain: "Use `<-` to store a value under a name, as in `menu_mean <- mean(prices)`. Use `=` only to name an argument inside a call, as in `round(menu_mean, digits = 1)`. Two signs, `==`, asks whether two things are equal."
      },
      {
        id: "q4", type: "choice", kind: "predict",
        prompt: "Rosa is trying out prices from 7 to 9 dollars, in steps of 50 cents. What does this print?",
        code: "seq(7, 9, by = 0.5)",
        options: [
          { text: "[1] 7 8 9", why: "That counts in steps of 1, like `7:9`. `by = 0.5` makes steps of 50 cents." },
          { text: "[1] 7 9", why: "`seq()` fills in every step between the start and the end, not just the two ends." },
          { text: "[1] 0.5 0.5 0.5 0.5 0.5", why: "That's `rep(0.5, 5)`: one value repeated. `seq()` makes a sequence that climbs." },
          { text: "[1] 7.0 7.5 8.0 8.5 9.0", correct: true, why: "Yes: `seq()` starts at 7 and adds 0.5 each time until it reaches 9." }
        ],
        hints: ["`seq(from, to, by = ...)`: where does it start, where does it stop, and how big is each step?"],
        explain: "`seq()` makes a climbing sequence: `seq(7, 9, by = 0.5)` goes from 7 to 9 in steps of 0.5. For steps of 1, `7:9` is a shortcut. `rep()` repeats instead: `rep(\"taco\", 3)` gives three tacos."
      },
      {
        id: "q5", type: "choice", kind: "predict",
        prompt: "An order of three tacos: Rosa wants the taco price once for each taco. What does this print?",
        code: "rep(8.5, 3)",
        options: [
          { text: "[1] 25.5", why: "That's `8.5 * 3`, the cost of all three tacos. `rep()` doesn't multiply: it repeats." },
          { text: "[1] 8.5 3.0", why: "That's `c(8.5, 3)`, the two values side by side. `rep()` reads the 3 as how many times to repeat 8.5." },
          { text: "[1] 8.5 8.5 8.5", correct: true, why: "Yes: `rep()` repeats its first value, 8.5, as many times as the second one says: 3." },
          { text: "[1]  8.5  9.5 10.5", why: "That counts up in steps of 1, as `:` does. `rep()` repeats the same value instead." }
        ],
        hints: ["*rep* is short for *repeat*. What gets repeated, and how many times?"],
        explain: "`rep(x, n)` repeats `x`, `n` times, so `sum(rep(8.5, 3))` is the order's total, 25.5. To make values that climb instead, use `:` for steps of 1, as in `1:3`, or `seq()` for any other step."
      },
      {
        id: "q6", type: "choice", kind: "predict",
        prompt: "A line for the menu board. What does this print?",
        code: "cat(\"Taco:\", 8.5, \"\\n\")",
        options: [
          { text: "[1] \"Taco:\" \"8.5\"", why: "That's how R prints a vector of text. `cat()` prints the words themselves, without quotes or `[1]`." },
          { text: "Taco: 8.5", correct: true, why: "Yes: `cat()` prints its pieces with a space between them, and `\"\\n\"` ends the line." },
          { text: "[1] Taco: 8.5", why: "`cat()` never prints `[1]`. That label belongs to printing a vector's values." },
          { text: "Taco: 8.50", why: "`cat()` prints 8.5 just as it is. For two decimal places you need `sprintf()`." }
        ],
        hints: ["`cat()` prints for people to read. Does a sentence for people need quotes or a `[1]`?"],
        explain: "`cat()` prints a sentence for people: it joins its pieces with spaces, with no `[1]` and no quotes. End it with `\"\\n\"`, so whatever prints next starts on a new line. `print()` shows a value the way R stores it."
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "The menu board shows every price with two decimal places: 9.00, not 9.",
          "`sprintf(\"%.2f\", 9)` gives the text `\"9.00\"`: the pattern `%.2f` means *a number with 2 decimal places*. Use it on all of `prices` at once, and store the result in `board_prices`. The last line prints it."
        ],
        setup: "prices <- c(8.5, 9, 7.5, 9.5)",
        starter: "# Every price with two decimal places\nboard_prices <- ___\nboard_prices",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "board_prices", fail: "Store the result in `board_prices`." },
          { r: "identical(unname(board_prices), c(\"8.50\", \"9.00\", \"7.50\", \"9.50\"))", fail: "Each price should become text with two decimal places, like `\"9.00\"`. Use `sprintf()` on `prices`." },
          { outputMatches: "^(\\[1\\] )?\"?8\\.50\"? +\"?9\\.00\"? +\"?7\\.50\"? +\"?9\\.50\"?\\s*$", fail: "Keep the last line, so the menu prints." }
        ],
        solution: "# Every price with two decimal places\nboard_prices <- sprintf(\"%.2f\", prices)\nboard_prices",
        hints: [
          "`sprintf()` takes the pattern first, in quotes, then the values.",
          "Do what the example does, with `prices` in place of 9."
        ],
        explain: [
          "`sprintf()` works on the whole vector at once, giving one piece of text per price: 8.50, 9.00, 7.50 and 9.50, just as the board shows them.",
          { tip: "`sprintf()` gives text, ready to print. Keep `prices` itself as numbers, for the arithmetic." }
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry has typed his bus menu into R, but his average price comes out as `NA`. Which line is quietly wrong?",
        code: "bus_prices <- c(9.5, \"11\", 7.25)\nmean_price <- mean(bus_prices)\ncat(\"Average price:\", mean_price, \"\\n\")",
        broken: 1,
        fixes: [
          { text: "bus_prices <- c(\"9.5\", \"11\", \"7.25\")", why: "Now every price is text, and `mean()` still can't average text." },
          { text: "bus_prices <- c(9.5, '11', 7.25)", why: "Single quotes make text too, so the whole vector is still text." },
          { text: "bus_prices <- c(9.5, 11, \"7.25\")", why: "The quotes moved to another price, but one piece of text still turns the whole vector into text." },
          { text: "bus_prices <- c(9.5, 11, 7.25)", correct: true, why: "Yes: without the quotes, 11 is a number, the vector is numeric, and `mean()` gives 9.25." }
        ],
        hints: ["The warning appears after line 2, but what kind of values did line 1 store?"],
        explain: [
          "One price was typed in quotes, so `c()` turned all three prices into text. `mean()` can't average text: it warns and returns `NA`, and the script carries on and prints a useless average.",
          "Read warnings: they're often the only sign that something went wrong. `class(bus_prices)` would have said `\"character\"`."
        ]
      }
    ],
    wrap: "The menu board goes up in chalk: taco 8.50, noodles 9.00, falafel 7.50, burger 9.50. One vector holds them all, ready to sum, average or change in a single line."
  });

  // ---------------------------------------------------------------------------------------
  // 1.3 The first week's takings — reaching into a vector
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "1.3", week: 1, order: 3,
    title: "The first week's takings",
    story: "Your first week of trading is done. Rosa has typed up each day's takings and how many of each item you sold, and she has questions: which days went well, which day went missing, and what sold best?",
    idea: {
      title: "Square brackets pick values out of a vector",
      body: [
        "Give **positions**: `takings[3]` is day 3, `takings[c(1, 3)]` is days 1 and 3, and `takings[-1]` is every day except the first.",
        "Or give a **condition**: `takings[takings < 300]` keeps the values where the condition is `TRUE`. Join two conditions with `&` (and) or `|` (or), and flip one with `!` (not).",
        "A vector with **names** can be picked by name, and `which.max()` gives the name and position of its biggest value.",
        "`summary()` describes a whole vector of numbers in one go: the smallest and largest, the median, the mean and the quartiles (a quarter and three quarters of the way up), and how many values are `NA`.",
        { tip: "`NA` means *missing*. A sum or mean with an `NA` in it is `NA`, unless you add `na.rm = TRUE`. `is.na()` asks of each value: *is this missing?*" }
      ],
      examples: [
        { code: "takings <- c(310, 285, 402, 198, 455, 520)\ntakings[3]\ntakings[c(1, 3)]\ntakings[takings < 300]" },
        { code: "menu <- c(taco = 8.5, noodles = 9, falafel = 7.5, burger = 9.5)\nmenu[\"falafel\"]\nwhich.max(menu)" },
        { code: "recorded <- c(310, NA, 285)\nis.na(recorded)\nmean(recorded, na.rm = TRUE)\nsummary(recorded)" }
      ]
    },
    newToday: ["[", "which.max()", "is.na()", "na.rm =", "summary()"],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "What does the second line print?",
        code: "takings <- c(310, 285, 402, 198, 455, 520)\ntakings[-1]",
        options: [
          { text: "[1] 520", why: "That's the last day, `takings[6]`. In R, a minus sign leaves a position out; it doesn't count from the end." },
          { text: "[1] 285 402 198 455 520", correct: true, why: "Yes: a minus sign means *leave out*. `takings[-1]` is every day except the first." },
          { text: "[1] 310", why: "That's `takings[1]`, the first day on its own. The minus sign drops it instead." },
          { text: "[1] 309 284 401 197 454 519", why: "That's `takings - 1`, which takes 1 off every value. Inside the brackets, `-1` leaves out position 1." }
        ],
        hints: ["Inside square brackets, a minus sign in front of a position means *everything except*."],
        explain: "Positions pick values: `takings[1]` keeps the first day and `takings[-1]` drops it. A minus sign inside the brackets always means *leave these out*."
      },
      {
        id: "q2", type: "choice", kind: "function",
        prompt: "Which line describes all of `takings` at once: the smallest and largest, the median, the mean and the quartiles?",
        code: "takings <- c(310, 285, 402, 198, 455, 520)",
        options: [
          { text: "`range(takings)`", why: "`range()` gives just two of those numbers: the smallest and the largest, 198 and 520." },
          { text: "`str(takings)`", why: "`str()` says what kind of vector it is (numbers, 6 of them) and lists the values. It doesn't work anything out." },
          { text: "`summary(takings)`", correct: true, why: "Yes: `summary()` gives all six numbers in one go: Min., 1st Qu., Median, Mean, 3rd Qu. and Max. It counts any `NA`s too." },
          { text: "`sd(takings)`", why: "`sd()` gives one number, the standard deviation: how spread out the takings are around their mean." }
        ],
        hints: ["Which of these works out more than one or two numbers about `takings`?"],
        explain: [
          "`summary()` is the quickest first look at a vector of numbers: the minimum, the 1st quartile, the median, the mean, the 3rd quartile and the maximum, plus `NA's` when values are missing.",
          "For one number at a time there are `min()`, `median()`, `mean()` and `max()`. `quantile()` gives the quartiles on their own, and `sd()` measures the spread."
        ]
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "The chalkboard by the hatch will name the week's best seller.",
          "`item_sales` holds how many of each item you sold. Use `which.max()` to find the best seller, and store the answer in `best_seller`. The last line prints it."
        ],
        setup: "item_sales <- c(burger = 41, falafel = 28, noodles = 35, taco = 52)",
        starter: "# The item that sold the most\nbest_seller <- ___\nbest_seller",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "best_seller", fail: "Store the answer in `best_seller`." },
          { r: "length(best_seller) > 0", fail: "`best_seller` is empty: `which.max()` had no numbers to compare. Hand it `item_sales` itself, with no quotes." },
          { r: "length(best_seller) == 1", fail: "`best_seller` should be just one item: the one `which.max()` finds in `item_sales`." },
          { r: "is.character(best_seller) || !is.null(names(best_seller))", fail: "`best_seller` holds just a number, with no item's name. `max()` gives only the biggest sale; `which.max()` brings the name along." },
          { r: "identical(if (is.character(best_seller)) unname(best_seller) else names(best_seller), \"taco\")", fail: "Not quite: `best_seller` should be the item with the most sales. Look through all of `item_sales`." },
          { outputMatches: "^(\\[1\\] )?\"?taco\"?\\s*$", fail: "Keep the last line, so the best seller's name prints." }
        ],
        solution: "# The item that sold the most\nbest_seller <- which.max(item_sales)\nbest_seller",
        hints: [
          "`which.max()` finds the position of the biggest value, and brings its name along.",
          "A function works on whatever you put inside its round brackets. What should `which.max()` look through?"
        ],
        explain: [
          "`which.max(item_sales)` prints two things: the name, `taco`, and its position, 4. With 52 sold, the taco is the best seller.",
          "`max(item_sales)` would give only the number, 52, without saying which item sold it."
        ]
      },
      {
        id: "q3", type: "choice", kind: "predict",
        prompt: "Rosa wants the days that took more than 300 dollars **and** less than 450. What does the second line print?",
        code: "takings <- c(310, 285, 402, 198, 455, 520)\ntakings[takings > 300 & takings < 450]",
        options: [
          { text: "[1] 310 402", correct: true, why: "Yes: `&` keeps a day only when both tests are `TRUE`: over 300 and under 450." },
          { text: "[1] 310 285 402 198 455 520", why: "That's every day, which `|` (or) would give here: each value passes at least one of the two tests." },
          { text: "[1] 1 3", why: "Those are the two days' positions, which `which()` would give. The brackets give the takings." },
          { text: "[1] 285 198 455 520", why: "Those are the days that *fail* the test, which `!` (not) in front of the condition would keep." }
        ],
        hints: ["Check each day against both tests. `&` keeps a day only if it passes both."],
        explain: "`&` means *and*: both conditions must be `TRUE`. `|` means *or*: either will do. `!` flips `TRUE` and `FALSE`, so `takings[!(takings > 400)]` keeps the days that did *not* beat 400."
      },
      {
        id: "q4", type: "choice", kind: "function",
        prompt: "Customers asked for a taco, a pizza and a falafel. Which line checks, for each request, whether it's on Rosa's menu?",
        code: "menu_items <- c(\"taco\", \"noodles\", \"falafel\", \"burger\")\nrequests <- c(\"taco\", \"pizza\", \"falafel\")",
        options: [
          { text: "`requests == menu_items`", why: "`==` compares position by position: the first request with the first item, the second with the second, and so on. It doesn't search the whole menu." },
          { text: "`is.na(requests)`", why: "`is.na()` asks whether each request is missing. None of them is." },
          { text: "`requests %in% menu_items`", correct: true, why: "Yes: for each request, `%in%` asks *is it anywhere in `menu_items`?* The answer is `TRUE FALSE TRUE`." },
          { text: "`menu_items[c(1, 3)]`", why: "That picks the first and third menu items. It doesn't look at the requests at all." }
        ],
        hints: ["You want to search the whole menu for each request, not line the two vectors up position by position."],
        explain: "`x %in% y` gives one `TRUE` or `FALSE` for each value of `x`: is it somewhere in `y`? It works inside brackets too: `requests[requests %in% menu_items]` keeps the taco and the falafel."
      },
      {
        id: "q5", type: "truefalse",
        statement: "R stops with an error on the second line, because there is no day 7.",
        code: "takings <- c(310, 285, 402, 198, 455, 520)\ntakings[7]",
        breaks: { line: 2, fix: "takings[length(takings)]" },
        answer: false,
        why: "R doesn't stop: it prints `[1] NA`. Reaching past the end of a vector quietly gives a missing value, with no error and no warning.",
        hints: ["How many days does `takings` hold? What could R give back for a position that isn't there?"],
        explain: [
          "An index past the end gives `NA`, not an error, so the mistake is easy to miss. Check `length(takings)` first: here it's 6.",
          "To get the last day, whatever the length, use `takings[length(takings)]`."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "The card reader failed on day 3, so that day's takings are `NA`.",
          "Work out the average takings of the days that *were* recorded, and store it in `mean_takings`. The last line prints it."
        ],
        setup: "takings <- c(310, 285, NA, 198, 455, 520)",
        starter: "# Average of the recorded days\nmean_takings <- ___\nmean_takings",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "mean_takings", fail: "Store the average in `mean_takings`." },
          { r: "length(mean_takings) != 1 || !is.na(mean_takings)", fail: "`mean_takings` is `NA`: the missing day is still in the average. Tell `mean()` to remove it first." },
          { r: "isTRUE(all.equal(as.vector(mean_takings), 353.6))", fail: "Not quite: average the takings, leaving the missing day out." },
          { outputMatches: "^(\\[1\\] )?353\\.6\\s*$", fail: "Keep the last line, so the average prints." }
        ],
        solution: "# Average of the recorded days\nmean_takings <- mean(takings, na.rm = TRUE)\nmean_takings",
        hints: [
          "`mean(takings)` on its own gives `NA`. Which argument tells `mean()` to remove missing values first?",
          "The argument goes inside the brackets, after `takings` and a comma. *rm* is short for *remove*."
        ],
        explain: [
          "`na.rm = TRUE` removes the `NA` before averaging, so the mean uses the five recorded days: 1768 / 5 = 353.6.",
          { tip: "Leaving a value out is a decision. Say so when you report the number: *the average of the 5 recorded days*." }
        ]
      },
      {
        id: "q6", type: "choice", kind: "predict",
        prompt: "Barry borrowed the till earlier and typed `T <- 0` to start a running total. What does this line print now?",
        setup: "T <- 0",
        code: "mean(c(310, NA, 285), na.rm = T)",
        breaks: { line: 1, fix: "mean(c(310, NA, 285), na.rm = TRUE)" },
        options: [
          { text: "[1] 297.5", why: "That's the answer with `na.rm = TRUE`. But `T` no longer means `TRUE`: Barry stored 0 in it." },
          { text: "[1] 0", why: "`T` is 0, but it's handed to `na.rm`, not averaged. The mean itself comes out `NA`." },
          { text: "Error: object 'T' not found", why: "`T` exists: Barry stored 0 in it. That's exactly the problem." },
          { text: "[1] NA", correct: true, why: "Yes: `T` now holds 0, which counts as `FALSE`, so `na.rm = T` says *keep the `NA`*, and the mean is `NA`." }
        ],
        hints: ["What is stored in `T` right now? Is that the same as `TRUE`?"],
        explain: [
          "`T` and `F` are ordinary names that start out holding `TRUE` and `FALSE`, so anyone can change them. `TRUE` and `FALSE` themselves can never be changed.",
          "That's why the course always writes `TRUE` and `FALSE` in full."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry wants to know on how many days his card reader failed. His script says `NA`. Which line is quietly wrong?",
        code: "bus_takings <- c(310, NA, 285, NA, 402)\nn_missing <- sum(bus_takings == NA)\ncat(\"Days with no takings:\", n_missing, \"\\n\")",
        broken: 2,
        fixes: [
          { text: "n_missing <- sum(bus_takings, na.rm = TRUE)", why: "That adds up the takings that *are* there, 997 dollars. It doesn't count the missing days." },
          { text: "n_missing <- sum(is.na(bus_takings))", correct: true, why: "Yes: `is.na()` gives `TRUE` for each missing day, and `sum()` counts the `TRUE`s: 2." },
          { text: "n_missing <- length(bus_takings)", why: "`length()` counts every day, recorded or not: 5." },
          { text: "n_missing <- sum(bus_takings != NA)", why: "Comparing anything with `NA` gives `NA`, whether you use `==` or `!=`." }
        ],
        hints: ["What is `310 == NA`? Can R say whether an unknown value equals 310?"],
        explain: [
          "Any comparison with `NA` gives `NA`, because R can't say whether an unknown value equals anything. So `bus_takings == NA` is `NA` five times over, and its sum is `NA`.",
          "`is.na()` is the way to ask *is this missing?*, and `sum(is.na(x))` counts the missing values."
        ]
      }
    ],
    wrap: "A chalkboard goes up by the hatch: this week's best seller is the taco. You can now pick any day, any item or any missing value out of a vector."
  });

  // ---------------------------------------------------------------------------------------
  // 1.4 The price machine — functions, your own and other people's
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "1.4", week: 1, order: 4,
    title: "The price machine",
    story: "Customers want to see prices with the tax already added. Rather than work out every tag by hand, Rosa wants a price machine: write the rule once, then use it on any price.",
    idea: {
      title: "Write a rule once as a function, then use it on any value",
      body: [
        "A function has a **name**, **parameters** in round brackets and a **body** in curly brackets. The body's last line is the answer the function gives back; use `return()` only to leave early.",
        "A call hands the function **arguments**: in `with_discount(8)`, the argument 8 goes into the parameter `price`. A parameter with a **default**, like `cut = 0.25`, can be left out of the call.",
        "Names created inside a function are private to it, and disappear when it finishes. `sapply()` runs a function on every value of a vector. Put a `#` comment line above every function, saying what it does."
      ],
      examples: [
        { code: "# Price after a discount\nwith_discount <- function(price, cut = 0.25) {\n  price * (1 - cut)\n}\nwith_discount(8)\nwith_discount(8, cut = 0.5)\nsapply(c(8, 12, 20), with_discount)" }
      ]
    },
    newToday: ["function", "sapply()", "install.packages()", "library()"],
    items: [
      {
        id: "q1", type: "choice", kind: "concept",
        prompt: "In the last line, what are `8` and `0.5`?",
        code: "# Price after a discount\nwith_discount <- function(price, cut = 0.25) {\n  price * (1 - cut)\n}\nwith_discount(8, cut = 0.5)",
        options: [
          { text: "Parameters: the names the function was written with", why: "The parameters are the names inside `function(...)`: `price` and `cut`. The values in a call are something else." },
          { text: "Defaults: the values used when nothing is handed over", why: "The default is written in the function itself, `cut = 0.25`. This call replaces it with 0.5." },
          { text: "Arguments: the values handed over in this call", correct: true, why: "Yes: 8 goes into the parameter `price`, and 0.5 into the parameter `cut`." },
          { text: "The answers the function gives back", why: "The answer is what comes back from the call: `with_discount(8, cut = 0.5)` gives 4." }
        ],
        hints: ["Which values are written in the definition, `function(...)`, and which are in the call?"],
        explain: "**Parameters** are the names in the definition (`price`, `cut`). **Arguments** are the values in a call (8 and 0.5). Each argument is handed to a parameter, by its position or by its name."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Build Rosa's price machine. `add_tax()` should give back a price with the tax added: the price times `(1 + rate)`.",
          "Fill in the body. The last line tries it on the 8.50 taco."
        ],
        starter: "# Price with sales tax added\nadd_tax <- function(price, rate = 0.1) {\n  ___\n}\nadd_tax(8.5)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "add_tax", fail: "Keep the first lines, so the function `add_tax` is created." },
          { r: "isTRUE(all.equal(add_tax(8.5), 9.35))", fail: "Not quite: `add_tax(8.5)` should give 9.35, the price times `(1 + rate)`." },
          { r: "isTRUE(all.equal(add_tax(10, rate = 0.2), 12))", fail: "Use `rate` in the body, so that a different rate gives a different price." },
          { r: "withVisible(add_tax(8.5))$visible", fail: "`add_tax(8.5)` gives back its answer hidden, so nothing prints: the body's last line stores it with `<-`. Make the last line the answer itself." },
          { outputMatches: "^(\\[1\\] )?9\\.35\\s*$", fail: "Keep the last line, `add_tax(8.5)`, so the tag prints." }
        ],
        solution: "# Price with sales tax added\nadd_tax <- function(price, rate = 0.1) {\n  price * (1 + rate)\n}\nadd_tax(8.5)",
        hints: [
          "The body is one line, written with the two parameters, `price` and `rate`.",
          "In R, *times* is `*`. Keep the round brackets around `1 + rate`, so R adds before it multiplies."
        ],
        explain: [
          "The last line of the body is the function's answer, so `add_tax(8.5)` gives back 9.35. No `return()` is needed.",
          { tip: "Use `return()` only to leave a function early, for example to give back `NA` straight away when a price is below zero." }
        ]
      },
      {
        id: "q2", type: "choice", kind: "predict",
        prompt: "What do the last two lines print?",
        code: "# Price with sales tax added\nadd_tax <- function(price, rate = 0.1) {\n  price * (1 + rate)\n}\nadd_tax(20)\nadd_tax(20, rate = 0.05)",
        options: [
          { text: "[1] 22\n[1] 22", why: "The second call sets `rate = 0.05`, which replaces the default for that call." },
          { text: "[1] 2\n[1] 1", why: "Those are the tax amounts alone. The body adds the tax to the price: `price * (1 + rate)`." },
          { text: "[1] 20\n[1] 21", why: "When `rate` is left out, it takes its default, 0.1, not zero." },
          { text: "[1] 22\n[1] 21", correct: true, why: "Yes: the first call uses the default rate, 0.1; the second hands over 0.05 instead." }
        ],
        hints: ["In the first call, `rate` is left out. Which value does it take?"],
        explain: "A default is used only when the call leaves that argument out. `rate` has one, 0.1, so `add_tax(20)` works. `price` has none, so `add_tax()` on its own would stop with `argument \"price\" is missing, with no default`."
      },
      {
        id: "q3", type: "choice", kind: "message",
        prompt: "Rosa's first try at `add_tax()` stopped with an error. Why?",
        code: "# Price with sales tax added\nadd_tax <- function(price, rate) {\n  price * (1 + rate)\n}\nadd_tax(8.5)",
        breaks: { line: 5, fix: "add_tax(8.5, rate = 0.1)" },
        options: [
          { text: "`price` must be named in the call: `add_tax(price = 8.5)`", why: "Arguments can go in by position: 8.5 comes first, so it goes into `price`. The message is about `rate`." },
          { text: "The call left out `rate`, and `rate` has no default", correct: true, why: "Yes: `function(price, rate)` gives `rate` no default, so every call must hand it a value. This one didn't." },
          { text: "The call names an argument that `add_tax()` doesn't have", why: "That gives a different message, `unused argument`. This call doesn't name anything extra: it leaves something out." },
          { text: "The body needs `return()` to give back its answer", why: "The body's last line is the answer, with no `return()` needed. R stopped because it had no value for `rate`." }
        ],
        hints: ["The message names a parameter. Where in this code is that parameter given a value?"],
        explain: [
          "`argument \"rate\" is missing, with no default` means the call left out `rate`, and the function has no default to use instead.",
          "Hand it over in the call, `add_tax(8.5, rate = 0.1)`, or give it a default in the definition, `function(price, rate = 0.1)`, so that a call can leave it out.",
          { tip: "To see which arguments a function needs, read its `function(...)` line. For R's own functions, the help page shows the same thing: `?mean`." }
        ]
      },
      {
        id: "q4", type: "choice", kind: "message",
        prompt: "Rosa tried a 20% rate. Why did R stop?",
        code: "# Price with sales tax added\nadd_tax <- function(price, rate = 0.1) {\n  price * (1 + rate)\n}\nadd_tax(10, tax = 0.2)",
        breaks: { line: 5, fix: "add_tax(10, rate = 0.2)" },
        options: [
          { text: "0.2 is too large for a tax rate", why: "R doesn't judge the size of a number. The message is about the name `tax`." },
          { text: "The function has no parameter called `tax`; it's called `rate`", correct: true, why: "Yes: *unused argument* means the call named an argument the function doesn't have." },
          { text: "`add_tax()` must always be given exactly one argument: the price", why: "It takes one or two: `rate` has a default, so you can leave it out or set it." },
          { text: "`add_tax()` was never created, so R can't find it", why: "Then R would say `could not find function \"add_tax\"`. The first lines created it." }
        ],
        hints: ["Compare the name inside the call with the names inside `function(...)`."],
        explain: [
          "A named argument goes to the parameter with that name, and `add_tax()` has no parameter called `tax`, so R stops with `unused argument (tax = 0.2)`.",
          "Copy the parameter's name exactly: `add_tax(10, rate = 0.2)` gives 12."
        ]
      },
      {
        id: "q5", type: "truefalse",
        statement: "R stops at the last line with `object 'with_tax' not found`, because `with_tax` exists only inside the function.",
        code: "# Price with sales tax added, to the cent\nadd_tax <- function(price, rate = 0.1) {\n  with_tax <- price * (1 + rate)\n  round(with_tax, 2)\n}\nburger_tag <- add_tax(9.5)\nwith_tax",
        breaks: { line: 7, fix: "burger_tag" },
        answer: true,
        why: "`with_tax` is made inside the function and disappears when the function finishes, so out here R stops with `object 'with_tax' not found`. The answer itself came back out: it's stored in `burger_tag`.",
        hints: ["Where was `with_tax` created: inside the curly brackets, or outside them? Which name does the last line ask for?"],
        explain: [
          "Names created inside a function are private to it: they disappear when the function finishes. Only the answer, the last line, comes back out.",
          "To keep the answer, store it when you call the function, `burger_tag <- add_tax(9.5)`, then print `burger_tag`: it shows `[1] 10.45`."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "Now make a tax-in price tag for every item on the menu.",
          "Hand your `add_tax()` function to `sapply()`, so that it runs on every price in `menu`. Store the result in `price_tags`. The last line prints the tags."
        ],
        setup: "# Price with sales tax added\nadd_tax <- function(price, rate = 0.1) {\n  price * (1 + rate)\n}\nmenu <- c(taco = 8.5, noodles = 9, falafel = 7.5, burger = 9.5)",
        starter: "# A tax-in price for every item\nprice_tags <- ___\nprice_tags",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "price_tags", fail: "Store the result in `price_tags`." },
          { r: "isTRUE(all.equal(price_tags, c(taco = 9.35, noodles = 9.9, falafel = 8.25, burger = 10.45)))", fail: "Not quite: every price in `menu` should have the tax added, with its item's name." },
          { uses: ["sapply"], fail: "Use `sapply()` for this one." },
          { outputMatches: "^ +taco +noodles +falafel +burger", fail: "Keep the last line, `price_tags`, so the tags print with their items' names." }
        ],
        solution: "# A tax-in price for every item\nprice_tags <- sapply(menu, add_tax)\nprice_tags",
        hints: [
          "`sapply()` needs two things: the values to work through, then the function to use on each one.",
          "Hand over the function by its name alone, without brackets: `add_tax`, not `add_tax()`."
        ],
        explain: [
          "`sapply(menu, add_tax)` runs `add_tax()` once for each price and collects the answers, names and all: 9.35 for a taco, 9.90 for noodles.",
          "Default arguments still apply, so every tag uses the 10% rate."
        ]
      },
      {
        id: "q6", type: "choice", kind: "concept",
        prompt: "On her own laptop, Rosa runs `library(ggplot2)` and R says `there is no package called 'ggplot2'`. What should she do?",
        options: [
          { text: "Call `ggplot2::ggplot()` instead, so she doesn't need `library()`", why: "`ggplot2::` uses one of a package's functions without attaching it, but the package still has to be installed. It isn't, so R gives the same message." },
          { text: "Restart R, then run `library(ggplot2)` again", why: "Restarting doesn't install anything, so the same message comes back." },
          { text: "Nothing is wrong: the package is installed, just not attached yet", why: "*Not attached* shows up differently, as `could not find function` when you call one of its functions. *No package called* means it isn't installed." },
          { text: "Run `install.packages(\"ggplot2\")` once, then `library(ggplot2)`", correct: true, why: "Yes: the package isn't on her laptop yet. Install it once; after that, `library()` attaches it in each session that needs it." }
        ],
        hints: ["Is the package on her laptop at all? Which of the two package functions puts it there?"],
        explain: [
          "`install.packages()` downloads a package onto the computer: once. `library()` attaches it: in every session that uses it.",
          "*There is no package called...* means **not installed**. *Could not find function...* usually means **not attached**. To use one function without attaching the package, write the package's name first: `ggplot2::ggplot()`."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry's tax function has a `rate` parameter, but whatever rate he hands it, his 10-dollar burger comes out at 11. Which line is quietly wrong?",
        code: "# Price with sales tax added\nadd_tax <- function(price, rate = 0.1) {\n  price * 1.1\n}\nadd_tax(10, rate = 0.2)",
        broken: 3,
        fixes: [
          { text: "  price * (1 + 0.1)", why: "That's still a fixed 10%: the body never looks at `rate`, so any rate you hand over is ignored." },
          { text: "  price * rate", why: "That's only the tax itself, 2 dollars, not the price with the tax added." },
          { text: "  price + rate", why: "That adds 0.2 dollars, not 20%: the burger would cost 10.20." },
          { text: "  price * (1 + rate)", correct: true, why: "Yes: now the body uses the parameter, so `rate = 0.2` gives 12, and leaving it out still gives the default 10%." }
        ],
        hints: ["Which line of the function should use `rate`? Does it?"],
        explain: [
          "A parameter only matters if the body uses it. Barry's body multiplies by 1.1 whatever `rate` says, so `rate = 0.2` is accepted and then ignored, with no error and no warning.",
          "Write the body with the parameters: `price * (1 + rate)`."
        ]
      }
    ],
    wrap: "The price machine clicks into action: every tag now shows the price with tax, 9.35 for a taco and 9.90 for noodles. Write the rule once, and use it everywhere."
  });
})();
