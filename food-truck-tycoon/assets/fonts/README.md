# Fonts

Self-hosted so the game needs no font service (privacy, school networks, `file://` and LMS
frames, strict Content-Security-Policies). Latin subsets; loaded by `css/fonts.css`. Characters
outside the Latin subset fall back to system fonts.

| File | Family | Used for | Licence |
|---|---|---|---|
| `fredoka-latin.woff2` | Fredoka (variable, 300–700) | the friendly display type: headings, buttons, the truck's name | SIL Open Font License 1.1 — `OFL-Fredoka.txt` |
| `inter-latin.woff2` | Inter (variable, 100–900) | body text | SIL Open Font License 1.1 — `OFL-Inter.txt` |
| `jetbrains-mono-latin.woff2` | JetBrains Mono (variable, 100–800) | R code and the R console | SIL Open Font License 1.1 — `OFL-JetBrainsMono.txt` |

Sources: Fredoka from the `@fontsource-variable/fredoka` npm package (5.2.8, file
`fredoka-latin-wght-normal.woff2`); Inter and JetBrains Mono as in
`../cardiac-case-files/assets/fonts/`.
