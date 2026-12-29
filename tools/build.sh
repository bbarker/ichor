#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Builds the example: `tools/build.sh [desktop] [web]`, or both. The results are build/moths and build/web/.
# `tools/build.sh site` builds the web site into build/site/, which has the example too.
set -e
cd "$(dirname "$0")/.."
. tools/env.sh
mkdir -p build
for what in ${@:-desktop web}; do
  case $what in
    desktop) blood build moths.desktop.main --opt 3 -o build/moths ;;
    web)
      rm -rf build/web; mkdir -p build/web
      blood build moths.web --emit cdylib --target wasm32-unknown-unknown --opt 3 -o build/web/moths.wasm
      "${WASM_OPT:-wasm-opt}" --all-features -O4 build/web/moths.wasm -o build/web/moths.wasm
      cp web/playlet.js example/web/index.html build/web/
      ls -l build/web/moths.wasm | awk '{print $5 " bytes of wasm"}' ;;
    site) tools/build.sh web && node tools/build-site.mjs ;;
  esac
done
