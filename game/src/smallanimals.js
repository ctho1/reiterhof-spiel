// Hund, Katze, Kaninchen und Huhn: Körper aus Querschnitten (wie das Pferd), mit Gelenken, Pfoten und Gesichtern.
// Alle Maße hängen an R (Rumpfradius), L (halbe Rumpflänge) und legH (Beinlänge).
import * as THREE from 'three';
import { SDFShape } from './sdf.js';

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (pts, k) => pts.map(([t, v]) => [t, v * k]);
const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

// Hinsetzen: Rumpf kippen, Vorderbeine senkrecht lassen, Hinterbeine einklappen (Winkel für Dog.animate)
function sitPose(cy, f1, h1, h2, rump) {
  const y1 = f1[1] - cy, z1 = f1[2], yh = h1[1] - cy, zh = h1[2];
  let th = 0, dy = 0, y = 1;
  for (; th < 0.95 && y > rump; th += 0.01) { dy = y1 * (1 - Math.cos(th)) - z1 * Math.sin(th); y = cy + dy + yh * Math.cos(th) + zh * Math.sin(th); }
  const ty = h2[1] - h1[1], tz = h2[2] - h1[2], A = Math.hypot(ty, tz), al = Math.atan2(tz, ty);
  const phi = Math.acos(THREE.MathUtils.clamp((h2[1] - y) / A, -1, 1)) - al;
  return { th, dy, hip: phi + th, knee: -phi };
}

