// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Builds the web site into build/site/, with its programs. `tools/build.sh site` calls this, after it
// has built Moths. In `site/index.html`, `<!--code:FILE-->` becomes the text of a file, and
// `<!--code:FILE#NAME-->` what stands in it between `// [NAME]` and `// [/NAME]`.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

process.chdir(new URL("..", import.meta.url).pathname);
const out = "build/site";
fs.rmSync(out, { recursive: true, force: true });

const KEYWORDS = new Set("as borrow break catch const continue else enum fail fails false fn for from if impl in is let loop match move mut namespace needs priv provide pub return self struct test trait true try type while".split(" "));
const TOKEN = /(\/\/.*)|("(?:\\[^]|[^"\\])*"|'(?:\\.|[^'\\])')|(@\w+)|(\b\d[\w.]*\b)|([A-Za-z_]\w*)|([^])/g;
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function highlight(code) {
  let html = "";
  for (const [all, comment, string, mark, number, word] of code.matchAll(TOKEN)) {
    const kind = comment ? "comment" : string ? "string" : mark ? "keyword" : number ? "number"
      : word ? (KEYWORDS.has(word) ? "keyword" : /^[A-Z]/.test(word) ? "type" : "") : "";
    html += kind ? `<span class="${kind}">${escape(all)}</span>` : escape(all);
  }
  return html;
}

function code(what) {
  if (what.startsWith("text:")) return highlight(what.slice(5));
  const [file, name] = what.split("#");
  let text = fs.readFileSync(`site/${file}`, "utf8");
  if (name) {
    const [from, to] = [`// [${name}]\n`, `// [/${name}]\n`].map((mark) => text.indexOf(mark));
    if (from < 0 || to < from) throw new Error(`${file} has no part called ${name}`);
    text = text.slice(text.indexOf("\n", from) + 1, to);
  }
  // Readers don't need the notice of the licence in each piece.
  text = text.replace(/^\/\/ This Source Code Form[^]*?MPL\/2\.0\/\.\n/, "").trimEnd();
  return file.endsWith(".blood") ? highlight(text) : escape(text);
}

fs.mkdirSync(`${out}/fonts`, { recursive: true });
fs.writeFileSync(`${out}/index.html`, fs.readFileSync("site/index.html", "utf8").replace(/<!--code:([^]*?)-->/g, (_, what) => code(what)));
for (const file of ["style.css", "icon.svg", ...fs.readdirSync("site/fonts").map((f) => `fonts/${f}`)]) fs.copyFileSync(`site/${file}`, `${out}/${file}`);
fs.copyFileSync("images/moths.png", `${out}/moths.png`);
fs.chmodSync(`${out}/moths.png`, 0o644);
fs.writeFileSync(`${out}/licences.txt`, ["THIRD-PARTY.md", "LICENSE", "site/fonts/OpenMono-OFL.txt"].map((f) => fs.readFileSync(f, "utf8")).join("\n\n"));

fs.cpSync("build/web", `${out}/moths`, { recursive: true });
for (const name of ["hello", "guide"]) {
  const to = `${out}/${name}`;
  fs.mkdirSync(to);
  execFileSync("blood", ["build", name, "--emit", "cdylib", "--target", "wasm32-unknown-unknown", "--opt", "3", "-o", `${to}/${name}.wasm`], { stdio: "inherit" });
  execFileSync(process.env.WASM_OPT ?? "wasm-opt", ["--all-features", "-O4", `${to}/${name}.wasm`, "-o", `${to}/${name}.wasm`], { stdio: "inherit" });
  fs.copyFileSync(`site/${name}/index.html`, `${to}/index.html`);
  fs.copyFileSync("web/playlet.js", `${to}/playlet.js`);
}
