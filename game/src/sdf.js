// SDF-Modellierung: organische Spielzeugfiguren aus weich verschmolzenen Grundformen.
// Ergebnis ist eine glatte Dreiecksmesh (Surface Nets) mit Vertexfarben, Mustermasken
// und automatisch berechneten Skinning-Gewichten.
import * as THREE from 'three';
import { LOD } from './detail.js';
import { baked, hash, desc } from './bake.js';

const _v = new THREE.Vector3();

function smin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function toColor(c) {
  const col = new THREE.Color(c);
  return [col.r, col.g, col.b];
}

// ---------- Grundformen ----------
function makeRoundCone(a, b, r1, r2) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const srr = Math.sign(rr) * rr * rr;
  const fn = (px, py, pz) => {
    const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
    const y = pax * bax + pay * bay + paz * baz;
    const z = y - l2;
    const qx = pax * l2 - bax * y, qy = pay * l2 - bay * y, qz = paz * l2 - baz * y;
    const x2 = qx * qx + qy * qy + qz * qz;
    const y2 = y * y * l2;
    const z2 = z * z * l2;
    const k = srr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  };
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, cz = (a[2] + b[2]) / 2;
  const br = Math.sqrt(l2) / 2 + Math.max(r1, r2);
  return { fn, bc: [cx, cy, cz], br };
}

// Rotation als Euler (x,y,z) in Radiant -> inverse Matrix fuer lokale Koordinaten
function invRot(rot) {
  if (!rot) return null;
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2]));
  m.invert();
  return m.elements;
}

// axes: eigene (orthonormale) Achsen statt Euler-Winkeln
function makeEllipsoid(c, r, rot, axes) {
  const inv = axes ? [axes[0][0], axes[1][0], axes[2][0], 0, axes[0][1], axes[1][1], axes[2][1], 0, axes[0][2], axes[1][2], axes[2][2]] : invRot(rot);
  const fn = (px, py, pz) => {
    let x = px - c[0], y = py - c[1], z = pz - c[2];
    if (inv) {
      const nx = inv[0] * x + inv[4] * y + inv[8] * z;
      const ny = inv[1] * x + inv[5] * y + inv[9] * z;
      const nz = inv[2] * x + inv[6] * y + inv[10] * z;
      x = nx; y = ny; z = nz;
    }
    const ax = x / r[0], ay = y / r[1], az = z / r[2];
    const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
    const bx = x / (r[0] * r[0]), by = y / (r[1] * r[1]), bz = z / (r[2] * r[2]);
    const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
    if (k1 < 1e-9) return -Math.min(r[0], r[1], r[2]);
    return (k0 * (k0 - 1)) / k1;
  };
  return { fn, bc: c, br: Math.max(r[0], r[1], r[2]) };
}

function makeSphere(c, r) {
  const fn = (px, py, pz) => {
    const x = px - c[0], y = py - c[1], z = pz - c[2];
    return Math.sqrt(x * x + y * y + z * z) - r;
  };
  return { fn, bc: c, br: r };
}

function makeRoundBox(c, h, rad, rot) {
  const inv = invRot(rot);
  const fn = (px, py, pz) => {
    let x = px - c[0], y = py - c[1], z = pz - c[2];
    if (inv) {
      const nx = inv[0] * x + inv[4] * y + inv[8] * z;
      const ny = inv[1] * x + inv[5] * y + inv[9] * z;
      const nz = inv[2] * x + inv[6] * y + inv[10] * z;
      x = nx; y = ny; z = nz;
    }
    const qx = Math.abs(x) - h[0] + rad, qy = Math.abs(y) - h[1] + rad, qz = Math.abs(z) - h[2] + rad;
    const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0);
    return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, Math.max(qy, qz)), 0) - rad;
  };
  return { fn, bc: c, br: Math.sqrt(h[0] * h[0] + h[1] * h[1] + h[2] * h[2]) };
}

function makeTorus(c, R, r, rot) {
  const inv = invRot(rot);
  const fn = (px, py, pz) => {
    let x = px - c[0], y = py - c[1], z = pz - c[2];
    if (inv) {
      const nx = inv[0] * x + inv[4] * y + inv[8] * z;
      const ny = inv[1] * x + inv[5] * y + inv[9] * z;
      const nz = inv[2] * x + inv[6] * y + inv[10] * z;
      x = nx; y = ny; z = nz;
    }
    const qx = Math.sqrt(x * x + z * z) - R;
    return Math.sqrt(qx * qx + y * y) - r;
  };
  return { fn, bc: c, br: R + r };
}

function makeCyl(c, ra, h, rb) {
  const fn = (px, py, pz) => {
    const x = px - c[0], y = py - c[1], z = pz - c[2];
    const dx = Math.sqrt(x * x + z * z) - ra + rb, dy = Math.abs(y) - h + rb;
    const mx = Math.max(dx, 0), my = Math.max(dy, 0);
    return Math.min(Math.max(dx, dy), 0) + Math.sqrt(mx * mx + my * my) - rb;
  };
  return { fn, bc: c, br: Math.sqrt(ra * ra + h * h) };
}

