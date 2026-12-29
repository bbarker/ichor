// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Tries the web site in real browsers: `tools/build.sh site && node tools/site-test.mjs [chromium|firefox]`.
// Leaves pictures in build/.
import assert from "node:assert/strict";
import { open, serve } from "../web/browser.mjs";

const build = new URL("../build", import.meta.url).pathname;
const site = await serve({ "/": `${build}/site` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/// How bright some places of the program in the page are, right after it has drawn. Nothing if there is no program yet.
const light = (b, ...places) => b.eval(`new Promise((done) => {
  const frame = document.querySelector("iframe"), canvas = frame?.contentDocument?.querySelector("canvas");
  if (!canvas) return done(null);
  frame.contentWindow.requestAnimationFrame(() => {
    const c = new OffscreenCanvas(canvas.width, canvas.height).getContext("2d");
    c.drawImage(canvas, 0, 0);
    done(${JSON.stringify(places)}.map(([x, y]) => c.getImageData(x * canvas.width, y * canvas.height, 1, 1).data.slice(0, 3).reduce((a, v) => a + v) / 765));
  });
})`);
const until = async (b, places, good, what) => {
  let seen;
  for (const end = Date.now() + 20000; Date.now() < end; await sleep(100)) if ((seen = await light(b, ...places)) && good(...seen)) return;
  throw new Error(`waited in vain until ${what}: ${seen}`);
};
const run = async (b, name) => { await b.goto(`${site.url}/`); await b.click(`[data-src="${name}/"] .screen button`); };

const tests = {
  async "nothing on the page leads nowhere"(b) {
    await b.goto(`${site.url}/`);
    const lost = await b.eval(`(async () => {
      const lost = [];
      for (const e of document.querySelectorAll("[href], [src], [data-src]")) {
        const to = e.getAttribute("href") ?? e.getAttribute("src") ?? e.dataset.src;
        if (to.startsWith("#") ? !document.getElementById(to.slice(1)) : !/^https?:/.test(to) && !(await fetch(to)).ok) lost.push(to);
      }
      return lost;
    })()`);
    assert.deepEqual(lost, []);
    assert.ok(!(await b.eval("document.documentElement.outerHTML")).includes("<!--code"));
    assert.equal(await b.eval("document.querySelectorAll('iframe').length"), 0);
  },
  async "Moths starts and stops"(b) {
    await run(b, "moths");
    await until(b, [[0.5, 0.46]], (lantern) => lantern > 0.4, "the lantern shines");
    await b.click("text=Stop");
    assert.equal(await b.eval("document.querySelectorAll('iframe').length"), 0);
  },
  async "the first game gets the keys"(b, name) {
    await run(b, "hello");
    await until(b, [[0.5, 0.5], [0.8, 0.5]], (middle, right) => middle > 0.5 && right < 0.2, "the square is in the middle");
    await b.press("ArrowRight", 1200);
    await until(b, [[0.5, 0.5]], (middle) => middle < 0.2, "the square has gone to the right");
    await b.screenshot(`${build}/site-hello-${name}.png`);
  },
  async "the pieces of the guide are drawn"(b, name) {
    await run(b, "guide");
    // The middle of the lantern, the edge of the rings, and a place with nothing.
    await until(b, [[430 / 702, 160 / 394], [180 / 702, 310 / 394], [20 / 702, 20 / 394]], (lantern, rings, nothing) => lantern > 0.7 && rings > 0.15 && nothing < 0.1, "the pieces are there");
    await b.screenshot(`${build}/site-guide-${name}.png`);
  },
};

let failed = 0;
for (const name of process.argv.length > 2 ? process.argv.slice(2) : ["chromium", "firefox"]) {
  const b = await open(name, { width: 1280, height: 800 });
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