function quadruped(o, coat) {
  const s = new SDFShape(), cat = o.cat;
  const legH = o.legH ?? 0.3, R = o.bodyR ?? 0.14, L = o.bodyL ?? 0.2;
  const cy = legH + R * (cat ? 0.8 : 0.85), C = coat.body, B = { color: C, pat: 1 };
  // ---------- Rumpf ----------
  const z0 = -L - R * 0.78, len = 2 * L + R * 1.72, fl = o.fluffyTail ? 1.12 : 1;
  const T = cat ? { top: [[0, 0.1], [0.06, 0.5], [0.2, 0.84], [0.45, 0.80], [0.68, 0.84], [0.85, 0.74], [0.95, 0.45], [1, 0.1]], bot: [[0, -0.1], [0.07, -0.45], [0.2, -0.62], [0.42, -0.80], [0.62, -0.80], [0.82, -0.72], [0.94, -0.45], [1, -0.1]], wid: [[0, 0.1], [0.07, 0.44], [0.2, 0.68], [0.45, 0.76], [0.68, 0.66], [0.85, 0.58], [0.95, 0.36], [1, 0.1]] }
    : { top: [[0, 0.1], [0.06, 0.5], [0.2, 0.80], [0.45, 0.76], [0.68, 0.90], [0.84, 0.86], [0.95, 0.5], [1, 0.1]], bot: [[0, -0.1], [0.07, -0.42], [0.2, -0.50], [0.38, -0.58], [0.58, -0.90], [0.74, -1.02], [0.90, -0.80], [1, -0.2]], wid: [[0, 0.1], [0.07, 0.44], [0.2, 0.68], [0.42, 0.66], [0.66, 0.80], [0.84, 0.72], [0.95, 0.46], [1, 0.12]] };
  s.add({ t: 'loft', o: [0, cy, z0], ax: [0, 0, 1], up: [0, 1, 0], len, top: mul(T.top, R), bot: mul(T.bot, R), wid: mul(T.wid, R * fl), k: 0, ...B, bone: 'body' });
  // ---------- Hals und Kopf ----------
  const hp = cat ? [0, cy + R * 1.30, L + R * 1.35] : [0, cy + R * 1.62, L + R * 1.02], q = cat ? 0.92 : o.head ?? 1;
  s.add({ t: 'cone', a: [0, cy + R * 0.12, L + R * 0.22], b: add3(hp, [0, -R * 0.12, -R * 0.12]), r1: R * (cat ? 0.58 : 0.66) * fl, r2: R * (cat ? 0.46 : 0.47) * fl, k: R * 0.4, ...B, bone: 'head' });
  s.add({ t: 'ell', c: hp, r: cat ? [R * 0.74, R * 0.62, R * 0.66] : [R * 0.58 * q, R * 0.54 * q, R * 0.66 * q], k: R * 0.22, ...B, bone: 'head' });
  const eyes = [], nose = coat.nose ?? (cat ? 0xc87a78 : 0x171212), dark = coat.lip ?? (cat ? 0x8a5a50 : 0x2a1d1a);
  let tip;
  if (cat) {
    for (const sx of [-1, 1]) {
      s.add({ t: 'sph', c: add3(hp, [sx * R * 0.40, -R * 0.12, R * 0.22]), r: R * 0.34, k: R * 0.18, ...B, bone: 'head' });                          // Backen
      s.add({ t: 'ell', c: add3(hp, [sx * R * 0.13, -R * 0.20, R * 0.62]), r: [R * 0.17, R * 0.13, R * 0.15], k: R * 0.08, color: coat.snout ?? 0xf6efe6, bone: 'head', pat: 0 }); // Schnurrhaarkissen
      s.add({ t: 'cone', a: add3(hp, [sx * R * 0.42, R * 0.38, -R * 0.02]), b: add3(hp, [sx * R * 0.60, R * 1.02, -R * 0.04]), r1: R * 0.27, r2: R * 0.045, k: R * 0.10, color: coat.ear ?? C, bone: 'head', pat: 0 }); // Ohren
      s.paint({ t: 'cone', a: add3(hp, [sx * R * 0.46, R * 0.50, R * 0.24]), b: add3(hp, [sx * R * 0.58, R * 0.84, R * 0.10]), r1: R * 0.14, r2: R * 0.04, color: 0xd9a49a, soft: 0.004, pat: 0 });
      const d = unit(sx * 0.50, 0.12, 0.86);
      eyes.push({ pos: s.surfacePoint(add3(hp, [sx * R * 0.10, R * 0.06, 0]), d, 0.4), dir: d, r: R * 0.142 });
    }
    s.add({ t: 'ell', c: add3(hp, [0, -R * 0.34, R * 0.52]), r: [R * 0.13, R * 0.09, R * 0.13], k: R * 0.07, color: coat.snout ?? 0xf6efe6, bone: 'head', pat: 0 });
    s.add({ t: 'ell', c: add3(hp, [0, -R * 0.08, R * 0.73]), r: [R * 0.075, R * 0.05, R * 0.05], k: R * 0.02, color: nose, bone: 'head', pat: 0 });
    tip = add3(hp, [0, -R * 0.1, R * 0.75]);
  } else {
    // Schnauze: Stirnabsatz, Nasenrücken, Lefzen
    const ml = R * 1.02 * (o.snout ?? 1), ax = unit(0, -0.16, 1), up = [0, ax[2], -ax[1]], mo = add3(hp, [0, -R * 0.12, R * 0.26]);
    s.add({ t: 'loft', o: mo, ax, up, len: ml, top: mul([[0, 0.40], [0.30, 0.25], [0.55, 0.18], [0.9, 0.16], [1, 0.05]], R * q), bot: mul([[0, -0.32], [0.35, -0.30], [0.75, -0.25], [0.94, -0.19], [1, -0.08]], R * q), wid: mul([[0, 0.44], [0.32, 0.30], [0.75, 0.25], [0.94, 0.19], [1, 0.07]], R * q), k: R * 0.12, color: coat.snout ?? C, bone: 'head', pat: 0 });
    tip = add3(mo, [0, ax[1] * ml + R * 0.09, ax[2] * ml]);
    s.add({ t: 'ell', c: tip, r: [R * 0.135 * q, R * 0.10 * q, R * 0.10 * q], k: R * 0.03, color: nose, bone: 'head', pat: 0 });
    for (const sx of [-1, 1]) {
      s.add({ t: 'sph', c: add3(hp, [sx * R * 0.25, R * 0.26, R * 0.36]), r: R * 0.19 * q, k: R * 0.14, ...B, bone: 'head' });                        // Brauen
      // Hängeohren: breit angesetzt, unten rund
      const eb = add3(hp, [sx * R * 0.50 * q, R * 0.34 * q, -R * 0.08]);
      s.add({ t: 'ell', c: eb, r: [R * 0.13, R * 0.15, R * 0.26], k: R * 0.12, color: coat.ear ?? C, bone: 'head', pat: coat.earPat ?? 0 });
      s.add({ t: 'ell', c: add3(eb, [sx * R * 0.13, -R * 0.42, R * 0.05]), r: [R * 0.095, R * 0.50, R * 0.30], rot: [-0.12, 0, sx * 0.14], k: R * 0.07, color: coat.ear ?? C, bone: 'head', pat: coat.earPat ?? 0 });
      s.paint({ t: 'cap', a: add3(mo, [sx * R * 0.30, -R * 0.16 + ax[1] * ml * 0.15, ml * 0.15]), b: add3(mo, [sx * R * 0.10, -R * 0.10 + ax[1] * ml, ml * 0.98]), r: R * 0.028, color: dark, soft: 0.003, pat: 0 }); // Maul
      const d = unit(sx * 0.50, 0.16, 0.85);
      eyes.push({ pos: s.surfacePoint(add3(hp, [sx * R * 0.12, R * 0.10, R * 0.1]), d, 0.4), dir: d, r: R * 0.108 });
    }
  }
  // dunkler Lidrand
  for (const e of eyes) s.paint({ t: 'sph', c: e.pos, r: e.r * 1.22, color: dark, soft: 0.004, pat: 0 });
  // ---------- Schwanz ----------
  const tb = [0, cy + R * 0.42, -L - R * 0.58];
  const tl = cat ? [[0, 0, 0], [0, -0.10, -0.85], [0, 0.25, -1.75], [0, 1.05, -2.35], [0, 1.95, -2.35]] : [[0, 0, 0], [0, 0.12, -0.55], [0, 0.55, -1.05], [0, 1.15, -1.30]];
  const tr = cat ? [0.20, 0.17, 0.155, 0.15, 0.11] : o.fluffyTail ? [0.22, 0.30, 0.32, 0.12] : [0.19, 0.15, 0.10, 0.05];
  for (let i = 0; i < tl.length - 1; i++) s.add({ t: 'cone', a: add3(tb, tl[i].map((v) => v * R)), b: add3(tb, tl[i + 1].map((v) => v * R)), r1: tr[i] * R, r2: tr[i + 1] * R, k: R * 0.10, color: i === tl.length - 2 && coat.tailTip ? coat.tailTip : coat.tail ?? C, bone: 'tail1', pat: coat.tail ? 0 : 1 });
  // ---------- Beine ----------
  const bones = [{ name: 'body', parent: 'root', pos: [0, cy, 0] }, { name: 'head', parent: 'body', pos: [0, cy + R * 0.4, L + R * 0.35] }, { name: 'tail1', parent: 'body', pos: tb }];
  const lk = cat ? 0.86 : 1, P = coat.paw ?? C, pp = coat.paw ? 0 : 1;
  let F1, H1, H2;
  for (const sx of [-1, 1]) {
    const S = sx < 0 ? 'L' : 'R', x = sx * R * 0.46;
    const f1 = [x, cy - R * 0.25, L + R * 0.32], f2 = [x, legH * 0.52, L + R * 0.16], fw = [x, legH * 0.20, L + R * 0.24];
    s.add({ t: 'ell', c: [sx * R * 0.48, cy - R * 0.02, L + R * 0.20], r: [R * 0.26, R * 0.58, R * 0.40], rot: [0.3, 0, 0], k: R * 0.30, ...B, bone: 'f' + S + '1' }); // Schulter
    s.add({ t: 'cone', a: f1, b: f2, r1: R * 0.32 * lk, r2: R * 0.21 * lk, k: R * 0.25, ...B, bone: 'f' + S + '1' });
    s.add({ t: 'cone', a: f2, b: fw, r1: R * 0.205 * lk, r2: R * 0.155 * lk, k: R * 0.08, color: C, pat: 1, bone: 'f' + S + '2' });
    s.add({ t: 'cone', a: fw, b: [x, R * 0.18, L + R * 0.30], r1: R * 0.155 * lk, r2: R * 0.165 * lk, k: R * 0.05, color: P, pat: pp, bone: 'f' + S + '2' });
    const h1 = [x, cy + R * 0.02, -L - R * 0.10], h2 = [sx * R * 0.52, legH * 0.60, -L + R * 0.30], hk = [x, legH * 0.33, -L - R * 0.58], hf = [x, R * 0.18, -L - R * 0.40];
    s.add({ t: 'ell', c: [sx * R * 0.46, cy - R * 0.18, -L - R * 0.02], r: [R * 0.30, R * 0.66, R * 0.54], rot: [-0.25, 0, 0], k: R * 0.28, ...B, bone: 'h' + S + '1' }); // Keule
    s.add({ t: 'cone', a: h1, b: h2, r1: R * 0.36 * lk, r2: R * 0.23 * lk, k: R * 0.20, ...B, bone: 'h' + S + '1' });
    s.add({ t: 'cone', a: h2, b: hk, r1: R * 0.23 * lk, r2: R * 0.13 * lk, k: R * 0.12, ...B, bone: 'h' + S + '2' });
    s.add({ t: 'cone', a: hk, b: hf, r1: R * 0.135 * lk, r2: R * 0.15 * lk, k: R * 0.05, color: P, pat: pp, bone: 'h' + S + '2' });
    // Pfoten mit Zehen
    for (const [c, bn] of [[[x, 0, L + R * 0.38], 'f' + S + '2'], [[x, 0, -L - R * 0.30], 'h' + S + '2']]) {
      s.add({ t: 'ell', c: add3(c, [0, R * 0.13, 0]), r: [R * 0.20 * lk, R * 0.125, R * 0.24 * lk], k: R * 0.08, color: P, bone: bn, pat: 0 });
      for (const i of [-1.5, -0.5, 0.5, 1.5]) s.add({ t: 'ell', c: add3(c, [i * R * 0.092 * lk, R * 0.10, R * (0.25 - Math.abs(i) * 0.035) * lk]), r: [R * 0.062, R * 0.085, R * 0.11], k: R * 0.022, color: P, bone: bn, pat: 0 });
    }
    bones.push({ name: 'f' + S + '1', parent: 'body', pos: f1 }, { name: 'f' + S + '2', parent: 'f' + S + '1', pos: f2 }, { name: 'h' + S + '1', parent: 'body', pos: h1 }, { name: 'h' + S + '2', parent: 'h' + S + '1', pos: h2 });
    F1 = f1; H1 = h1; H2 = h2;
  }
  // ---------- Abzeichen ----------
  if (coat.chest) s.paint({ t: 'ell', c: [0, cy - R * 0.05, L + R * 0.95], r: [R * 0.40, R * 1.0, R * 0.55], color: coat.chest, soft: R * 0.12, pat: 0 });
  if (coat.blaze) { s.paint({ t: 'cap', a: add3(hp, [0, R * 0.55, R * 0.30]), b: add3(tip, [0, R * 0.12, -R * 0.25]), r: R * 0.10, color: coat.blaze, soft: R * 0.06, pat: 0 }); s.paint({ t: 'sph', c: add3(tip, [0, -R * 0.14, -R * 0.14]), r: R * 0.27, color: coat.blaze, soft: R * 0.06, pat: 0 }); s.paint({ t: 'ell', c: tip, r: [R * 0.15, R * 0.11, R * 0.12], color: nose, soft: 0.003, pat: 0 }); }
  if (coat.cheeks) for (const sx of [-1, 1]) { s.paint({ t: 'sph', c: add3(hp, [sx * R * 0.46, -R * 0.22, R * 0.36]), r: R * 0.24, color: coat.cheeks, soft: R * 0.08, pat: 0 }); s.paint({ t: 'sph', c: add3(eyes[sx < 0 ? 0 : 1].pos, [0, R * 0.21, 0]), r: R * 0.075, color: coat.cheeks, soft: 0.005, pat: 0 }); }
  if (coat.collar) s.add({ t: 'tor', c: [0, cy + R * 0.86, L + R * 0.62], R: R * 0.50, r: R * 0.075, rot: [0.5, 0, 0], k: 0.004, color: coat.collar, bone: 'head', pat: 0 });
  return { shape: s, bones, eyes, iris: coat.iris ?? (cat ? 0x8fae3c : 0x3a1d0c), slit: cat, meta: { cy, R, L, legH, height: hp[1] + R, tip, sit: sitPose(cy, F1, H1, H2, R * 0.72) } };
}
export const dogShape = (o, coat) => quadruped(o, coat);
export const catShape = (o, coat) => quadruped({ legH: 0.185, bodyR: 0.088, bodyL: 0.115, ...o, cat: true }, coat);

