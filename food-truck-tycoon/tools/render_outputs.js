#!/usr/bin/env node
/*
 * Food Truck Tycoon — regenerate js/content/outputs.js: every snippet's R 4.3.3 transcript.
 * Same as `node tools/validate_content.js --write` (which also checks everything).
 *
 *   node tools/render_outputs.js
 */
"use strict";
process.argv.push("--write");
require("./validate_content.js");
