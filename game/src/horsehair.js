// Mähne, Stirnschopf und Schweif aus vielen einzelnen Strähnen (schmale Bänder), die über den Hals fallen
// und vom Skelett des Pferdes mitbewegt werden. Wind und Tempo lassen sie nachschwingen.
import * as THREE from 'three';
import { shadeVertices, SRC } from './sdf.js';
import { LOD } from './detail.js';
import { baked } from './bake.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function grad(S, p, e = 0.004) {
  const g = V(S.dist(p.x + e, p.y, p.z) - S.dist(p.x - e, p.y, p.z), S.dist(p.x, p.y + e, p.z) - S.dist(p.x, p.y - e, p.z), S.dist(p.x, p.y, p.z + e) - S.dist(p.x, p.y, p.z - e));
  return g.lengthSq() > 1e-12 ? g.normalize() : V(0, 1, 0);
}

// eine Strähne wachsen lassen: Startrichtung, Schwerkraft, Abstand zur Haut
function grow(S, root, dir, len, segs, lift, grav, collide = true) {
  const pts = [root.clone()], step = len / segs, d = dir.clone().normalize();
  let p = root.clone();
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    d.y -= grav * (0.25 + t); d.normalize();
    p = p.clone().addScaledVector(d, step);
    if (collide) for (let k = 0; k < 2; k++) {
      const want = lift * (0.4 + 0.6 * t), dd = S.dist(p.x, p.y, p.z);
      if (dd < want) p.addScaledVector(grad(S, p), want - dd);
    }
    d.copy(p).sub(pts[pts.length - 1]).normalize();
    pts.push(p);
  }
  return pts;
}

