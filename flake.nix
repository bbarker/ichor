# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

{
  description = "Playlet: what it takes to build and test the engine, except Blood itself";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      each = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = each (pkgs: {
        default = pkgs.mkShell {
          packages = [ pkgs.clang pkgs.lld pkgs.binaryen pkgs.nodejs ];
          # tools/env.sh turns these into settings for the linker.
          SDL = "${pkgs.lib.getLib pkgs.sdl3}/lib";
          GLV = "${pkgs.lib.getLib pkgs.libglvnd}/lib";
        };
        # The same with browsers, for tools/web-test.mjs.
        browsers = pkgs.mkShell {
          inputsFrom = [ self.devShells.${pkgs.stdenv.hostPlatform.system}.default ];
          packages = [ pkgs.firefox ];
          SDL = "${pkgs.lib.getLib pkgs.sdl3}/lib";
          GLV = "${pkgs.lib.getLib pkgs.libglvnd}/lib";
          CHROMIUM = "${pkgs.chromium}/bin/chromium";
        };
      });
    };
}
