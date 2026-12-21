// Echte Haare: Tausende Straehnen als schmale Baender, die ueber Kopf und Schultern fallen.
// Glanz nach Kajiya-Kay (zwei Lichtbaender quer zur Haarrichtung), leichtes Nachschwingen.
import * as THREE from 'three';
import { LOD } from './detail.js';
import { baked } from './bake.js';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Gradient eines Abstandsfeldes
function grad(f, p, e = 0.002) {
  const g = v3(
    f(p.x + e, p.y, p.z) - f(p.x - e, p.y, p.z),
    f(p.x, p.y + e, p.z) - f(p.x, p.y - e, p.z),
    f(p.x, p.y, p.z + e) - f(p.x, p.y, p.z - e),
  );
  return g.lengthSq() > 1e-12 ? g.normalize() : v3(0, 1, 0);
}

/**
 * o: {
 *  center:[x,y,z], radii:[rx,ry,rz]  Schaedel (Ellipsoid) – Wurzeln liegen darauf
 *  isHair(p)        ob ein Schaedelpunkt behaart ist
 *  collide(x,y,z)   Abstand zu Kopf+Koerper (zum Auflegen)
 *  partX            Scheitel (x-Versatz)
 *  cutY(rand)       Hoehe, auf der die Spitzen enden
 *  maxLen           maximale Laenge
 *  guides, children Anzahl Leit- und Nebenstraehnen
 *  width            Bandbreite an der Wurzel
 *  color, tip       Farben, wild (0..1) fuer abstehende Haare, back (Kaemmrichtung nach hinten)
 * }
 */
let hsrc;
// key: Fingerabdruck der Frisur (die Optionen enthalten Funktionen)
export function buildHair(o, key) {
  hsrc ??= [hairNow, growGuide, makeGeometry, grad, rng].join('');
  return key ? baked('haar' + hsrc + key + LOD.hair, () => hairNow(o)) : hairNow(o);
}
function hairNow(o) {
  const R = rng(o.seed ?? 7);
  const C = v3(...o.center);
  const RR = v3(...o.radii);
  const segs = o.segs ?? 18;
  const guides = [];
  let tries = 0;
  while (guides.length < o.guides && tries++ < o.guides * 60) {
    // gleichmaessig auf der Kugel, dann aufs Ellipsoid
    const u = R() * 2 - 1, th = R() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const d = v3(s * Math.cos(th), u, s * Math.sin(th));
    const p = v3(C.x + d.x * RR.x, C.y + d.y * RR.y, C.z + d.z * RR.z);
    if (!o.isHair(p)) continue;
    guides.push(growGuide(o, p, d, R, segs, C));
  }
  // Nebenstraehnen um jede Leitstraehne (Buescheln)
  const strands = [];
  for (const g of guides) {
    const nc = Math.max(2, Math.round((o.children ?? 6) * LOD.hair));
    for (let k = 0; k < nc + 1; k++) {
      const spread = k === 0 ? 0 : (o.clump ?? 0.012) * (0.4 + R());
      const ang = R() * Math.PI * 2;
      const lenK = k === 0 ? 1 : 0.86 + R() * 0.16;
      const wild = R() < (o.wild ?? 0) ? 1 : 0;
      const pts = [];
      for (let i = 0; i < g.pts.length; i++) {
        const t = i / (g.pts.length - 1);
        const base = g.pts[i];
        const fr = g.frames[i];
        // Abstand wird zu den Spitzen groesser (Haare faechern auf), an der Wurzel klein
        const sp = spread * (0.35 + 0.65 * t) * (1 + wild * 2.5 * t);
        const off = fr.b.clone().multiplyScalar(Math.cos(ang) * sp).addScaledVector(fr.n, Math.sin(ang) * sp * 0.9 + sp * 0.3);
        if (wild) off.addScaledVector(fr.n, t * t * (o.wildLift ?? 0.03));
        pts.push(base.clone().add(off));
      }
      if (o.avoid) for (const q of pts) o.avoid(q, 0.004);
      // kuerzen
      const keep = Math.max(3, Math.round(pts.length * lenK));
      strands.push({ pts: pts.slice(0, keep), layer: g.layer, shade: 0.86 + R() * 0.24, tipK: R(), wild, seed: R() });
    }
  }
  return makeGeometry(o, strands, C);
}

