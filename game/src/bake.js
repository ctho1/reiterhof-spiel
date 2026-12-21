// Vorberechnete Figuren: Das Modellieren der Tiere und Kinder (sdf.js) dauert beim Start mehrere Sekunden.
// Darum liegen die fertigen Netze in assets/figuren-voll.bin und assets/figuren-mobil.bin (iPhone).
// Jedes Netz hat einen Schlüssel aus seiner Bauanleitung UND dem Quelltext des Modellierers: Ändert sich etwas,
// passt der Schlüssel nicht mehr und das Netz wird wie früher live berechnet (nur langsamer, nie falsch).
// Neu erzeugen: app/backen.sh (macht app/bauen.sh von selbst, wenn sich Figuren geändert haben).
import * as THREE from 'three';
import { LOD } from './detail.js';

const params = new URLSearchParams(location.search);
export const bake = { rec: params.has('backen'), hit: 0, miss: 0, missed: [], ms: 0 };
const FILE = LOD.mobile ? 'figuren-mobil.bin' : 'figuren-voll.bin';
let store = null, blob = null, depth = 0;
const out = new Map();

// cyrb53: kurzer, schneller Text-Hash
export function hash(str) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
// Zahlen gerundet, denn Safari und Chrome rechnen in der letzten Stelle verschieden
export const desc = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));

const url = new URL('../assets/' + FILE, import.meta.url);
const pending = bake.rec || params.has('live') ? null : fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
export async function loadBake() {
  blob = pending && await pending;
  if (!blob) return;
  try {
    const n = new Uint32Array(blob, 0, 1)[0];
    store = new Map(JSON.parse(new TextDecoder().decode(new Uint8Array(blob, 4, n))));
  } catch (e) { store = null; }
}
// alles gebaut: Speicher wieder freigeben
export function closeBake() { store = null; blob = null; }

const SMALL = { color: 1, aPat: 1, aOcc: 1, skinWeight: 1 };
function read(e, base) {
  const g = new THREE.BufferGeometry();
  if (base) { for (const k in base.attributes) g.setAttribute(k, base.attributes[k]); g.setIndex(base.index); g.boundingBox = base.boundingBox; g.boundingSphere = base.boundingSphere; }
  for (const a of e.a) {
    const n = a.n * a.s;
    if (a.k === 'index') { g.setIndex(new THREE.BufferAttribute(a.t === 4 ? new Uint32Array(blob, a.o, n) : new Uint16Array(blob, a.o, n), 1)); continue; }
    if (a.k === 'skinIndex') { g.setAttribute(a.k, new THREE.BufferAttribute(new Uint16Array(new Uint8Array(blob, a.o, n)), 4)); continue; }
    const f = new Float32Array(n);
    if (a.t === 1) {
      const q = new Uint8Array(blob, a.o, n), m = a.m[1] / 65025;
      if (a.k === 'skinWeight') for (let i = 0; i < n; i += 4) { const s = 1 / (q[i] + q[i + 1] + q[i + 2] + q[i + 3] || 1); f[i] = q[i] * s; f[i + 1] = q[i + 1] * s; f[i + 2] = q[i + 2] * s; f[i + 3] = q[i + 3] * s; }
      else for (let i = 0; i < n; i++) f[i] = q[i] * q[i] * m;
    } else {
      const q = new Uint16Array(blob, a.o, n), lo = a.m[0], m = (a.m[1] - lo) / 65535;
      for (let i = 0; i < n; i++) f[i] = q[i] * m + lo;
    }
    g.setAttribute(a.k, new THREE.BufferAttribute(f, a.s));
  }
  if (e.b) { g.boundingBox = new THREE.Box3(new THREE.Vector3(...e.b[0]), new THREE.Vector3(...e.b[1])); }
  if (e.c) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...e.c[0]), e.c[1]);
  if (e.u !== undefined) g.userData.colorSoft = e.u;
  return g;
}
// key: Text; make: berechnet das Netz; base: nur Farben sind neu, der Rest gehört zu base
export function baked(key, make, base) {
  if (depth) return make();
  const h = hash(key), e = store?.get(h);
  if (e) { const t = performance.now(), g = read(e, base); bake.hit++; bake.ms += performance.now() - t; return g; }
  depth++;
  let g;
  try { g = make(); } finally { depth--; }
  bake.miss++; if (bake.missed.length < 20) bake.missed.push(key.slice(0, 24));
  if (bake.rec) out.set(h, { g, only: base ? ['color', 'aPat'] : null });
  return g;
}

// Aufnahme als base64-Text (für app/backen.sh)
export function exportBake() {
  const head = [], parts = []; let off = 0;
  const put = (arr) => { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), o = off; parts.push([o, u]); off += (u.length + 3) & ~3; return o; };
  for (const [h, { g, only }] of out) {
    const e = { a: [] };
    for (const k of only ?? Object.keys(g.attributes)) {
      const at = g.attributes[k], src = at.array, n = src.length, rec = { k, s: at.itemSize, n: at.count };
      if (k === 'skinIndex') { rec.t = 1; rec.o = put(Uint8Array.from(src)); }
      else {
        let lo = 1e9, hi = -1e9;
        for (let i = 0; i < n; i++) { if (src[i] < lo) lo = src[i]; if (src[i] > hi) hi = src[i]; }
        // kleine Werte 0..1 (Farben, Masken) mit Wurzel-Kennlinie in 8 Bit, alles andere in 16 Bit
        if (SMALL[k] && lo >= 0) { rec.t = 1; rec.m = [0, hi]; rec.o = put(k === 'skinWeight' ? Uint8Array.from(src, (v) => Math.round(v * 255)) : Uint8Array.from(src, (v) => (hi > 0 ? Math.round(Math.sqrt(v / hi) * 255) : 0))); }
        else { rec.t = 2; rec.m = [lo, hi]; const m = hi > lo ? 65535 / (hi - lo) : 0; rec.o = put(Uint16Array.from(src, (v) => Math.round((v - lo) * m))); }
      }
      e.a.push(rec);
    }
    if (!only) {
      const ix = g.index.array; e.a.push({ k: 'index', s: 1, n: ix.length, t: ix.BYTES_PER_ELEMENT, o: put(ix) });
      if (g.boundingBox) e.b = [g.boundingBox.min.toArray(), g.boundingBox.max.toArray()];
      if (g.boundingSphere) e.c = [g.boundingSphere.center.toArray(), g.boundingSphere.radius];
    }
    if (g.userData.colorSoft !== undefined) e.u = g.userData.colorSoft;
    head.push([h, e]);
  }
  // Kopf hat feste Länge: Versätze auf den Dateianfang umrechnen, bis sie sich nicht mehr ändern
  let base = 0, js;
  const enc = new TextEncoder();
  for (let i = 0; i < 4; i++) { js = enc.encode(JSON.stringify(head, (k, v) => v).replace(/"o":(\d+)/g, (_, o) => '"o":' + (+o + base))); base = (4 + js.length + 3) & ~3; }
  const all = new Uint8Array(base + off);
  new Uint32Array(all.buffer, 0, 1)[0] = js.length; all.set(js, 4);
  for (const [o, u] of parts) all.set(u, base + o);
  let s = ''; const C = 0x6000;
  for (let i = 0; i < all.length; i += C) s += btoa(String.fromCharCode.apply(null, all.subarray(i, i + C)));
  return s;
}