// ===================== KANINCHEN =====================
export function rabbitShape(o, coat) {
  const s = new SDFShape(), C = coat.body, R = 0.1, B = { color: C, pat: 1 };
  s.add({ t: 'loft', o: [0, R, -R * 1.45], ax: [0, 0, 1], up: [0, 1, 0], len: R * 2.75, top: mul([[0, 0.15], [0.10, 0.72], [0.30, 1.12], [0.50, 1.10], [0.75, 0.80], [0.92, 0.5], [1, 0.1]], R), bot: mul([[0, -0.3], [0.1, -0.78], [0.3, -0.9], [0.6, -0.72], [0.85, -0.5], [1, -0.1]], R), wid: mul([[0, 0.1], [0.10, 0.62], [0.30, 0.94], [0.52, 0.86], [0.78, 0.60], [0.93, 0.36], [1, 0.08]], R), k: 0, ...B, bone: 'body' });
  const hp = [0, R * 1.98, R * 1.12];
  s.add({ t: 'cone', a: [0, R * 1.2, R * 0.55], b: hp, r1: R * 0.62, r2: R * 0.42, k: R * 0.4, ...B, bone: 'head' });
  s.add({ t: 'ell', c: hp, r: [R * 0.50, R * 0.52, R * 0.66], rot: [0.25, 0, 0], k: R * 0.18, ...B, bone: 'head' });
  for (const sx of [-1, 1]) {
    s.add({ t: 'sph', c: add3(hp, [sx * R * 0.24, -R * 0.20, R * 0.26]), r: R * 0.27, k: R * 0.16, ...B, bone: 'head' });
    s.add({ t: 'sph', c: add3(hp, [sx * R * 0.10, -R * 0.20, R * 0.60]), r: R * 0.135, k: R * 0.08, color: coat.snout ?? 0xf3ece2, bone: 'head', pat: 0 });
  }
  s.add({ t: 'ell', c: add3(hp, [0, -R * 0.10, R * 0.71]), r: [R * 0.075, R * 0.045, R * 0.045], k: R * 0.02, color: 0xcf8a8c, bone: 'head', pat: 0 });
  for (const sx of [-1, 1]) {
    // lange Löffel mit rosa Innenseite
    const eb = add3(hp, [sx * R * 0.24, R * 0.40, -R * 0.22]);
    s.add({ t: 'cone', a: eb, b: add3(eb, [sx * R * 0.06, R * 0.35, -R * 0.08]), r1: R * 0.13, r2: R * 0.13, k: R * 0.08, color: coat.ear ?? C, bone: 'head', pat: 0 });
    s.add({ t: 'ell', c: add3(eb, [sx * R * 0.15, R * 0.86, -R * 0.24]), r: [R * 0.21, R * 0.68, R * 0.085], rot: [-0.26, sx * 0.35, sx * -0.14], k: R * 0.05, color: coat.ear ?? C, bone: 'head', pat: 0 });
    s.paint({ t: 'ell', c: add3(eb, [sx * R * 0.17, R * 0.86, -R * 0.13]), r: [R * 0.12, R * 0.52, R * 0.085], rot: [-0.26, sx * 0.35, sx * -0.14], color: 0xe3b0a8, soft: 0.004, pat: 0 });
    // Vorderpfoten, Keulen, lange Hinterfüße
    s.add({ t: 'cone', a: [sx * R * 0.34, R * 0.95, R * 0.75], b: [sx * R * 0.30, R * 0.16, R * 1.0], r1: R * 0.24, r2: R * 0.13, k: R * 0.15, ...B, bone: 'body' });
    s.add({ t: 'ell', c: [sx * R * 0.30, R * 0.12, R * 1.10], r: [R * 0.13, R * 0.11, R * 0.20], k: R * 0.06, color: C, bone: 'body', pat: 0 });
    s.add({ t: 'ell', c: [sx * R * 0.62, R * 0.72, -R * 0.55], r: [R * 0.36, R * 0.66, R * 0.72], rot: [0.35, 0, 0], k: R * 0.14, ...B, bone: 'body' });
    s.add({ t: 'cap', a: [sx * R * 0.66, R * 0.15, -R * 0.75], b: [sx * R * 0.66, R * 0.12, R * 0.22], r: R * 0.135, k: R * 0.08, color: C, bone: 'body', pat: 0 });
  }
  s.add({ t: 'sph', c: [0, R * 1.0, -R * 1.52], r: R * 0.34, k: R * 0.12, color: 0xffffff, bone: 'body', pat: 0 });
  const eyes = [];
  for (const sx of [-1, 1]) { const d = unit(sx * 0.88, 0.18, 0.42); eyes.push({ pos: s.surfacePoint(add3(hp, [0, R * 0.08, R * 0.12]), d, 0.3), dir: d, r: R * 0.135 }); }
  for (const e of eyes) s.paint({ t: 'sph', c: e.pos, r: e.r * 1.25, color: coat.lip ?? (C === 0xf4f2ee ? 0xd8b8ae : 0xc9a988), soft: 0.004, pat: 0 });
  return { shape: s, bones: [{ name: 'body', parent: 'root', pos: [0, R, 0] }, { name: 'head', parent: 'body', pos: [0, R * 1.6, R * 0.7] }], eyes, iris: 0x2a1408, meta: { height: R * 3 } };
}

