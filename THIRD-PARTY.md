# Work by others

The code in this repository was written for it, and is under the [Mozilla Public License 2.0](LICENSE).
It builds on ideas and work of others:

- **The letters** in `engine/letters.blood` are from [Unscii 16](http://viznut.fi/unscii/) by Viljami
  Salminen, which is in the public domain.
- **Random numbers** come from PCG32, a method by Melissa O'Neill ([pcg-random.org](https://www.pcg-random.org)).
- **[Bevy](https://bevyengine.org)** gave ideas: entities with parts in separate stores, messages,
  states, buttons, and a fixed step with drawing in between. No code comes from it.
- **[Concur for Blood](https://github.com/bbarker/concur-blood)** (MPL 2.0) makes the pages that
  `panel` draws. Its own `THIRD-PARTY.md` says what it comes from.
- **[Open Mono](https://github.com/anomalyco/blood)**, the typeface of Blood's own site, by Anomaly
  after Iosevka by Renzhi Li, is what the web site is set in. The files in `site/fonts` are unchanged
  and under the [SIL Open Font License 1.1](site/fonts/OpenMono-OFL.txt).

Programs for a window use these libraries, which are not part of this repository. Whoever ships them
with a program has to add their licenses; `desktop/windows.ps1` does.

- **[SDL 3](https://libsdl.org)**: [zlib license](desktop/licenses/SDL.txt).
- **[ANGLE](https://chromium.googlesource.com/angle/angle)**, on Windows:
  [BSD license](desktop/licenses/ANGLE.txt). The programs are from
  [build-angle](https://github.com/mmozeiko/build-angle), which builds them from ANGLE's source.
- **Visual C++ runtime** (`vcruntime140.dll`), on Windows: Microsoft lets programs built with Visual
  Studio bring it along.
