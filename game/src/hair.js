// Haare der Mädchen: frisierte Strähnen. Jede Strähne ist ein leicht gewölbtes Band, das vom Scheitel über den
// Kopf läuft und dann frei fällt (offen) oder am Haargummi zusammenkommt und als Zopf schwingt.
// Glanz nach Kajiya-Kay (zwei Lichtbänder quer zur Haarrichtung), feine Haare im Shader, leichtes Nachschwingen.
import * as THREE from 'three';
import { LOD } from './detail.js';
import { baked } from './bake.js';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const mixN = (a, b, t) => a + (b - a) * t;
const rad = Math.PI / 180;
// Richtung auf dem Kopf: az = Winkel von vorne zur Seite, el = Höhe (Grad)
const dirOf = (side, az, el) => v3(side * Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), Math.cos(az * rad) * Math.cos(el * rad));
function slerp(a, b, t) {
  const w = Math.acos(Math.max(-1, Math.min(1, a.dot(b)))), s = Math.sin(w);
  return s < 1e-4 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - t) * w) / s).addScaledVector(b, Math.sin(t * w) / s);
}

let hsrc;
/** o: { C: Schädelmitte, u: Kopfhöhe, head, body: Abstandsfelder, style(kit) -> Strähnen, color, tip, root }  key: Fingerabdruck der Frisur */
export function buildHair(o, key) {
  hsrc ??= [hairNow, lockGeometry, slerp, dirOf, rng].join('');
  return baked('haar3' + hsrc + key + LOD.hair, () => hairNow(o));
}
function hairNow(o) {
  const R = rng(o.seed ?? 7), C = v3(...o.C), u = o.u, locks = [];
  // Abstand Schädelmitte -> Kopfhaut in Richtung d
  const skull = (d) => {
    let lo = 0.15 * u, hi = 0.85 * u;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (o.skull(C.x + d.x * m, C.y + d.y * m, C.z + d.z * m) < 0) lo = m; else hi = m; }
    return lo;
  };
  const push = (p, gap, f) => { // aus Kopf oder Körper herausschieben
    for (let k = 0; k < 4; k++) {
      const d = f(p.x, p.y, p.z); if (d >= gap) return;
      const e = 0.003, g = v3(f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z), f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z), f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e));
      if (g.lengthSq() < 1e-12) return;
      p.addScaledVector(g.normalize(), gap - d);
    }
  };
  const kit = { R, C, u, v3, dirOf, slerp, push, body: o.body, headF: o.skull, dens: LOD.hair,
    // Weg über den Kopf von Richtung a nach b; lift: Abstand zur Kopfhaut (Funktion von t)
    over(a, b, n, lift) { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, d = slerp(a, b, t).normalize(); pts.push(C.clone().addScaledVector(d, skull(d) + lift(t))); } return pts; },
    // Strähne: Stützpunkte glätten und gleichmäßig abtasten
    lock(pts, w, q = {}) {
      const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), n = Math.max(6, Math.round((q.segs ?? 18) * (LOD.mobile ? 0.65 : 1)));
      locks.push({ pts: c.getSpacedPoints(n), w, free: q.free ?? 0, shade: q.shade ?? 0.88 + R() * 0.24, seed: R(), arch: q.arch ?? 0.3, tipK: R(), root: q.root ?? 0.7, fine: q.fine ?? false, axis: q.axis });
    } };
  o.style(kit);
  return lockGeometry(o, locks, C);
}

function lockGeometry(o, locks, C) {
  const pos = [], nor = [], col = [], tan = [], w = [], seed = [], across = [], idx = [];
  const base = new THREE.Color(o.color), tip = new THREE.Color(o.tip), root = new THREE.Color(o.root), c = new THREE.Color();
  for (const s of locks) {
    const n = s.pts.length, first = pos.length / 3, X = s.fine ? [-1, 1] : LOD.mobile ? [-1, 0, 1] : [-1, -0.36, 0.36, 1], K = X.length;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), p = s.pts[i], T = s.pts[Math.min(n - 1, i + 1)].clone().sub(s.pts[Math.max(0, i - 1)]).normalize();
      // Normale: vom Kopf bzw. von der Zopfmitte weg
      const ax = s.axis ? s.axis(t) : p.y < C.y ? new THREE.Vector3(C.x, p.y + (C.y - p.y) * 0.1, C.z) : C;
      const N = p.clone().sub(ax); N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-10) N.set(0, 0, 1); N.normalize();
      const B = T.clone().cross(N).normalize();
      const wd = s.w * (s.root + (1 - s.root) * Math.min(1, t * 4)) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.75) + s.w * 0.03;
      const fw = Math.max(0, (t - s.free) / Math.max(1e-3, 1 - s.free));
      c.copy(root).lerp(base, Math.min(1, 0.25 + t * 3)).lerp(tip, Math.min(1, Math.max(0, t - 0.3) * (0.7 + 0.7 * s.tipK)));
      for (const v of X) {
        const q = p.clone().addScaledVector(B, v * wd * 0.5).addScaledVector(N, (1 - v * v) * wd * s.arch), M = N.clone().addScaledVector(B, v * 0.75).normalize();
        pos.push(q.x, q.y, q.z); nor.push(M.x, M.y, M.z); tan.push(T.x, T.y, T.z); w.push(s.free >= 1 ? 0 : fw); seed.push(s.seed); across.push(v * wd * 300);
        const k = s.shade * (1 - 0.16 * v * v); col.push(c.r * k, c.g * k, c.b * k);
      }
      if (i < n - 1) for (let j = 0; j < K - 1; j++) { const a = first + i * K + j; idx.push(a, a + 1, a + K, a + 1, a + K + 1, a + K); }
    }
  }
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('color', F(col, 3)); g.setAttribute('aTan', F(tan, 3));
  g.setAttribute('aW', F(w, 1)); g.setAttribute('aSeed', F(seed, 1)); g.setAttribute('aV', F(across, 1));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.boundingSphere.radius *= 1.2;
  return g;
}

