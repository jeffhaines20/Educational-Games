/*
 * Food Truck Tycoon — Week 4: growing the business (describe it, picture it, test it).
 * Sessions 4.1–4.4. Format: docs/DESIGN.md §6; course rules: docs/COURSE-MAP.md.
 * Shift 4.4 ends the story: Ms Okoye, the investor, hears the pitch for a second truck.
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------------------------------
  // 4.1 The typical order — describing
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "4.1", week: 4, order: 1,
    title: "The typical order",
    story: "Rosa wants a display above the serving hatch that shows the typical order, so new customers know what to expect. But *typical* can mean more than one number, and one street festival can drag an average a long way.",
    idea: {
      title: "Describe a column by its centre and its spread",
      body: [
        "`summary()` describes a numeric column in six numbers: the minimum, the 1st quartile, the median, the mean, the 3rd quartile and the maximum, plus a count of `NA`s. Hand it a whole data frame and every column gets its own summary.",
        "The **median** is the middle value once they're in order; the **mean** adds them all up and divides by how many there are, so one huge value drags it along. Spread works the same way: one huge value inflates `sd()`, but not `IQR()`, the width of the middle half (the 3rd quartile minus the 1st). `boxplot()` draws that middle half as a box, with a thick line at the median.",
        "`quantile()` finds any point in the ordered values: `quantile(x, 0.9)` is the value that 90% of them are at or below, and `quantile(x, 0.5)` is the median.",
        { tip: "When one value is far from the rest, like day 20's street festival, describe a typical day with the median and the IQR." },
        { warn: "Report numbers with `sprintf(\"%.2f\", x)`. `round()` isn't school rounding: halves go to the even digit, and 2.675 is stored a hair below itself, so `round(2.675, 2)` gives 2.67." }
      ],
      examples: [
        { code: "orders <- read.csv(\"truck_orders.csv\")\nsummary(orders$order_total)", files: ["truck_orders.csv"] },
        { code: "days <- read.csv(\"truck_days.csv\")\nsummary(days$takings)\nsd(days$takings)\nIQR(days$takings)", files: ["truck_days.csv"] }
      ]
    },
    newToday: ["IQR()", "hist()", "boxplot()"],
    items: [
      {
        id: "q1", type: "choice", kind: "predict",
        prompt: "Five days of takings, and the last one was a festival. What does the second line print?",
        code: "week_takings <- c(700, 760, 800, 830, 2470)\nsummary(week_takings)",
        options: [
          { text: "   Min. 1st Qu.  Median    Mean 3rd Qu.    Max. \n    700     760    1112     800     830    2470 ", why: "The median and the mean have swapped places. The median is the middle value, 800; the mean is the one the festival drags up." },
          { text: "   Min. 1st Qu.  Median    Mean 3rd Qu.    Max. \n    700     760     800    1112     830    2470 ", correct: true, why: "Yes: the median is the middle value, 800, while the festival's 2470 drags the mean up to 1112, above even the 3rd quartile." },
          { text: "   Min. 1st Qu.  Median    Mean 3rd Qu.    Max. \n    700     760     800     800     830    2470 ", why: "The mean adds in the festival: 700 + 760 + 800 + 830 + 2470 is 5560, and 5560 / 5 is 1112." },
          { text: "   Min. 1st Qu.  Median    Mean 3rd Qu.    Max. \n    700     760    1585    1112     830    2470 ", why: "1585 is halfway between the smallest and the largest value. The median is the middle value once they're in order, 800, and it can't be above the 3rd quartile." }
        ],
        hints: ["Put the five values in order. Which one sits in the middle, and which number would the festival pull?"],
        explain: [
          "The median is the middle value, so the festival can only push it one place along. The mean adds every value in, so 2470 drags it up to 1112, more than four of the five days took.",
          { tip: "A mean above the 3rd quartile is a warning sign: look for an extreme value before you report the mean." }
        ]
      },
      {
        id: "q2", type: "choice", kind: "concept",
        prompt: "Day 20, the street festival, took 2465.50 dollars; every other day took between 638 and 926. Which pair of numbers best describes a typical day, and how much days vary?",
        options: [
          { text: "The median, 803.34, and the IQR, 90.31", correct: true, why: "Yes: both look only at the middle of the data, so one extreme day barely moves them." },
          { text: "The mean, 845.73, and the sd, 324.84", why: "The festival drags both of them up: 23 of the 28 days took less than that mean." },
          { text: "The mean, 845.73, and the IQR, 90.31", why: "The IQR is a good choice, but the mean isn't: the festival pulls it above what 23 of the 28 days took." },
          { text: "The median, 803.34, and the sd, 324.84", why: "The median is right, but the sd isn't: the festival alone makes it more than four times what it would be without day 20." }
        ],
        hints: ["Which of these numbers would hardly change if day 20 had been an ordinary day?"],
        explain: [
          "The median and the IQR only look at the middle of the data, so one extreme day hardly moves them. The mean and the sd are pulled by every value: the festival drags the mean up, and makes the sd 324.84 instead of 70.26.",
          "So a typical day took about 803 dollars, with the middle half of the days spread over about 90 dollars."
        ]
      },
      {
        id: "q6", type: "choice", kind: "concept",
        prompt: "Over Rosa's 28 days, `quantile(days$takings, 0.9)` gives about 884.59. What does that tell her?",
        options: [
          { text: "About 90% of her days took more than 884.59 dollars", why: "That's the wrong way round: nine-tenths of the days sit at or *below* the 0.9 quantile, and only the best tenth above it." },
          { text: "884.59 is 90% of her best day's takings", why: "Her best day, the festival, took 2465.50, and 90% of that is about 2219. A quantile is a point in the ordered values, not a share of the biggest one." },
          { text: "About 90% of her days took 884.59 dollars or less", correct: true, why: "Yes: the 0.9 quantile is the value that 90% of the days are at or below. Only about the best tenth took more." },
          { text: "It's the average of her best tenth of days", why: "A quantile is one point in the ordered values, not an average. Her three best days averaged about 1431 dollars, festival included." }
        ],
        hints: ["Put the 28 days in order, from the smallest takings to the largest. Where does the 0.9 point sit?"],
        explain: [
          "`quantile(x, 0.9)` is the value that 90% of the data is at or below. The 0.5 quantile is the median, and the 0.25 and 0.75 quantiles are the 1st and 3rd quartiles that `summary()` shows.",
          "`quantile(days$takings)` on its own gives five points: the minimum, the quartiles and the maximum. `IQR()` is the 0.75 quantile minus the 0.25 quantile: 829.95 minus 739.64, which is 90.31."
        ]
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "The display will show the typical order. Work out the **median** order total, leaving out the 15 missing totals, and store it in `typical_order`.",
          "The last line prints it with exactly two decimals, ready for the display."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# The middle order total, leaving out the missing ones\ntypical_order <- ___\nsprintf(\"%.2f\", typical_order)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "typical_order", fail: "Store the answer in `typical_order`." },
          { r: "length(typical_order) != 1 || !is.na(typical_order)", fail: "`typical_order` is `NA`: leave out the missing totals with `na.rm = TRUE`." },
          { r: "isTRUE(all.equal(as.vector(typical_order), 11.61))", fail: "Not quite: `typical_order` should be the middle value of `orders$order_total`, which `median()` gives." },
          { outputMatches: "^(\\[1\\] )?\"?11\\.61\"?\\s*$", fail: "Keep the last line, so the answer prints with two decimals." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# The middle order total, leaving out the missing ones\ntypical_order <- median(orders$order_total, na.rm = TRUE)\nsprintf(\"%.2f\", typical_order)",
        hints: [
          "Which function finds the middle value? Like `mean()`, it needs telling to leave out the `NA`s.",
          "`median()` takes the same `na.rm =` argument as `mean()`."
        ],
        explain: [
          "The typical order is 11.61 dollars. The mean, 11.65, is almost the same, because no single order is far from the rest, so either would do here. With the daily takings, the festival made the median the honest choice.",
          { tip: "`sprintf(\"%.2f\", x)` always prints two decimals, so 12.5 shows as `12.50`. Keep the full numbers while you calculate, and format them only when you report." }
        ]
      },
      {
        id: "q3", type: "truefalse",
        statement: "This prints `[1] 2.68`, just as school rounding would.",
        code: "round(2.675, 2)",
        answer: false,
        why: "R prints `[1] 2.67`. The computer can't store 2.675 exactly: it keeps a number a hair below it, and that rounds down.",
        hints: ["Think back to Week 2: what did `round(2.5)` give?"],
        explain: [
          "`round()` isn't school rounding. Halves go to the even digit (`round(2.5)` is 2), and many decimals, like 2.675, are stored a hair above or below what you typed.",
          "So round once, at the very end, and report with `sprintf(\"%.2f\", x)`. It starts from the same stored number (2.675 still shows as `2.67`), but it always prints exactly two decimals: 12.5 shows as `12.50`."
        ]
      },
      {
        id: "q4", type: "choice", kind: "message",
        prompt: "Rosa wants to see how many orders were mild, medium and hot. Why did R stop on the second line?",
        code: "orders <- read.csv(\"truck_orders.csv\")\nhist(orders$spice)",
        files: ["truck_orders.csv"],
        breaks: { line: 2, fix: "table(orders$spice)" },
        options: [
          { text: "`hist()` needs `breaks =` to know where to put the bars", why: "`breaks =` is optional: without it, `hist()` chooses the bars itself. The problem is what's in the column." },
          { text: "`spice` is misspelled, so `orders$spice` is `NULL`", why: "`spice` is spelled just as in the file. (A misspelled `$` name gives `NULL`, which `hist()` would refuse too.)" },
          { text: "`spice` holds text, and `hist()` only works on numbers", correct: true, why: "Yes: a histogram cuts a range of numbers into bars. Words like `mild` have no range to cut." },
          { text: "The missing order totals get in the way", why: "This line doesn't use the order totals at all, and `hist()` leaves out `NA`s by itself anyway." }
        ],
        hints: ["What kind of values does `spice` hold? `class(orders$spice)` would tell you."],
        explain: [
          "`'x' must be numeric` means `hist()` was handed something that isn't numbers, here a column of words. Histograms are for measurements, like `order_total`.",
          "To count a category, use `table(orders$spice)`: 100 orders of each spice level. `barplot()` can draw that table as a bar chart."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "Rosa wants a histogram of the order totals on the back of the display. Honest bars are all the same width, start and end on round numbers, and cover every order.",
          "Make `total_breaks` the bar edges from 4 to 20 dollars, one dollar apart, then hand them to `hist()` with `breaks =`."
        ],
        files: ["truck_orders.csv"],
        starter: "orders <- read.csv(\"truck_orders.csv\")\n# Bar edges every dollar, from 4 to 20\ntotal_breaks <- ___\nhist(orders$order_total, breaks = ___)",
        checks: [
          { noError: true, fail: "The script stopped with an error. If it says `some 'x' not counted`, your edges don't cover every order." },
          { exists: "total_breaks", fail: "Store the bar edges in `total_breaks`." },
          { r: "isTRUE(all.equal(as.numeric(total_breaks), as.numeric(4:20)))", fail: "`total_breaks` should be 4, 5, 6 and so on, up to 20." },
          { uses: ["hist"], fail: "Draw the chart with `hist()`." },
          { r: "!inherits(.Last.value, \"histogram\") || isTRUE(all.equal(as.numeric(.Last.value$breaks), as.numeric(4:20)))", fail: "The bars should use your edges: hand `total_breaks` to `hist()` with `breaks = total_breaks`." },
          { plot: true, fail: "Draw the histogram." }
        ],
        solution: "orders <- read.csv(\"truck_orders.csv\")\n# Bar edges every dollar, from 4 to 20\ntotal_breaks <- seq(4, 20, by = 1)\nhist(orders$order_total, breaks = total_breaks)",
        hints: [
          "`seq()` makes evenly spaced numbers: it needs a start, an end and a step.",
          "The edges start at 4, end at 20 and go up by 1. The second blank is the name you stored them in."
        ],
        explain: [
          "Every bar now covers exactly one dollar, from 4 up to 20, so the chart is honest and easy to read: the tallest bars are between 10 and 13 dollars.",
          { tip: "A single number, like `breaks = 10`, is only a suggestion: R picks round-number edges near it. Hand `breaks =` a vector of edges when you want exact bars. And notice that `hist()` quietly left out the 15 missing totals." }
        ]
      },
      {
        id: "q5", type: "choice", kind: "concept",
        prompt: "`boxplot(order_total ~ stop, data = orders)` draws one box for each stop. What does the thick line across each box mark?",
        options: [
          { text: "The mean order total at that stop", why: "A boxplot doesn't show the mean at all. Its thick line is the median, which one extreme order can't drag." },
          { text: "The median order total at that stop", correct: true, why: "Yes: half of that stop's orders are below the line and half above it." },
          { text: "The most common order total at that stop", why: "No line in a boxplot marks the most common value. The thick line splits the orders into two equal halves." },
          { text: "The highest order total at that stop", why: "The highest orders are at the end of the top whisker, or drawn as lone points above it. The thick line is inside the box." }
        ],
        hints: ["The box runs from the 1st quartile to the 3rd. Which number from `summary()` lies between those two?"],
        explain: [
          "A boxplot is a picture of the middle of the data: the box runs from the 1st quartile to the 3rd, so it holds the middle half of the orders, and the thick line is the median.",
          "The whiskers reach to the furthest values within 1.5 box-lengths of the box. Anything further out is drawn as a lone point, as day 20's festival is in `boxplot(days$takings)`."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry is practising boxplots on a copy of Rosa's receipts, to see whether spicier food sells for more. His boxes come out hot, medium, mild, so the chart reads backwards. Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        code: "orders <- read.csv(\"truck_orders.csv\")\norders$spice <- factor(orders$spice)\nlevels(orders$spice)\nboxplot(order_total ~ spice, data = orders)",
        broken: 2,
        fixes: [
          { text: "orders$spice <- factor(orders$spice, levels = c(\"hot\", \"medium\", \"mild\"))", why: "That writes out the alphabetical order by hand, so the boxes still run hot, medium, mild." },
          { text: "orders$spice <- as.numeric(factor(orders$spice))", why: "That's the factor trap: hot, medium and mild become 1, 2 and 3, their alphabetical positions, so hot still comes first." },
          { text: "orders$spice <- trimws(orders$spice)", why: "There are no stray spaces to trim, and text is still drawn in alphabetical order: hot, medium, mild." },
          { text: "orders$spice <- factor(orders$spice, levels = c(\"mild\", \"medium\", \"hot\"))", correct: true, why: "Yes: `levels =` sets the order once, and every table and chart after it follows it." }
        ],
        hints: ["Where does the order hot, medium, mild come from? Which line decides it?"],
        explain: [
          "`factor()` sorts its levels alphabetically unless it's told otherwise, and `boxplot()` draws one box per level, in level order.",
          "Set the order once, where the data is cleaned: `factor(orders$spice, levels = c(\"mild\", \"medium\", \"hot\"))`. Every boxplot, table and summary after that reads mild, medium, hot."
        ]
      }
    ],
    wrap: "The display above the hatch now reads *Typical order: 11.61*. Rosa trusts it, because you can say why it's the median."
  });

  // ---------------------------------------------------------------------------------------
  // 4.2 Sunshine and lemonade — relating and testing
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "4.2", week: 4, order: 2,
    title: "Sunshine and lemonade",
    story: "Hot days sell cold drinks; everyone knows that. Before Rosa paints a combo-deal sign, she wants to know something harder: are combo orders really bigger, or has she just been lucky?",
    idea: {
      title: "Is it a real pattern, or could it be chance?",
      body: [
        "`plot(x, y)` draws one dot per day. `cor(x, y)` puts a number on the pattern: near 1, the two rise together along a straight line; near 0, there's no straight-line pattern; near -1, one falls as the other rises. If a column has `NA`s, add `use = \"complete.obs\"`.",
        "`lm(y ~ x, data = ...)` fits the straight line that best predicts `y` from `x`, and `abline()` draws it over the dots. `coef()` gives the line's two numbers: the **intercept**, its value where `x` is 0, and the **slope**, how much it rises for each step of 1 in `x`.",
        "`t.test()` compares the means of two groups and gives a **p-value**. It answers one question: if the two groups really had the same average, how often would chance alone give a gap at least this big? Below 0.05, the gap is called *significant at 0.05*.",
        "Read its output from the top: the test's name and the two groups (`data:`), then `t`, `df` and the p-value, then the `alternative hypothesis:` line (it looks for a gap in either direction), then a range for the gap between the means (the *confidence interval*), and last, under `sample estimates:`, the two means.",
        { warn: "Significant at 0.05 doesn't mean the gap is big or important, or that the deal *caused* it. The p-value isn't the chance that the deal works, either. And a p-value above 0.05 doesn't prove there's no difference." }
      ],
      examples: [
        { code: "days <- read.csv(\"truck_days.csv\")\nplot(days$temp_c, days$drinks_sold)\ncor(days$temp_c, days$drinks_sold, use = \"complete.obs\")", files: ["truck_days.csv"] },
        { code: "orders <- read.csv(\"truck_orders.csv\")\norders$deal <- trimws(tolower(orders$deal))\ncombo_totals <- orders$order_total[orders$deal == \"combo\"]\nnone_totals <- orders$order_total[orders$deal == \"none\"]\nt.test(combo_totals, none_totals)", files: ["truck_orders.csv"] }
      ]
    },
    newToday: ["plot()", "cor()", "lm()", "abline()", "t.test()"],
    items: [
      {
        id: "q1", type: "choice", kind: "concept",
        prompt: "The correlation between temperature and drinks sold is 0.97. What does that tell Rosa?",
        options: [
          { text: "97% of her drinks were sold on hot days", why: "A correlation isn't a percentage of anything. It measures how closely the dots follow a straight line." },
          { text: "Each extra degree sold 0.97 more drinks", why: "That would be a slope, which `lm()` finds: about 4.5 drinks per degree here. A correlation has no units." },
          { text: "Hotter days sold more drinks, close to a straight line", correct: true, why: "Yes: near 1 means the two rise together, closely following a straight line." },
          { text: "Temperature and drinks sold have nothing to do with each other", why: "That would be a correlation near 0: no straight-line pattern at all. At 0.97, they're tightly linked." }
        ],
        hints: ["A correlation runs from -1 to 1. What does a value close to 1 mean?"],
        explain: "`cor()` measures how closely two measurements follow a straight line, from -1 to 1. At 0.97, a hotter day almost always meant more drinks. What it can't say is *why*."
      },
      {
        id: "q2", type: "choice", kind: "concept",
        prompt: "On days when Barry sells more burgers, Rosa sells more drinks: the correlation is 0.8. What can Rosa conclude from that alone?",
        options: [
          { text: "Her drink sales and Barry's burger sales tend to rise and fall together", correct: true, why: "Yes: that's all a correlation says. Most likely something else drives both: warm, busy days bring out customers for each of them." },
          { text: "Barry's burgers make people thirsty, so they cross the street for drinks", why: "A correlation can't show what causes what. Both sales might simply follow the weather." },
          { text: "Her drinks make people hungry for Barry's burgers", why: "That's a cause too, just the other way round. A correlation can't tell which way, or whether either causes the other." },
          { text: "If Barry closed his bus, she'd sell fewer drinks", why: "That claims a cause. On a warm day with Barry closed, she'd probably still sell plenty." }
        ],
        hints: ["A correlation says two things move together. Does it say which one pushes the other?"],
        explain: [
          "Correlation is not causation. When two things move together, something else may drive both: here, most likely, warm and busy days.",
          "Showing a cause takes more than a correlation, such as a fair test that changes one thing and keeps everything else the same."
        ]
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "On average, how many more drinks does Rosa sell on a day one degree warmer? `lm(y ~ x, data = ...)` fits the straight line that best predicts `y` from `x`. As in `aggregate()`, the thing you want to explain goes on the left of `~`.",
          "Fit the line that predicts drinks sold from temperature, store it in `drinks_line`, and draw it over the scatter plot with `abline()`."
        ],
        files: ["truck_days.csv"],
        starter: "days <- read.csv(\"truck_days.csv\")\nplot(days$temp_c, days$drinks_sold)\n# The straight line that predicts drinks from temperature\ndrinks_line <- ___\nabline(___)\ncoef(drinks_line)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "drinks_line", fail: "Store the fitted line in `drinks_line`." },
          { r: "isTRUE(all.equal(unname(coef(drinks_line)), c(-19.565128, 4.547366), tolerance = 1e-6))", fail: "The slope should be drinks per degree: put `drinks_sold` on the left of `~` and `temp_c` on the right." },
          { uses: ["abline"], fail: "Draw the line with `abline(drinks_line)`." },
          { plot: true, fail: "Draw the scatter plot and the line." }
        ],
        solution: "days <- read.csv(\"truck_days.csv\")\nplot(days$temp_c, days$drinks_sold)\n# The straight line that predicts drinks from temperature\ndrinks_line <- lm(drinks_sold ~ temp_c, data = days)\nabline(drinks_line)\ncoef(drinks_line)",
        hints: [
          "Which column do you want to explain: drinks or temperature? That one goes on the left of `~`.",
          "`lm()` needs the formula and `data = days`. Then hand the line you stored to `abline()`."
        ],
        explain: [
          "`coef()` gives two numbers. The slope, 4.55, means that on a day one degree warmer, the line predicts about four and a half more drinks. The intercept, -19.57, is the line's value at 0 degrees. No day was colder than 12.5 degrees, so don't read anything into it.",
          { tip: "`abline()` adds to the chart that's already open, so draw the `plot()` first. And `lm()` quietly left out the two days with no drinks count." }
        ]
      },
      {
        id: "q6", type: "choice", kind: "concept",
        prompt: "`coef(lm(drinks_sold ~ temp_c, data = days))` gives an intercept of -19.57 and a slope for `temp_c` of 4.55. What does the 4.55 mean?",
        options: [
          { text: "A day at 0 degrees would sell about 4.55 drinks", why: "The line's value at 0 degrees is the intercept, -19.57. The slope says how much the line rises for each extra degree." },
          { text: "On a day one degree warmer, the line predicts about 4.55 more drinks", correct: true, why: "Yes: the slope is how much the line rises for each extra degree, here about four and a half drinks." },
          { text: "Temperature explains 4.55% of the drinks sold", why: "A slope isn't a percentage of anything. It's measured in drinks per degree." },
          { text: "Each extra drink sold goes with 4.55 more degrees", why: "That's the wrong way round: `drinks_sold ~ temp_c` predicts drinks from temperature, so the slope is in drinks per degree." }
        ],
        hints: ["One of the two numbers is the line's value at 0 degrees. What does the other one describe?"],
        explain: [
          "The slope, 4.55, is how much the line rises for each extra degree: about four and a half more drinks on a day one degree warmer. Like a correlation, it describes the pattern in Rosa's days; it can't say why.",
          "The intercept, -19.57, is the line's value at 0 degrees: minus 20 drinks, which can't happen. Rosa never traded below 12.5 degrees, so the line says nothing useful about a day that cold."
        ]
      },
      {
        id: "q3", type: "choice", kind: "concept",
        prompt: "Rosa runs `t.test(combo_totals, none_totals)`. Which part of the output shows the average order with the combo and with no deal?",
        options: [
          { text: "The `data:` line", why: "`data:` only names the two groups being compared: `combo_totals and none_totals`." },
          { text: "The line with `t =`, `df =` and `p-value`", why: "That line is the test itself: the p-value says how easily chance alone could give the gap." },
          { text: "The `95 percent confidence interval:` lines", why: "Those give a range for the *gap* between the means, about 2.41 to 3.55 dollars, not the means themselves." },
          { text: "The last lines, under `sample estimates:`", correct: true, why: "Yes: `mean of x` is the combo's mean, 13.47 dollars, and `mean of y` is the no-deal mean, 10.49." }
        ],
        hints: ["Which lines hold numbers that look like order totals, somewhere around 10 to 14 dollars?"],
        explain: "For the story, read `t.test()` from the bottom up: the two means (13.47 against 10.49), then a range for the gap between them (2.41 to 3.55 dollars), then the p-value, which says how easily chance alone could give a gap like that."
      },
      {
        id: "q4", type: "choice", kind: "concept",
        prompt: "For the sauce deal against no deal, `t.test()` prints `t = 1.4931, df = 186.22, p-value = 0.1371`. What does that tell Rosa?",
        options: [
          { text: "The sauce deal raises orders by 13.71%", why: "A p-value isn't a size or a percentage of the orders. The size is in the means: 10.96 against 10.49 dollars." },
          { text: "There's a 13.71% chance that the sauce deal works", why: "The p-value is worked out by assuming the two groups have the same average, so it can't be the chance that the deal works." },
          { text: "It proves that the sauce deal makes no difference to the average order", why: "Not significant isn't proof of no difference: these orders just can't tell a gap this small from chance." },
          { text: "Not significant at 0.05: chance alone could easily give a gap this size", correct: true, why: "Yes: 0.1371 is above 0.05. If sauce and no-deal orders had the same average, chance alone would give a gap at least this big about 14% of the time." }
        ],
        hints: ["Compare the p-value with 0.05. Which side of it is 0.1371?"],
        explain: [
          "The p-value answers one question: if the two groups really had the same average, how often would chance alone give a gap at least this big? For sauce, about 14% of the time, which isn't rare enough to rule chance out.",
          "The combo is different: its p-value is below 2.2e-16, so small that chance alone is no believable explanation."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "The big question: are combo orders really bigger on average, or could the gap be chance? `orders` is ready with its deals already cleaned, and the first line makes `combo_totals`, the order totals with a combo.",
          "Make `none_totals` the same way for the orders with no deal, then run `t.test()` on the two groups and find the p-value."
        ],
        files: ["truck_orders.csv"],
        setup: "orders <- read.csv(\"truck_orders.csv\")\norders$deal <- trimws(tolower(orders$deal))",
        starter: "combo_totals <- orders$order_total[orders$deal == \"combo\"]\n# The same for orders with no deal\nnone_totals <- ___\n# Could the gap between their means be chance?\n___",
        checks: [
          { r: "!exists(\"none_totals\") || !is.null(none_totals)", fail: "`none_totals` is `NULL`: a column name is misspelled. Copy `order_total` and `deal` exactly." },
          { r: "!exists(\"none_totals\") || length(none_totals) > 0", fail: "`none_totals` is empty: no order matched. The deals are written in lower case, like `\"none\"`." },
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "none_totals", fail: "Store the no-deal order totals in `none_totals`." },
          { r: "isTRUE(all.equal(sort(none_totals), local({ o <- read.csv(\"truck_orders.csv\"); sort(o$order_total[trimws(tolower(o$deal)) == \"none\"]) })))", fail: "`none_totals` should hold the order totals whose deal is `\"none\"`." },
          { uses: ["t.test"], fail: "Compare the two groups with `t.test()`." },
          { outputMatches: "Two Sample t-test", fail: "Compare the two groups: hand `t.test()` both `combo_totals` and `none_totals`." },
          { outputMatches: "p-value < 2\\.2e-16", fail: "Run `t.test(combo_totals, none_totals)` so its output prints." }
        ],
        solution: "combo_totals <- orders$order_total[orders$deal == \"combo\"]\n# The same for orders with no deal\nnone_totals <- orders$order_total[orders$deal == \"none\"]\n# Could the gap between their means be chance?\nt.test(combo_totals, none_totals)",
        hints: [
          "Copy the `combo_totals` line and change the deal it picks.",
          "Then hand both groups to `t.test()`, the combo first, and find `p-value` in what it prints."
        ],
        explain: [
          "The p-value is below 2.2e-16, which is how R prints a p-value too small to show. If combo and no-deal orders really had the same average, chance alone would essentially never give a gap of nearly 3 dollars an order (13.47 against 10.49). The combo deal gets its sign.",
          { tip: "`t.test()` quietly left out the 11 missing totals in these two groups. Count them, and say so when you report." }
        ]
      },
      {
        id: "q5", type: "truefalse",
        statement: "The combo deal's gap is significant at 0.05, so it must be big enough to matter to the business.",
        answer: false,
        why: "Significant means chance alone would rarely give a gap this big, not that the gap is big. The size comes from the means, about 2.98 dollars an order, and whether that matters is a business question.",
        hints: ["Does a p-value say anything about how many dollars the gap is?"],
        explain: [
          "With enough orders, even a gap of a few cents can be significant. The p-value says how easily chance alone could give the gap; the means say how big it is. Report both.",
          "Here both are good news: the gap is far too big to be chance, and nearly 3 dollars an order is worth a sign."
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry has borrowed Rosa's daily records to see whether hotter days sell more drinks. His script says the correlation is `NA`. Which line is quietly wrong?",
        files: ["truck_days.csv"],
        code: "days <- read.csv(\"truck_days.csv\")\nheat_link <- cor(days$temp_c, days$drinks_sold)\ncat(\"Correlation:\", round(heat_link, 2), \"\\n\")",
        broken: 2,
        fixes: [
          { text: "heat_link <- cor(days$temp_c, days$drinks_sold, na.rm = TRUE)", why: "`cor()` has no `na.rm` argument: R would stop with `unused argument (na.rm = TRUE)`. For `cor()`, the argument is `use =`." },
          { text: "heat_link <- cor(days$temp_c, days$drinks_sold, use = \"complete.obs\")", correct: true, why: "Yes: `use = \"complete.obs\"` leaves out the two days with no drinks count, and the correlation comes out at 0.97." },
          { text: "heat_link <- cor(days$temp_c, is.na(days$drinks_sold))", why: "That correlates temperature with *whether* the count is missing, not with the drinks sold." },
          { text: "heat_link <- cor(days$drinks_sold, days$temp_c)", why: "Swapping the columns gives the same correlation, `NA` included: the two missing days are still in." }
        ],
        hints: ["Two days have no drinks count. What does `cor()` do when a value is missing?"],
        explain: [
          "Like `mean()`, `cor()` gives `NA` when any value is missing, and says nothing else. Barry's script ran without a murmur and printed a useless answer.",
          "`use = \"complete.obs\"` keeps only the days with both values. That's a decision: say that two of the 28 days were left out."
        ]
      }
    ],
    wrap: "The combo-deal sign goes up beside the hatch, backed by a gap far too big to be chance. Barry has suddenly gone very quiet about his own sauce deal."
  });

  // ---------------------------------------------------------------------------------------
  // 4.3 Paint the side panel — charts worth showing
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "4.3", week: 4, order: 3,
    title: "Paint the side panel",
    story: "A sign painter is coming to paint a chart on the truck's side panel. It has to be the right chart for the message, labelled so a passer-by gets it at a glance, and saved as a picture file she can copy.",
    idea: {
      title: "Pick the chart that answers the question, then label it",
      body: [
        { table: { head: ["The question", "The chart", "In base R"], rows: [
          ["How does one measurement spread out?", "histogram", "`hist(orders$order_total)`"],
          ["How does a measurement differ between groups?", "boxplot", "`boxplot(order_total ~ stop, data = orders)`"],
          ["Do two measurements move together?", "scatter plot", "`plot(days$temp_c, days$drinks_sold)`"],
          ["How many are there of each category?", "bar chart", "`barplot(table(orders$item))`"]
        ] } },
        "Then label it for a stranger: `main =` is the title, `xlab =` and `ylab =` name the axes, `col =` sets the colour, `las = 1` turns the axis numbers upright and `ylim =` sets the range of the y-axis. When colours stand for groups, `legend()` adds a key saying which is which.",
        "`par(mfrow = c(1, 2))` puts the next two charts side by side. `png(\"chart.png\")` sends charts to a file instead of the screen, until `dev.off()` closes it."
      ],
      examples: [
        { code: "orders <- read.csv(\"truck_orders.csv\")\nboxplot(order_total ~ stop, data = orders, main = \"Order totals at each stop\",\n        ylab = \"Dollars\", col = \"gold\", las = 1)", files: ["truck_orders.csv"] },
        { code: "days <- read.csv(\"truck_days.csv\")\npar(mfrow = c(1, 2))\nhist(days$temp_c, main = \"Temperatures\", xlab = \"Degrees\")\nplot(days$temp_c, days$drinks_sold, main = \"Heat and drinks\",\n     xlab = \"Degrees\", ylab = \"Drinks sold\", las = 1)", files: ["truck_days.csv"] }
      ]
    },
    newToday: ["barplot()", "legend()", "par()", "png()", "dev.off()"],
    items: [
      {
        id: "q1", type: "choice", kind: "chart",
        prompt: "Rosa wants to know whether hotter days sell more drinks. Which chart answers that?",
        options: [
          { text: "A scatter plot: `plot(days$temp_c, days$drinks_sold)`", correct: true, why: "Yes: two measurements, one dot per day. If the dots climb to the right, hotter days sold more." },
          { text: "A histogram: `hist(days$drinks_sold)`", why: "A histogram shows how one measurement spreads out. It can't show which temperature each day had." },
          { text: "A bar chart: `barplot(table(days$temp_c))`", why: "That counts how many days had each temperature. The drinks aren't in it at all." },
          { text: "A boxplot: `boxplot(days$drinks_sold)`", why: "One box summarises the drinks sold, with no temperatures in sight." }
        ],
        hints: ["How many measurements does the question involve?"],
        explain: "Two measurements on the same days call for a scatter plot. One measurement on its own: a histogram. One measurement across groups: a boxplot. Counts of a category: a bar chart."
      },
      {
        id: "q2", type: "choice", kind: "chart",
        prompt: "Rosa wants to compare how much customers spend at each of her five stops. Which chart answers that?",
        options: [
          { text: "A histogram: `hist(orders$order_total)`", why: "One histogram pours all five stops into the same bars, so you can't tell them apart." },
          { text: "A bar chart: `barplot(table(orders$stop))`", why: "That counts the orders at each stop, 60 each, and says nothing about how much they spent." },
          { text: "A boxplot: `boxplot(order_total ~ stop, data = orders)`", correct: true, why: "Yes: one box per stop, side by side, each showing that stop's median and spread." },
          { text: "A scatter plot: `plot(orders$rating, orders$order_total)`", why: "That relates two measurements, ratings and totals. The stops aren't in it." }
        ],
        hints: ["One measurement, five groups. Which chart puts groups side by side?"],
        explain: "A boxplot with a formula, `order_total ~ stop`, draws one box per group, so differences between the stops jump out: the office's box sits highest and the campus's lowest."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "The side panel will show how customers rate the truck. `orders` is ready, with the three `-1` ratings already set to `NA`.",
          "Count the orders with each number of stars using `table()`, and store the counts in `rating_counts`. Then draw them with `barplot()`. Give the chart a title and a y-axis label, and keep `las = 1` for upright numbers."
        ],
        files: ["truck_orders.csv"],
        setup: "orders <- read.csv(\"truck_orders.csv\")\norders$rating[orders$rating == -1] <- NA",
        starter: "# How many orders got each number of stars?\nrating_counts <- ___\n# A title, a y-axis label and upright numbers\nbarplot(rating_counts, main = ___, ylab = ___, las = 1)",
        checks: [
          { r: "!exists(\"rating_counts\") || length(rating_counts) > 0", fail: "`rating_counts` is empty, so there's nothing to draw: check the column's name, `rating`, letter by letter." },
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "rating_counts", fail: "Store the counts in `rating_counts`." },
          { r: "isTRUE(all.equal(as.vector(rating_counts), c(19, 70, 110, 98)))", fail: "`rating_counts` should count the orders with each rating: use `table()` on `orders$rating`." },
          { uses: ["barplot"], fail: "Draw the counts with `barplot()`." },
          { plot: true, fail: "Draw the bar chart." }
        ],
        solution: "# How many orders got each number of stars?\nrating_counts <- table(orders$rating)\n# A title, a y-axis label and upright numbers\nbarplot(rating_counts, main = \"How customers rate us\", ylab = \"Orders\",\n        las = 1)",
        hints: [
          "`table()` counts how many times each value appears. Labels are text, so they go in quotes.",
          "Use `table()` on the rating column. Any short title and axis label will do, as long as each is in quotes."
        ],
        explain: [
          "Four bars, one per number of stars: 19 orders got 2 stars, 70 got 3, 110 got 4 and 98 got 5. Anyone walking past can see that most customers give 4 or 5 stars.",
          { tip: "`barplot()` draws one bar per number it's given, so hand it counts. For a category, the counts come from `table()`." }
        ]
      },
      {
        id: "q3", type: "choice", kind: "function",
        prompt: "Rosa's bar chart colours the three deals orange, grey and blue. Which function adds a key saying which colour is which deal?",
        options: [
          { text: "`col =`", why: "`col =` sets the colours of the bars. It doesn't explain them." },
          { text: "`abline()`", why: "`abline()` draws a straight line across the chart, like the fitted line on a scatter plot." },
          { text: "`legend()`", correct: true, why: "Yes: `legend()` adds a key to the chart that's open. You give it the labels and the matching colours." },
          { text: "`main =`", why: "`main =` gives the chart its title. It can't match colours to deals." }
        ],
        hints: ["A map has one of these in a corner, explaining what its colours mean."],
        explain: "`legend(\"topright\", legend = c(\"combo\", \"none\", \"sauce\"), fill = c(\"orange\", \"grey\", \"blue\"))` adds a key in the top-right corner. List the labels in the same order as the colours, or the key will mislead."
      },
      {
        id: "q4", type: "choice", kind: "concept",
        prompt: "Rosa runs `par(mfrow = c(2, 2))`, then draws four charts. Where do they appear?",
        options: [
          { text: "In four separate windows", why: "`par()` doesn't open windows. It splits the one plotting area into a grid." },
          { text: "Each chart replaces the one before, as usual", why: "That's what happens without `par()`. With a grid set up, each new chart takes the next space instead." },
          { text: "Side by side, in one row of four", why: "That would be `mfrow = c(1, 4)`. The first number is the rows, the second the columns." },
          { text: "In one plotting area, in two rows of two", correct: true, why: "Yes: `mfrow = c(2, 2)` splits the plotting area into 2 rows and 2 columns, and each chart takes the next space, top row first." }
        ],
        hints: ["What do the two numbers in `c(2, 2)` stand for?"],
        explain: [
          "`par(mfrow = c(2, 2))` sets up a grid of 2 rows and 2 columns, and the next four charts fill it row by row. It lasts until you set `par(mfrow = c(1, 1))` or close the plotting window.",
          "If RStudio says `figure margins too large`, the Plots pane is too small for the grid: make the pane bigger and draw again, or send the charts to a file with `png()`."
        ]
      },
      {
        id: "q5", type: "choice", kind: "message",
        prompt: "Barry copied this chart code from a website. Why does R stop on the second line?",
        code: "orders <- read.csv(\"truck_orders.csv\")\nggplot(orders, aes(x = stop)) + geom_bar()",
        files: ["truck_orders.csv"],
        breaks: { line: 2, fix: "barplot(table(orders$stop))" },
        options: [
          { text: "`orders` hasn't been read in yet", why: "The first line read it. If it were missing, R would say `object 'orders' not found`." },
          { text: "`ggplot()` is in the ggplot2 package, which isn't attached", correct: true, why: "Yes: R only knows a package's functions once `library()` has attached the package." },
          { text: "The `+` can't join two pieces of code", why: "In ggplot2, `+` adds layers to a chart. R never got that far: it stopped at `ggplot()`." },
          { text: "`stop` should be written `orders$stop`, like every other column", why: "The message isn't about the column: R couldn't find the function `ggplot()` itself." }
        ],
        hints: ["Read the message to the end: what exactly couldn't R find?"],
        explain: [
          "`could not find function \"ggplot\"` means R doesn't know the function. Its package, ggplot2, needs `install.packages()` once and `library()` in every session.",
          "ggplot2 is another dialect for charts, built on the *grammar of graphics*: data, then aesthetics, then layers joined with `+`. You'll meet it in other people's code. This course draws in base R, where `barplot(table(orders$stop))` makes the same chart."
        ]
      },
      {
        id: "q6", type: "truefalse",
        statement: "After `png(\"side_panel.png\")` and a `barplot()`, the file `side_panel.png` already holds the finished chart, even without `dev.off()`.",
        answer: false,
        why: "The chart is drawn into the file, but the file isn't finished until `dev.off()` closes it. Without it, the file is missing or empty.",
        hints: ["What does `dev.off()` do to the file that `png()` opened?"],
        explain: [
          "`png()` opens a file as the place charts go. Everything drawn after it goes into the file, and `dev.off()` closes it: that's when the picture is written out in full.",
          { tip: "Always pair `png()` with `dev.off()`. A forgotten `dev.off()` leaves an unfinished file, and your next charts keep going into it instead of the Plots pane." }
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "The sign painter needs the chart as a picture file. `rating_counts`, the count of orders with each number of stars, is already in your session.",
          "Open a PNG file called `side_panel.png` before the chart, and close it with `dev.off()` after, so the picture is finished."
        ],
        files: ["truck_orders.csv"],
        setup: "orders <- read.csv(\"truck_orders.csv\")\norders$rating[orders$rating == -1] <- NA\nrating_counts <- table(orders$rating)",
        starter: "# Open the file: the chart goes into it\n___\nbarplot(rating_counts, main = \"How customers rate us\", las = 1)\n# Close the file, so the picture is finished\n___",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { r: "file.exists(\"side_panel.png\")", fail: "There's no `side_panel.png` yet: open it with `png(\"side_panel.png\")` before the chart." },
          { r: "isTRUE(file.info(\"side_panel.png\")$size > 0)", fail: "`side_panel.png` is still empty: close it with `dev.off()` after the chart." },
          { uses: ["png", "dev.off"], fail: "Use `png()` before the chart and `dev.off()` after it." }
        ],
        solution: "# Open the file: the chart goes into it\npng(\"side_panel.png\")\nbarplot(rating_counts, main = \"How customers rate us\", las = 1)\n# Close the file, so the picture is finished\ndev.off()",
        hints: [
          "`png()` takes the file's name, in quotes.",
          "The second blank closes the file. Its function's name means *device off*, and it needs nothing in its brackets."
        ],
        explain: [
          "`png()` sent the chart to `side_panel.png` instead of the screen, and `dev.off()` finished the file. What `dev.off()` prints is just the device R will draw on next.",
          { tip: "Nothing appears in the Plots pane while a file is open, because the chart goes into the file. In RStudio, open `side_panel.png` from the Files pane to check it." }
        ]
      },
      {
        id: "bug", type: "bug",
        story: "Barry wants a side panel like yours, so he's practising on Rosa's ratings: a bar chart of how many customers gave each star rating. His chart has hundreds of thin bars. Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        code: "orders <- read.csv(\"truck_orders.csv\")\norders$rating[orders$rating == -1] <- NA\nrating_bars <- orders$rating\nlength(rating_bars)\nbarplot(rating_bars, main = \"Star ratings\", las = 1)",
        broken: 3,
        fixes: [
          { text: "rating_bars <- orders$rating[!is.na(orders$rating)]", why: "That drops the three missing ratings, but it's still one bar per order: 297 of them." },
          { text: "rating_bars <- sum(orders$rating, na.rm = TRUE)", why: "That adds every star together into one number, so the chart would have a single bar." },
          { text: "rating_bars <- table(orders$rating)", correct: true, why: "Yes: `table()` counts the orders with each rating, so `barplot()` gets four heights: one bar per number of stars." },
          { text: "rating_bars <- as.character(orders$rating)", why: "`barplot()` needs numbers for the bar heights. Handed text, it stops with an error." }
        ],
        hints: ["`barplot()` draws one bar for every number it's given. How many numbers is Barry giving it?"],
        explain: [
          "`barplot()` draws one bar per number it's handed, with that number as the bar's height. Handed all 300 ratings, it drew one thin bar per order, each 2 to 5 units tall.",
          "A bar chart of a category needs counts first: `table(orders$rating)` gives four counts, so the chart has four bars."
        ]
      }
    ],
    wrap: "The painter copies `side_panel.png` onto the truck: four clear bars, a title, upright numbers. People stop to read it, and Barry has started counting his own stars."
  });

  // ---------------------------------------------------------------------------------------
  // 4.4 The investor pitch — the whole pipeline
  // ---------------------------------------------------------------------------------------
  FTT.defineShift({
    id: "4.4", week: 4, order: 4,
    title: "The investor pitch",
    story: [
      "Ms Okoye, the investor, is back, and she's thinking about paying for a second truck. Before she decides, she wants to see how you know what you know.",
      { quote: "Show me one question answered properly, from the shoebox to the answer. And tell me what your data can't say.", by: "Ms Okoye" }
    ],
    idea: {
      title: "One question, five stages, one honest answer",
      body: [
        "A good pitch walks through the five stages on one dataset. For Ms Okoye's question, each stage takes only a few lines of R:",
        { table: { head: ["Stage", "For the combo question"], rows: [
          ["Ask", "Does the combo deal raise the average order?"],
          ["Get", "`read.csv()`, then a first look with `dim()`, `summary()` and `table()`"],
          ["Clean", "Week 3's `clean_orders()`: one spelling per deal, `-1` ratings to `NA`, spice levels in order"],
          ["Summarise", "the mean order with each deal, then `t.test()`"],
          ["Communicate", "one clear chart, one plain sentence, and the caveats"]
        ] } },
        "A **caveat** is something the data can't tell you: what's missing, who isn't in it, and what a test can't prove. Saying it out loud is what makes the rest believable.",
        { tip: "The five stages are the same in any language. Python could run this whole pipeline too; R simply has the statistics and charts built in." }
      ],
      examples: [
        { code: "orders <- read.csv(\"truck_orders.csv\")\ndim(orders)\nsummary(orders$order_total)\nlength(table(orders$deal))", files: ["truck_orders.csv"] }
      ]
    },
    newToday: ["read.csv()", "aggregate()", "tapply()", "t.test()"],
    items: [
      {
        id: "q1", type: "choice", kind: "concept",
        prompt: "In which order should your pitch take the five stages?",
        options: [
          { text: "Get, clean, summarise, communicate, then ask", why: "The question comes first: it decides which data you need and what counts as clean." },
          { text: "Ask, get, summarise, clean, communicate", why: "Summarising before cleaning would count 9 deals instead of 3. Clean first." },
          { text: "Ask, get, clean, summarise, communicate", correct: true, why: "Yes: the question first, then the data, cleaned before anything is counted, and the answer told last." },
          { text: "Ask, clean, get, summarise, communicate", why: "You can't clean data you haven't read in yet." }
        ],
        hints: ["What decides which data you need in the first place?"],
        explain: "**Ask** a clear question, **get** the data and look at it, **clean** what's wrong, **summarise** it to answer the question, and **communicate** the answer with its caveats. Skip a stage and it shows: dirty data gives wrong counts, and a vague question gives an answer nobody needs."
      },
      {
        id: "till-1", type: "till",
        prompt: [
          "Clean, then summarise. `orders` is read in, but its `deal` column still has 9 spellings of 3 deals.",
          "Give every deal one spelling, then let `aggregate()` work out the mean order total with each deal."
        ],
        files: ["truck_orders.csv"],
        setup: "orders <- read.csv(\"truck_orders.csv\")",
        starter: "# Clean: one spelling per deal\norders$deal <- ___\n# Summarise: the mean order total with each deal\naggregate(order_total ~ deal, data = orders, FUN = ___)",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { r: "length(table(orders$deal)) == 3", fail: "`orders$deal` should have exactly 3 spellings: `trimws()` and `tolower()` together fix it." },
          { uses: ["aggregate"], fail: "Use `aggregate()` for the summary." },
          { outputMatches: "^ *[0-9]+ +(combo|COMBO) +\\S", fail: "Print the summary, so the mean with each deal shows in the console." },
          { outputMatches: "^ *[0-9]+ +(combo|COMBO) +[0-9]", fail: "The means are `NA`, because some totals are missing. Add `na.rm = TRUE`, or use the formula `order_total ~ deal`, which leaves them out." },
          { outputMatches: "(combo|COMBO) +13\\.46854", fail: "The summary should show the mean with each deal: put `mean` after `FUN =`." }
        ],
        solution: "# Clean: one spelling per deal\norders$deal <- trimws(tolower(orders$deal))\n# Summarise: the mean order total with each deal\naggregate(order_total ~ deal, data = orders, FUN = mean)",
        hints: [
          "Some spellings have capitals and some have spaces. Which two Week 2 functions fix those?",
          "Put one of those functions inside the other, around `orders$deal`. The second blank is the function that averages."
        ],
        explain: [
          "Combo orders averaged 13.47 dollars, against 10.49 with no deal and 10.96 with free sauce. That's the first number Ms Okoye will see.",
          { tip: "Clean before you summarise: on the dirty column, `aggregate()` would have given 9 rows, one per spelling. In a full script, Week 3's `clean_orders()` makes this fix along with the others." }
        ]
      },
      {
        id: "q2", type: "truefalse",
        statement: "Rosa's `orders` has 300 rows, and 15 have no `order_total`. `aggregate(order_total ~ deal, data = orders, FUN = mean)` uses all 300 rows for its three means.",
        answer: false,
        why: "It quietly drops the 15 rows with a missing total and uses the other 285. `aggregate()` doesn't say so; you have to count.",
        hints: ["Some order totals are `NA`. What does `aggregate()` with a formula do with those rows?"],
        explain: [
          "With a formula, `aggregate()` drops every row with an `NA` in the columns it uses, without a word: here 15 rows, leaving 285.",
          "That's a sensible choice for an average, but it's still a choice. Count the missing values with `sum(is.na(orders$order_total))` and put the number on the caveats slide."
        ]
      },
      {
        id: "till-2", type: "till",
        prompt: [
          "A caveat for the pitch: where are the 15 missing totals? `is.na(orders$order_total)` is `TRUE` for each missing one, and `sum()` counts the `TRUE`s.",
          "Use `tapply()` to count the missing totals at each stop, and store the counts in `missing_by_stop`. The last line prints them."
        ],
        files: ["truck_orders.csv"],
        setup: "orders <- read.csv(\"truck_orders.csv\")",
        starter: "# Caveat: how many order totals are missing at each stop?\nmissing_by_stop <- tapply(___, orders$stop, ___)\nmissing_by_stop",
        checks: [
          { noError: true, fail: "The script stopped with an error. Read the red line in the console." },
          { exists: "missing_by_stop", fail: "Store the counts in `missing_by_stop`." },
          { r: "length(missing_by_stop) == 5", fail: "`missing_by_stop` should have one count for each of the 5 stops: group by `orders$stop`." },
          { r: "isTRUE(all.equal(as.vector(missing_by_stop), c(0, 3, 1, 2, 9)))", fail: "Not quite: each stop's number should count its missing totals. Hand `tapply()` the values `is.na(orders$order_total)` and the function `sum`." },
          { outputMatches: "^ +0 +3 +1 +2 +9", fail: "Print `missing_by_stop` so the counts show in the console." }
        ],
        solution: "# Caveat: how many order totals are missing at each stop?\nmissing_by_stop <- tapply(is.na(orders$order_total), orders$stop, sum)\nmissing_by_stop",
        hints: [
          "`tapply()` takes the values, then the groups, then the function to run on each group.",
          "The values are a `TRUE` or `FALSE` for each order: is its total missing? The function is the one that counts the `TRUE`s, named without brackets."
        ],
        explain: [
          "9 of the 15 missing totals are at the station, where the card reader kept failing, and the campus lost none. So the station's average rests on 51 orders, not 60.",
          { tip: "`sum()` of `TRUE` and `FALSE` counts the `TRUE`s, so `tapply()` with `sum` counts something in every group at once." }
        ]
      },
      {
        id: "q3", type: "choice", kind: "concept",
        prompt: "9 of the 15 missing totals are at the station, so its average rests on 51 orders instead of 60. What should the pitch say about the station?",
        options: [
          { text: "Its average rests on fewer orders, and the 9 lost ones may not be typical", correct: true, why: "Yes: say what's missing and why it matters. If the card reader tended to fail on big orders, say, the station's average would be too low." },
          { text: "Nothing: `na.rm = TRUE` has already taken care of the missing totals", why: "`na.rm = TRUE` only leaves them out; it can't tell you what they were. Leaving them out is a decision to report." },
          { text: "Leave the station out of the pitch altogether", why: "51 orders still say a lot. Keep the station in, and say what's missing." },
          { text: "Fill the 9 gaps with the station's average, so it has 60 orders", why: "That invents 9 orders. The average stays the same, but now it looks as if it rests on 60 real ones." }
        ],
        hints: ["Can `na.rm = TRUE` tell you what the missing orders were?"],
        explain: "An honest caveat says what's missing, where, and what it could change. 51 orders are still plenty for an average, but if the card reader failed more on some kinds of order than others, the station's average could be off. Saying so lets Ms Okoye weigh it for herself."
      },
      {
        id: "q4", type: "choice", kind: "concept",
        prompt: "Combo orders averaged 13.47 dollars and orders with no deal 10.49 (p-value < 2.2e-16). Customers chose their own deal. Which sentence belongs on the pitch slide?",
        options: [
          { text: "The combo deal makes every customer spend 3 dollars more, as the tiny p-value proves", why: "13.47 is an average, not every customer. And customers chose the combo themselves, so these orders can't show the deal *made* them spend more." },
          { text: "Combo orders averaged about 3 dollars more, a gap far too big to be chance", correct: true, why: "Yes: it gives the size, says the gap isn't chance, and describes what happened without claiming the deal caused it." },
          { text: "There's a 99.99% chance that the combo deal works", why: "A p-value isn't the chance that a deal works. It's how often chance alone would give a gap this big if the two groups had the same average." },
          { text: "The p-value is tiny, so the combo deal is a huge success", why: "A tiny p-value says the gap isn't chance, not how big or how profitable it is. The size is the 3 dollars." }
        ],
        hints: ["An honest sentence gives the size of the gap and claims no more than the data shows."],
        explain: [
          "Report the size (about 3 dollars an order), the evidence (far too big a gap to be chance) and what you can't claim: these customers *chose* the combo, and hungrier customers might simply pick it.",
          "To show that the combo *causes* bigger orders, Rosa would need a fair test: offer it on some days and not on others, picked by drawing lots, then compare all the orders on the two kinds of day."
        ]
      },
      {
        id: "q5", type: "choice", kind: "concept",
        prompt: "Ms Okoye asks: \"Why R? My nephew does everything in Python.\" What's the honest answer?",
        options: [
          { text: "Only R can run a t-test", why: "Python's add-on libraries run the same t-test and get the same p-value." },
          { text: "Python can't read CSV files", why: "Python reads CSV files easily, with its own libraries." },
          { text: "R works out averages more accurately than Python does", why: "A mean is a mean: both do the same arithmetic and get the same answer." },
          { text: "Either would do: R has statistics built in, and it's the one you know", correct: true, why: "Yes: both can read, clean, summarise, test and chart data. Use the one you know; the method is what matters." }
        ],
        hints: ["Is there anything in this analysis that only one of the two languages could do?"],
        explain: "R and Python are both good at data analysis. R was built for statistics, so tests and charts come ready to use; Python is a general-purpose language that does the same jobs with add-on libraries, and also runs websites and apps. Ask, get, clean, summarise and communicate work the same way in either."
      },
      {
        id: "bug", type: "bug",
        story: "Barry offers to write the sauce-deal slide for your pitch. His script says the sauce deal is significant at 0.05. Which line is quietly wrong?",
        files: ["truck_orders.csv"],
        setup: "orders <- read.csv(\"truck_orders.csv\")\norders$deal <- trimws(tolower(orders$deal))",
        code: "sauce_totals <- orders$order_total[orders$deal == \"sauce\"]\nnone_totals <- orders$order_total[orders$deal == \"none\"]\nsauce_p <- t.test(sauce_totals, none_totals)$p.value\ncat(\"p-value:\", round(sauce_p, 4), \"\\n\")\ncat(\"Significant at 0.05:\", sauce_p > 0.05, \"\\n\")",
        broken: 5,
        fixes: [
          { text: "cat(\"Significant at 0.05:\", sauce_p < 0.05, \"\\n\")", correct: true, why: "Yes: significant means the p-value is *below* 0.05. At 0.1371, the sauce deal's gap could easily be chance." },
          { text: "cat(\"Significant at 0.05:\", sauce_p >= 0.05, \"\\n\")", why: "Still the wrong way round: it prints `TRUE` for every p-value of 0.05 or more." },
          { text: "cat(\"Significant at 0.05:\", sauce_p * 100 > 5, \"\\n\")", why: "The same test in percent: 13.71 is still above 5, so it still prints `TRUE`." },
          { text: "cat(\"Significant at 0.05:\", round(sauce_p, 4) > 0.05, \"\\n\")", why: "Rounding changes nothing: 0.1371 is still above 0.05, so it still prints `TRUE`." }
        ],
        hints: ["For a gap to be significant, should its p-value be small or big?"],
        explain: [
          "A small p-value is the evidence: if the two groups had the same average, chance alone would rarely give a gap that big. *Significant at 0.05* means the p-value is **below** 0.05.",
          "The sauce deal's 0.1371 is above it, so the slide should say its gap could be chance. That isn't proof that sauce does nothing, either: just not enough evidence to claim it works."
        ]
      }
    ],
    wrap: [
      "Ms Okoye reads your caveats twice, then closes her notebook.",
      { quote: "Anyone can show me a big number. You showed me how far to trust it. Let's get that second truck on the road.", by: "Ms Okoye" }
    ]
  });
})();