function makeCappedCone(c, h, r1, r2, rb) {
  // r1 unten, r2 oben, vertikal, gerundete Kanten
  const H = h - rb, R1 = r1 - rb, R2 = r2 - rb;
  const k1x = R2, k1y = H, k2x = R2 - R1, k2y = 2 * H;
  const k2d = k2x * k2x + k2y * k2y;
  const fn = (px, py, pz) => {
    const x = px - c[0], y = py - c[1], z = pz - c[2];
    const qx = Math.sqrt(x * x + z * z), qy = y;
    const cax = qx - Math.min(qx, qy < 0 ? R1 : R2), cay = Math.abs(qy) - H;
    const t = Math.max(0, Math.min(1, ((k1x - qx) * k2x + (k1y - qy) * k2y) / k2d));
    const cbx = qx - k1x + k2x * t, cby = qy - k1y + k2y * t;
    const sgn = cbx < 0 && cay < 0 ? -1 : 1;
    return sgn * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby)) - rb;
  };
  return { fn, bc: c, br: Math.sqrt(Math.max(r1, r2) ** 2 + h * h) };
}

// Körper aus Querschnitten: entlang der Achse (o + u*len*ax) geben Kurven Ober-/Unterkante (in Richtung up)
// und halbe Breite (in x) vor. So lassen sich echte Silhouetten (Rumpf, Hals, Kopf) direkt nachzeichnen.
// egg > 0: oben breiter als unten, egg < 0: oben schmaler.
const LOFT_N = 96;
export function curveTable(pts, soft = true) {
  const out = new Float32Array(LOFT_N + 1);
  const n = pts.length;
  const m = pts.map((p, i) => {
    if (i === 0) return (pts[1][1] - p[1]) / (pts[1][0] - p[0]);
    if (i === n - 1) return (p[1] - pts[n - 2][1]) / (p[0] - pts[n - 2][0]);
    const a = (p[1] - pts[i - 1][1]) / (p[0] - pts[i - 1][0]), b = (pts[i + 1][1] - p[1]) / (pts[i + 1][0] - p[0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b); // monoton: kein Überschwingen
  });
  let j = 0;
  for (let i = 0; i <= LOFT_N; i++) {
    const u = i / LOFT_N;
    while (j < n - 2 && u > pts[j + 1][0]) j++;
    const [x0, y0] = pts[j], [x1, y1] = pts[j + 1], h = x1 - x0;
    const t = Math.max(0, Math.min(1, (u - x0) / h));
    const t2 = t * t, t3 = t2 * t;
    out[i] = soft ? (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[j] + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m[j + 1] : y0 + (y1 - y0) * t;
  }
  return out;
}
function makeLoft(def) {
  const { o, ax, up, len } = def, lean = def.lean ?? 0;   // lean: seitliche Neigung
  const T = curveTable(def.top), B = curveTable(def.bot), W = curveTable(def.wid);
  const E = def.egg ? curveTable(typeof def.egg === 'number' ? [[0, def.egg], [1, def.egg]] : def.egg) : null;
  const S = new Float32Array(LOFT_N + 1);
  let rad = 0;
  for (let i = 0; i <= LOFT_N; i++) {
    const a = Math.max(0, i - 1), b = Math.min(LOFT_N, i + 1), du = (b - a) / LOFT_N * len;
    const sl = Math.max(Math.abs(T[b] - T[a]), Math.abs(B[b] - B[a]), Math.abs(W[b] - W[a])) / du;
    S[i] = 1 / Math.sqrt(1 + Math.min(sl * sl, 9));
    const u = (i / LOFT_N - 0.5) * len;
    rad = Math.max(rad, Math.hypot(u, Math.max(Math.abs(T[i]), Math.abs(B[i])), W[i] * (1 + Math.abs(E ? E[i] : 0))));
  }
  const fn = (px, py, pz) => {
    const dy = py - o[1], dz = pz - o[2];
    const u = dy * ax[1] + dz * ax[2], x = Math.abs(px - o[0] - lean * u), v = dy * up[1] + dz * up[2];
    const uc = u < 0 ? 0 : u > len ? len : u;
    const f = uc / len * LOFT_N, i = Math.min(LOFT_N - 1, f | 0), k = f - i;
    const t = T[i] + (T[i + 1] - T[i]) * k, b = B[i] + (B[i + 1] - B[i]) * k;
    let w = W[i] + (W[i + 1] - W[i]) * k;
    const c = (t + b) * 0.5, h = Math.max(1e-3, (t - b) * 0.5);
    const vn = (v - c) / h;
    if (E) w *= 1 + (E[i] + (E[i + 1] - E[i]) * k) * (vn < -1 ? -1 : vn > 1 ? 1 : vn);
    const a = x / w;
    const k0 = Math.sqrt(a * a + vn * vn);
    const g1 = a / w, g2 = vn / h;
    const k1 = Math.sqrt(g1 * g1 + g2 * g2);
    let d = k1 < 1e-6 ? -Math.min(w, h) : k0 * (k0 - 1) / k1;
    d *= S[i];
    const e = Math.abs(u - uc);
    return e > 0 ? Math.sqrt((d > 0 ? d * d : 0) + e * e) : d;
  };
  return { fn, bc: [o[0] + lean * len / 2, o[1] + ax[1] * len / 2, o[2] + ax[2] * len / 2], br: rad };
}

function buildPrim(def) {
  switch (def.t) {
    case 'loft': return makeLoft(def);
    case 'cone': return makeRoundCone(def.a, def.b, def.r1, def.r2 ?? def.r1);
    case 'cap': return makeRoundCone(def.a, def.b, def.r, def.r);
    case 'ell': return makeEllipsoid(def.c, def.r, def.rot, def.axes);
    case 'sph': return makeSphere(def.c, def.r);
    case 'box': return makeRoundBox(def.c, def.h, def.rad ?? 0.01, def.rot);
    case 'ccone': return makeCappedCone(def.c, def.h, def.r1, def.r2, def.rb ?? 0.01);
    case 'cyl': return makeCyl(def.c, def.r, def.h, def.rb ?? 0.01);
    case 'tor': return makeTorus(def.c, def.R, def.r, def.rot);
    default: throw new Error('unbekannte Grundform ' + def.t);
  }
}

// ---------- Form ----------
export class SDFShape {
  constructor() {
    this.prims = [];   // Geometrie-Grundformen
    this.paints = [];  // reine Farbmarkierungen
    this.cuts = [];    // Abzuege
    this.bones = ['root'];
    this.h = '';       // Fingerabdruck der Bauanleitung (Schlüssel für vorberechnete Netze, siehe bake.js)
  }
  boneIndex(name) {
    if (!name) return 0;
    let i = this.bones.indexOf(name);
    if (i < 0) { this.bones.push(name); i = this.bones.length - 1; }
    return i;
  }
  // def: {t, ..., k (Verschmelzung), color, bone, pat (0..1), hair (0..1), rough}
  add(def) {
    this.h = hash(this.h + 'a' + desc(def));
    const p = buildPrim(def);
    p.k = def.k ?? 0.03;
    p.color = toColor(def.color ?? 0xffffff);
    p.bone = this.boneIndex(def.bone);
    p.pat = def.pat ?? 0;
    p.hair = def.hair ?? 0;
    p.cloth = def.cloth ?? 0;
    p.bw = def.bw ?? 1; // Gewicht fuer Skinning-Anteil
    p.t = def.t; p.tag = def.tag;
    this.prims.push(p);
    return this;
  }
  // Farbmarkierung: def wie add, plus soft (Kantenweichheit)
  paint(def) {
    this.h = hash(this.h + 'p' + desc(def));
    const p = buildPrim(def);
    p.color = def.color !== undefined ? toColor(def.color) : null;
    p.soft = def.soft ?? 0.01;
    p.pat = def.pat;   // undefined = unveraendert
    p.hair = def.hair;
    p.cloth = def.cloth;
    p.mix = def.mix ?? 1;
    this.paints.push(p);
    return this;
  }
  cut(def) {
    this.h = hash(this.h + 'c' + desc(def));
    const p = buildPrim(def);
    p.k = def.k ?? 0.01; p.tag = def.tag;
    this.cuts.push(p);
    return this;
  }
  dist(x, y, z) {
    let d = 1e9;
    const prims = this.prims;
    for (let i = 0; i < prims.length; i++) {
      const p = prims[i];
      const dx = x - p.bc[0], dy = y - p.bc[1], dz = z - p.bc[2];
      const bd = Math.sqrt(dx * dx + dy * dy + dz * dz) - p.br;
      if (bd > d + p.k) continue;
      d = smin(d, p.fn(x, y, z), p.k);
    }
    for (let i = 0; i < this.cuts.length; i++) {
      const c = this.cuts[i];
      const cd = c.fn(x, y, z);
      // weiche Subtraktion
      const k = c.k;
      const h = Math.max(k - Math.abs(-cd - d), 0) / k;
      d = Math.max(d, -cd) + h * h * k * 0.25;
    }
    return d;
  }
  bounds() {
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (const p of this.prims) {
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], p.bc[a] - p.br);
        max[a] = Math.max(max[a], p.bc[a] + p.br);
      }
    }
    return { min, max };
  }
  // Teilform aus ausgewaehlten Grundformen (z. B. nur der Rumpf, um Sattelzeug daraufzulegen)
  subset(f) {
    const s = new SDFShape();
    s.bones = this.bones; s.prims = this.prims.filter((p) => f(p, this.bones[p.bone]));
    s.h = hash(this.h + 's' + s.prims.map((p) => this.prims.indexOf(p)));
    return s;
  }
  // Oberflaeche von aussen her suchen: Strahl ab `from` (aussen) in Richtung -dir bis zur Achse
  castIn(c, dir, r) {
    const f = (t) => this.dist(c[0] + dir[0] * t, c[1] + dir[1] * t, c[2] + dir[2] * t);
    let t = r;
    for (let i = 0; i < 200 && t > 0; i++) { const d = f(t); if (d < 1e-4) break; t -= Math.max(0.0015, d * 0.6); }
    let lo = Math.max(0, t), hi = Math.min(r, lo + 0.01);
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; }
    return [c[0] + dir[0] * lo, c[1] + dir[1] * lo, c[2] + dir[2] * lo];
  }
  // Punkt auf der Oberflaeche entlang eines Strahls von innen nach aussen
  surfacePoint(origin, dir, maxLen = 1) {
    let lo = 0, hi = maxLen;
    const f = (t) => this.dist(origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t);
    if (f(0) > 0) {
      // Ursprung liegt aussen: rueckwaerts suchen
      return origin.slice();
    }
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (f(m) < 0) lo = m; else hi = m;
    }
    const t = (lo + hi) / 2;
    return [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t];
  }
}