export function makeHairMaterial(o = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.6, metalness: 0, side: THREE.DoubleSide,
    sheen: 0.0, sheenRoughness: 0.5, sheenColor: new THREE.Color(o.sheen ?? 0xfff0dd),
  });
  const uniforms = {
    uSway: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    uSpec: { value: o.spec ?? 0.5 },
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aTan; attribute float aW; attribute float aSeed; attribute float aV;
uniform vec3 uSway; uniform float uTime;
varying vec3 vHT; varying float vHW; varying float vHS; varying float vHV;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float hw = aW * aW;
transformed += uSway * hw;
transformed += vec3(sin(uTime * 1.9 + aSeed * 31.0), 0.0, cos(uTime * 1.4 + aSeed * 17.0)) * 0.0025 * hw;
vHT = normalize((modelViewMatrix * vec4(aTan, 0.0)).xyz);
vHW = aW; vHS = aSeed; vHV = aV;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vHT; varying float vHW; varying float vHS; varying float vHV; uniform float uSpec;
float hh(float p){ return fract(sin(p * 91.345 + vHS * 47.0) * 43758.5453); }
float hn(float p){ float i = floor(p), f = fract(p); return mix(hh(i), hh(i + 1.0), f*f*(3.0-2.0*f)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ // einzelne Haare innerhalb der Strähne
  float ff = 1.0 - smoothstep(0.35, 1.1, fwidth(vHV) * 1.6);
  diffuseColor.rgb *= 1.0 + ((hn(vHV * 1.6) - 0.5) * 0.42 + (hn(vHV * 0.5 + 9.0) - 0.5) * 0.3) * ff;
}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
float kkSpec(vec3 T, vec3 H, float e) { float th = dot(T, H); return pow(max(0.0, 1.0 - th * th), e * 0.5); }
void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 N = geometryNormal; vec3 L = directLight.direction; vec3 V = geometryViewDir;
  // weiche Durchleuchtung (Haar ist halbtransparent)
  float wrap = saturate((dot(N, L) + 0.45) / 1.45);
  reflectedLight.directDiffuse += directLight.color * wrap * BRDF_Lambert(material.diffuseColor) * 0.8;
  vec3 T = normalize(vHT);
  vec3 H = normalize(L + V);
  float jitter = (vHS - 0.5) * 0.12 + (hn(vHV * 1.6) - 0.5) * 0.16;
  vec3 T1 = normalize(T + N * (0.10 + jitter));
  vec3 T2 = normalize(T - N * (0.14 - jitter));
  float sp = kkSpec(T1, H, 260.0) * 0.55 + 0.0;
  vec3 sec = material.diffuseColor * 1.6 * kkSpec(T2, H, 60.0);
  float vis = smoothstep(-0.15, 0.35, dot(N, L));
  reflectedLight.directSpecular += directLight.color * (vec3(sp) + sec * 0.35) * vis * uSpec;
  // Gegenlicht-Saum
  float back = pow(saturate(dot(-V, L)), 6.0) * 0.4;
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * back;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair`);
  };
  mat.customProgramCacheKey = () => 'hair3';
  return mat;
}

// Federmodell fuer das Nachschwingen: Kopfbewegung -> Versatz der Spitzen (im Kopf-Raum)
export class HairSway {
  constructor(bone, uniforms, k = 1) {
    this.bone = bone; this.u = uniforms; this.k = k;
    this.prev = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.off = new THREE.Vector3(); this.ov = new THREE.Vector3();
    this.init = false;
    this.q = new THREE.Quaternion();
    this.tmp = new THREE.Vector3();
  }
  update(dt, t) {
    if (dt <= 0) return;
    const p = this.tmp.setFromMatrixPosition(this.bone.matrixWorld);
    if (!this.init) { this.prev.copy(p); this.init = true; }
    const v = p.clone().sub(this.prev).divideScalar(dt);
    const acc = v.clone().sub(this.vel).divideScalar(dt);
    this.vel.copy(v); this.prev.copy(p);
    // Traegheit: Spitzen bleiben zurueck -> in Kopfkoordinaten umrechnen
    this.bone.getWorldQuaternion(this.q).invert();
    const target = acc.multiplyScalar(-0.0025 * this.k).applyQuaternion(this.q);
    target.y = Math.min(target.y, 0.01);
    target.clampLength(0, 0.06);
    // gedaempfte Feder
    const kS = 90, kD = 11;
    this.ov.addScaledVector(target.sub(this.off), kS * dt).multiplyScalar(Math.exp(-kD * dt));
    this.off.addScaledVector(this.ov, dt);
    this.off.clampLength(0, 0.06);
    this.u.uSway.value.copy(this.off);
    this.u.uTime.value = t;
  }
}
