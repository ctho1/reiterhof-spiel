// Das Gelände draußen: Hof (eben) und die Weite Wiese im Süden (sanfte Hügel, leer, zum freien Reiten).
// Hier stehen die Höhen (für Bild UND Physik dieselben), die Grenzen, die Wege und die Farbe des Bodens.
import * as THREE from 'three';
import * as T from './textures.js';
import { U as snowU } from './snow.js';

export const AREA = { x0: -34, x1: 88, z0: -20, z1: 26 };
// Weite Wiese: abgerundetes Rechteck (Mitte, halbe Größe, Eckradius)
export const BIG = { cx: 27, cz: 104, hx: 96, hz: 80, r: 46 };
// Tor vom Hof zur Weiten Wiese (Lücke im Südzaun)
export const GATE = { x: 25, z: 26.25, half: 4 };

const ss = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
export function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
export const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1 + 5, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 9) * 0.2;

// Abstand zum Rand der Weiten Wiese (negativ = drinnen)
export function bigDist(x, z) {
  const qx = Math.abs(x - BIG.cx) - BIG.hx + BIG.r, qz = Math.abs(z - BIG.cz) - BIG.hz + BIG.r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - BIG.r;
}
// Abstand nach draußen (0 = auf dem Hof oder der Weiten Wiese)
export function outside(x, z) {
  const farm = Math.hypot(Math.max(AREA.x0 - x, 0, x - AREA.x1), Math.max(AREA.z0 - z, 0, z - AREA.z1));
  return Math.max(0, Math.min(farm, bigDist(x, z)));
}
function heightRaw(x, z) {
  let y = 0;
  const w = ss(z, 30, 66);
  if (w > 0) y += w * (vn(x * 0.019 + 3.3, z * 0.019 + 1.7) * 4.6 + vn(x * 0.047 + 9, z * 0.047) * 1.1);
  const d = outside(x, z) - 1.2;
  if (d > 0) y += ss(d, 0, 30) * (fbm(x * 0.03 + 3, z * 0.03) * 7 - 1.2) + Math.pow(Math.max(0, d - 14) / 100, 1.35) * (3 + 15 * fbm(x * 0.012, z * 0.012 + 7));
  return y;
}

// ---------- Höhenraster (2 m), gleich für Bodennetz, Physik und Gras ----------
const G = { x0: -74, z0: -24, s: 2, nx: 102, nz: 108 };
const H = new Float32Array(G.nx * G.nz);
for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) H[j * G.nx + i] = heightRaw(G.x0 + i * G.s, G.z0 + j * G.s);
export function landY(x, z) {
  const u = (x - G.x0) / G.s, v = (z - G.z0) / G.s;
  if (u < 0 || v < 0 || u >= G.nx - 1 || v >= G.nz - 1) return heightRaw(x, z);
  const i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * G.nx + i;
  const a = H[k], b = H[k + 1], c = H[k + G.nx], d = H[k + G.nx + 1];
  // wie das Dreiecksnetz: Diagonale von (i+1,j) nach (i,j+1)
  return f + g <= 1 ? a + f * (b - a) + g * (c - a) : d + (1 - f) * (c - d) + (1 - g) * (b - d);
}
export function landN(x, z, out = new THREE.Vector3()) {
  const e = 0.7; return out.set(landY(x - e, z) - landY(x + e, z), 2 * e, landY(x, z - e) - landY(x, z + e)).normalize();
}

// ---------- Grenzen ----------
// Hält einen Punkt auf Hof oder Weiter Wiese. Liefert am Wiesenrand die Richtung nach außen, sonst null.
export function limit(pos, r) {
  const m = 0.4 + r, x0 = AREA.x0 + m, x1 = AREA.x1 - m, z0 = AREA.z0 + m, z1 = AREA.z1 + 0.3;
  if (pos.x >= x0 && pos.x <= x1 && pos.z >= z0 && pos.z <= z1) return null;
  const e = 1.6 + r, d = bigDist(pos.x, pos.z) + e;
  if (d <= 0 && pos.z > AREA.z1 - 0.5) return null;
  if (pos.z > AREA.z1) {
    // zurück in die Wiese schieben (entlang der Steigung des Abstands)
    const h = 0.05, nx = (bigDist(pos.x + h, pos.z) - bigDist(pos.x - h, pos.z)) / (2 * h), nz = (bigDist(pos.x, pos.z + h) - bigDist(pos.x, pos.z - h)) / (2 * h), l = Math.hypot(nx, nz) || 1;
    pos.x -= nx / l * d; pos.z -= nz / l * d;
    return { x: nx / l, z: nz / l };
  }
  pos.x = clamp(pos.x, x0, x1); pos.z = Math.max(pos.z, z0);
  return null;
}