// o: maneFluff, tailL …; liefert { geo, lo } mit Attributen für Skinning, Farbe über aSeed/aW im Material
let hsrc;
export function buildHorseHair(def, o, lo = false) {
  hsrc ??= [hairNow, grow, grad, rng].join('') + SRC();
  return baked('maehne' + hsrc + def.shape.h + JSON.stringify(o) + lo + LOD.hair, () => hairNow(def, o, lo));
}
function hairNow(def, o, lo) {
  const S = def.shape.subset((p) => !p.tag), M = def.meta, r = rng(lo ? 77 : 41);
  const fl = o.maneFluff ?? 1, foal = fl < 0.8, thick = fl > 1.2;
  const q = (lo ? 0.32 : 1) * LOD.hair;
  const strands = [];
  const segs = lo ? 4 : 8;
  const W = (lo ? 1.9 : 1) / Math.sqrt(LOD.hair);
  // ---- Mähne ----
  const nMane = Math.round((foal ? 420 : thick ? 1300 : 1150) * q);
  const mLen = (foal ? 0.075 : thick ? 0.34 : 0.32) * (foal ? 1 : 0.35 + 0.65 * M.kn);
  for (let i = 0; i < nMane; i++) {
    const t = 0.03 + 0.95 * ((i + r()) / nMane);
    const c = M.crest(t);
    const side = foal ? (r() < 0.5 ? 1 : -1) : r() < (thick ? 0.66 : 0.9) ? 1 : -1;  // Mähne fällt nach rechts
    const root = V(c[0] + (r() - 0.5) * 0.030 * M.kh + side * 0.004, c[1] - 0.006, c[2] + (r() - 0.5) * 0.012);
    const clump = Math.sin(t * 46 + side) * 0.5 + 0.5;
    const len = mLen * (0.72 + 0.4 * r() + 0.22 * clump) * (0.72 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.05)));
    const dir = foal ? V(side * (0.1 + r() * 0.25), 1, -0.25 + r() * 0.2) : V(side * (0.8 + r() * 0.5), 0.42 - r() * 0.35, -0.10 + (r() - 0.5) * 0.30 - 0.18 * clump);
    strands.push({ pts: grow(S, root, dir, len, segs, 0.005 + Math.pow(r(), 1.5) * 0.022 * fl, foal ? 0.05 : 0.95), w: 0.0145 * W * (0.7 + 0.6 * r()), root, seed: r(), k: 0, t });
  }
  // kurzes, dichtes Deckhaar auf dem Mähnenkamm (beide Seiten): schließt Lücken, auch von links gesehen
  if (!foal) for (let i = 0, n = Math.round(620 * q); i < n; i++) {
    const t = 0.03 + 0.95 * ((i + r()) / n), c = M.crest(t), side = i % 3 ? -1 : 1;
    const root = V(c[0] + side * 0.004 + (r() - 0.5) * 0.02 * M.kh, c[1] - 0.004, c[2] + (r() - 0.5) * 0.012);
    strands.push({ pts: grow(S, root, V(side * (0.8 + r() * 0.4), 0.35 - r() * 0.3, -0.25 + (r() - 0.5) * 0.3), mLen * (0.34 + 0.3 * r()), segs, 0.004 + r() * 0.010, 0.95), w: 0.0165 * W * (0.7 + 0.6 * r()), root, seed: r(), k: 0, t });
  }
  // ---- Stirnschopf ----
  const nF = Math.round((foal ? 60 : 190) * q);
  for (let i = 0; i < nF; i++) {
    const x = (r() - 0.5) * 0.045, c = M.brow(0.02 + r() * 0.05, 0.062, x);
    const root = V(...c);
    const len = (foal ? 0.07 : thick ? 0.21 : 0.17) * M.kh * (0.7 + 0.5 * r());
    strands.push({ pts: grow(S, root, V(x * 9 + (r() - 0.5) * 0.5, 0.35, 1), len, segs, 0.004 + r() * 0.012, 0.55), w: 0.010 * W * (0.7 + 0.6 * r()), root, seed: r(), k: 0, t: 0 });
  }
  // ---- Schweif ----
  const nT = Math.round((foal ? 260 : thick ? 620 : 560) * q), tl = o.tailL ?? 1;
  const tb = V(...M.tb), tEnd = Math.max(0.16, M.cy - 0.98 * tl * M.ky);
  for (let i = 0; i < nT; i++) {
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()), dock = r() * (foal ? 0.6 : 1);   // Haare wachsen entlang der Schweifrübe
    const root = V(tb.x + Math.cos(a) * 0.020 * rad, tb.y - dock * 0.17 * M.ky + 0.012, tb.z - 0.012 - Math.sin(dock * 1.5) * 0.050 * M.kz + Math.sin(a) * 0.016 * rad);
    const end = tEnd + r() * r() * 0.34 * tl, n = segs + 3, pts = [];
    const spread = (foal ? 0.035 : 0.062) * (thick ? 1.25 : 1) * (0.4 + 0.6 * rad);
    const wv = r() * 6.28, amp = 0.010 + r() * 0.012;
    for (let j = 0; j <= n; j++) {
      const t = j / n, bulge = Math.sin(Math.PI * Math.min(1, t * 1.25)) * 0.7 + 0.45 * t;
      const y = root.y + (end - root.y) * t;
      const back = -0.115 * M.kz * Math.sin(Math.min(1, t * 1.9 + dock * 0.35) * Math.PI / 2) + 0.035 * t * t;
      pts.push(V(root.x + Math.cos(a) * spread * bulge + Math.sin(wv + t * 7) * amp * t, y, root.z + back + Math.sin(a) * spread * 0.85 * bulge + Math.cos(wv + t * 6) * amp * t));
    }
    strands.push({ pts, w: 0.0145 * W * (0.7 + 0.6 * r()), root, seed: r(), k: 1, t: a / 6.28 });
  }
  // ---- Bänder ----
  const pos = [], nor = [], tan = [], aw = [], seed = [], hue = [], idx = [], si = [], sw = [];
  const roots = new Float32Array(strands.length * 3);
  strands.forEach((s, i) => roots.set([s.root.x, s.root.y, s.root.z], i * 3));
  const sk = shadeVertices(roots, S, 0.006, 0.03);
  const iT1 = S.boneIndex('tail1'), iT2 = S.boneIndex('tail2');
  const y1 = M.tb[1] - 0.05, y2 = M.t2[1] - 0.12;
  strands.forEach((s, i) => {
    const n = s.pts.length, first = pos.length / 3;
    const cen = s.k ? V(0, 0, M.tb[2] - 0.09 * M.kz) : null;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1), p = s.pts[j];
      const T = s.pts[Math.min(n - 1, j + 1)].clone().sub(s.pts[Math.max(0, j - 1)]).normalize();
      let N;
      if (s.k) N = V(p.x - cen.x, 0.12, p.z - cen.z);
      else { N = grad(S, p); N.y += 0.25; }
      N.addScaledVector(T, -N.dot(T));
      if (N.lengthSq() < 1e-8) N.set(1, 0, 0);
      N.normalize();
      const Bn = T.clone().cross(N).normalize();
      const w = s.w * Math.min(1, 0.55 + t * 3) * (1 - 0.86 * Math.pow(t, 2.2));
      for (const sg of [-1, 1]) {
        pos.push(p.x + Bn.x * w * 0.5 * sg, p.y + Bn.y * w * 0.5 * sg, p.z + Bn.z * w * 0.5 * sg);
        // leicht gewölbt: Normalen zeigen an den Rändern nach außen
        nor.push(N.x + Bn.x * sg * 0.35, N.y + Bn.y * sg * 0.35, N.z + Bn.z * sg * 0.35);
        tan.push(T.x, T.y, T.z); aw.push(t); seed.push(s.seed); hue.push(s.t + s.k * 2);
        if (s.k) { const f = THREE.MathUtils.smoothstep(p.y, y2, y1); si.push(iT1, iT2, 0, 0); sw.push(f, 1 - f, 0, 0); }
        else for (let c = 0; c < 4; c++) { si.push(sk.skinIndex[i * 4 + c]); sw.push(sk.skinWeight[i * 4 + c]); }
      }
      if (j < n - 1) { const v = first + j * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    }
  });
  const g = new THREE.BufferGeometry();
  const f32 = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f32(pos, 3)); g.setAttribute('normal', f32(nor, 3)); g.setAttribute('aTan', f32(tan, 3));
  g.setAttribute('aW', f32(aw, 1)); g.setAttribute('aSeed', f32(seed, 1)); g.setAttribute('aHue', f32(hue, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', f32(sw, 4));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.boundingSphere.radius *= 1.3;
  return g;
}

// Glanz nach Kajiya-Kay, Strähnen in leicht verschiedenen Tönen; rainbow: Farben je Büschel (Einhorn)
export function horseHairMaterial(coat) {
  const base = new THREE.Color(coat.mane);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide });
  const lum = base.r * 0.3 + base.g * 0.6 + base.b * 0.1;
  const u = {
    uHTime: { value: 0 }, uHSway: { value: new THREE.Vector3() }, uHWind: { value: 0.35 },
    uHCol: { value: base }, uHTip: { value: base.clone().lerp(new THREE.Color(0xffe8c0), lum > 0.35 ? 0.25 : 0.10) }, uHRoot: { value: base.clone().multiplyScalar(0.55) },
    uHSpec: { value: 0.09 + lum * 0.34 },
  };
  const rb = coat.maneRainbow;
  if (rb) u.uHPal = { value: Array.from({ length: 6 }, (_, i) => new THREE.Color(rb[i % rb.length])) };
  mat.userData.uniforms = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aTan; attribute float aW, aSeed, aHue; uniform float uHTime, uHWind; uniform vec3 uHSway;
