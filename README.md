# Playlet

A small game engine for [Blood](https://github.com/anomalyco/blood). A game is one Blood type with one
function, `frame`. The same code runs in a browser, as WebAssembly with WebGL 2, and in a window on
Linux and Windows, with SDL 3 and OpenGL ES 3.

**[Play the example and read the guide](https://playlet.bloodpkgs.org/)**

![Moths, the example: a lantern in the night, with moths around it](images/moths.png)

| Package | |
|---|---|
| [`engine`](engine) | `playlet`: entities, input, a clock with fixed steps, messages, random numbers, letters, pictures, sounds, and frames as lists of instructions. It knows nothing of the system it runs on. |
| [`web`](web) | `playlet.web`: runs a game in a browser. `playlet.js` is the part that isn't Blood. |
| [`desktop`](desktop) | `playlet.desktop`: runs a game in a window. There is no C code. |
| [`panel`](panel) | `playlet.panel`: menus and texts made with [Concur](https://github.com/bbarker/concur-blood), drawn with the engine's letters. |
| [`example`](example) | Moths, a game of about 250 lines that shows how the parts go together. |

Playlet is young, and the names of its types and functions may still change. It is for games in two
dimensions, made of pictures and shaders. It has no physics, no scenes and no editor.

Until December 2026 it was called Ichor, and links to its old address lead here.

## A game

```blood
pub struct Game { x: f32 }

impl playlet.App for Game {
    fn frame(mut app: Game, mut stage: playlet.Stage) {
        // The host has nothing yet, or has lost it: shaders, textures and sounds.
        if stage.fresh { stage.frame.shader(1, playlet.FILL_SHADER) }
        if stage.input.key(playlet.key.RIGHT) { app.x += 200.0 * stage.dt.to_f32() }
        stage.frame.target(0, .Some(0x101018ff))
        stage.frame.begin(1, [0, 0, 0, 0], .Mix)
        stage.frame.quad(playlet.Quad { x: app.x, y: 100.0, w: 32.0, h: 32.0 })
    }
}
```

Everything on the screen is a quad that a shader fills. There are shaders for sprites, letters, glows
and plain rectangles, and your own are written in GLSL ES 3.00, which all hosts understand. Games that
have to go the same everywhere use `playlet.Clock` for steps of the same length and `playlet.Rng`
for random numbers.

To use it, name the packages you need in your `package.blood`, all with the same `rev`:

```blood
deps: [
    Dep { name: "playlet", source: .Git { url: "https://github.com/bbarker/playlet.git", rev: "...", path: "engine" } },
    Dep { name: "playlet.desktop", source: .Git { url: "https://github.com/bbarker/playlet.git", rev: "...", path: "desktop" }, allow_ffi: true, caps: [.Stdio, .Clock, .Fs, .Env] },
]
```

[`example/desktop`](example/desktop) and [`example/web`](example/web) are the two hosts of the example:
a few lines each. The web page needs `web/playlet.js` next to it; `blood pkg info playlet.web` says
where Blood keeps the package.

## Try the example

You need Blood 0.0.28. `nix develop` brings the rest; without Nix, install Clang, lld, SDL 3, a library
for OpenGL ES 3 (`GLESv2`), Binaryen (`wasm-opt`) for the browser, and Node.js for its tests.

```sh
blood pkg fetch                                              # Concur, for the panel
tools/build.sh desktop && build/moths
tools/build.sh web && python3 -m http.server -d build/web    # then open http://localhost:8000
tools/t.sh                                                   # the tests
node tools/web-test.mjs chromium firefox                     # plays in real browsers
tools/build.sh site && node tools/site-test.mjs              # the web site, from `site/`
```

## Windows

Windows has no OpenGL ES of its own, so there it comes from [ANGLE](https://chromium.googlesource.com/angle/angle),
which draws with Direct3D. `desktop/windows.ps1` fetches ANGLE and SDL. You also need Clang and Visual
Studio's build tools for C++. In the "x64 Native Tools" prompt of Visual Studio, with PowerShell 7:

```powershell
desktop\windows.ps1 -Libraries build\windows
$env:LIB += ";$PWD\build\windows\lib"
blood pkg fetch
blood build moths.desktop.main --opt 3 -o build\moths\moths.exe
desktop\windows.ps1 -NoConsole build\moths\moths.exe
Copy-Item -Recurse build\windows\bin\* build\moths
desktop\windows.ps1 -Check build\moths
```

The folder `build\moths` then has all that a player needs. On GitHub, a workflow can do the first half
with `uses: bbarker/playlet/.github/actions/windows@REV`; [`check.yml`](.github/workflows/check.yml)
shows the whole of it.

## Play by script

Every program made with `playlet.desktop` can be played without anyone at the keys, for tests and for
pictures. With `SDL_VIDEODRIVER=offscreen`, Linux needs no display for it:

```sh
printf 'wait 5\ntap Enter\nwait 300\nshot night.png\nquit\n' > script.txt
SDL_VIDEODRIVER=offscreen build/moths --script script.txt --saves build/saves --size 960x540
```

[`desktop/desktop.blood`](desktop/desktop.blood) lists the lines that can be in a script. In a browser,
[`web/browser.mjs`](web/browser.mjs) drives Chromium and Firefox without other packages.

## License

[MPL 2.0](LICENSE): you can use Playlet in games of any kind, also closed ones. If you change its
files and give the result to others, those files stay open. [THIRD-PARTY.md](THIRD-PARTY.md) names
what comes from others.
