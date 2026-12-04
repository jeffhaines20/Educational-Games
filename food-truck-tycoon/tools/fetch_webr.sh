#!/usr/bin/env bash
# Food Truck Tycoon — download webR (the version the game loads from the CDN, 0.3.3 = R 4.3.3)
# into tools/.cache/webr, for the tests and the dev server.
#
#   bash tools/fetch_webr.sh
#
# Result: the package's dist/ folder unpacked at tools/.cache/webr/ (webr.mjs, webr.cjs,
# webr-worker.js, R.bin.wasm, R.bin.data, vfs/, …), about 64 MB. It is used by
#   * tools/test_runner.js, tools/render_outputs.js, tools/validate_content.js (webR in Node:
#     require("tools/.cache/webr/webr.cjs")), and
#   * tools/dev_server.js, which serves it at /webr/ so the game can run R offline with
#     ?localWebR=1 (localhost only) — the browser tests use that.
# Running it again does nothing when the right version is already there. Needs npm and
# network access to the npm registry. tools/.cache/ is in .gitignore.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GAME="$(dirname "$HERE")"
# The version comes from js/config.js (FTT.config.webr.version), so the two can't disagree.
VERSION="$(cd "$GAME" && node -e 'globalThis.window = globalThis; require("./js/config.js"); process.stdout.write(String(FTT.config.webr.version))' 2>/dev/null || true)"
if ! [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then VERSION="0.3.3"; fi
DEST="$HERE/.cache/webr"

if [ -f "$DEST/webr.mjs" ] && [ -f "$DEST/webr.cjs" ] && [ -f "$DEST/R.bin.wasm" ] && [ -d "$DEST/vfs" ] &&
   [ "$(cat "$DEST/.version" 2>/dev/null)" = "$VERSION" ]; then
  echo "webR $VERSION is already in $DEST"
  exit 0
fi

command -v npm >/dev/null 2>&1 || { echo "fetch_webr.sh: npm is needed (it comes with Node.js)" >&2; exit 1; }
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
echo "Downloading webR $VERSION from the npm registry…"
( cd "$TMP" && npm pack "webr@$VERSION" --silent >/dev/null && tar xzf "webr-$VERSION.tgz" )
[ -f "$TMP/package/dist/webr.mjs" ] || { echo "fetch_webr.sh: the package has no dist/webr.mjs" >&2; exit 1; }

# Unpack next to the destination, then swap it in, so an interrupted run leaves nothing half-done.
mkdir -p "$HERE/.cache"
rm -rf "$DEST.partial"
mkdir -p "$DEST.partial"
cp -R "$TMP/package/dist/." "$DEST.partial/"
cp "$TMP/package/LICENSE.md" "$TMP/package/package.json" "$DEST.partial/" 2>/dev/null || true
echo "$VERSION" > "$DEST.partial/.version"
rm -rf "$DEST"
mv "$DEST.partial" "$DEST"
echo "webR $VERSION ready in $DEST ($(du -sh "$DEST" | cut -f1))"