// ---------- Wege (Weltkoordinaten, Breite in m) ----------
export const PATHS = [
  { w: 2.1, p: [[-1.4, 13.2], [-1.1, 9.5], [-0.6, 5.5], [-1.4, 1.6], [-1.9, -3], [-1.6, -7.8]] },              // Spielerstart → Reitstall
  { w: 1.6, p: [[-10.5, -7.7], [-6, -7.7], [-1.6, -7.8], [3.2, -8.2], [8, -8.0], [12.5, -7.0], [18.6, -7.9], [20.6, -8.7], [27, -8.75], [33, -8.6], [35.6, -5.6], [38, -2.6]] }, // vor den Ställen entlang bis zum Wiesentor
  { w: 1.6, p: [[3.2, -8.2], [4.4, -11.2], [8.2, -12.9]] },                                                   // Clubhaus
  { w: 1.5, p: [[-1.4, 1.6], [1.6, 1.7], [5.2, 1.9]] },                                                       // Koppelgatter
  { w: 1.6, p: [[-1.4, 1.6], [-5.4, 0.4], [-9.6, 1.6], [-12.6, 3.0], [-14.2, 3.1]] },                          // Reitplatz
  { w: 1.5, p: [[-5.4, 0.4], [-8.8, -2.6], [-13, -3.7], [-20, -3.7]] },                                       // Holzstall
  { w: 1.7, p: [[-1.4, 13.2], [-1.2, 12.0], [6, 12.0], [14, 12.1], [18.2, 10.6], [24, 10.2], [30, 10.4], [34.5, 9.0], [41, 8.7], [48.6, 8.7]] },  // Querweg zum Spielplatz
  { w: 2.0, p: [[17.6, 10.9], [17.8, 15], [19.2, 19.6], [22.8, 22.0], [25, 24.6], [25, 28], [25.6, 33], [28.5, 40]] },          // zum großen Tor
  { w: 1.7, p: [[34.5, 9.0], [34.2, 14], [32.4, 20.6], [28.6, 22.6], [25, 24.6]] },
  { w: 1.7, p: [[37, -2.5], [42, -3.2], [47, -5.5], [52, -6.2], [57, -5.2], [65, -6.6]] },                     // durch die Blumenwiese
  { w: 1.4, p: [[48.6, 8.7], [48.6, 3], [49.5, -1], [52, -6.2]] },
];