// Farben, Mustermasken und Skinning-Gewichte fuer gegebene Vertices
export function shadeVertices(positions, shape, colorSoft, boneSoft = 0.05, adj = null) {
  const vc = positions.length / 3;
  const colors = new Float32Array(vc * 3);
  const pats = new Float32Array(vc * 3);
  const skinIndex = new Uint16Array(vc * 4);
  const skinWeight = new Float32Array(vc * 4);
  const prims = shape.prims;
  const dists = new Float32Array(prims.length);
  const boneAcc = new Float32Array(shape.bones.length);
  for (let i = 0; i < vc; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    let dmin = 1e9;
    for (let j = 0; j < prims.length; j++) {
      const d = prims[j].fn(px, py, pz);
      dists[j] = d;
      if (d < dmin) dmin = d;
    }
    let cr = 0, cg = 0, cb = 0, cw = 0, pa = 0, ha = 0, ca = 0;
    boneAcc.fill(0);
    for (let j = 0; j < prims.length; j++) {
      const p = prims[j];
      const dd = dists[j] - dmin;
      const wc = Math.exp(-dd / colorSoft);
      cr += p.color[0] * wc; cg += p.color[1] * wc; cb += p.color[2] * wc;
      pa += p.pat * wc; ha += p.hair * wc; ca += p.cloth * wc; cw += wc;
      boneAcc[p.bone] += Math.exp(-dd / boneSoft) * p.bw;
    }
    let r = cr / cw, g = cg / cw, b = cb / cw;
    let pat = pa / cw, hair = ha / cw, cloth = ca / cw;
    for (const pt of shape.paints) {
      const d = pt.fn(px, py, pz);
      const t = THREE.MathUtils.smoothstep(-d, -pt.soft, pt.soft) * pt.mix;
      if (t <= 0) continue;
      if (pt.color) { r += (pt.color[0] - r) * t; g += (pt.color[1] - g) * t; b += (pt.color[2] - b) * t; }
      if (pt.pat !== undefined) pat += (pt.pat - pat) * t;
      if (pt.hair !== undefined) hair += (pt.hair - hair) * t;
      if (pt.cloth !== undefined) cloth += (pt.cloth - cloth) * t;
    }
    colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    pats[i * 3] = pat; pats[i * 3 + 1] = hair; pats[i * 3 + 2] = cloth;
    // nur der stärkste Knochen und seine direkten Nachbarn (Eltern/Kinder) bewegen den Punkt
    if (adj) {
      let own = 0;
      for (let k = 1; k < boneAcc.length; k++) if (boneAcc[k] > boneAcc[own]) own = k;
      const ok = adj[own];
      if (ok) for (let k = 0; k < boneAcc.length; k++) if (k !== own && !ok.has(k)) boneAcc[k] = 0;
    }
    const top = [[0, -1], [0, -1], [0, -1], [0, -1]];
    for (let k = 0; k < boneAcc.length; k++) {
      const w = boneAcc[k];
      if (w > top[3][0]) { top[3] = [w, k]; top.sort((a, b) => b[0] - a[0]); }
    }
    let sum = 0;
    for (let k = 0; k < 4; k++) if (top[k][1] >= 0) sum += top[k][0];
    for (let k = 0; k < 4; k++) {
      skinIndex[i * 4 + k] = top[k][1] >= 0 ? top[k][1] : 0;
      skinWeight[i * 4 + k] = top[k][1] >= 0 && sum > 0 ? top[k][0] / sum : 0;
    }
  }
  return { colors, pats, skinIndex, skinWeight };
}