varying vec3 vHT; varying float vHW, vHS, vHH;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float hw = aW * aW;
  float ph = uHTime * 1.7 + position.z * 5.0 + position.y * 3.0;
  transformed += uHSway * hw;
  transformed.x += (sin(ph + aSeed * 2.5) * 0.020 + sin(ph * 2.3 + aSeed * 9.0) * 0.007) * hw * uHWind;
  transformed.z += cos(ph * 0.8 + aSeed * 3.0) * 0.016 * hw * uHWind; }
vHW = aW; vHS = aSeed; vHH = aHue;`)
      // Spitzen nie dünner als ein Bildpunkt: So bleibt die Mähne auch aus der Ferne geschlossen statt gepunktet
      .replace('#include <project_vertex>', `{ vec3 vp = (modelViewMatrix * vec4(transformed, 1.0)).xyz; float px = 2.0 * length(vp) / (projectionMatrix[1][1] * 900.0);
  // Breite quer zur Strähne im Bild, damit auch hochkant stehende Bänder sichtbar bleiben
  vec3 sv = cross(normalize(vHT), normalize(vp)); float sl = length(sv);
  if (sl > 0.05) { sv /= sl; vec3 bn = (modelViewMatrix * vec4(cross(hTan, objectNormal), 0.0)).xyz; if (dot(sv, bn) < 0.0) sv = -sv;
    vec3 off = (transpose(mat3(modelViewMatrix)) * sv); off /= max(1e-4, length(off));
    transformed += off * (gl_VertexID % 2 == 0 ? -1.0 : 1.0) * px * (0.35 + 0.55 * aW); } }
