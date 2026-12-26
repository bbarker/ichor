# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

# To be sourced. Where the libraries for the desktop version are, if they come from Nix: `nix develop`
# sets SDL and GLV. What only holds on this computer can be in build/env.sh.
if [ -f build/env.sh ]; then . build/env.sh; fi
if [ -n "$SDL" ] && [ -d "$SDL" ]; then export NIX_LDFLAGS="--allow-shlib-undefined -L$SDL -rpath $SDL -L$GLV -rpath $GLV"; fi
export BLOOD_PKG_ALLOW_LOCAL=1