function growGuide(o, root, dir, R, segs, C) {
  const pts = [root.clone()];
  // Wachstumsrichtung: vom Scheitel weg, nach hinten, nach unten – tangential
  const side = Math.sign(root.x - (o.partX ?? 0)) || 1;
  const front = Math.max(0, (root.z - C.z) / o.radii[2]);
  const top = Math.max(0, Math.min(1, (root.y - C.y) / o.radii[1] + 0.3));
  const want = v3(side * (o.sideK ?? 0.9) * top, -0.35 - (1 - top) * 0.8, -(o.back ?? 0.45) - front * (o.frontBack ?? 0.6));
  want.x += (R() - 0.5) * 0.4; want.z += (R() - 0.5) * 0.3;
  let d = want.clone().addScaledVector(dir, -want.dot(dir)).normalize();
  const layer = R();
  const lift = (o.lift ?? 0.004) + layer * (o.volume ?? 0.016);
  const cut = o.cutY(R);
  const maxLen = o.maxLen * (0.92 + R() * 0.12);
  const step = maxLen / segs;
  const f = o.collide;
  let p = root.clone().addScaledVector(dir, lift * 0.3);
  let len = 0;
  for (let i = 1; i <= segs; i++) {
    // Schwerkraft nimmt mit der Laenge zu, Haare liegen erst am Kopf an
    const t = i / segs;
    d.y -= (0.12 + 0.55 * t) * (o.gravity ?? 1);
    d.normalize();
    const np = p.clone().addScaledVector(d, step);
    // anlegen / Kollision: Mindestabstand zur Oberflaeche halten
    const want = (o.lift ?? 0.004) + (lift - (o.lift ?? 0.004)) * (0.25 + 0.75 * t) + 0.002 * t;
    if (o.avoid) o.avoid(np, lift);
    for (let it = 0; it < 3; it++) {
      const dd = f(np.x, np.y, np.z);
      if (dd >= want) break;
      np.addScaledVector(grad(f, np), want - dd);
    }
    // Am Kopf "kleben": nahe der Wurzel nicht zu weit wegstehen
    if (t < 0.45) {
      const dd = f(np.x, np.y, np.z);
      if (dd > want * 1.6) np.addScaledVector(grad(f, np), -(dd - want * 1.6) * 0.7);
    }
    d = np.clone().sub(p).normalize();
    p = np;
    pts.push(p.clone());
    len += step;
    if (p.y < cut && i > 3) break;
  }
  // Rahmen (Tangente, Normale = weg vom Kopf, Binormale) je Punkt
  const frames = pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const t = b.clone().sub(a).normalize();
    let n = grad(f, q);
    n.addScaledVector(t, -n.dot(t)).normalize();
    const bn = t.clone().cross(n).normalize();
    return { t, n, b: bn };
  });
  return { pts, frames, layer };
}

function makeGeometry(o, strands, C) {
  const pos = [], nor = [], col = [], tan = [], w = [], seed = [];
  const idx = [];
  const base = new THREE.Color(o.color), tip = new THREE.Color(o.tip ?? o.color), root = new THREE.Color(o.root ?? o.color);
  const tmpC = new THREE.Color();
  const W0 = o.width ?? 0.01;
  for (const s of strands) {
    const n = s.pts.length;
    const first = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const p = s.pts[i];
      const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(n - 1, i + 1)];
      const T = b.clone().sub(a).normalize();
      // Normale: weich vom Schaedelzentrum aus (wirkt wie Haarvolumen)
      const N = p.clone().sub(C);
      N.y *= 0.6;
      N.addScaledVector(T, -N.dot(T)).normalize();
      const B = T.clone().cross(N).normalize();
      const width = W0 * Math.min(1, 0.35 + t * 8) * (1 - 0.75 * Math.pow(t, 1.5)) * (s.wild ? 0.5 : 1);
      for (const sgn of [-1, 1]) {
        const q = p.clone().addScaledVector(B, sgn * width * 0.5);
        pos.push(q.x, q.y, q.z);
        nor.push(N.x, N.y, N.z);
        tan.push(T.x, T.y, T.z);
        w.push(t);
        seed.push(s.seed);
        // Farbe: Wurzel dunkler, Spitzen heller, innere Lagen dunkler (Selbstschatten)
        tmpC.copy(root).lerp(base, Math.min(1, t * 4)).lerp(tip, Math.max(0, t - 0.35) * (0.6 + 0.6 * s.tipK));
        const k = s.shade * (0.62 + 0.38 * Math.min(1, s.layer * 1.4 + t * 0.5));
        col.push(tmpC.r * k, tmpC.g * k, tmpC.b * k);
      }
      if (i < n - 1) {
        const v = first + i * 2;
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aTan', new THREE.Float32BufferAttribute(tan, 3));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius *= 1.2;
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
attribute vec3 aTan; attribute float aW; attribute float aSeed;
uniform vec3 uSway; uniform float uTime;
varying vec3 vHT; varying float vHW; varying float vHS;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float hw = aW * aW;
transformed += uSway * hw;
transformed += vec3(sin(uTime * 1.9 + aSeed * 31.0), 0.0, cos(uTime * 1.4 + aSeed * 17.0)) * 0.0025 * hw;
vHT = normalize((modelViewMatrix * vec4(aTan, 0.0)).xyz);
vHW = aW; vHS = aSeed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vHT; varying float vHW; varying float vHS; uniform float uSpec;`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
float kkSpec(vec3 T, vec3 H, float e) { float th = dot(T, H); return pow(max(0.0, 1.0 - th * th), e * 0.5); }
void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 N = geometryNormal; vec3 L = directLight.direction; vec3 V = geometryViewDir;
  // weiche Durchleuchtung (Haar ist halbtransparent)
  float wrap = saturate((dot(N, L) + 0.45) / 1.45);
  reflectedLight.directDiffuse += directLight.color * wrap * BRDF_Lambert(material.diffuseColor) * 0.8;
  vec3 T = normalize(vHT);
  vec3 H = normalize(L + V);
  float jitter = (vHS - 0.5) * 0.12;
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
  mat.customProgramCacheKey = () => 'hair1';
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
