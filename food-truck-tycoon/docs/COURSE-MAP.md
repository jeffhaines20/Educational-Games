# Course map — what the game practises, and the rules it follows

The game practises an introductory base R course: four weeks, sixteen sessions (1.1 to 4.4),
in course order. Students use R 4.3.3 in RStudio. This file is the source for every shift's
content and for the rules `tools/validate_content.js` enforces. Anything the game teaches
that is not here risks confusing students, especially the beginners.

---

## 1. Who it's for

Undergraduates in their first R course; about half had never programmed before it. Material
must **build confidence**: one idea at a time, plain words, short questions, and wrong options
a student who studied can rule out. Questions are more "what does this do?" than "trace these
five lines". Every task is individual.

---

## 2. The sessions

### Week 1 — build the language

| Session | Concepts |
|---|---|
| 1.1 Getting R to run something | R is the language, RStudio the editor; console versus script, and why the script wins; `#` comments; running a whole file (Source, `Rscript file.R`); the working folder with `getwd()`; reading an error: the `Error in ... :` line first; `object 'totl' not found` (a typo or wrong capitals) |
| 1.2 Values and vectors | `<-` stores a value under a name, `=` names an argument; a vector is many values under one name, made with `c()`; the types numeric, integer, character, logical; `class()`, `length()`, `str()`; coercion (one piece of text turns the whole vector into text); arithmetic on the whole vector at once; `seq()`, `rep()`, `:`; `sum`, `mean`, `median`, `min`, `max`, `range`, `round`; printing on purpose with `cat()`, `sprintf()`, `print()` |
| 1.3 Reaching into a vector | `x[3]`, `x[c(1, 3)]`, `x[-1]`, `x[x > 20]`; the logical subset; named vectors; `which()`, `which.max()`; `&`, `\|`, `!`, `%in%`; `T` and `F` are ordinary names, so write `TRUE` and `FALSE`; an index past the end gives `NA`, not an error; `NA` is a value; `mean()` with an `NA`; `is.na()` and why `x == NA` never works; `na.rm = TRUE`; `sd()`, `var()`, `quantile()`, `summary()` |
| 1.4 Functions, your own and other people's | `function(x, add = 2) { ... }`: name, parameters, body; argument versus parameter; the last expression is the answer, `return()` only to leave early; default values; the missing-argument and unused-argument messages; names inside a function are private to it; handing a function to `sapply()`; packages: `install.packages()` once, `library()` every session, `pkg::fun()`; *not installed* versus *not attached*; `?mean` and help pages |

Week 1 also has a self-paced tutorial for beginners: text (`nchar()`, `paste()`,
`sprintf()`), `abs()`, comparisons joined with `&` and `|`, and `if` / `else if` / `else`
inside a function.

### Week 2 — the data starts fighting back

