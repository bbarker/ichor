// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Plays Moths in real browsers: `tools/build.sh web && node tools/web-test.mjs [chromium|firefox]`.
// Leaves pictures in build/.
import assert from "node:assert/strict";
import { open, serve } from "../web/browser.mjs";

const here = new URL("..", import.meta.url).pathname;
const site = await serve({ "/": `${here}build/web` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = async (b, what, ms = 20000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await b.eval(what)) return;
  throw new Error(`waited in vain for ${what}; the page says: ${await b.eval("document.body.innerText.trim()")}`);
};
const begin = async (b) => {
  await b.goto(`${site.url}/index.html?chance=1&keep`);
  // Chromium without a window often loses its graphics once at the beginning, and gets them back.
  await wait(b, "window.game?.stats.frames > 5 && !window.game.gl.isContextLost()");
  await sleep(200);
};
/// How bright some places are, from 0 to 1. They are parts of the width and the height.
const light = (b, ...places) => b.eval(`new Promise((done) => requestAnimationFrame(() => {
  const canvas = document.querySelector("canvas"), c = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d");
  c.drawImage(canvas, 0, 0);
  done(${JSON.stringify(places)}.map(([x, y]) => c.getImageData(x * canvas.width, y * canvas.height, 1, 1).data.slice(0, 3).reduce((a, v) => a + v) / 765));
}))`);
const finger = (b, kind, x, y) =>
  b.eval(`document.querySelector("canvas").dispatchEvent(new PointerEvent("pointer${kind}", { pointerId: 1, pointerType: "touch", clientX: ${x}, clientY: ${y}, bubbles: true }))`);

const tests = {
  async "keys: the light goes where the lantern goes"(b, name) {
    await begin(b);
    const [middle, corner] = await light(b, [0.5, 0.46], [0.01, 0.02]);
    assert.ok(middle > 0.4 && corner < 0.1, `${middle} in the middle, ${corner} in the corner`);
    await b.press("Enter");
    await b.press("d", 900);
    const [left, right] = await light(b, [0.25, 0.5], [0.8, 0.5]);
    assert.ok(right > left, `${left} on the left, ${right} on the right`);
    await b.screenshot(`${here}build/web-${name}.png`);
  },
  async "touch: the lantern comes to a finger"(b) {
    await begin(b);
    await finger(b, "down", 100, 360);
    await sleep(1500);
    const [left, right] = await light(b, [0.1, 0.45], [0.8, 0.5]);
    assert.ok(left > right, `${left} on the left, ${right} on the right`);
    await finger(b, "up", 100, 360);
  },
  async "saves: the best night is still there after a reload"(b) {
    // Time goes faster here, but an app never gets more than a quarter of a second at once.
    await b.goto(`${site.url}/index.html?chance=1&keep`);
    await b.eval(`(() => { const next = requestAnimationFrame; window.requestAnimationFrame = (f) => next((t) => f(t * 15)); })()`);
    await wait(b, "window.game?.stats.frames > 5");
    await b.press("Enter");
    await wait(b, "localStorage['moths.best']");
    const best = Number(await b.eval("localStorage['moths.best']"));
    assert.ok(best > 0);
    await begin(b);
    assert.equal(Number(await b.eval("localStorage['moths.best']")), best);
  },
};

let failed = 0;
for (const name of process.argv.length > 2 ? process.argv.slice(2) : ["chromium", "firefox"]) {
  const b = await open(name, { width: 1280, height: 720 });
  for (const [what, test] of Object.entries(tests)) {
    try {
      await test(b, name);
      assert.deepEqual(b.errors, []);
      console.log(`ok      ${name}: ${what}`);
    } catch (error) {
      failed++;
      console.log(`FAILED  ${name}: ${what}\n${error.stack}`);
    }
  }
  await b.close();
}
process.exit(failed ? 1 : 0);