// ===================== HUHN =====================
export function chickenShape(o, coat) {
  const s = new SDFShape(), C = coat.body, R = 0.11, cy = 0.16, y0 = cy + R, W = coat.wing ?? C, TL = coat.tail ?? C, red = 0xc9241f, leg = 0xd9962c;
  // Rumpf: volle Brust, Sattel steigt zum Schwanz an
  s.add({ t: 'loft', o: [0, y0, -R * 1.25], ax: [0, 0, 1], up: [0, 1, 0], len: R * 2.6, top: mul([[0, 0.95], [0.12, 0.98], [0.32, 0.72], [0.55, 0.78], [0.78, 0.95], [0.92, 0.6], [1, 0.1]], R), bot: mul([[0, 0.35], [0.12, -0.1], [0.32, -0.72], [0.55, -0.98], [0.78, -0.78], [0.92, -0.42], [1, -0.05]], R), wid: mul([[0, 0.12], [0.12, 0.42], [0.32, 0.78], [0.55, 0.86], [0.78, 0.68], [0.92, 0.4], [1, 0.08]], R), k: 0, color: C, bone: 'body', pat: 0 });
  // Schwanzfächer aus einzelnen Federn
  for (let i = -2; i <= 2; i++) for (const row of [0, 1]) {
    const a = i * 0.20, h = 1.0 - Math.abs(i) * 0.13 - row * 0.22;
    s.add({ t: 'ell', c: [Math.sin(a) * R * 0.75, y0 + R * (1.18 + h * 0.28) - row * R * 0.22, -R * (1.34 + row * 0.16)], r: [R * 0.17, R * 0.72 * h, R * 0.075], rot: [-0.62 - row * 0.28, 0, -a * 0.9], k: R * 0.05, color: TL, bone: 'body', pat: 0 });
  }
  // Hals mit Behang, Kopf
  const hp = [0, cy + R * 2.62, R * 1.12];
  s.add({ t: 'cone', a: [0, y0 + R * 0.35, R * 0.72], b: add3(hp, [0, -R * 0.1, -R * 0.06]), r1: R * 0.62, r2: R * 0.29, k: R * 0.35, color: C, bone: 'head', pat: 0 });
  s.add({ t: 'ell', c: hp, r: [R * 0.31, R * 0.33, R * 0.38], k: R * 0.12, color: C, bone: 'head', pat: 0 });
  s.add({ t: 'cone', a: add3(hp, [0, -R * 0.02, R * 0.28]), b: add3(hp, [0, -R * 0.13, R * 0.68]), r1: R * 0.125, r2: R * 0.025, k: R * 0.03, color: 0xe0a53a, bone: 'head', pat: 0 });
  // gezackter Kamm, Kehllappen, rotes Gesicht
  s.add({ t: 'ell', c: add3(hp, [0, R * 0.34, 0]), r: [R * 0.065, R * 0.15, R * 0.40], k: R * 0.03, color: red, bone: 'head', pat: 0 });
  for (let i = 0; i < 5; i++) { const z = 0.30 - i * 0.17, h = [0.16, 0.26, 0.30, 0.25, 0.14][i]; s.add({ t: 'cone', a: add3(hp, [0, R * 0.40, R * z]), b: add3(hp, [0, R * (0.44 + h), R * (z - 0.05)]), r1: R * 0.085, r2: R * 0.035, k: R * 0.03, color: red, bone: 'head', pat: 0 }); }
  for (const sx of [-1, 1]) {
    s.add({ t: 'ell', c: add3(hp, [sx * R * 0.08, -R * 0.42, R * 0.33]), r: [R * 0.06, R * 0.20, R * 0.10], k: R * 0.03, color: red, bone: 'head', pat: 0 });
    s.paint({ t: 'ell', c: add3(hp, [sx * R * 0.26, R * 0.02, R * 0.16]), r: [R * 0.14, R * 0.15, R * 0.19], color: red, soft: 0.004, pat: 0 });
    // Flügel: drei Lagen Federn
    for (const [y, z, h, l, c] of [[0.12, 0.22, 0.44, 0.62, W], [-0.02, -0.12, 0.36, 0.72, W], [-0.05, -0.50, 0.24, 0.62, TL]]) s.add({ t: 'ell', c: [sx * R * 0.76, y0 + R * y, R * z], r: [R * 0.15, R * h, R * l], rot: [0.16, sx * 0.14, 0], k: R * 0.035, color: c, bone: 'body', pat: 0 });
    const bn = 'leg' + (sx < 0 ? 'L' : 'R'), x = sx * R * 0.36;
    s.add({ t: 'cone', a: [x, cy + R * 0.42, R * 0.05], b: [x, cy - R * 0.25, R * 0.02], r1: R * 0.36, r2: R * 0.13, k: R * 0.15, color: C, bone: bn, pat: 0 });
    s.add({ t: 'cap', a: [x, cy - R * 0.2, R * 0.02], b: [x, 0.02, R * 0.06], r: R * 0.062, k: R * 0.03, color: leg, bone: bn, pat: 0 });
    for (const a of [-0.55, 0, 0.55, Math.PI]) { const l = a > 3 ? 0.30 : 0.52; s.add({ t: 'cone', a: [x, 0.012, R * 0.08], b: [x + Math.sin(a) * R * l, 0.007, R * 0.08 + Math.cos(a) * R * l], r1: R * 0.075, r2: R * 0.05, k: R * 0.03, color: leg, bone: bn, pat: 0 }); }
  }
  const bones = [{ name: 'body', parent: 'root', pos: [0, cy + R, 0] }, { name: 'head', parent: 'body', pos: [0, cy + R * 1.5, R * 0.75] }, { name: 'legL', parent: 'root', pos: [-R * 0.36, cy + R * 0.3, 0] }, { name: 'legR', parent: 'root', pos: [R * 0.36, cy + R * 0.3, 0] }];
  const eyes = [];
  for (const sx of [-1, 1]) { const d = unit(sx, 0.12, 0.28); eyes.push({ pos: s.surfacePoint(add3(hp, [0, R * 0.06, R * 0.08]), d, 0.3), dir: d, r: R * 0.075 }); }
  return { shape: s, bones, eyes, iris: 0xb8641c, meta: { height: hp[1] + R * 0.7 } };
}
