/* Savage Props: loads the packed props and draws the gallery. Game units: 100 to a tile, z is up; here y is up. */
'use strict';
const DATA = 'data/', TEX = 'tex/';
const $ = s => document.querySelector(s);
const store = { get(k, d) { try { const v = localStorage.getItem('sprops.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('sprops.' + k, JSON.stringify(v)); } catch (e) { } } };

/* ---------- unpacking ---------- */
function bytes(s) { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), n = b.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u; }
function unshuffle(u, o, n, k) { const t = n * k, a = new Int32Array(t); for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { const j = c * n + i, z = u[o + j] | u[o + t + j] << 8; v = (v + ((z >>> 1) ^ -(z & 1))) & 65535; a[i * k + c] = v; } } return a; }
class Pack {
  constructor(j) { this.m = j.m; this.u = bytes(j.d); this.g = []; }
  geo(i) {
    if (this.g[i]) return this.g[i];
    const [n, ni, cm, pl, ps, ul, us, o] = this.m[i], u = this.u, P = unshuffle(u, o[0], n, 3), U = unshuffle(u, o[2], n, 2), I = unshuffle(u, o[4], ni, 1);
    const p = new Float32Array(n * 3), q = new Float32Array(n * 2), N = new Int8Array(n * 4);
    for (let v = 0; v < n; v++) {
      p[v * 3] = P[v * 3] * ps[0] + pl[0]; p[v * 3 + 1] = P[v * 3 + 2] * ps[2] + pl[2]; p[v * 3 + 2] = -(P[v * 3 + 1] * ps[1] + pl[1]);
      q[v * 2] = U[v * 2] * us[0] + ul[0]; q[v * 2 + 1] = U[v * 2 + 1] * us[1] + ul[1];
      const a = o[1]; N[v * 4] = u[a + v] << 24 >> 24; N[v * 4 + 1] = u[a + 2 * n + v] << 24 >> 24; N[v * 4 + 2] = -(u[a + n + v] << 24 >> 24);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(q, 2));
    const c = new Uint8Array(n * 4).fill(255); if (cm) for (let v = 0; v < n; v++) for (let k = 0; k < cm; k++) c[v * 4 + k] = u[o[3] + k * n + v]; g.setAttribute('color', new THREE.BufferAttribute(c, 4, true));
    g.setIndex(new THREE.BufferAttribute(Uint16Array.from(I), 1)); return this.g[i] = g;
  }
}
async function grab(path, onbytes) {
  const r = await fetch(path); if (!r.ok) throw new Error(path + ' ' + r.status);
  if (!onbytes || !r.body) { const t = await r.text(); if (onbytes) onbytes(t.length); return JSON.parse(t); }
  const rd = r.body.getReader(), parts = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onbytes(n); }
  return JSON.parse(await new Blob(parts).text());
}
const picture = async path => { const r = await fetch(path); if (!r.ok) throw new Error(path + ' ' + r.status); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };

/* ---------- shaders: the game lights things in plain (gamma) space, so this does too ---------- */
const VS = `precision highp float; precision highp int;
in vec3 position; in vec3 normal; in vec2 uv; in vec4 color;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uTime; uniform vec4 uPanU, uPanV; uniform vec2 uPanK;
out vec2 vU; out vec3 vN, vW; out vec4 vC;
float pan(vec4 p, float k){ return k > .5 ? p.x * sin(6.28318 * (uTime * p.z + p.y)) : p.z * uTime; }
void main(){
  vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vC = color;
#ifdef LEAF
  float h = max(0., w.y - modelMatrix[3].y); w.xz += vec2(sin(uTime * 1.1 + w.x * .011 + w.y * .017), cos(uTime * .9 + w.z * .013 + w.y * .012)) * min(7., h * .011) * (.6 + .4 * sin(uTime * .37 + w.z * .002));
#endif
  vW = w.xyz; vU = uv;
#ifdef PAN
  vU += vec2(pan(uPanU, uPanK.x), pan(uPanV, uPanK.y));
#endif
  gl_Position = projectionMatrix * viewMatrix * w; }`;
const LIGHT = `uniform vec3 uAmb, uL0, uL1, uD0, uD1, uFog, uEye; uniform vec2 uFogR; uniform vec4 uWet;
float fogAt(vec3 w){ float d = distance(w, uEye), f = clamp((d - uFogR.x) / (uFogR.y - uFogR.x), 0., 1.); return f * f * (3. - 2. * f); }
vec3 wet(vec3 c, vec3 w){ if (uWet.w < .5) return c; float d = distance(w, uEye); return mix(c * vec3(.55, .9, .95), uWet.rgb, 1. - exp(-d * .0017)); }`;
const FS = `precision highp float; precision mediump sampler2D;
in vec2 vU; in vec3 vN, vW; in vec4 vC; out vec4 o; uniform sampler2D uTex; uniform float uCut, uGlow; ${LIGHT}
void main(){
  vec4 t = texture(uTex, vU);
#ifdef LEAF
  if (t.a * vC.a < uCut) discard;
#endif
#ifdef ADD
  float f = 1. - fogAt(vW); o = vec4(max(t.rgb - .05, 0.) * 1.05 * vC.rgb * vC.a * f * uGlow, 1.);
#else
  vec3 c = t.rgb * vC.rgb, n = normalize(vN);
#ifndef UNLIT
#ifdef LEAF
  float a = dot(n, uD0), b = dot(n, uD1); c *= uAmb + uL0 * (.28 + .72 * abs(a)) + uL1 * (.15 + .5 * abs(b));
#else
  if (!gl_FrontFacing) n = -n; c *= uAmb + uL0 * max(0., dot(n, uD0)) + uL1 * max(0., dot(n, uD1));
#endif
#endif
  c = wet(c, vW); o = vec4(mix(c, uFog, fogAt(vW)), 1.);
#endif
}`;
const TVS = `precision highp float; in vec3 position; in vec3 normal; in vec3 color; uniform mat4 viewMatrix, projectionMatrix; out vec3 vW, vN, vC; void main(){ vW = position; vN = normal; vC = color; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
const TFS = `precision highp float; precision highp int; precision mediump sampler2DArray; precision highp usampler2D; in vec3 vW, vN, vC; out vec4 o; uniform sampler2DArray uG; uniform usampler2D uI; uniform vec3 uT0, uT1; ${LIGHT}
float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main(){
  vec2 p = vec2(vW.x, -vW.z) / 100.; vec2 q = p - .5 + (vec2(ns(p * 3.1), ns(p * 3.1 + 37.)) - .5) * .55 + (vec2(ns(p * 11.), ns(p * 11. + 9.)) - .5) * .16;
  vec2 i = floor(q), f = smoothstep(.36, .64, q - i); ivec2 c = ivec2(i), m = ivec2(95); vec2 dx = dFdx(p), dy = dFdy(p); vec2 s = vec2(p.x, -p.y); dx.y = -dx.y; dy.y = -dy.y;
  uint a = texelFetch(uI, clamp(c, ivec2(0), m), 0).r, b = texelFetch(uI, clamp(c + ivec2(1, 0), ivec2(0), m), 0).r, d = texelFetch(uI, clamp(c + ivec2(0, 1), ivec2(0), m), 0).r, e = texelFetch(uI, clamp(c + ivec2(1, 1), ivec2(0), m), 0).r;
  vec3 t; if (a == b && a == d && a == e) t = textureGrad(uG, vec3(s, float(a)), dx, dy).rgb; else t = mix(mix(textureGrad(uG, vec3(s, float(a)), dx, dy).rgb, textureGrad(uG, vec3(s, float(b)), dx, dy).rgb, f.x), mix(textureGrad(uG, vec3(s, float(d)), dx, dy).rgb, textureGrad(uG, vec3(s, float(e)), dx, dy).rgb, f.x), f.y);
  vec3 n = normalize(vN); vec3 k = t * vC * (uT0 * max(0., dot(n, uD0)) + uT1 * max(0., n.y)); k *= .86 + .28 * ns(p * .7); k = wet(k, vW); o = vec4(mix(k, uFog, fogAt(vW)), 1.); }`;
const SFS = `precision highp float; in vec3 vD; out vec4 o; uniform vec3 uTop, uFog, uD0, uSun; uniform vec4 uWet; uniform float uNight, uTime, uCloud;
float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec3 d = normalize(vD); float y = max(0., d.y); vec3 c = mix(uFog, uTop, 1. - pow(1. - min(1., y * 1.15), 2.6));
  vec3 sd = normalize(vec3(-.62, .5, -.6)); float s = max(0., dot(d, sd)); c += uSun * (pow(s, 900.) * 1.6 + pow(s, 24.) * .22 + pow(s, 5.) * .1);
  if (uNight > .01 && d.y > .02) { vec2 g = d.xz / (d.y + .35) * 46.; vec2 i = floor(g); float r = h2(i); vec2 w = fract(g) - .5 - (vec2(h2(i + 7.), h2(i + 13.)) - .5) * .7; c += uNight * step(.9, r) * smoothstep(.11, .0, length(w)) * (.5 + .5 * sin(uTime * (1. + r * 3.) + r * 40.)) * smoothstep(.02, .3, d.y); }
  if (uCloud > .5 && d.y > .03) { vec2 p = d.xz / (d.y + .16) * 1.5 + uTime * .006; float n = ns(p) * .5 + ns(p * 2.1 + 5.) * .28 + ns(p * 4.3 + 9.) * .15 + ns(p * 9.1) * .07; float k = smoothstep(.5, .78, n) * smoothstep(.03, .26, d.y); c = mix(c, mix(uFog * 1.06 + .04, vec3(1.) * (uSun * .5 + .42), .55), k * .62 * (1. - uNight * .75)); }
  if (uWet.w > .5) c = mix(c, uWet.rgb, .92 - .45 * y); o = vec4(c, 1.); }`;

/* ---------- the world ---------- */
class Gallery {
  constructor(canvas) {
    this.R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.R.outputColorSpace = THREE.LinearSRGBColorSpace; this.R.setClearColor(0x0b0c0f); this.R.autoClear = true;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(70, 1, 4, 14000); this.scene.matrixAutoUpdate = false;
    const V = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });
    this.U = { uTime: { value: 0 }, uAmb: V(1, 1, 1), uL0: V(1, 1, 1), uL1: V(0, 0, 0), uD0: V(-.300706, .953717, 0), uD1: V(.7071, 0, .7071), uT0: V(1, 1, 1), uT1: V(1, 1, 1), uFog: V(.8, .85, .95), uFogR: { value: new THREE.Vector2(2600, 9500) }, uEye: V(0, 0, 0), uWet: { value: new THREE.Vector4(.05, .3, .33, 0) }, uTop: V(.3, .5, .8), uSun: V(1, .9, .6), uNight: { value: 0 }, uCloud: { value: 1 }, uGlow: { value: 1 } };
    this.packs = {}; this.wait = {}; this.queue = []; this.sheet = {}; this.mats = []; this.tex = []; this.low = false; this.minute = 740; this.onload = () => { };
  }
  async load(progress) {
    const size = { 'world.json': 155e3, 'base.json': 6.9e6 }, got = {}, tell = (k, n) => { got[k] = n; progress(Math.min(.97, (Object.values(got).reduce((a, b) => a + b, 0)) / 7.9e6)); };
    const [W, B, mini, ground, sheet] = await Promise.all([grab(DATA + 'world.json', n => tell('w', n)), grab(DATA + 'base.json', n => tell('b', n)), picture(TEX + 'mini.webp').then(i => (tell('m', 5e5), i)), picture(TEX + 'ground.webp').then(i => (tell('g', 3e5), i)), 0]);
    this.W = W; this.base = new Pack(B); this.props = W.props; this.slice(mini, 4, 1); this.terrain(ground); this.sky(); this.place(); this.solids(); this.time(this.minute, true); progress(1);
  }
  /* cut a sheet into its own textures, so that each can repeat and have mipmaps */
  slice(img, field, isMini, sheetNo) {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: false }), aniso = Math.min(this.low ? 2 : 8, this.R.capabilities.getMaxAnisotropy());
    this.W.tex.forEach((t, i) => {
      let r; if (isMini) r = t[4]; else { if (t[3][0] !== sheetNo) return; r = t[3].slice(1); }
      const k = !isMini && this.low && Math.max(r[2], r[3]) > 300 && t[0] !== 'nl_gallery_signs' ? .5 : 1, w = Math.max(1, Math.round(r[2] * k)), h = Math.max(1, Math.round(r[3] * k)); let src;
      c.width = w; c.height = h; x.clearRect(0, 0, w, h); x.drawImage(img, r[0], r[1], r[2], r[3], 0, 0, w, h); const d = x.getImageData(0, 0, w, h); if (t[1] & 4) bleed(d);
      const T = new THREE.DataTexture(new Uint8Array(d.data.buffer), w, h, THREE.RGBAFormat); T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.anisotropy = aniso; T.wrapS = T.wrapT = t[1] & 16 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; T.needsUpdate = true;
      const old = this.tex[i]; this.tex[i] = T; T.hi = !isMini; if (this.mats[i]) this.mats[i].uniforms.uTex.value = T; if (old) old.dispose();
    });
  }
  mat(i) {
    if (this.mats[i]) return this.mats[i]; const [n, f, pan] = this.W.tex[i], D = {}; if (f & 1) D.ADD = 1; if (f & 2) D.UNLIT = 1; if (f & 4) D.LEAF = 1; if (pan) D.PAN = 1;
    const u = Object.assign({}, this.U, { uTex: { value: this.tex[i] }, uCut: { value: .42 }, uPanU: { value: new THREE.Vector4() }, uPanV: { value: new THREE.Vector4() }, uPanK: { value: new THREE.Vector2() } });
    if (pan) { u.uPanU.value.set(pan[1], pan[2], pan[3], 0); u.uPanV.value.set(pan[5], pan[6], pan[7], 0); u.uPanK.value.set(+pan[0], +pan[4]); }
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, defines: D, vertexShader: VS, fragmentShader: FS, side: f & 13 ? THREE.DoubleSide : THREE.FrontSide });
    if (f & 1) Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendEquation: THREE.AddEquation });
    return this.mats[i] = m;
  }
  /* the meshes of one prop at one level of detail, or null if its file isn't here yet */
  parts(pi, l) { const p = this.props[pi], k = l === 2 ? this.base : this.packs[p.k + '_' + l]; if (!k) return null; const key = pi + '/' + l; return (this.cache || (this.cache = {}))[key] || (this.cache[key] = p.l[l].map(([g, t, s]) => ({ g: k.geo(g), t, s }))); }
  group(pi, l) { const G = new THREE.Group(); for (const { g, t } of this.parts(pi, l)) { const m = new THREE.Mesh(g, this.mat(t)); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = this.W.tex[t][1] & 1 ? 5 : this.W.tex[t][1] & 4 ? 1 : 0; G.add(m); } G.matrixAutoUpdate = false; return G; }
  want(name, near = 1e9) { if (this.packs[name] || this.wait[name]) return; const q = this.queue.find(q => q.name === name); if (q) q.near = Math.min(q.near, near); else this.queue.push({ name, near }); this.pump(); }
  wantTex(pi, near = 1e9) { for (const [, t] of this.props[pi].l[0]) { const s = this.W.tex[t][3][0]; if (!this.sheet[s]) this.want('#' + s, near - 1); } }
  async pump() {
    if (this.busy >= 2 || !this.queue.length) return; this.busy = (this.busy || 0) + 1; this.queue.sort((a, b) => a.near - b.near); const { name } = this.queue.shift(); this.wait[name] = 1;
    try { if (name[0] === '#') { const s = +name.slice(1), i = await picture(TEX + this.W.sheets[s] + '.webp'); this.slice(i, 3, 0, s); i.close(); this.sheet[s] = 1; } else { this.packs[name] = new Pack(await grab(DATA + name + '.json')); } this.onload(name); } catch (e) { console.warn(e); this.fail = (this.fail || 0) + 1; }
    delete this.wait[name]; if (!this.packs[name] && !(name[0] === '#' && this.sheet[+name.slice(1)]) && this.fail > 6) { } this.busy--; this.pump();
  }
  terrain(img) {
    const W = this.W, n = W.w, H = new Int16Array(bytes(W.hm).buffer), C = bytes(W.cm), L = bytes(W.lay); this.H = new Float32Array(n * n); for (let i = 0; i < n * n; i++) this.H[i] = H[i] / 16;
    const p = new Float32Array(n * n * 3), N = new Float32Array(n * n * 3), c = new Uint8Array(n * n * 3), I = [], h = (i, j) => this.H[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, v = new THREE.Vector3(h(i - 1, j) - h(i + 1, j), 200, -(h(i, j - 1) - h(i, j + 1))).normalize(); p.set([i * 100, h(i, j), -j * 100], k * 3); N.set([v.x, v.y, v.z], k * 3); c.set([C[k * 3], C[k * 3 + 1], C[k * 3 + 2]], k * 3); if (i < n - 1 && j < n - 1) I.push(k, k + 1, k + n + 1, k, k + n + 1, k + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setIndex(I);
    const cv = document.createElement('canvas'), x = cv.getContext('2d'), S = img.height, D = new Uint8Array(S * S * 4 * W.nl); cv.width = cv.height = S; for (let l = 0; l < W.nl; l++) { x.drawImage(img, l * S, 0, S, S, 0, 0, S, S); D.set(x.getImageData(0, 0, S, S).data, l * S * S * 4); }
    const T = new THREE.DataArrayTexture(D, S, S, W.nl); T.format = THREE.RGBAFormat; T.wrapS = T.wrapT = THREE.RepeatWrapping; T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.generateMipmaps = true; T.anisotropy = 4; T.needsUpdate = true;
    const X = new THREE.DataTexture(L, n, n, THREE.RedIntegerFormat, THREE.UnsignedByteType); X.internalFormat = 'R8UI'; X.unpackAlignment = 1; X.needsUpdate = true;
    const m = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: Object.assign({ uG: { value: T }, uI: { value: X } }, this.U), vertexShader: TVS, fragmentShader: TFS })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 2; this.scene.add(m); this.ground = m;
  }
  ht(x, z) { const n = this.W.w, a = Math.max(0, Math.min(n - 1.001, x / 100)), b = Math.max(0, Math.min(n - 1.001, -z / 100)), i = a | 0, j = b | 0, f = a - i, g = b - j, H = this.H, k = j * n + i; return f > g ? H[k] + (H[k + 1] - H[k]) * f + (H[k + n + 1] - H[k + 1]) * g : H[k] + (H[k + n + 1] - H[k + n]) * f + (H[k + n] - H[k]) * g; }
  sky() { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.U, side: THREE.BackSide, depthWrite: false, depthTest: true, vertexShader: 'precision highp float; in vec3 position; uniform mat4 viewMatrix, projectionMatrix; out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', fragmentShader: SFS })); m.frustumCulled = false; m.renderOrder = 3; m.matrixAutoUpdate = false; this.scene.add(m); }
  place() {
    this.objs = this.W.obj.map(([p, x, y, z, yaw, s, a, b]) => { const P = this.props[p], m = new THREE.Matrix4().compose(new THREE.Vector3(x, z, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler((a || 0) * Math.PI / 180, yaw * Math.PI / 180, (b || 0) * Math.PI / 180, 'YXZ')), new THREE.Vector3(s, s, s)), o = { p, P, x, y: z, z: -y, yaw, s, m, inv: m.clone().invert(), r: P.r * s, l: -1, mesh: [] }; const c = new THREE.Vector3((P.b[0] + P.b[3]) / 2, (P.b[2] + P.b[5]) / 2, -(P.b[1] + P.b[4]) / 2).applyMatrix4(m), e = Math.hypot(P.b[3] - P.b[0], P.b[4] - P.b[1], P.b[5] - P.b[2]) / 2 * s; o.c = c; o.e = e; return o; });
    this.first = {}; for (const o of this.objs) if (o.P.c && !(o.p in this.first)) this.first[o.p] = o; for (const o of this.objs) if (o.P.k === 'map') o.pin = 1;
  }
  /* choose how detailed each prop is from how far away it is, and hide what can't be seen */
  cull() {
    const C = this.cam, M = this.pm || (this.pm = new THREE.Matrix4()), F = this.fr || (this.fr = new THREE.Frustum()), S = this.sp || (this.sp = new THREE.Sphere()); M.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); F.setFromProjectionMatrix(M); const k = this.low ? .55 : 1; let tris = 0;
    for (const o of this.objs) {
      const d = Math.max(0, C.position.distanceTo(o.c) - o.e * .6), e = o.e; let l = o.pin ? 0 : d < Math.max(260, e * 1.7) * k ? 0 : d < Math.max(800, e * 5) * k ? 1 : 2; if (this.low && l === 0) l = 1;
      const far = o.pin ? 1e9 : Math.max(2600, e * 26) * (this.low ? .7 : 1); S.center.copy(o.c); S.radius = Math.max(e, o.pin ? 1e6 : e) * 1.15 + 20; const see = d < far && F.intersectsSphere(S);
      if (see && l < 2) { this.want(o.P.k + '_' + l, d + l * 50); this.wantTex(o.p, d); }
      let u = l; while (u < 2 && !this.packs[o.P.k + '_' + u]) u++; if (u !== l && l === 1 && o.mesh[0]) u = 0;
      if (see && !o.mesh[u]) { const g = o.mesh[u] = this.group(o.p, u); g.matrix.copy(o.m); g.matrixWorld.copy(o.m); for (const c of g.children) { c.matrixWorld.copy(o.m); c.matrixWorldAutoUpdate = false; } g.matrixWorldAutoUpdate = false; this.scene.add(g); }
      for (let i = 0; i < 3; i++) if (o.mesh[i]) o.mesh[i].visible = see && i === u; if (see) tris += o.P.t; o.l = see ? u : -1;
    }
  }
  /* ---------- solid parts, from the props' own simple shapes ---------- */
  solids() {
    const T = []; const v = new THREE.Vector3(); for (const o of this.objs) for (const { g, s } of this.parts(o.p, 2)) { if (!s) continue; const P = g.attributes.position.array, I = g.index.array, w = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(o.m); w[i] = v.x; w[i + 1] = v.y; w[i + 2] = v.z; } for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; T.push(w[a], w[a + 1], w[a + 2], w[b], w[b + 1], w[b + 2], w[c], w[c + 1], w[c + 2]); } }
    const t = this.tri = new Float32Array(T), n = t.length / 9, G = this.W.w, cs = this.cs = 100, cnt = new Uint32Array(G * G + 1), cell = (k, f) => { const o = k * 9, x0 = Math.max(0, Math.min(t[o], t[o + 3], t[o + 6]) / cs | 0), x1 = Math.min(G - 1, Math.max(t[o], t[o + 3], t[o + 6]) / cs | 0), z0 = Math.max(0, -Math.max(t[o + 2], t[o + 5], t[o + 8]) / cs | 0), z1 = Math.min(G - 1, -Math.min(t[o + 2], t[o + 5], t[o + 8]) / cs | 0); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) f(j * G + i); };
    for (let k = 0; k < n; k++) cell(k, c => cnt[c + 1]++); for (let i = 0; i < G * G; i++) cnt[i + 1] += cnt[i]; const fill = cnt.slice(), list = new Uint32Array(cnt[G * G]); for (let k = 0; k < n; k++) cell(k, c => { list[fill[c]++] = k; }); this.grid = { cnt, list, G };
  }
  near(x, z, r, f) { const { cnt, list, G } = this.grid, c = this.cs; for (let j = Math.max(0, (-z - r) / c | 0); j <= Math.min(G - 1, (-z + r) / c | 0); j++) for (let i = Math.max(0, (x - r) / c | 0); i <= Math.min(G - 1, (x + r) / c | 0); i++) for (let k = cnt[j * G + i]; k < cnt[j * G + i + 1]; k++) f(list[k] * 9); }
  /* the highest thing to stand on at a point, no higher than top */
  floor(x, z, top) { const t = this.tri; let y = this.ht(x, z); this.near(x, z, 0, o => { const ax = t[o], az = t[o + 2], bx = t[o + 3] - ax, bz = t[o + 5] - az, cx = t[o + 6] - ax, cz = t[o + 8] - az, d = bx * cz - cx * bz; if (Math.abs(d) < 1e-3) return; const px = x - ax, pz = z - az, u = (px * cz - cx * pz) / d, v = (bx * pz - px * bz) / d; if (u < -.001 || v < -.001 || u + v > 1.001) return; const by = t[o + 4] - t[o + 1], cy = t[o + 7] - t[o + 1], h = t[o + 1] + u * by + v * cy; if (h > top || h <= y) return; const ny = Math.abs(d), nx = by * cz - cy * bz, nz = bx * cy - cx * by; if (ny / Math.hypot(nx, ny, nz) < .45) return; y = h; }); return y; }
  /* push a ball out of anything solid, sideways only */
  push(p, y, r) { const t = this.tri; let hit = false; this.near(p.x, p.z, r, o => { const y0 = Math.min(t[o + 1], t[o + 4], t[o + 7]), y1 = Math.max(t[o + 1], t[o + 4], t[o + 7]); if (y0 > y + r || y1 < y - r) return; const q = closest(t, o, p.x, y, p.z), dx = p.x - q[0], dy = y - q[1], dz = p.z - q[2], d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r || d2 < 1e-6) return; const l = Math.hypot(dx, dz); if (l < 1e-3) return; const k = Math.sqrt(Math.max(0, r * r - dy * dy)) - l; if (k > 0) { p.x += dx / l * k; p.z += dz / l * k; hit = true; } }); return hit; }
  /* ---------- light, from the map's own times of day ---------- */
  time(min, snap) { this.goal = min; if (snap) { this.minute = min; this.light(); } }
  light() {
    const T = this.W.tod, m = ((this.minute % 1440) + 1440) % 1440; let i = T.length - 1; while (i > 0 && T[i][0] > m) i--; const A = T[i], B = T[(i + 1) % T.length], a = A[0], b = i === T.length - 1 ? 1440 : B[0], f = (m - a) / (b - a), L = k => A[k].map((v, c) => v + (B[k][c] - v) * f), S = (u, v, k = 1) => this.U[u].value.set(...v.map(x => x * k)), cl = v => v.map(x => Math.min(1, x));
    const day = Math.max(0, Math.min(1, (L(5)[0] - .15) / .9)); this.night = 1 - day; S('uAmb', L(4)); S('uL0', L(5)); S('uL1', L(6), .55); S('uT0', L(7), .8 * (.3 + .7 * day)); S('uT1', L(8), .62 * (.34 + .66 * day)); const fog = cl(L(1)).map((x, c) => x * (.78 + .1 * day) * (1 - this.night * [.3, .35, .45][c]) + this.night * [.012, .02, .03][c]); S('uFog', fog); const sk = L(3); S('uTop', [sk[0] * .25 + .01, sk[1] * .46 + .01, Math.min(1, sk[2] * .74) + .03]); S('uSun', L(5), .5 * day); this.U.uNight.value = Math.max(0, this.night * 1.3 - .3); this.U.uGlow.value = .72 + .4 * this.night; this.R.setClearColor(new THREE.Color(...fog));
  }
  size(w, h, pr) { this.R.setPixelRatio(pr); this.R.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 82 : 68; this.cam.updateProjectionMatrix(); }
  frame(dt) { this.U.uTime.value = (this.U.uTime.value + dt) % 3600; if (Math.abs(this.goal - this.minute) > .5) { let d = ((this.goal - this.minute + 720) % 1440 + 1440) % 1440 - 720; this.minute += d * Math.min(1, dt * 2.2); this.light(); } }
  render() { const C = this.cam; C.updateMatrixWorld(); C.matrixWorldInverse.copy(C.matrixWorld).invert(); this.U.uEye.value.copy(C.position); this.cull(); this.R.render(this.scene, C); }
}
function bleed(d) { /* give see-through pixels a nearby colour so leaf edges don't go dark */ const a = d.data, n = a.length; let r = 0, g = 0, b = 0, c = 0; for (let i = 0; i < n; i += 16) if (a[i + 3] > 128) { r += a[i]; g += a[i + 1]; b += a[i + 2]; c++; } if (!c) return; r /= c; g /= c; b /= c; for (let i = 0; i < n; i += 4) if (a[i + 3] < 12) { a[i] = r; a[i + 1] = g; a[i + 2] = b; } }
const _q = [0, 0, 0];
function closest(t, o, px, py, pz) {
  const ax = t[o], ay = t[o + 1], az = t[o + 2], abx = t[o + 3] - ax, aby = t[o + 4] - ay, abz = t[o + 5] - az, acx = t[o + 6] - ax, acy = t[o + 7] - ay, acz = t[o + 8] - az, apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; const R = (u, v) => { _q[0] = ax + abx * u + acx * v; _q[1] = ay + aby * u + acy * v; _q[2] = az + abz * u + acz * v; return _q; };
  if (d1 <= 0 && d2 <= 0) return R(0, 0); const bx = px - t[o + 3], by = py - t[o + 4], bz = pz - t[o + 5], d3 = abx * bx + aby * by + abz * bz, d4 = acx * bx + acy * by + acz * bz; if (d3 >= 0 && d4 <= d3) return R(1, 0); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return R(d1 / (d1 - d3), 0);
  const cx = px - t[o + 6], cy = py - t[o + 7], cz = pz - t[o + 8], d5 = abx * cx + aby * cy + abz * cz, d6 = acx * cx + acy * cy + acz * cz; if (d6 >= 0 && d5 <= d6) return R(0, 1); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return R(0, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return R(1 - w, w); } const k = 1 / (va + vb + vc); return R(vb * k, vc * k);
}