// ---------- Bodenkarte: r = Gras erlaubt, g = Weg, b = Grashöhe ----------
const MR = { x0: -36, z0: -22, w: 126, d: 72 };
const MW = 1792, MH = Math.round(MW * MR.d / MR.w);
let maskPx = null, maskTex = null;
function spline(p) { return p.length < 3 ? p.map(([x, z]) => new THREE.Vector2(x, z)) : new THREE.SplineCurve(p.map(([x, z]) => new THREE.Vector2(x, z))).getPoints(p.length * 10); }
function buildMask() {
  const c = document.createElement('canvas'); c.width = MW; c.height = MH;
  const g = c.getContext('2d', { willReadFrequently: true }), k = MW / MR.w;
  g.fillStyle = '#000'; g.fillRect(0, 0, MW, MH); g.lineCap = g.lineJoin = 'round';
  // weicher Rand: viele Striche übereinander, der hellste zuletzt
  const pts = PATHS.map((q) => [q.w, spline(q.p)]);
  for (let s = 0; s < 9; s++) for (const [w, p] of pts) {
    const v = Math.round((s + 1) / 9 * 255);
    g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = (w * (1.5 - s * 0.1)) * k;
    g.beginPath(); p.forEach((q, i) => { const x = (q.x - MR.x0) * k, y = (q.y - MR.z0) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
  }
  const d = g.getImageData(0, 0, MW, MH).data;
  maskPx = new Uint8Array(MW * MH * 4);
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const o = (j * MW + i) * 4, x = MR.x0 + (i + 0.5) / k, z = MR.z0 + (j + 0.5) / k, path = d[o];
    // der Weg hinaus auf die Weite Wiese verliert sich im Gras
    const p = path * (1 - ss(z, 30, 40));
    // Grashöhe: Hofrasen kurz, Blumenwiese halbhoch, Weite Wiese hoch
    const meadow = ss(Math.min(x - 37, 63.4 - x, z + 19, 8 - z), 0, 1.2), big = ss(z, 26.5, 38);
    maskPx[o] = 255 * (1 - ss(p, 70, 150)); maskPx[o + 1] = p; maskPx[o + 2] = 255 * Math.max(0.12, meadow * 0.45, big); maskPx[o + 3] = 255;
  }
  maskTex = new THREE.DataTexture(maskPx, MW, MH, THREE.RGBAFormat); maskTex.minFilter = maskTex.magFilter = THREE.LinearFilter; maskTex.needsUpdate = true;
}
// Wo etwas steht (Dächer-Karte), wächst kein Gras
export function maskFromTop(top) {
  const k = MR.w / MW, e = 0.10;
  for (let j = 0; j < MH; j++) { const z = MR.z0 + (j + 0.5) * k; if (z > 27.6) break; for (let i = 0; i < MW; i++) {
    const o = (j * MW + i) * 4; if (!maskPx[o]) continue; const x = MR.x0 + (i + 0.5) * k;
    if (top.raw(x, z) > 0.004 || top.raw(x + e, z) > 0.004 || top.raw(x - e, z) > 0.004 || top.raw(x, z + e) > 0.004 || top.raw(x, z - e) > 0.004) maskPx[o] = 0;
  } }
  maskTex.needsUpdate = true;
}
// Gras an dieser Stelle? (0..1, für Tiere auf Futtersuche)
export function grassAt(x, z) {
  if (bigDist(x, z) < 0 && z > 40) return 1;
  const i = Math.floor((x - MR.x0) / MR.w * MW), j = Math.floor((z - MR.z0) / MR.d * MH);
  return i < 0 || j < 0 || i >= MW || j >= MH ? 0 : maskPx[(j * MW + i) * 4] / 255;
}

// ---------- gemeinsame Regler und Shader-Bausteine ----------
export const terrU = {
  uMask: { value: null }, uMaskR: { value: new THREE.Vector4(MR.x0, MR.z0, 1 / MR.w, 1 / MR.d) },
  uHgt: { value: null }, uHgtR: { value: new THREE.Vector4(G.x0, G.z0, 1 / (G.nx * G.s), 1 / (G.nz * G.s)) },
  uGT: { value: 0 }, uCloud: { value: 1 }, uPush: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) },
};
export const TERR_GLSL = `
uniform sampler2D uMask, uHgt; uniform vec4 uMaskR, uHgtR; uniform float uGT, uCloud;
float tH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tN(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(tH(i), tH(i+vec2(1,0)), f.x), mix(tH(i+vec2(0,1)), tH(i+vec2(1,1)), f.x), f.y); }
vec3 terrMask(vec2 w){ vec2 t = (w - uMaskR.xy) * uMaskR.zw; return (t.x < 0. || t.y < 0. || t.x > 1. || t.y > 1.) ? vec3(1., 0., w.y > 30. ? 1. : .3) : texture2D(uMask, t).rgb; }
float terrY(vec2 w){ return texture2D(uHgt, (w - uHgtR.xy) * uHgtR.zw + .5 / vec2(${G.nx}., ${G.nz}.)).r; }
// Grasfarbe im Großen (linear): sattes Grün, dunkler Klee, sonnengelbe Kuppen
vec3 grassCol(vec2 w){
  float a = tN(w * .055 + 3.) * .62 + tN(w * .17) * .38, b = tN(w * .021 + 40.), c = tN(w * .42 + 9.);
  vec3 col = mix(vec3(.082, .205, .030), vec3(.200, .330, .050), smoothstep(.22, .78, a));
  col = mix(col, vec3(.320, .345, .085), smoothstep(.55, .92, b) * .55);
  return col * (.86 + .28 * c);
}
// ziehende Wolkenschatten
float cloudSh(vec2 w){ vec2 p = w * .016 + vec2(uGT * .013, uGT * .006); float n = tN(p) * .6 + tN(p * 2.3 + 7.) * .28 + tN(p * 5.1) * .12; return 1. - uCloud * .42 * smoothstep(.50, .68, n); }
`;

