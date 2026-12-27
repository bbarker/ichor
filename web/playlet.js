// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Runs an app of playlet on a canvas: `start(canvas, "game.wasm")`. The app is in WebAssembly and
// sends lists of things to draw and to play; `engine/draw.blood` says what is in them.

const KEYS = {
  Enter: 40, Escape: 41, Backspace: 42, Tab: 43, Space: 44, Minus: 45, Equal: 46, BracketLeft: 47, BracketRight: 48,
  Backslash: 49, Semicolon: 51, Quote: 52, Backquote: 53, Comma: 54, Period: 55, Slash: 56, CapsLock: 57,
  PrintScreen: 70, ScrollLock: 71, Pause: 72, Insert: 73, Home: 74, PageUp: 75, Delete: 76, End: 77, PageDown: 78,
  ArrowRight: 79, ArrowLeft: 80, ArrowDown: 81, ArrowUp: 82, NumpadDivide: 84, NumpadMultiply: 85, NumpadSubtract: 86,
  NumpadAdd: 87, NumpadEnter: 88, NumpadDecimal: 99, ControlLeft: 224, ShiftLeft: 225, AltLeft: 226, MetaLeft: 227,
  ControlRight: 228, ShiftRight: 229, AltRight: 230, MetaRight: 231,
};
for (let i = 0; i < 26; i++) KEYS["Key" + String.fromCharCode(65 + i)] = 4 + i;
for (let i = 1; i < 10; i++) { KEYS["Digit" + i] = 29 + i; KEYS["Numpad" + i] = 88 + i; }
KEYS.Digit0 = 39; KEYS.Numpad0 = 98;
for (let i = 1; i < 13; i++) KEYS["F" + i] = 57 + i;

/// The code of a key. Some keyboards on a screen only say what they type.
function codeOf(e) {
  if (KEYS[e.code]) return KEYS[e.code];
  if (/^[a-z]$/i.test(e.key)) return KEYS["Key" + e.key.toUpperCase()];
  if (/^\d$/.test(e.key)) return KEYS["Digit" + e.key];
  return e.key === " " ? KEYS.Space : KEYS[e.key] ?? KEYS[e.key + "Left"] ?? 0;
}

const encode = new TextEncoder(), decode = new TextDecoder();