#include <project_vertex>`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
vec3 hTan = aTan;
#ifdef USE_SKINNING
hTan = (skinMatrix * vec4(aTan, 0.0)).xyz;
#endif
vHT = normalize((modelViewMatrix * vec4(hTan, 0.0)).xyz);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vHT; varying float vHW, vHS, vHH; uniform vec3 uHCol, uHTip, uHRoot; uniform float uHSpec;${rb ? ' uniform vec3 uHPal[6];' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 c = uHCol;
  ${rb ? `float hh = fract((vHH < 1.5 ? vHH * 1.9 : (vHH - 2.0) * 1.0) + vHS * 0.10) * 6.0; int hi = int(hh); float hf = smoothstep(0.35, 0.65, fract(hh)); c = mix(uHPal[hi], uHPal[(hi + 1) % 6], hf);` : ''}
  vec3 rootC = ${rb ? 'c * 0.6' : 'uHRoot'}; vec3 tipC = ${rb ? 'mix(c, vec3(1.0), 0.25)' : 'uHTip'};
  c = mix(rootC, c, smoothstep(0.0, 0.35, vHW)); c = mix(c, tipC, smoothstep(0.45, 1.0, vHW) * (0.4 + 0.6 * vHS));
  diffuseColor.rgb = c * (0.72 + 0.5 * fract(vHS * 7.31)); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
float kk(vec3 T, vec3 H, float e){ float th = dot(T, H); return pow(max(0.0, 1.0 - th * th), e * 0.5); }
void RE_Direct_HH(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, N = geometryNormal;
  float wrap = saturate((dot(N, L) + 0.4) / 1.4);
  reflectedLight.directDiffuse += directLight.color * wrap * BRDF_Lambert(material.diffuseColor) * 0.85;
  vec3 T = normalize(vHT), H = normalize(L + geometryViewDir);
  float j = (vHS - 0.5) * 0.16;
  float s1 = kk(normalize(T + N * (0.10 + j)), H, 170.0);
  float s2 = kk(normalize(T - N * (0.12 - j)), H, 40.0);
  reflectedLight.directSpecular += directLight.color * (vec3(s1) * 0.5 + material.diffuseColor * s2 * 0.7) * uHSpec * smoothstep(-0.1, 0.4, dot(N, L));
}
#undef RE_Direct
#define RE_Direct RE_Direct_HH`);
  };
  mat.customProgramCacheKey = () => 'horsehair3' + (rb ? 'r' : '');
  return mat;
}