function detailTex() {
  // Grasgrund von oben: dichte Halmstruktur in Grau
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = T.rng(99);
  g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const x = r() * S, y = r() * S, l = 9 + r() * 20, a = r() * 6.28, v = 50 + Math.pow(i / 9000, 0.8) * 150 * (0.6 + 0.4 * r()), b = (r() - 0.5) * 10;
    g.strokeStyle = `rgba(${v},${v},${v},0.8)`; g.lineWidth = 1.2 + r() * 2;
    for (const ox of [0, x > S - 32 ? -S : x < 32 ? S : null]) for (const oy of [0, y > S - 32 ? -S : y < 32 ? S : null]) {
      if (ox === null || oy === null) continue;
      g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 - Math.sin(a) * b, y + oy + Math.sin(a) * l * 0.5 + Math.cos(a) * b, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

export function initTerrain() {
  if (maskTex) return;
  buildMask(); terrU.uMask.value = maskTex;
  const half = new Uint16Array(H.length); for (let i = 0; i < H.length; i++) half[i] = THREE.DataUtils.toHalfFloat(H[i]);
  const h = new THREE.DataTexture(half, G.nx, G.nz, THREE.RedFormat, THREE.HalfFloatType); h.minFilter = h.magFilter = THREE.LinearFilter; h.needsUpdate = true; terrU.uHgt.value = h;
}

export function groundMesh() {
  initTerrain();
  // innen genau das Höhenraster, nach außen immer gröber
  const axis = (a, n) => { const v = [], out = []; for (let i = 0; i < n; i++) v.push(a + i * G.s); let s = 2.4, x = 0; while (x < 190) { x += s; s *= 1.14; out.push(x); } return [...out.map((o) => a - o).reverse(), ...v, ...out.map((o) => v[n - 1] + o)]; };
  const X = axis(G.x0, G.nx), Z = axis(G.z0, G.nz), pos = [], idx = [];
  for (const z of Z) for (const x of X) pos.push(x, landY(x, z), z);
  const w = X.length;
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 });
  const u = { uDet: { value: detailTex() }, uDirt: { value: T.photoTex('matpath', [1, 1]) }, uSnowV: snowU.uSnow };
  if (u.uDirt.value) u.uDirt.value.wrapS = u.uDirt.value.wrapT = THREE.RepeatWrapping;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, terrU, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGW; uniform sampler2D uDet; ${u.uDirt.value ? 'uniform sampler2D uDirt;' : ''} float gDet, gPath;\n${TERR_GLSL}`)
      .replace('#include <color_fragment>', `
{ vec2 w = vGW.xz; float dist = length(vViewPosition), fade = smoothstep(18., 70., dist);
  float d1 = texture2D(uDet, w * .43).g, d2 = texture2D(uDet, w.yx * .11 + .3).g, d3 = texture2D(uDet, w * .023).g;
  gDet = d1; float dd = mix(d1, .42, fade * .7);
  vec3 grass = grassCol(w) * (.42 + 1.15 * dd) * (.72 + .62 * d2) * (.8 + .45 * d3);
  // Wege: festgetretene Erde mit unregelmäßigem Rand
  vec3 mk = terrMask(w); float n = tN(w * 2.1) * .5 + tN(w * 6.7) * .3 + d1 * .4;
  gPath = smoothstep(.36, .60, mk.g + (n - .58) * .42);
  vec3 dirt = mix(vec3(.300, .198, .108), vec3(.430, .310, .185), smoothstep(.2, .8, tN(w * .9) * .6 + tN(w * 3.3) * .4));
  ${u.uDirt.value ? 'vec3 ph = texture2D(uDirt, w / 2.6).rgb; dirt *= .62 + .95 * dot(ph, vec3(.33));' : 'dirt *= .8 + .5 * d1;'}
  dirt *= mix(.72, 1.06, smoothstep(.5, 1., mk.g));
  // abgetretene Stellen rund um die Ställe
  float wear = (1. - smoothstep(24., 30., w.y)) * smoothstep(.60, .82, tN(w * .31 + 40.) * .7 + tN(w * 1.3) * .3) * .5;
  vec3 col = mix(mix(grass, dirt, wear), dirt, gPath);
  diffuseColor.rgb = col * cloudSh(w); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ // feines Relief aus der Halmstruktur
  float e = .012; vec2 q = vGW.xz * .43; float k = (1. - smoothstep(8., 26., length(vViewPosition))) * mix(.9, .35, gPath);
  vec2 s = vec2(texture2D(uDet, q + vec2(e, 0.)).g - gDet, texture2D(uDet, q + vec2(0., e)).g - gDet) * k * (1. - uSnowV * .9);
  normal = normalize(normal + (viewMatrix * vec4(-s.x, 0., -s.y, 0.)).xyz); }`);
    sh.fragmentShader = sh.fragmentShader.replace('float gDet, gPath;', 'uniform float uSnowV; float gDet, gPath;');
  };
  m.customProgramCacheKey = () => 'terrain2';
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.userData.noTop = true;
  return mesh;
}