export async function start(canvas, url, { prefix = "playlet.", chance = 0 } = {}) {
  let reason = "";
  canvas.addEventListener("webglcontextcreationerror", (e) => { reason = e.statusMessage; }, { once: true });
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: !!canvas.dataset.keep });
  if (!gl) throw new Error(`this browser has no WebGL 2${reason && ` (${reason})`}`);
  // The graphics can fail and come back at any time, also while the program is still loading.
  let restored = () => {};
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => restored());
  const response = await fetch(url);
  if (!response.ok) throw new Error(`cannot load ${url}`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  const wasm = instance.exports;
  wasm.__wasm_call_ctors?.();

  // Calls the app with bytes for it, and room for what it answers.
  let room = 0, size = 0;
  function space(n) {
    if (n > size) {
      if (room) wasm.blood_free(room, size);
      size = Math.max(n * 2, 1 << 16);
      room = wasm.blood_alloc(size, 16) >>> 0;
    }
    return room;
  }
  const call = (op, data, out) => wasm.playlet(op, handle, space(0), data, space(0), out);
  let handle = 0n;

  // What to tell the app: a list of 32 bit words.
  let words = [], buffer = new DataView(new ArrayBuffer(4));
  const number = (x) => { buffer.setFloat32(0, x); words.push(buffer.getUint32(0)); };
  const text = (s) => {
    const b = encode.encode(s);
    words.push(b.length);
    for (let i = 0; i < b.length; i += 4) words.push((b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0);
  };
  const flush = () => {
    const at = space(words.length * 4), n = words.length * 4;
    new Uint32Array(wasm.memory.buffer, at, words.length).set(words);
    words = [];
    return n;
  };

  // Tests want to know the number that the app makes others from.
  words.push(...(chance ? [0, chance] : crypto.getRandomValues(new Uint32Array(2))));
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key.startsWith(prefix)) { text(key.slice(prefix.length)); text(localStorage.getItem(key)); }
  }
  space(1);
  handle = BigInt.asUintN(64, call(0, flush(), 0));

  // ---- Pictures ---------------------------------------------------------------------------------
  let shaders, textures, quads, bound, target, vertex;
  function setup() {
    shaders = new Map(); textures = new Map(); bound = null; target = null;
    gl.bindVertexArray(gl.createVertexArray());
    quads = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quads);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    vertex = null;
  }
  setup();
  restored = () => { setup(); call(3, 0, 0); };

  function compile(kind, source) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader) + source);
    return shader;
  }
  const HEADER = "#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec4 u[16];\n";
  function makeShader(id, source) {
    vertex ??= compile(gl.VERTEX_SHADER, HEADER + VERTEX);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, HEADER + FRAGMENT + source));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    for (let i = 0; i < 4; i++) gl.uniform1i(gl.getUniformLocation(program, "t" + i), i);
    shaders.set(id, { program, u: gl.getUniformLocation(program, "u") });
    bound = null;
  }

  function show(at) {
    const view = wasm.memory.buffer, head = new Uint32Array(view, at, 5);
    const [nOps, nQuads, nUniforms, nBytes, nSaves] = head;
    let p = at + 20;
    const ops = new Uint32Array(view, p, nOps); p += nOps * 4;
    const quadData = new Float32Array(view, p, nQuads); p += nQuads * 4;
    const uniforms = new Float32Array(view, p, nUniforms); p += nUniforms * 4;
    const bytes = p; p += (nBytes + 3) >> 2 << 2;
    // What is to be saved comes last, but is done first: also without a picture it has to be kept.
    for (let i = 0; i < nSaves; i++) {
      const both = [];
      for (let k = 0; k < 2; k++) {
        const n = new Uint32Array(view, p, 1)[0];
        both.push(decode.decode(new Uint8Array(view, p + 4, n)));
        p += 4 + ((n + 3) >> 2 << 2);
      }
      try { localStorage.setItem(prefix + both[0], both[1]); } catch { /* no room, or not allowed */ }
    }
    if (gl.isContextLost()) return;
    if (nQuads) { gl.bindBuffer(gl.ARRAY_BUFFER, quads); gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STREAM_DRAW); }
    const bits = new Float32Array(1), raw = new Uint32Array(bits.buffer);
    const float = (w) => { raw[0] = w; return bits[0]; };
    for (let i = 0; i < nOps;) {
      switch (ops[i]) {
        case 1: makeShader(ops[i + 1], decode.decode(new Uint8Array(view, bytes + ops[i + 2], ops[i + 3]))); i += 4; break;
        case 2: {
          const old = textures.get(ops[i + 1]);
          if (old) { gl.deleteTexture(old.texture); if (old.frame) gl.deleteFramebuffer(old.frame); }
          const texture = gl.createTexture(), w = ops[i + 2], h = ops[i + 3], red = ops[i + 4] === 1;
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texStorage2D(gl.TEXTURE_2D, 1, red ? gl.R8 : gl.RGBA8, w, h);
          const filter = ops[i + 5] ? gl.LINEAR : gl.NEAREST;
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          textures.set(ops[i + 1], { texture, w, h, red, frame: null });
          i += 6;
          break;
        }
        case 3: {
          const t = textures.get(ops[i + 1]), w = ops[i + 4], h = ops[i + 5];
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, t.texture);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, ops[i + 2], ops[i + 3], w, h, t.red ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE,
            new Uint8Array(view, bytes + ops[i + 6], w * h * (t.red ? 1 : 4)));
          i += 7;
          break;
        }
        case 4: {
          const id = ops[i + 1];
          if (id === 0) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            target = [canvas.width, canvas.height, -1];
          } else {
            const t = textures.get(id);
            if (t.frame) gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
            else {
              t.frame = gl.createFramebuffer();
              gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
              gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.texture, 0);
            }
            target = [t.w, t.h, 1];
          }
          gl.viewport(0, 0, target[0], target[1]);
          if (ops[i + 2]) {
            const c = ops[i + 3];
            gl.clearColor((c >>> 24) / 255, (c >>> 16 & 255) / 255, (c >>> 8 & 255) / 255, (c & 255) / 255);
            gl.clear(gl.COLOR_BUFFER_BIT);
          }
          i += 4;
          break;
        }
        case 5: {
          const s = shaders.get(ops[i + 1]), first = ops[i + 2], count = ops[i + 3];
          if (count) {
            if (bound !== s) { gl.useProgram(s.program); bound = s; }
            const blend = ops[i + 4];
            if (blend) {
              gl.enable(gl.BLEND);
              if (blend === 1) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
              else if (blend === 2) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
              else gl.blendFunc(gl.DST_COLOR, gl.ZERO);
            } else gl.disable(gl.BLEND);
            for (let k = 0; k < 4; k++) {
              const t = textures.get(ops[i + 5 + k]);
              if (t) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t.texture); }
            }
            const at = ops[i + 9];
            uniforms[at] = target[0]; uniforms[at + 1] = target[1]; uniforms[at + 2] = target[2];
            gl.uniform4fv(s.u, uniforms, at, 64);
            for (let k = 0; k < 4; k++) gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 64, first * 64 + k * 16);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
          }
          i += 10;
          break;
        }
        case 6: sound(ops[i + 1], new Int16Array(view.slice(bytes + ops[i + 2], bytes + ops[i + 2] + ops[i + 3] * 2))); i += 4; break;
        case 7: play(ops[i + 1], float(ops[i + 2]), float(ops[i + 3]), float(ops[i + 4])); i += 5; break;
        case 8: hum(ops[i + 1], float(ops[i + 2])); i += 3; break;
        default: throw new Error(`unknown instruction ${ops[i]}`);
      }
    }
  }

  // ---- Sounds -----------------------------------------------------------------------------------
  // Browsers want a click or a key before the first sound.
  let audio = null;
  const samples = new Map(), hums = new Map();
  const wake = () => {
    if (!audio) {
      audio = new AudioContext();
      for (const [id, h] of hums) if (h.volume > 0) hum(id, h.volume);
    }
    if (audio.state === "suspended") audio.resume();
  };
  function sound(id, ints) { samples.set(id, { ints, buffer: null }); }
  function bufferOf(id) {
    const s = samples.get(id);
    if (!s) return null;
    if (!s.buffer) {
      s.buffer = audio.createBuffer(1, s.ints.length, 22050);
      const out = s.buffer.getChannelData(0);
      for (let i = 0; i < out.length; i++) out[i] = s.ints[i] / 32768;
    }
    return s.buffer;
  }
  function play(id, volume, pan, speed) {
    if (!audio || audio.state !== "running" || volume <= 0) return;
    const source = audio.createBufferSource(), gain = audio.createGain(), panner = audio.createStereoPanner();
    source.buffer = bufferOf(id);
    source.playbackRate.value = speed;
    gain.gain.value = volume;
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(gain).connect(panner).connect(audio.destination);
    source.start();
  }
  function hum(id, volume) {
    const h = hums.get(id) ?? { gain: null, volume: 0 };
    h.volume = volume;
    hums.set(id, h);
    if (!audio) return;
    if (!h.gain) {
      const source = audio.createBufferSource();
      h.gain = audio.createGain();
      h.gain.gain.value = 0;
      source.buffer = bufferOf(id);
      source.loop = true;
      source.connect(h.gain).connect(audio.destination);
      source.start();
    }
    h.gain.gain.setTargetAtTime(volume, audio.currentTime, 0.3);
  }

  // ---- Keys and mouse ---------------------------------------------------------------------------
  const mods = (e) => (e.ctrlKey || e.metaKey ? 1 : 0) | (e.shiftKey ? 2 : 0) | (e.altKey ? 4 : 0);
  addEventListener("keydown", (e) => {
    wake();
    if (e.metaKey || (e.ctrlKey && e.key !== "Control" && !e.shiftKey)) return;
    // F1 is for help and F2 for developers, and the others are the browser's.
    if (/^F\d/.test(e.key) && e.key !== "F1" && e.key !== "F2") return;
    const code = codeOf(e);
    if (code && !e.repeat) words.push(1, code);
    words.push(3, mods(e)); text(e.key);
    e.preventDefault();
  });
  addEventListener("keyup", (e) => { const code = codeOf(e); if (code) words.push(2, code); });
  addEventListener("blur", () => words.push(12));
  // Fingers go another way than the mouse, since there can be more than one. The phase is 0 for down,
  // 1 for moved and 2 for up.
  const move = (e, phase = 1) => {
    const box = canvas.getBoundingClientRect();
    if (e.pointerType === "touch") words.push(11, e.pointerId >>> 0, phase); else words.push(4);
    number((e.clientX - box.left) * canvas.width / box.width);
    number((e.clientY - box.top) * canvas.height / box.height);
  };
  canvas.addEventListener("pointermove", (e) => move(e));
  canvas.addEventListener("pointerdown", (e) => {
    wake();
    move(e, 0);
    if (e.pointerType !== "touch") words.push(5, e.button);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* It has left already. */ }
    e.preventDefault();
  });
  for (const kind of ["pointerup", "pointercancel"]) canvas.addEventListener(kind, (e) => { move(e, 2); if (e.pointerType !== "touch") words.push(6, Math.max(0, e.button)); });
  canvas.addEventListener("wheel", (e) => { words.push(7); number(-Math.sign(e.deltaY)); e.preventDefault(); }, { passive: false });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.style.touchAction = "none";
  let pad = [];
  function gamepad() {
    const g = [...(navigator.getGamepads?.() ?? [])].find((g) => g);
    if (!g) return;
    g.buttons.forEach((b, i) => { if (b.pressed !== !!pad[i]) { words.push(b.pressed ? 8 : 9, i); pad[i] = b.pressed; } });
    for (let i = 0; i < 4 && i < g.axes.length; i++) { words.push(10, i); number(Math.abs(g.axes[i]) < 0.15 ? 0 : g.axes[i]); }
  }

  // ---- Frames -----------------------------------------------------------------------------------
  let last = performance.now(), failed = false;
  const stats = { frames: 0, app: 0, draw: 0 };
  function frame(now, dt = (now - last) / 1000) {
    if (failed) return;
    last = now;
    const w = Math.max(1, Math.round(canvas.clientWidth * devicePixelRatio)), h = Math.max(1, Math.round(canvas.clientHeight * devicePixelRatio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gamepad();
    const heard = words;
    words = [];
    number(w); number(h); number(Math.min(Math.max(dt, 0), 0.25));
    words = words.concat(heard);
    try {
      const t = performance.now();
      const n = Number(call(1, flush(), 0));
      const at = space(n);
      call(2, 0, n);
      const t2 = performance.now();
      show(at);
      stats.frames++; stats.app += t2 - t; stats.draw += performance.now() - t2;
    } catch (e) { failed = true; throw e; }
  }
  const loop = (now) => { if (!paused) frame(now); if (!failed) requestAnimationFrame(loop); };
  let paused = false;
  requestAnimationFrame(loop);
  // For tests and for agents: stop the clock, and go on by one frame at a time.
  return { frame: (dt) => frame(performance.now(), dt), pause: (on) => { paused = on; last = performance.now(); }, stats, tell: (...w) => words.push(...w), gl };
}

const VERTEX = `layout(location=0) in vec4 a0;
layout(location=1) in vec4 a1;
layout(location=2) in vec4 a2;
layout(location=3) in vec4 a3;
out vec2 uv;
out vec2 at;
out vec4 color;
flat out vec4 p;
void main() {
    vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
    vec2 d = (c - 0.5) * a0.zw;
    float s = sin(a3.x), k = cos(a3.x);
    vec2 pos = a0.xy + a0.zw * 0.5 + vec2(d.x * k - d.y * s, d.x * s + d.y * k);
    gl_Position = vec4((pos / u[0].xy * 2.0 - 1.0) * vec2(1.0, u[0].z), 0.0, 1.0);
    uv = mix(a1.xy, a1.zw, c);
    at = c;
    color = a2;
    p = a3;
}
`;

const FRAGMENT = `in vec2 uv;
in vec2 at;
in vec4 color;
flat in vec4 p;
uniform sampler2D t0;
uniform sampler2D t1;
uniform sampler2D t2;
uniform sampler2D t3;
out vec4 o;
`;