// Neue Farbvariante einer vorhandenen Geometrie (teilt Positionen etc.)
export function recolor(baseGeo, shape, colorSoft) {
  return baked('farbe' + SRC() + shape.h + '|' + baseGeo.userData.key + '|' + (colorSoft ?? ''), () => recolorNow(baseGeo, shape, colorSoft), baseGeo);
}
function recolorNow(baseGeo, shape, colorSoft) {
  const pos = baseGeo.attributes.position.array;
  const { colors, pats } = shadeVertices(pos, shape, colorSoft ?? baseGeo.userData.colorSoft ?? 0.006);
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(baseGeo.attributes)) g.setAttribute(k, baseGeo.attributes[k]);
  g.setIndex(baseGeo.index);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aPat', new THREE.BufferAttribute(pats, 3));
  g.boundingBox = baseGeo.boundingBox; g.boundingSphere = baseGeo.boundingSphere;
  return g;
}

// ---------- Mesher (Surface Nets) ----------
// opts: cell, colorSoft, boneSoft, skin (bool)
// Quelltext des Modellierers: geht in jeden Schlüssel ein, damit alte Netze nach Änderungen nicht mehr passen
let src;
export const SRC = () => (src ??= hash([smin, makeRoundCone, makeEllipsoid, makeSphere, makeRoundBox, makeTorus, makeCyl, makeCappedCone, curveTable, makeLoft, buildPrim, SDFShape, shadeVertices, recolorNow, meshNow].join('')));
export function meshShape(shape, opts = {}) {
  const key = hash('netz' + SRC() + shape.h + desc(opts) + LOD.cell);
  const g = baked(key, () => meshNow(shape, opts));
  g.userData.key = key;
  return g;
}
function meshNow(shape, opts) {
  const cell = (opts.cell ?? 0.025) * LOD.cell;
  const colorSoft = opts.colorSoft ?? cell * 0.25;
  const boneSoft = opts.boneSoft ?? 0.05;
  const { min, max } = shape.bounds();
  const ox = min[0] - cell * 2, oy = min[1] - cell * 2, oz = min[2] - cell * 2;
  const nx = Math.ceil((max[0] - min[0]) / cell) + 5;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 5;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 5;
  const field = new Float32Array(nx * ny * nz);
  const idx = (x, y, z) => x + nx * (y + ny * z);

  // Grobe Vorpruefung: nur Bloecke nahe der Oberflaeche fein auswerten (spart rund 80 % der Rechenzeit)
  const BL = 5;
  const reach = cell * BL * 0.5 * Math.sqrt(3) * 1.9 + cell;
  for (let z0 = 0; z0 < nz; z0 += BL) for (let y0 = 0; y0 < ny; y0 += BL) for (let x0 = 0; x0 < nx; x0 += BL) {
    const x1 = Math.min(nx, x0 + BL), y1 = Math.min(ny, y0 + BL), z1 = Math.min(nz, z0 + BL);
    const m = shape.dist(ox + (x0 + (BL - 1) / 2) * cell, oy + (y0 + (BL - 1) / 2) * cell, oz + (z0 + (BL - 1) / 2) * cell);
    const far = Math.abs(m) > reach;
    for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      field[idx(x, y, z)] = far ? m : shape.dist(ox + x * cell, oy + y * cell, oz + z * cell);
    }
  }

  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cidx = (x, y, z) => x + (nx - 1) * (y + (ny - 1) * z);
  const positions = [];
  const cornerOff = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];
  const edges = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const vals = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const o = cornerOff[c];
          const v = field[idx(x + o[0], y + o[1], z + o[2])];
          vals[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of edges) {
          const va = vals[a], vb = vals[b];
          if ((va < 0) === (vb < 0)) continue;
          const t = va / (va - vb);
          const oa = cornerOff[a], ob = cornerOff[b];
          sx += oa[0] + (ob[0] - oa[0]) * t;
          sy += oa[1] + (ob[1] - oa[1]) * t;
          sz += oa[2] + (ob[2] - oa[2]) * t;
          n++;
        }
        let px = ox + (x + sx / n) * cell;
        let py = oy + (y + sy / n) * cell;
        let pz = oz + (z + sz / n) * cell;
        // auf die Oberflaeche projizieren
        for (let it = 0; it < 3; it++) {
          const d = shape.dist(px, py, pz);
          const e = cell * 0.3;
          const gx = shape.dist(px + e, py, pz) - shape.dist(px - e, py, pz);
          const gy = shape.dist(px, py + e, pz) - shape.dist(px, py - e, pz);
          const gz = shape.dist(px, py, pz + e) - shape.dist(px, py, pz - e);
          const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) / (2 * e);
          if (gl < 1e-6) break;
          const s = d / (gl * gl * 2 * e);
          const step = Math.max(-cell * 0.5, Math.min(cell * 0.5, s));
          px -= gx * step; py -= gy * step; pz -= gz * step;
        }
        cellVert[cidx(x, y, z)] = positions.length / 3;
        positions.push(px, py, pz);
      }
    }
  }

  const indices = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) indices.push(a, c, b, a, d, c);
    else indices.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const v0 = field[idx(x, y, z)] < 0;
        // Kante in x-Richtung
        if (x < nx - 1) {
          const v1 = field[idx(x + 1, y, z)] < 0;
          if (v0 !== v1) {
            quad(cellVert[cidx(x, y - 1, z - 1)], cellVert[cidx(x, y, z - 1)], cellVert[cidx(x, y, z)], cellVert[cidx(x, y - 1, z)], !v0);
          }
        }
        if (y < ny - 1) {
          const v1 = field[idx(x, y + 1, z)] < 0;
          if (v0 !== v1) {
            quad(cellVert[cidx(x - 1, y, z - 1)], cellVert[cidx(x - 1, y, z)], cellVert[cidx(x, y, z)], cellVert[cidx(x, y, z - 1)], !v0);
          }
        }
        if (z < nz - 1) {
          const v1 = field[idx(x, y, z + 1)] < 0;
          if (v0 !== v1) {
            quad(cellVert[cidx(x - 1, y - 1, z)], cellVert[cidx(x, y - 1, z)], cellVert[cidx(x, y, z)], cellVert[cidx(x - 1, y, z)], !v0);
          }
        }
      }
    }
  }

  const vc = positions.length / 3;
  const normals = new Float32Array(vc * 3);
  const e = cell * 0.25;
  for (let i = 0; i < vc; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    const gx = shape.dist(px + e, py, pz) - shape.dist(px - e, py, pz);
    const gy = shape.dist(px, py + e, pz) - shape.dist(px, py - e, pz);
    const gz = shape.dist(px, py, pz + e) - shape.dist(px, py, pz - e);
    const gl = Math.hypot(gx, gy, gz) || 1;
    normals[i * 3] = gx / gl; normals[i * 3 + 1] = gy / gl; normals[i * 3 + 2] = gz / gl;
  }
  let adj = null;
  if (opts.boneParents) {
    // Nachbarschaft der Knochen (Wurzel zählt nicht: sie bewegt sich nie mit)
    adj = shape.bones.map(() => new Set());
    shape.bones.forEach((name, i) => {
      const par = opts.boneParents[name];
      const j = par ? shape.bones.indexOf(par) : -1;
      if (j > 0) { adj[i].add(j); adj[j].add(i); }
    });
  }
  const { colors, pats, skinIndex, skinWeight } = shadeVertices(positions, shape, colorSoft, boneSoft, adj);
  // Verdeckung: Abstandsfeld entlang der Normalen abtasten
  const occ = new Float32Array(vc);
  const sz = Math.max(...shape.bounds().max.map((v, k) => v - shape.bounds().min[k]));
  const aoR = opts.aoRadius ?? Math.min(0.2, Math.max(0.03, sz * 0.09));
  const steps = [0.12, 0.3, 0.6, 1.0];
  for (let i = 0; i < vc; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    let o = 0, wsum = 0;
    for (let k = 0; k < steps.length; k++) {
      const h = steps[k] * aoR;
      const d = shape.dist(px + nx * h, py + ny * h, pz + nz * h);
      const w = 1 / (1 + k);
      o += w * Math.max(0, (h - d) / h); wsum += w;
    }
    occ[i] = Math.min(1, (o / wsum) * 1.6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('aOcc', new THREE.BufferAttribute(occ, 1));
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aPat', new THREE.BufferAttribute(pats, 3));
  if (opts.skin !== false) {
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  }
  geo.setIndex(vc > 65535 ? new THREE.Uint32BufferAttribute(indices, 1) : new THREE.Uint16BufferAttribute(indices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  geo.boundingSphere.radius *= 1.25;
  geo.userData.colorSoft = colorSoft;
  return geo;
}

// ---------- Skelett ----------
// boneDefs: [{name, parent, pos:[x,y,z]}] in Ruhelage (Weltkoordinaten der Figur)
export function buildSkinned(geo, shape, boneDefs, material) {
  const map = {};
  const bones = [];
  for (const name of shape.bones) {
    const def = boneDefs.find((b) => b.name === name) || (name === 'root' ? { name: 'root', pos: [0, 0, 0] } : null);
    if (!def) throw new Error('Knochen fehlt: ' + name);
  }
  // alle Knochen (auch solche ohne Grundformen) anlegen
  const order = [];
  const all = [{ name: 'root', pos: [0, 0, 0] }, ...boneDefs.filter((b) => b.name !== 'root')];
  for (const def of all) {
    const bone = new THREE.Bone();
    bone.name = def.name;
    map[def.name] = { bone, def };
    order.push(def.name);
  }
  for (const name of order) {
    const { bone, def } = map[name];
    if (def.parent) {
      const parent = map[def.parent];
      parent.bone.add(bone);
      bone.position.set(def.pos[0] - parent.def.pos[0], def.pos[1] - parent.def.pos[1], def.pos[2] - parent.def.pos[2]);
    } else if (name !== 'root') {
      map.root.bone.add(bone);
      bone.position.set(def.pos[0], def.pos[1], def.pos[2]);
    }
  }
  // Skelett-Reihenfolge muss shape.bones entsprechen (skinIndex), weitere anhaengen
  const ordered = shape.bones.map((n) => map[n].bone);
  for (const name of order) if (!shape.bones.includes(name)) ordered.push(map[name].bone);
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.add(map.root.bone);
  const skeleton = new THREE.Skeleton(ordered);
  mesh.updateMatrixWorld(true);
  mesh.bind(skeleton);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const boneMap = {};
  for (const name of order) {
    boneMap[name] = map[name].bone;
    map[name].bone.userData.rest = map[name].bone.position.clone();
    map[name].bone.userData.restPos = map[name].def.pos.slice();
  }
  return { mesh, bones: boneMap };
}

// ---------- Spielzeug-Material mit Mustern ----------
const NOISE_GLSL = /* glsl */ `
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec3 h33(vec3 p){ return vec3(h31(p), h31(p+vec3(17.1,3.7,9.2)), h31(p+vec3(5.3,11.9,23.1))); }
float vnoise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i+vec3(0,0,0)),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm3(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
vec2 cell3(vec3 p){ vec3 i=floor(p); vec3 f=fract(p); float d1=8.0; float id=0.0;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 g=vec3(x,y,z); vec3 o=h33(i+g); vec3 r=g+o-f; float d=dot(r,r);
    if(d<d1){ d1=d; id=h31(i+g+vec3(3.1)); } }
  return vec2(sqrt(d1), id); }
float heart2(vec2 p){ p.x = abs(p.x);
  if(p.y+p.x>1.0) return sqrt(dot(p-vec2(0.25,0.75),p-vec2(0.25,0.75))) - 0.35355;
  vec2 a = p-vec2(0.0,1.0); vec2 b = p-0.5*max(p.x+p.y,0.0);
  return sqrt(min(dot(a,a), dot(b,b))) * sign(p.x-p.y); }
`;

export function makeToyMaterial(o = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: o.roughness ?? 0.42,
    metalness: 0,
    clearcoat: o.clearcoat ?? 0.35,
    clearcoatRoughness: o.clearcoatRoughness ?? 0.35,
    sheen: o.sheen ?? 0,
    sheenRoughness: o.fur ? 0.45 : 0.6,
    sheenColor: o.sheenTint !== undefined ? new THREE.Color(o.sheenTint).lerp(new THREE.Color(0xfff2e0), 0.35) : new THREE.Color(0xffffff),
  });
  const uniforms = {
    uPattern: { value: o.pattern ?? 0 },
    uPatColor: { value: new THREE.Color(o.patColor ?? 0xffffff) },
    uPatScale: { value: o.patScale ?? 3 },
    uSeed: { value: o.seed ?? Math.random() * 50 },
    uDirt: { value: 0 },
    uWet: { value: 0 },
    uGlow: { value: 0 },
    uFur: { value: o.fur ?? 0 },
    uHairStreak: { value: o.hairStreak ?? 0.22 },
    uTint: { value: new THREE.Color(o.tint ?? 0xffffff) },
    uOccColor: { value: new THREE.Color(...(o.occColor ?? [0.42, 0.36, 0.33])) },
    uOccAmt: { value: o.occAmt ?? 0.85 },
    uSSS: { value: new THREE.Color(o.sssColor ?? 0xd2604a) },
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aPat;\nattribute float aOcc;\nvarying vec3 vPat;\nvarying vec3 vObjPos;\nvarying float vOcc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat = aPat;\nvObjPos = position;\nvOcc = aOcc;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPat; varying vec3 vObjPos; varying float vOcc;
uniform int uPattern; uniform vec3 uPatColor; uniform float uPatScale; uniform float uSeed;
uniform float uDirt; uniform float uWet; uniform float uGlow; uniform float uHairStreak; uniform vec3 uTint; uniform float uFur;
uniform vec3 uOccColor; uniform float uOccAmt; uniform vec3 uSSS;
${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 P = vObjPos;
  float m = 0.0;
  if (uPattern == 1) { // Schecke
    float n = fbm3(P*uPatScale + vec3(uSeed));
    m = smoothstep(0.50, 0.53, n + 0.06*vnoise(P*25.0));
  } else if (uPattern == 2) { // Tupfen
    vec2 c = cell3(P*uPatScale + vec3(uSeed));
    float rad = 0.18 + 0.16*c.y;
    m = 1.0 - smoothstep(rad-0.03, rad+0.01, c.x);
  } else if (uPattern == 3) { // Apfelschimmel
    vec2 c = cell3(P*uPatScale + vec3(uSeed));
    m = smoothstep(0.38, 0.62, c.x) * 0.75;
  } else if (uPattern == 4) { // Herzen (Strickjacke)
    float ang = atan(P.x, P.z);
    vec2 uv = vec2(ang*0.16, P.y) * uPatScale;
    float row = floor(uv.y);
    uv.x += mod(row, 2.0)*0.5;
    vec2 f = fract(uv) - 0.5;
    float hd = heart2(f*2.5 + vec2(0.0, 0.55));
    m = 1.0 - smoothstep(-0.02, 0.04, hd);
  } else if (uPattern == 5) { // Stern + Flecken (Fohlen)
    float n = fbm3(P*uPatScale + vec3(uSeed));
    m = smoothstep(0.58, 0.6, n);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, uPatColor, clamp(m,0.0,1.0) * vPat.x);
  diffuseColor.rgb *= uTint;
  // Haarstraehnen (gemeisselte Maehne)
  float st = vnoise(vec3(P.x*55.0, P.y*7.0 + P.z*7.0, P.z*55.0) + vec3(uSeed));
  diffuseColor.rgb *= 1.0 - uHairStreak*vPat.y*smoothstep(0.35, 0.85, st);
  // Fell: feine Haare in Wuchsrichtung, dazu weiche Farbwolken
  if (uFur > 0.0) {
    float leg = smoothstep(0.95, 0.7, P.y / max(uFur, 0.2));
    vec3 q = mix(vec3(P.x*330.0, (P.y*0.9 + P.z*0.42)*330.0, (P.z*0.9 - P.y*0.42)*30.0), vec3(P.x*330.0, P.y*30.0, P.z*330.0), leg);
    float ff = 1.0 - smoothstep(0.5, 1.6, fwidth(P.x*330.0) + fwidth(P.y*330.0) + fwidth(P.z*330.0)*0.5);
    float h1 = vnoise(q + uSeed), h2 = vnoise(q*0.45 + 7.0);
    diffuseColor.rgb *= 1.0 + ((h1 - 0.5)*0.24 + (h2 - 0.5)*0.12) * ff;
    float cloud = fbm3(P*3.1 + uSeed*1.7);
    diffuseColor.rgb *= 0.90 + 0.22*cloud;
  }
  // Schmutz
  float dn = fbm3(P*5.0 + vec3(7.0 + uSeed));
  float low = smoothstep(1.4, 0.2, P.y);
  float dm = uDirt * smoothstep(0.42, 0.55, dn + low*0.25) * (1.0 - vPat.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085,0.055,0.03) + 0.05*dn, dm*0.8);
  // Jeans: ausgewaschene Faeden
  float den = clamp(1.0 - abs(vPat.z - 2.0), 0.0, 1.0);
  if (den > 0.01) diffuseColor.rgb *= mix(1.0, 0.86 + 0.3*vnoise(vec3(P.x*260.0 + P.y*260.0, P.y*30.0, P.z*260.0 + P.y*260.0)), den);
  // Wolle: melierte Noppen
  float wool = clamp(1.0 - abs(vPat.z - 4.0), 0.0, 1.0);
  if (wool > 0.01) { float wf = 1.0 - smoothstep(0.4, 1.2, fwidth(P.x*170.0) + fwidth(P.y*170.0)); diffuseColor.rgb *= mix(1.0, 0.8 + 0.4*mix(0.5, vnoise(P*170.0), wf) , wool) * (1.0 + (vnoise(P*22.0) - 0.5)*0.12*wool); }
  // gemalte Schattierung in Vertiefungen (leicht warm, wie Farbe in Ritzen)
  float occ = smoothstep(0.0, 1.0, vOcc);
  diffuseColor.rgb *= mix(vec3(1.0), uOccColor, occ*uOccAmt);
}
`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // gemeisselte Haarrillen in Maehne und Schweif
  float hw = vPat.y;
  if (uFur > 0.0) {
    vec3 P = vObjPos;
    float leg = smoothstep(0.95, 0.7, P.y / max(uFur, 0.2));
    vec3 q = mix(vec3(P.x*330.0, (P.y*0.9 + P.z*0.42)*330.0, (P.z*0.9 - P.y*0.42)*30.0), vec3(P.x*330.0, P.y*30.0, P.z*330.0), leg);
    float ff = 1.0 - smoothstep(0.5, 1.6, fwidth(P.x*330.0) + fwidth(P.y*330.0) + fwidth(P.z*330.0)*0.5);
    float bh = vnoise(q + uSeed) * 0.00045 * ff * min(uFur, 1.0);
    // Muskelspiel und Adern: ganz flache, breite Wölbungen
    bh += (vnoise(P*vec3(9.0, 12.0, 10.0) + uSeed) - 0.5) * 0.0032;
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2));
  }
  float knit = clamp(1.0 - abs(vPat.z - 1.0), 0.0, 1.0);
  float den = clamp(1.0 - abs(vPat.z - 2.0), 0.0, 1.0);
  if (hw > 0.01 || vPat.z > 0.01) {
    vec3 P = vObjPos;
    float hf = 1.0 - smoothstep(0.4, 1.0, fwidth(P.x*90.0) + fwidth(P.z*90.0));
    float bh = vnoise(vec3(P.x*90.0, P.y*9.0 + P.z*9.0, P.z*90.0) + vec3(uSeed)) * hw * 0.012 * hf;
    // Strickmaschen (Reihen mit V-Form) und Jeans-Koeper (Diagonalen)
    float ku = (P.x + P.z*0.8)*260.0, kv = P.y*210.0;
    // nur zeigen, wenn eine Masche mehrere Pixel gross ist (sonst Flimmern)
    float kf = 1.0 - smoothstep(0.2, 0.5, fwidth(kv) + fwidth(ku)*0.5);
    bh += (0.5 + 0.5*sin(6.2832*(kv + abs(fract(ku) - 0.5)*1.3))) * knit * 0.0005 * kf;
    // weiche Stofffalten
    float cl = clamp(vPat.z, 0.0, 1.0);
    bh += (vnoise(vec3(P.x*38.0, P.y*11.0, P.z*38.0) + vec3(uSeed)) - 0.5) * cl * 0.0035;
    float woolN = clamp(1.0 - abs(vPat.z - 4.0), 0.0, 1.0), puff = clamp(1.0 - abs(vPat.z - 5.0), 0.0, 1.0);
    bh += vnoise(P*170.0) * woolN * 0.0011 * (1.0 - smoothstep(0.4, 1.2, fwidth(P.x*170.0) + fwidth(P.y*170.0)));
    // Steppjacke: kleine Knitter, die von den Nähten ausgehen
    bh += (vnoise(vec3(P.x*75.0, P.y*26.0, P.z*75.0)) - 0.5) * puff * 0.0026;
    float dph = (P.x + P.z)*170.0 + P.y*170.0;
    bh += (0.5 + 0.5*sin(6.2832*dph)) * den * 0.0008 * (1.0 - smoothstep(0.2, 0.5, fwidth(dph)));
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
    float det = dot(sx, r1);
    vec3 grad = sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2);
    normal = normalize(abs(det) * normal - grad);
  }
}`)
      .replace('#include <lights_physical_pars_fragment>', o.sss ? `#include <lights_physical_pars_fragment>
void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  float wrap = saturate((nl + 0.5) / 1.5) - saturate(nl);
  float scatter = wrap * (1.0 - saturate(nl) * 0.5);
  reflectedLight.directDiffuse += directLight.color * scatter * uSSS * material.diffuseColor * 0.55;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin` : '#include <lights_physical_pars_fragment>')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.4, clamp(1.0 - abs(vPat.z - 5.0), 0.0, 1.0));
roughnessFactor = mix(roughnessFactor, 0.15, uWet);
roughnessFactor = mix(roughnessFactor, 0.95, uDirt*0.5*(1.0-vPat.y));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uGlow * 0.6 + vec3(1.0,0.85,0.4)*uGlow*0.15;`);
  };
  mat.customProgramCacheKey = () => 'toy6' + (o.sss ? 's' : '');
  return mat;
}
