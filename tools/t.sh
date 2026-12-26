#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# Runs the Blood tests and shows each problem once. What it is given goes to `blood test`.
cd "$(dirname "$0")/.."
. tools/env.sh
set -o pipefail
timeout 170 blood test "$@" 2>&1 | grep -vE '^ *\|$|^ *$|unprepared|^ *rerun|^query-v2' | sed -E 's/^refused [^:]*: //' | awk '!seen[$0]++' | tail -60