| Session | Concepts |
|---|---|
| 2.1 Vectors that lie | whole-vector arithmetic again; **recycling**: a shorter vector is reused from its start, with a warning only when the lengths don't divide, and a warning does not stop the script; an index past the end; arithmetic on text stops the script (`"3" + 1`); `ifelse()` versus `if`; `any()`, `all()`; `if` given a whole vector; a function's name used as data (`mean[1]`); `round(2.5)` is 2 (half rounds to the even digit) |
| 2.2 Factors, text, then lists | `factor()`, `levels()`, `nlevels()`, `table()`; **the factor trap** (the course's centrepiece): levels sort alphabetically unless told otherwise, `as.numeric()` on a factor gives the level's position, not the label, with no error and no warning; the fix is `factor(x, levels = c(...))`, written once where the data is read; text: `nchar()`, `trimws()`, `tolower()`, `toupper()`, `substr()`, `sub()` (first match), `gsub()` (every match); `paste()`, `paste0()`, `sprintf()`; then lists: a vector holds one type, a list holds anything; `[` gives a list, `[[` gives the thing, `$` gives it by name; `str()` and `names()` on a list; **a data frame is a list of columns of equal length**, so `length()` of a data frame counts its columns |
| 2.3 Lists at work | `lapply()` returns a list, `sapply()` simplifies; `$` on a vector and `[[` past the end of a list; `1:length(x)` on an empty vector gives `1 0`, so use `seq_along()` and `seq_len()`; missing values: `is.na()`, `complete.cases()`, `na.rm =`; `if` handed an `NA` or nothing; the `-1` that means "not counted"; check the minimum, maximum and `summary()` of every numeric column |
| 2.4 What data analysis is for | the five stages: ask, get, clean, summarise, communicate; a row is an observation, a column a variable; measurement or category; the rows you drop are a decision you must record |

### Week 3 — the whole table at once

| Session | Concepts |
|---|---|
| 3.1 Reading and looking | `read.csv(path)` with `str()` on the very next line; the four questions for a new file: shape (`dim()`, `nrow()`, `ncol()`), contents (`str()`, `names()`), the top (`head()`, `tail()`; **`head()` is not a sample**, `table()` counts the whole file), anything impossible (`summary()`, min and max of numeric columns); `df$col`, `df[i, j]` (row first, column second), `df[, "col"]`; `drop = FALSE`; `undefined columns selected`, and the `NULL` a misspelled `$` name gives silently; a second file |
| 3.2 Changing the shape | rows by a condition, guarded with `!is.na()`; `subset()` (drops `NA` rows itself; `select =` for columns); `order()` returns positions and the brackets sort; adding a column, removing one with `NULL`; reusing the cleaning function unchanged; `merge(clean, other, by = "key")` and comparing row counts before and after; a key missing on one side (`all.x = TRUE`); `rbind()`, `cbind()`, `do.call(rbind, ...)`; `write.csv(x, path, row.names = FALSE)`, then read it back |
| 3.3 One number per group | split, apply, combine; `aggregate(y ~ group, data = ..., FUN = mean)`: response on the left, groups on the right, two grouping columns; **`aggregate()` drops `NA` rows without saying so**; `tapply()`; `table()` on one and two columns, `xtabs()`, `prop.table()` and its margin; `apply()` over rows or columns |
| 3.4 Long and wide | the same data in two shapes and what each is good for; long to wide with `xtabs()`, `tapply()` or `unstack()`; wide to long with `stack()` and `as.data.frame(as.table(...))`; building the summary table Week 4 draws from |

dplyr and tidyr equivalents appear on the course's slides beside the base R so students can
recognise them, but are never written or graded. The native pipe `|>` is optional.

### Week 4 — describe it, picture it, test it

| Session | Concepts |
|---|---|
| 4.1 Describing | `summary()` on a column and on a frame; `mean`, `median`, `sd`, `var`, `IQR`, `quantile`, and when the median beats the mean; `round()` is not what school taught (`round(2.5)` is `2`: an exact half goes to the even digit; and `round(2.675, 2)` is `2.67`, because 2.675 is stored as 2.67499…), so report numbers with `sprintf("%.2f", x)`; `hist()` and honest `breaks`; `boxplot(y ~ group)` and what the box, line and whiskers mean; boxes in alphabetical order until the factor's levels are set; `'x' must be numeric` |
| 4.2 Relating and testing | `plot(x, y)`; `cor(x, y, use = "complete.obs")`; correlation is not causation; `lm(y ~ x)`, `coef()`, `abline()`; reading `t.test()` output line by line; what "significant at 0.05" means and the four things it does not mean |
| 4.3 Charts worth showing | choosing a histogram, boxplot, scatter plot or bar chart for a question; `barplot(table(...))`; the arguments `main`, `xlab`, `ylab`, `col`, `las = 1`, `ylim`; `legend()`; `par(mfrow = c(2, 2))`; `png()` ... `dev.off()`; `figure margins too large`; the grammar of graphics (ggplot2 shown as the other dialect, not written); `could not find function "ggplot"` |
| 4.4 The whole pipeline | the five stages end to end on one dataset; honest caveats about the data; R or Python, honestly |

---

## 3. Rules for any R the game shows

| Rule | Do | Never |
|---|---|---|
| Dialect | base R only | dplyr, tidyr or ggplot2 code for students to write |
| Assignment | `x <- 5` | `x = 5`, `5 -> x`, `assign()` |
| `=` | only to name an argument: `mean(x, na.rm = TRUE)` | for assignment |
| Logicals | `TRUE`, `FALSE` | `T`, `F` |
| Names | `snake_case` words: `order_total`, `clean_orders` | single letters, except `i`/`j` for positions and `n` for a count |
| Files | read by name from the folder R is running in | `setwd()` |
| Columns | names written in full, as `names()` shows them | relying on `$` matching part of a name |
| Comments | `#` comments; a comment line above every function | — |
| Functions | the last expression is the answer; `return()` only to leave early | `return()` on the last line |
| Output | exactly as R prints it: `[1] 20 40 60` | invented or reformatted output |
| Messages | R's exact wording | paraphrased error text |
| Width | lines of code at most 79 characters | — |

**Mistakes only in "What breaks" form.** Code students shouldn't write appears only in a
clearly labelled What breaks panel, always followed by the fix (DESIGN §6.5).

**House style for text.** British spelling (colour, centre, summarise, behaviour, favourite,
programme for a course, practise as a verb), while R's names stay exactly as R spells them
(`col =`, `summary()`). No calendar dates or weekdays. No pair or group work. No sentence that
starts with "May". Never use real exam questions — practise the same skills with new ones.

---

## 4. Functions by week: the allowed vocabulary

A shift may use only functions from its own week and earlier weeks.

| Week | New this week |
|---|---|
| 1 | `<-` `c` `class` `length` `str` `seq` `rep` `:` `sum` `mean` `median` `min` `max` `range` `round` `sd` `var` `quantile` `summary` `[` `which` `which.max` `is.na` `na.rm =` `&` `\|` `!` `%in%` `function` `return` `invisible` `sapply` `cat` `sprintf` `print` `paste` `read.csv` `head` `nrow` `ncol` `getwd` `install.packages` `library` `::` `?` `sessionInfo` |
| 2 | `ifelse` `any` `all` `factor` `levels` `nlevels` `droplevels` (see §5) `table` `trimws` `tolower` `toupper` `nchar` `substr` `sub` `gsub` `paste0` `list` `[[` `$` `names` `lapply` `seq_along` `seq_len` `complete.cases` `as.integer` `as.numeric` `as.character` |
| 3 | `dim` `tail` `subset` `order` `merge` `rbind` `cbind` `do.call` `write.csv` `aggregate` `tapply` `xtabs` `prop.table` `apply` `stack` `unstack` `as.data.frame` `as.table` `\|>` (optional) |
| 4 | `IQR` `cor` `lm` `coef` `hist` `boxplot` `plot` `barplot` `abline` `lines` `legend` `par` `png` `dev.off` `t.test` |

Allowed anywhere: arithmetic (`+ - * / ^ %% %/%`), comparisons (`== != < > <= >=`), `if`,
`else`, `abs()`, `(`, `{`, and the constants `TRUE`, `FALSE`, `NA`, `NULL`.

## 5. Leave these out

* **Loops** (`for`, `while`, `repeat`) — not taught; the course uses whole-vector
  arithmetic, `sapply()`, `lapply()` and `aggregate()` instead.
* `cut()`, `list.files()`, `setwd()`, and `droplevels()`: it is in the Week 2 list, but it may
  not have been taught, so the game leaves it out.
* **Randomness:** `sample()`, `rnorm()`, `runif()`, `set.seed()`.
* Writing tidyverse code (`library(dplyr)`, `%>%`, `ggplot()` — except the
  `could not find function "ggplot"` trap, in What breaks form).
* Anything beyond the course: `reshape()`, regular expressions beyond literal
  `sub()`/`gsub()` patterns, `switch()`, `tryCatch()`, classes and objects, environments,
  `vapply()`, `mapply()`, `Map()`, shiny, plotly, package installs beyond the lesson.
* Functions in no week's list: e.g. `unique()`, `sort()`, `rev()`, `which.min()`,
  `data.frame()`, `ls()`, `format()`, `cumsum()`. If a task seems to need one, change the task.

---

## 6. The data's five defects (mirroring the class dataset)

The class works on a made-up dataset that is dirty in exactly five ways, each fixed with one
line; the truck's data (DESIGN §7) is dirty in the same five ways, so students practise the
same fixes on new data: many spellings of three values (`trimws(tolower(x))`); a number
wearing a letter (`as.integer(sub("W", "", x))`); missing values handled on purpose
(`na.rm = TRUE`, or drop and record); `-1` meaning "not counted" (`x[x == -1] <- NA`); levels
that sort alphabetically into the wrong order (`factor(x, levels = c(...))`).

---

## 7. The traps the course drills

R sometimes gives a **wrong answer without an error**. These make good questions ("predict
what prints", "find the line that is quietly wrong", "read the message"). Wording is R 4.3.3's
exactly; the validator checks every one the game shows by running it.

| Trap | What R does | The habit or fix |
|---|---|---|
| A typo in a name | `Error: object 'totl' not found` | read the name letter by letter; R is case-sensitive |
| A file not in the folder | `Error in file(file, "rt") : cannot open the connection` plus a warning naming the file | read the warning, not the error; put the file in the folder `getwd()` shows |
| `T` used for `TRUE` | `T` is an ordinary name: after `T <- FALSE`, `T` is `FALSE` | write `TRUE` and `FALSE` in full |
| Mixing types in `c()` | `c(1, "a")` gives `[1] "1" "a"` | one type per vector |
| Index past the end | `x[6]` on 5 values gives `NA`, no error | check `length()` |
| `x == NA` | `NA` for every value | `is.na(x)`; count with `sum(is.na(x))` |
| `mean()` with an `NA` | `[1] NA` | `na.rm = TRUE`, as a decision |
| Recycling | `c(1, 2, 3, 4) + c(1, 2, 3)` gives `[1] 2 4 6 5` and a warning | check both lengths; a warning does not stop the script |
| `if` given a vector, an `NA`, or nothing | `the condition has length > 1` / `missing value where TRUE/FALSE needed` / `argument is of length zero` | `ifelse()` for vectors; check for `NA` first |
| A function's name used as data | `mean[1]` gives `object of type 'closure' is not subsettable` | that name is a function |
| Arithmetic on text | `"3" + 1` gives `non-numeric argument to binary operator` | convert with `as.numeric()` |
| Text to number | `as.numeric("W14")` gives `NA` and the warning `NAs introduced by coercion` | `sub()` the letter off first |
| Rounding | `round(2.5)` is `2`; `round(0.5)` is `0` | report with `sprintf("%.2f", x)` |
| **The factor trap** | levels sort alphabetically; `as.numeric()` gives positions, silently | `factor(x, levels = c(...))`, once |
| `sub()` versus `gsub()` | `sub()` changes the first match, `gsub()` every one | pick the one you mean |
| `$` on a vector, `[[` past the end | `$ operator is invalid for atomic vectors` / `subscript out of bounds` | `$` is for lists and data frames |
| `length()` of a data frame | counts columns, not rows | `nrow()` for rows |
| A missing / misspelled argument | `argument "add" is missing, with no default` / `unused argument (plus = 5)` | match the parameter's name |
| A package not installed or not attached | `there is no package called 'x'` / `could not find function "ggplot"` | `install.packages()` once, `library()` every session |
| `1:length(x)` on an empty `x` | `[1] 1 0` | `seq_along(x)` |
| `head()` as a sample | the top rows of a file written group by group are all one group | `table()` and `summary()` describe the whole file |
| One column with `[ , ]` | a vector, not a data frame | `drop = FALSE` |
| A misspelled column | `[ , "x"]` gives `undefined columns selected`; a misspelled `$` name quietly gives `NULL` | copy names from `names()` |
| `NA` in a row condition | rows full of `NA` | guard with `!is.na(...)`, or use `subset()` |
| `merge()` with a key missing on one side | the row disappears, no warning | compare `nrow()` before and after; `all.x = TRUE` |
| `write.csv()` without `row.names = FALSE` | the row numbers become an extra column | `row.names = FALSE`, then read it back |
| `aggregate()` and `NA` | rows with `NA` dropped without a word | count them first |
| `cor()` with an `NA` | `NA` | `use = "complete.obs"` |
| A chart of text | `'x' must be numeric` | chart a numeric column |
| A forgotten `dev.off()` | the PNG is never finished | always pair `png()` with `dev.off()` |
