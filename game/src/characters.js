// Spielfiguren: Linda (die Ältere) und Lollo (die Jüngere).
// Linda: grüne Steppjacke mit Schmetterlingsbrosche, Reithose, schwarze Chaps, Metallbrille, lange braune Haare.
// Lollo: senfgelber Wollmantel, Tupfentuch, rosa Hose, Gummistiefel, zwei Zöpfchen, Zahnlücke.
// Aufbau: Körper (Skelett), Kopf (feines Netz) + Gesicht (face.js), Haare (hair.js), Kleinteile, Reithelm.
import * as THREE from 'three';
import { SDFShape, meshShape, buildSkinned, makeToyMaterial } from './sdf.js';
import { buildHair, makeHairMaterial, HairSway } from './hair.js';
import { buildFace, buildGlasses, openFace } from './face.js';
import { baked, hash } from './bake.js';
import { LOD } from './detail.js';

const { smoothstep, lerp, clamp, damp } = THREE.MathUtils;
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Steppnähte: wölbt eine Grundform in Ringen quer zu ihrer Achse auf (a -> b)
function quilt(shape, def, a, b, pitch, amp) {
  shape.add(def);
  shape.h = hash(shape.h + 'stepp' + [...a, ...b, pitch, amp].map((v) => Math.round(v * 1e4)).join());
  const p = shape.prims[shape.prims.length - 1], f = p.fn, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
  p.fn = (x, y, z) => {
    const s = ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l / pitch, q = (s - Math.round(s)) * pitch / (amp * 1.55);   // Abstand zur Naht
    return f(x, y, z) - amp * (1 - Math.exp(-q * q));
  };
  p.br += amp;
}

// ---------------------------------------------------------------------------
function girlDef(c) {
  const H = c.height, y = (v) => v * H, P = c.prop, SK = c.skin;
  const body = new SDFShape(), head = new SDFShape(), skull = new SDFShape(), hands = [new SDFShape(), new SDFShape()];
  const shX = y(P.shX), legX = y(P.legX);
  // Arme und Beine werden in A-Haltung modelliert (Abstand zum Rumpf), sonst verschmelzen Ärmel und Jacke
  // und ziehen sich beim Bewegen lang. Die Animation gleicht den Winkel aus.
  const AA = c.armA, LA = c.legA;
  const rotAbout = (p, piv, th) => {
    const dx = p[0] - piv[0], dy = p[1] - piv[1], cs = Math.cos(th), sn = Math.sin(th);
    return [piv[0] + dx * cs - dy * sn, piv[1] + dx * sn + dy * cs, p[2]];
  };
  const xf = (d, piv, th) => {
    const o = { ...d };
    for (const k of ['a', 'b', 'c']) if (o[k]) o[k] = rotAbout(o[k], piv, th);
    if (['ell', 'box', 'tor'].includes(o.t)) o.rot = o.rot ? [o.rot[0], o.rot[1], o.rot[2] + th] : [0, 0, th];
    return o;
  };
  const limb = (shape, piv, th) => ({
    add: (d) => shape.add(xf(d, piv, th)), paint: (d) => shape.paint(xf(d, piv, th)), cut: (d) => shape.cut(xf(d, piv, th)),
    quilt: (d, a, b, pitch, amp) => quilt(shape, xf(d, piv, th), rotAbout(a, piv, th), rotAbout(b, piv, th), pitch, amp),
    at: (p) => rotAbout(p, piv, th),
  });
  const J0 = {}, J = {};
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R';
    J0['sh' + s] = [sx * shX, y(P.shoulderY - 0.043), -y(0.004)];
    J0['el' + s] = [sx * (shX + y(0.014)), y(P.elbowY), -y(0.012)];
    J0['wr' + s] = [sx * (shX + y(0.022)), y(P.wristY), y(0.004)];
    J0['hip' + s] = [sx * legX, y(P.hipJ), 0];
    J0['kn' + s] = [sx * legX * 0.98, y(P.knee), y(0.006)];
    J0['an' + s] = [sx * legX * 0.96, y(P.ankle), -y(0.008)];
    J['sh' + s] = J0['sh' + s]; J['hip' + s] = J0['hip' + s];
    for (const k of ['el', 'wr']) J[k + s] = rotAbout(J0[k + s], J0['sh' + s], sx * AA);
    for (const k of ['kn', 'an']) J[k + s] = rotAbout(J0[k + s], J0['hip' + s], sx * LA);
  }
  const armL = (sx) => limb(body, J0['sh' + (sx < 0 ? 'L' : 'R')], sx * AA), legL = (sx) => limb(body, J0['hip' + (sx < 0 ? 'L' : 'R')], sx * LA);
  const neckJ = [0, y(P.shoulderY + 0.012), -y(0.01)];
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R';
    c.leg(legL(sx), { sx, y, an: J0['an' + s], kn: J0['kn' + s], hp: J0['hip' + s], lo: 'leg' + s + '2', up: 'leg' + s + '1' });
    c.sleeve(armL(sx), { sx, y, sh: J0['sh' + s], el: J0['el' + s], wr: J0['wr' + s], up: 'arm' + s + '1', lo: 'arm' + s + '2' });
  }
  c.torso(body, { y, P });
  for (const n of ['hips', 'spine', 'chest']) body.boneIndex(n);   // auch Knochen ohne eigene Grundform anmelden

  // ---------- Kopf ----------
  const u = y(P.HH), hc = [0, y(P.chin) + u * 0.5, y(0.006)], F = c.face;
  const f = (x, yy, z) => [hc[0] + x * u, hc[1] + yy * u, hc[2] + z * u];
  const put = (d) => head.add({ color: SK, bone: 'head', ...d });
  put({ t: 'cone', a: [0, y(P.shoulderY - 0.03), -y(0.008)], b: f(0, -0.28, -0.08), r1: y(c.neckR * 1.08), r2: y(c.neckR), k: u * 0.05 });
  const cran = { t: 'ell', c: f(...F.cranC), r: F.cranR.map((v) => v * u), k: u * 0.02 }, jaw = { t: 'ell', c: f(...F.jawC), r: F.jawR.map((v) => v * u), k: u * 0.16 };
  put(cran); put(jaw); skull.add(cran); skull.add(jaw);
  put({ t: 'ell', c: f(0, F.chinY, F.chinZ), r: [F.chinR * u, 0.08 * u, 0.09 * u], k: u * 0.12 });
  put({ t: 'ell', c: f(0, F.mouth.y - 0.01, 0.3), r: [0.13 * u, 0.09 * u, 0.085 * u], k: u * 0.12 });
  const N = F.nose;
  for (const sx of [-1, 1]) {
    put({ t: 'sph', c: f(sx * F.cheekX, F.cheekY, F.cheekZ), r: F.cheekR * u, k: u * 0.13 });
    // Ohr mit Mulde
    put({ t: 'ell', c: f(sx * F.earX, -0.075, -0.05), r: [0.03 * u, 0.088 * u, 0.058 * u], rot: [0.12, -sx * 0.42, -sx * 0.12], k: u * 0.02 });
    // weiche Augenhöhle
    head.cut({ t: 'ell', c: f(sx * F.eyeX, F.eyeY - 0.005, F.eyeZ + 0.2), r: [0.13 * u, 0.085 * u, 0.09 * u], k: u * 0.09 });
  }
  for (const sx of [-1, 1]) head.cut({ t: 'ell', c: f(sx * (F.earX + 0.03), -0.07, -0.03), r: [0.026 * u, 0.055 * u, 0.034 * u], rot: [0.12, -sx * 0.42, -sx * 0.12], k: u * 0.014 });
  put({ t: 'cone', a: f(0, F.eyeY + 0.02, N.bridgeZ), b: f(0, N.tipY + 0.012, N.tipZ - 0.012), r1: N.bridgeR * u, r2: N.bridgeR * 1.15 * u, k: u * 0.07 });
  put({ t: 'ell', c: f(0, N.tipY, N.tipZ), r: [N.tipR * 1.1 * u, N.tipR * 0.92 * u, N.tipR * u], k: u * 0.035 });
  for (const sx of [-1, 1]) put({ t: 'ell', c: f(sx * N.alaX, N.tipY - 0.012, N.tipZ - 0.032), r: [N.alaR * 0.85 * u, N.alaR * u, N.alaR * 1.15 * u], k: u * 0.02 });
  const eyes = [-1, 1].map((sx) => ({ c: f(sx * F.eyeX, F.eyeY, F.eyeZ), re: F.re * u, sx }));

  // ---------- Hände ----------
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R', h = limb(hands[sx < 0 ? 0 : 1], J0['sh' + s], sx * AA), wr = J0['wr' + s], hs = c.handScale, Y = (v) => y(v * hs), bone = 'arm' + s + '2';
    h.add({ t: 'cap', a: add3(wr, [0, y(0.016), 0]), b: add3(wr, [0, -Y(0.012), Y(0.002)]), r: Y(0.015), k: Y(0.006), color: SK, bone });
    h.add({ t: 'box', c: add3(wr, [sx * Y(0.001), -Y(0.031), Y(0.004)]), h: [Y(0.0088), Y(0.022), Y(0.0195)], rad: Y(0.0085), rot: [0.1, 0, -sx * 0.08], k: Y(0.009), color: SK, bone });
    const knY = wr[1] - Y(0.05), fz = [0.0155, 0.0053, -0.005, -0.0145], fl = [0.029, 0.033, 0.031, 0.025];
    for (let i = 0; i < 4; i++) {
      // Finger leicht gekrümmt, wie entspannt
      const a = [wr[0] + sx * Y(0.0015), knY, wr[2] + Y(fz[i] + 0.004)], m = add3(a, [-sx * Y(0.004), -Y(fl[i] * 0.55), Y(0.002)]), b = add3(m, [-sx * Y(0.011), -Y(fl[i] * 0.4), Y(0.002)]), fr = Y(c.fingerR);
      h.add({ t: 'cap', a, b: m, r: fr, k: Y(0.0045), color: SK, bone });
      h.add({ t: 'cone', a: m, b, r1: fr, r2: fr * 0.9, k: Y(0.003), color: SK, bone });
      h.paint({ t: 'sph', c: add3(b, [sx * Y(0.0045), -Y(0.001), 0]), r: fr * 0.8, color: 0xf6cfc6, soft: fr * 0.3, mix: 0.6 });
    }
    const ta = add3(wr, [-sx * Y(0.004), -Y(0.02), Y(0.019)]), tm = add3(ta, [-sx * Y(0.008), -Y(0.015), Y(0.011)]), tb = add3(tm, [-sx * Y(0.005), -Y(0.013), Y(0.003)]);
    h.add({ t: 'cap', a: ta, b: tm, r: Y(c.fingerR * 1.3), k: Y(0.008), color: SK, bone });
    h.add({ t: 'cone', a: tm, b: tb, r1: Y(c.fingerR * 1.15), r2: Y(c.fingerR), k: Y(0.004), color: SK, bone });
  }

  const bones = [
    { name: 'hips', parent: 'root', pos: [0, y(P.hipJ), 0] }, { name: 'spine', parent: 'hips', pos: [0, y(P.waist), 0] },
    { name: 'chest', parent: 'spine', pos: [0, y(P.chest), 0] }, { name: 'head', parent: 'chest', pos: neckJ },
  ];
  for (const s of ['L', 'R']) {
    bones.push({ name: 'arm' + s + '1', parent: 'chest', pos: J['sh' + s] }, { name: 'arm' + s + '2', parent: 'arm' + s + '1', pos: J['el' + s] });
    bones.push({ name: 'leg' + s + '1', parent: 'hips', pos: J['hip' + s] }, { name: 'leg' + s + '2', parent: 'leg' + s + '1', pos: J['kn' + s] });
  }
  return {
    body, head, skull, hands, bones, eyes, u, hc, y, P, J, J0, f, armL, cranC: f(...F.cranC), cranR: F.cranR.map((v) => v * u),
    meta: { headC: hc[1], hr: u * 0.42, height: y(1), hand: y(P.wristY - 0.03), shoulder: y(P.shoulderY), hip: y(P.hipJ), armRest: AA, legRest: LA,
      footLocal: { L: J.anL.map((v, i) => v - J.knL[i]), R: J.anR.map((v, i) => v - J.knR[i]) },
      handLocal: { L: J.wrL.map((v, i) => (v - J.elL[i]) * 1.22), R: J.wrR.map((v, i) => (v - J.elR[i]) * 1.22) } },
  };
}

// Hände, Stiefel ---------------------------------------------------------------
function boot(L, { an, y, bone, col, sole, w = 1, len = 1 }) {
  const add = (d) => L.add({ color: col, bone, ...d }), at = (x, yy, z) => add3(an, [y(x), y(yy), y(z)]);
  add({ t: 'cone', a: at(0, 0.014, 0), b: at(0, -0.02, -0.006), r1: y(0.0305 * w), r2: y(0.031 * w), k: y(0.012) });          // Ferse
  add({ t: 'cone', a: at(0, 0.004, 0.006), b: at(0, -0.023, 0.05 * len), r1: y(0.027 * w), r2: y(0.0265 * w), k: y(0.02) });  // Spann
  add({ t: 'ell', c: at(0, -0.026, 0.055 * len), r: [y(0.0325 * w), y(0.0225), y(0.036)], k: y(0.018) });                      // Kappe
  // Sohle mit kleinem Absatz
  add({ t: 'ell', c: at(0, -0.042, 0.054 * len), r: [y(0.0355 * w), y(0.0105), y(0.0405)], k: y(0.002), color: sole });
  add({ t: 'cone', a: at(0, -0.0425, -0.006), b: at(0, -0.0425, 0.05 * len), r1: y(0.0098), r2: y(0.0098), k: y(0.012), color: sole });
  add({ t: 'ell', c: at(0, -0.041, -0.006), r: [y(0.0335 * w), y(0.0115), y(0.034)], k: y(0.012), color: sole });
}

// ---------------------------------------------------------------------------
export const LINDA = {
  name: 'Linda', scale: 1.35, height: 1.36,
  prop: { HH: 0.196, chin: 0.804, shoulderY: 0.776, chest: 0.69, waist: 0.6, hipJ: 0.5, knee: 0.27, ankle: 0.053, shX: 0.092, legX: 0.046, elbowY: 0.598, wristY: 0.452 },
  cell: 0.0068, headCell: 0.0038, handCell: 0.0031, armA: 0.5, legA: 0.1, neckR: 0.029, handScale: 1, fingerR: 0.0061,
  skin: 0xf0bf9f, lip: 0xcf7470, blush: 0xe88a78, blushAmt: 0.36, brows: 0x5b4030, iris: 0x4a2a16,
  hair: { color: 0x5e4533, tip: 0x8b6a4b, root: 0x3b2a1f },
  glasses: { color: 0xc9b2a8, w: 0.113, h: 0.1, wire: 0.0062 },
  face: {
    cranC: [0, 0.085, -0.05], cranR: [0.345, 0.415, 0.44], jawC: [0, -0.165, 0.06], jawR: [0.283, 0.33, 0.33], chinY: -0.415, chinZ: 0.225, chinR: 0.11,
    cheekX: 0.16, cheekY: -0.17, cheekZ: 0.225, cheekR: 0.115, earX: 0.336,
    eyeX: 0.144, eyeY: -0.045, eyeZ: 0.283, re: 0.098, openW: 0.076, openU: 0.047, openL: 0.037, tilt: 0.1, lash: 1,
    brow: { in: 0.078, out: 0.092, y: 0.088, arch: 0.02, drop: 0.018, th: 0.018 },
    nose: { bridgeZ: 0.345, bridgeR: 0.026, tipY: -0.168, tipZ: 0.42, tipR: 0.037, alaX: 0.031, alaR: 0.022 },
    mouth: { y: -0.275, w: 0.088, w2: 0.112, smile: 0.017, smile2: 0.022, open: 0.062, upper: 0.019, lower: 0.026, puffU: 0.015, puffL: 0.02 },
    teeth: { w: 0.03, h: 0.032, gap: 0.001 },
  },
  helmet: { kind: 'schwarz', shell: 0x23252a, rim: 0x101114, vent: 0x4a4e57 },
  leg(L, { sx, y, an, kn, hp, lo, up }) {
    const T = 0x343a4b, C = 0x1d1e23;
    boot(L, { an, y, bone: lo, col: C, sole: 0x55524e });
    // Chaps bis unters Knie, darüber die Reithose
    L.add({ t: 'cone', a: add3(an, [0, y(0.004), 0]), b: add3(kn, [0, -y(0.07), -y(0.008)]), r1: y(0.0275), r2: y(0.0365), k: y(0.006), color: C, bone: lo });
    L.add({ t: 'cone', a: add3(kn, [0, -y(0.07), -y(0.008)]), b: add3(kn, [0, -y(0.034), -y(0.003)]), r1: y(0.0365), r2: y(0.034), k: y(0.008), color: C, bone: lo });
    L.add({ t: 'tor', c: add3(kn, [0, -y(0.026), -y(0.002)]), R: y(0.0315), r: y(0.0066), k: y(0.007), color: 0x2a2b31, bone: lo });
    L.add({ t: 'cone', a: add3(kn, [0, -y(0.03), 0]), b: kn, r1: y(0.0315), r2: y(0.0335), k: y(0.004), color: T, bone: lo, cloth: 3 });
    L.add({ t: 'sph', c: add3(kn, [0, 0, y(0.003)]), r: y(0.0345), k: y(0.01), color: T, bone: lo, bw: 0.6, cloth: 3 });
    L.add({ t: 'cone', a: kn, b: hp, r1: y(0.034), r2: y(0.0465), k: y(0.012), color: T, bone: up, cloth: 3 });
    // Knieleder und blaue Biese an der Seite (wie auf dem Foto)
    L.paint({ t: 'ell', c: add3(kn, [-sx * y(0.03), y(0.015), 0]), r: [y(0.024), y(0.06), y(0.034)], color: 0x272c39, soft: y(0.003) });
    L.paint({ t: 'cap', a: add3(an, [sx * y(0.034), y(0.03), -y(0.004)]), b: add3(kn, [sx * y(0.042), -y(0.045), -y(0.004)]), r: y(0.0075), color: 0x7f9cc4, soft: y(0.0018) });
  },
  sleeve(A, { y, sh, el, wr, up, lo }) {
    const T = 0x2f9c7c, q = { color: T, cloth: 5 };
    A.quilt({ t: 'cone', a: sh, b: el, r1: y(0.0335), r2: y(0.0295), k: y(0.014), bone: up, ...q }, sh, el, y(0.034), y(0.0046));
    A.quilt({ t: 'cone', a: el, b: add3(wr, [0, y(0.02), 0]), r1: y(0.0295), r2: y(0.0245), k: y(0.008), bone: lo, ...q }, el, wr, y(0.034), y(0.0044));
    A.add({ t: 'cap', a: add3(wr, [0, y(0.02), 0]), b: add3(wr, [0, y(0.01), 0]), r: y(0.0215), k: y(0.004), color: 0x24826a, bone: lo, cloth: 1 });
    A.add({ t: 'cap', a: add3(wr, [0, y(0.014), 0]), b: add3(wr, [0, -y(0.01), 0]), r: y(0.0155), k: y(0.002), color: this.skin, bone: lo });
  },
  torso(s, { y, P }) {
    const T = 0x2f9c7c, o = [0, y(0.488), 0], len = y(0.304), sc = (a) => a.map(([t, v]) => [t, y(v)]);
    s.add({ t: 'ell', c: [0, y(P.hipJ + 0.012), -y(0.006)], r: [y(0.088), y(0.06), y(0.066)], k: y(0.012), color: 0x343a4b, bone: 'hips', cloth: 3 });
    quilt(s, { t: 'loft', o, ax: [0, 1, 0], up: [0, 0, 1], len, k: y(0.02), color: T, cloth: 5, bone: 'chest',
      top: sc([[0, 0.068], [0.12, 0.074], [0.4, 0.071], [0.7, 0.064], [0.88, 0.048], [1, 0.034]]),
      bot: sc([[0, -0.076], [0.12, -0.081], [0.4, -0.066], [0.7, -0.068], [0.88, -0.056], [1, -0.04]]),
      wid: sc([[0, 0.099], [0.12, 0.102], [0.4, 0.089], [0.7, 0.093], [0.82, 0.089], [0.92, 0.07], [1, 0.044]]) }, [0, y(0.492), 0], [0, y(0.8), 0], y(0.0365), y(0.0052));
    s.add({ t: 'loft', o: [0, y(0.476), 0], ax: [0, 1, 0], up: [0, 0, 1], len: y(0.02), k: y(0.004), color: 0x24826a, cloth: 1, bone: 'hips',
      top: sc([[0, 0.066], [1, 0.069]]), bot: sc([[0, -0.074], [1, -0.077]]), wid: sc([[0, 0.099], [1, 0.101]]) });
    // Stehkragen mit Futter
    s.add({ t: 'tor', c: [0, y(0.789), -y(0.004)], R: y(0.036), r: y(0.0125), rot: [0.2, 0, 0], k: y(0.007), color: T, cloth: 5, bone: 'chest' });
    s.add({ t: 'tor', c: [0, y(0.803), -y(0.009)], R: y(0.0365), r: y(0.0105), rot: [0.24, 0, 0], k: y(0.004), color: T, cloth: 5, bone: 'chest' });
  },
  extras(K) { // Reißverschluss, Brosche, Uhr, Taschen
    const { y } = K;
    K.strip(0, y(0.486), y(0.792), y(0.0085), 0x1f7560, y(0.0012)); K.strip(0, y(0.486), y(0.79), y(0.003), 0xb9c4c0, y(0.0032));
    K.ball(K.front(0, y(0.779), y(0.006)), [y(0.0035), y(0.008), y(0.0025)], 0xd3d8d6, 0.8);
    for (const sx of [-1, 1]) K.line([[sx * y(0.05), y(0.585)], [sx * y(0.068), y(0.535)]], y(0.0035), 0x1f7560, y(0.001));
    // Schmetterling
    const b = K.front(-y(0.045), y(0.705), y(0.004)), w = (x, yy, rx, ry, rot, col) => K.ball([b[0] + y(x), b[1] + y(yy), b[2]], [y(rx), y(ry), y(0.0022)], col, 0.9, rot);
    for (const sx of [-1, 1]) { w(sx * 0.0062, 0.004, 0.0062, 0.0042, sx * 0.7, 0x1f9a4c); w(sx * 0.005, -0.004, 0.0045, 0.0034, -sx * 0.6, 0xe9b93a); }
    w(0, 0, 0.0012, 0.007, 0, 0xd9a52c);
    K.band('L', y(0.0125), y(0.0172), y(0.0055), 0xb9dc3a); K.watch('L', y(0.0125), y(0.0185), y(0.0085), 0x17181c);
    K.band('R', y(0.012), y(0.0165), y(0.0022), 0x2fb8a0); K.band('R', y(0.0165), y(0.0165), y(0.0018), 0xe0688f);
  },
  hairStyle(k) { // offen, Scheitel fast mittig, hinter die Schultern fallend
    const { R, C, u, v3, dirOf, over, lock, push, body, dens } = k, part = 0.035;
    const fall = (E, back, side, len, wob) => { // vom Kopf herunter auf den Rücken
      const x1 = side * lerp(0.255, 0.03, back), z1 = -lerp(0.27, 0.36, back), pts = [], seedW = R() * 6;
      for (let i = 1; i <= 7; i++) {
        const t = i / 7, e = t * t * (3 - 2 * t), p = v3(lerp(E.x, C.x + (x1 + wob) * u, e), E.y - len * t, lerp(E.z, C.z + z1 * u, Math.min(1, e * 1.25)));
        p.x += Math.sin(t * 5 + seedW) * 0.008 * u; p.z += Math.cos(t * 4 + seedW) * 0.006 * u;
        push(p, 0.012 * u + 0.03 * u * R() * t, body); pts.push(p);
      }
      return pts;
    };
    const n = Math.round(46 * Math.sqrt(dens)), lays = 3;
    for (const side of [-1, 1]) for (let L = 0; L < lays; L++) for (let i = 0; i < n; i++) {
      const s = Math.min(1, Math.max(0, (i + R()) / n)), th = lerp(41 + (L ? R() * 5 : 0), 158, Math.pow(s, 0.9)), a = v3(0, Math.sin(th * Math.PI / 180), Math.cos(th * Math.PI / 180));
      a.x = side * 0.012 + part; a.normalize();
      const b = dirOf(side, lerp(82, 178, Math.pow(s, 0.8)) + (R() - 0.5) * 3, lerp(-14, -26, s)), lift = (0.012 + 0.017 * L + R() * 0.008) * u;
      const pts = over(a, b, 8, (t) => lift * (0.25 + 0.75 * Math.min(1, t * 3)) + 0.03 * u * Math.sin(Math.min(1, t * 1.15) * Math.PI));
      lock([...pts, ...fall(pts[pts.length - 1], s, side, (1.02 + 0.16 * R() - 0.1 * (1 - s)) * u, (R() - 0.5) * 0.05)], (0.075 + R() * 0.03) * u, { free: 0.5, segs: 21, shade: 0.72 + L * 0.13 + R() * 0.16 });
    }
    // Strähnen vor dem Ohr
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      const a = v3(side * 0.02 + part, 0.7, 0.7).normalize(), b = dirOf(side, 60 + i * 3, 4 + R() * 6), pts = over(a, b, 7, (t) => (0.03 + 0.03 * Math.sin(t * Math.PI)) * u), E = pts[pts.length - 1], l = (0.36 + R() * 0.3) * u;
      for (let j = 1; j <= 5; j++) { const t = j / 5, p = v3(E.x + side * (0.03 * Math.sin(t * 3) - 0.02 * t) * u, E.y - l * t, E.z - (0.03 + 0.1 * t) * u); push(p, 0.012 * u, k.headF); pts.push(p); }
      lock(pts, (0.02 + R() * 0.018) * u, { free: 0.5, segs: 20 });
    }
    flyaways(k, 70);
  },
};

// feine abstehende Härchen
function flyaways({ R, u, v3, over, lock, dirOf, dens }, count, el = 0) {
  for (let i = 0; i < count * dens; i++) {
    const side = R() < 0.5 ? -1 : 1, h = R(), th = (h < 0.4 ? 58 + h * 60 : 112 + (h - 0.4) * 65) * Math.PI / 180, a = v3(side * 0.03, Math.sin(th), Math.cos(th)).normalize(), b = dirOf(side, 70 + R() * 105, el + R() * 40), up = 0.05 + R() * 0.045;
    lock(over(a, b, 7, (t) => (0.03 + up * Math.pow(t, 0.8)) * u), 0.006 * u, { fine: true, free: 0.6, segs: 12, shade: 1.15 });
  }
}

export const LOLLO = {
  name: 'Lollo', scale: 1.0, height: 1.0,
  prop: { HH: 0.238, chin: 0.762, shoulderY: 0.73, chest: 0.645, waist: 0.555, hipJ: 0.45, knee: 0.232, ankle: 0.053, shX: 0.094, legX: 0.05, elbowY: 0.575, wristY: 0.446 },
  cell: 0.0061, headCell: 0.0035, handCell: 0.0027, armA: 0.55, legA: 0.13, neckR: 0.033, handScale: 0.95, fingerR: 0.0072,
  skin: 0xf6c9ab, lip: 0xd97a74, blush: 0xf07f74, blushAmt: 0.5, brows: 0x80603f, iris: 0x472813,
  hair: { color: 0x9a7850, tip: 0xd3b280, root: 0x735537 },
  face: {
    cranC: [0, 0.095, -0.05], cranR: [0.364, 0.405, 0.44], jawC: [0, -0.175, 0.055], jawR: [0.304, 0.312, 0.33], chinY: -0.41, chinZ: 0.22, chinR: 0.115,
    cheekX: 0.165, cheekY: -0.19, cheekZ: 0.215, cheekR: 0.132, earX: 0.346,
    eyeX: 0.146, eyeY: -0.07, eyeZ: 0.277, re: 0.106, openW: 0.081, openU: 0.055, openL: 0.043, tilt: 0.03, lash: 1.1,
    brow: { in: 0.072, out: 0.085, y: 0.1, arch: 0.02, drop: 0.012, th: 0.017 },
    nose: { bridgeZ: 0.325, bridgeR: 0.026, tipY: -0.178, tipZ: 0.408, tipR: 0.039, alaX: 0.031, alaR: 0.022 },
    mouth: { y: -0.28, w: 0.088, w2: 0.112, smile: 0.021, smile2: 0.024, open: 0.068, upper: 0.017, lower: 0.026, puffU: 0.015, puffL: 0.02 },
    teeth: { w: 0.025, h: 0.026, gap: 0.013 },
  },
  helmet: { kind: 'blau', shell: 0x2f86d6, rim: 0xb7dd2f, vent: 0xe4683a },
  leg(L, { y, an, kn, hp, lo, up }) {
    const T = 0xe3a9c0, B = 0x7f90a8;
    boot(L, { an, y, bone: lo, col: 0x566682, sole: 0xd8d6cf, w: 1.16, len: 0.98 });
    // Gummistiefel mit hellerem Schaft und Rand
    L.add({ t: 'cone', a: add3(an, [0, y(0.004), 0]), b: add3(an, [0, y(0.098), y(0.001)]), r1: y(0.0355), r2: y(0.043), k: y(0.006), color: B, bone: lo });
    L.add({ t: 'tor', c: add3(an, [0, y(0.102), y(0.001)]), R: y(0.041), r: y(0.0058), k: y(0.006), color: 0x566682, bone: lo });
    L.add({ t: 'cone', a: add3(an, [0, y(0.09), 0]), b: kn, r1: y(0.037), r2: y(0.0405), k: y(0.004), color: T, bone: lo, cloth: 3 });
    L.add({ t: 'sph', c: add3(kn, [0, 0, y(0.002)]), r: y(0.0412), k: y(0.01), color: T, bone: lo, bw: 0.6, cloth: 3 });
    L.add({ t: 'cone', a: kn, b: hp, r1: y(0.041), r2: y(0.055), k: y(0.012), color: T, bone: up, cloth: 3 });
  },
  sleeve(A, { y, sh, el, wr, up, lo }) {
    const T = 0xe0a024, q = { color: T, cloth: 4 };
    A.add({ t: 'cone', a: sh, b: el, r1: y(0.0375), r2: y(0.0365), k: y(0.016), bone: up, ...q });
    A.add({ t: 'cone', a: el, b: add3(wr, [0, y(0.034), 0]), r1: y(0.0365), r2: y(0.0335), k: y(0.008), bone: lo, ...q });
    A.add({ t: 'cap', a: add3(wr, [0, y(0.016), 0]), b: add3(wr, [0, -y(0.012), 0]), r: y(0.0185), k: y(0.002), color: this.skin, bone: lo });
  },
  torso(s, { y, P }) {
    const T = 0xe0a024, sc = (a) => a.map(([t, v]) => [t, y(v)]);
    s.add({ t: 'ell', c: [0, y(P.hipJ + 0.02), -y(0.004)], r: [y(0.092), y(0.06), y(0.07)], k: y(0.012), color: 0xe3a9c0, bone: 'hips', cloth: 3 });
    // Mantel in A-Form bis zum halben Oberschenkel
    s.add({ t: 'loft', o: [0, y(0.375), 0], ax: [0, 1, 0], up: [0, 0, 1], len: y(0.372), k: y(0.02), color: T, cloth: 4, bone: 'chest',
      top: sc([[0, 0.104], [0.3, 0.094], [0.55, 0.086], [0.78, 0.07], [0.92, 0.05], [1, 0.034]]),
      bot: sc([[0, -0.108], [0.3, -0.092], [0.55, -0.076], [0.78, -0.069], [0.92, -0.056], [1, -0.04]]),
      wid: sc([[0, 0.138], [0.3, 0.116], [0.55, 0.101], [0.78, 0.098], [0.87, 0.087], [0.95, 0.066], [1, 0.045]]) });
    for (const sx of [-1, 1]) s.add({ t: 'box', c: [sx * y(0.064), y(0.478), y(0.083)], h: [y(0.026), y(0.026), y(0.013)], rad: y(0.006), rot: [-0.06, sx * 0.5, 0], k: y(0.003), color: 0xd6961d, bone: 'hips', cloth: 4 });
  },
  extras(K) {
    const { y } = K;
    for (const w of ['L', 'R']) for (let i = 0; i < 9; i++) K.cuff(w, -y(0.041 - i * 0.0045), y(0.0382 - i * 0.0002), y(0.0046), i % 2 ? 0x3d4c74 : 0xf4f1ea, i === 8);
    K.line([[y(0.034), y(0.7)], [y(0.036), y(0.55)], [y(0.038), y(0.385)]], y(0.003), 0xa87212, y(0.0008));
    for (const yy of [0.63, 0.565, 0.5]) for (const sx of [-0.4, 1]) K.ball(K.front(sx * y(0.05) + y(0.004), y(yy), y(0.002)), [y(0.0088), y(0.0088), y(0.004)], 0x2a2420, 0.35);
    for (const sx of [-1, 1]) K.line([[sx * y(0.044), y(0.503)], [sx * y(0.086), y(0.503)]], y(0.004), 0xa87212, y(0.003));
  },
  // Kapuze (geringelt gefüttert) und braunes Tupfentuch, starr an der Brust
  hood(s, { y }) {
    const T = 0xe0a024;
    s.add({ t: 'ell', c: [0, y(0.715), -y(0.082)], r: [y(0.072), y(0.046), y(0.03)], rot: [-0.35, 0, 0], k: y(0.01), color: T, cloth: 4 });
    s.add({ t: 'tor', c: [0, y(0.742), -y(0.03)], R: y(0.062), r: y(0.0135), rot: [0.42, 0, 0], k: y(0.014), color: T, cloth: 4 });
    s.add({ t: 'tor', c: [0, y(0.752), -y(0.024)], R: y(0.053), r: y(0.0105), rot: [0.42, 0, 0], k: y(0.003), color: 0xf4f1ea, cloth: 1 });
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; s.paint({ t: 'box', c: [Math.sin(a) * y(0.053), y(0.752) - Math.cos(a) * y(0.022), -y(0.024) + Math.cos(a) * y(0.049)], h: [y(0.0028), y(0.0155), y(0.0155)], rad: y(0.001), rot: [0, a - Math.PI / 2, 0], color: 0x3d4c74, soft: y(0.001) }); }
  },
  scarf(s, { y }) {
    const B = 0x5b3129, dots = [];
    s.add({ t: 'tor', c: [0, y(0.741), y(0.003)], R: y(0.043), r: y(0.013), rot: [0.3, 0, 0], k: y(0.004), color: B, cloth: 3 });
    s.add({ t: 'ell', c: [0, y(0.722), y(0.058)], r: [y(0.014), y(0.013), y(0.012)], k: y(0.005), color: B, cloth: 3 });
    for (const sx of [-1, 1]) {
      s.add({ t: 'cone', a: [sx * y(0.006), y(0.716), y(0.063)], b: [sx * y(0.03), y(0.662), y(0.083)], r1: y(0.008), r2: y(0.0145), k: y(0.004), color: B, cloth: 3 });
      s.add({ t: 'ell', c: [sx * y(0.034), y(0.648), y(0.086)], r: [y(0.013), y(0.017), y(0.007)], rot: [0, 0, sx * 0.4], k: y(0.006), color: B, cloth: 3 });
      dots.push([sx * 0.012, 0.703, 0.077], [sx * 0.02, 0.688, 0.087], [sx * 0.029, 0.675, 0.094], [sx * 0.026, 0.657, 0.095], [sx * 0.04, 0.66, 0.093], [sx * 0.036, 0.642, 0.094]);
    }
    for (let i = 0; i < 15; i++) { const a = (i / 15) * Math.PI * 2 + 0.2, q = i % 2 ? 0.0045 : -0.004; dots.push([Math.sin(a) * 0.0555, 0.741 - Math.cos(a) * 0.016 + q, 0.003 + Math.cos(a) * 0.053]); }
    for (const d of dots) s.paint({ t: 'sph', c: d.map(y), r: y(0.0047), color: 0xf6efe4, soft: y(0.0011) });
  },
  hairTie: { color: 0xf07fb0 },
  hairStyle(k) { // zwei hohe Zöpfchen mit Mittelscheitel, Löckchen im Gesicht
    const { R, C, u, v3, dirOf, over, lock, push, dens } = k, n = Math.round(50 * Math.sqrt(dens)), Y = v3(0, 1, 0);
    for (const side of [-1, 1]) {
      const g = dirOf(side, 104, -9), G = over(g, g, 1, () => 0.045 * u)[0];
      this.tie[side] = [G.x, G.y, G.z];
      for (let L = 0; L < 3; L++) for (let i = 0; i < n; i++) {
        const s = Math.min(1, (i + R()) / n), th = lerp(41 + (L ? R() * 4 : 0), 224, s) * Math.PI / 180, a = v3(side * 0.015, Math.sin(th), Math.cos(th)).normalize();
        const b = g.clone().addScaledVector(Y, (R() - 0.5) * 0.05).normalize(), lift = (0.012 + 0.015 * L + R() * 0.008) * u;
        lock(over(a, b, 9, (t) => lift * (0.3 + 0.7 * Math.min(1, t * 3)) + 0.028 * u * Math.sin(t * Math.PI) + 0.018 * u * t), (0.07 + R() * 0.03) * u, { free: 1, segs: 14, shade: 0.74 + L * 0.12 + R() * 0.16, root: 0.8 });
      }
      // Zopf: erst nach außen, dann fallend, unten eingedreht
      const mid = new THREE.CatmullRomCurve3([[0, 0, 0], [0.09, 0.035, -0.02], [0.175, -0.035, -0.035], [0.2, -0.17, -0.03], [0.18, -0.32, 0], [0.205, -0.43, 0.03], [0.265, -0.485, 0.04]].map(([x, yy, z]) => v3(G.x + side * x * u, G.y + yy * u, G.z + z * u)));
      const m = Math.round(74 * Math.sqrt(dens));
      for (let i = 0; i < m; i++) {
        const r0 = Math.sqrt((i + 0.5) / m), a = i * 2.39996, len = 0.8 + 0.2 * R(), pts = [];
        for (let j = 0; j <= 9; j++) {
          const t = j / 9 * len, p = mid.getPoint(t), T = mid.getTangent(t), A = v3(0, 0, 1).addScaledVector(T, -T.z).normalize(), B = T.clone().cross(A);
          const r = (0.022 + 0.085 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2) * (1 - 0.5 * t * t)) * r0 * u, w = a + t * 1.1;
          pts.push(p.addScaledVector(A, Math.cos(w) * r).addScaledVector(B, Math.sin(w) * r * 0.85));
        }
        lock(pts, (0.055 + R() * 0.025) * u, { free: 0, segs: 16, shade: 0.7 + 0.32 * r0 + R() * 0.12, root: 0.5, axis: (t) => mid.getPoint(Math.min(1, t * len)) });
      }
      // lose Strähnen im Gesicht und vor dem Ohr
      for (let i = 0; i < 9; i++) {
        const a = v3(side * 0.03, 0.69, 0.72).normalize(), b = dirOf(side, 44 + i * 4.4, 15 - i * 1.6 + R() * 6), pts = over(a, b, 6, (t) => (0.035 + 0.035 * Math.sin(t * Math.PI)) * u), E = pts[pts.length - 1], l = (0.14 + R() * 0.3) * u, q = R() * 3;
        for (let j = 1; j <= 5; j++) { const t = j / 5, p = v3(E.x + side * (0.05 * Math.sin(t * 4 + q) * t + 0.015 * t) * u, E.y - l * t, E.z - 0.05 * t * u); push(p, 0.014 * u, k.headF); pts.push(p); }
        lock(pts, (0.012 + R() * 0.02) * u, { free: 0.5, segs: 20, shade: 1.05 });
      }
    }
    flyaways(k, 110);
  },
  tie: {},
};

// ---------------------------------------------------------------------------
// Knochengewichte am Rumpf nach Höhe verteilen; Mantel- und Jackensaum gehen mit den Beinen mit
function torsoWeights(names, y, P, skirt) {
  const id = (n) => names.indexOf(n), H = id('hips'), S = id('spine'), C = id('chest');
  return (x, yy, keep, legs) => { // keep: Anteil Rumpf
    const v = yy / y(1), up = smoothstep(v, P.waist - 0.035, P.waist + 0.035), ch = smoothstep(v, P.chest - 0.045, P.chest + 0.03);
    const w = [[C, keep * ch], [S, keep * up * (1 - ch)], [H, keep * (1 - up)]];
    if (legs && v < P.hipJ + 0.03) {
      const q = smoothstep(P.hipJ + 0.03 - v, 0, 0.1) * skirt, r = smoothstep(x / y(1), -0.05, 0.05), h = w[2][1];
      w[2][1] = h * (1 - q); w.push([id('legR1'), h * q * r], [id('legL1'), h * q * (1 - r)]);
    }
    return w.sort((a, b) => b[1] - a[1]).slice(0, 4);
  };
}
function reweight(geo, names, fn) {
  const p = geo.attributes.position, I = geo.attributes.skinIndex.array, W = geo.attributes.skinWeight.array, torso = new Set(['root', 'hips', 'spine', 'chest'].map((n) => names.indexOf(n)));
  for (let i = 0; i < p.count; i++) {
    let t = 0, arm = -1, aw = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) { if (torso.has(I[k])) t += W[k]; else if (W[k] > aw) { aw = W[k]; arm = I[k]; } }
    if (t < 0.02) continue;
    let w = fn(p.getX(i), p.getY(i), t / (t + aw), t > 0.9);
    if (aw > 0.01) w = [...w.slice(0, 3), [arm, aw / (t + aw)]];
    const s = w.reduce((a, b) => a + b[1], 0);
    for (let k = 0; k < 4; k++) { I[i * 4 + k] = w[k]?.[0] ?? 0; W[i * 4 + k] = (w[k]?.[1] ?? 0) / s; }
  }
}

// Kleinteile (Reißverschluss, Knöpfe, Uhr …): ein Netz mit Farben und denselben Knochen
function buildExtras(c, def, names, fn) {
  const { y, body, J } = def, pos = [], nor = [], col = [], si = [], sw = [], idx = [], K = { y };
  const zf = (x, yy) => body.castIn([x, yy, 0], [0, 0, 1], y(0.2))[2];
  const put = (g, color, weights) => {
    const base = pos.length / 3, p = g.attributes.position, n = g.attributes.normal, k = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(k.r, k.g, k.b);
      const w = weights ?? fn(p.getX(i), p.getY(i), 1, true); for (let q = 0; q < 4; q++) { si.push(w[q]?.[0] ?? 0); sw.push(w[q]?.[1] ?? 0); }
    }
    for (const i of g.index.array) idx.push(base + i);
  };
  K.front = (x, yy, lift = 0) => [x, yy, zf(x, yy) + lift];
  K.ball = (p, r, color, _m, rot = 0) => {
    const e = y(0.004), g = new THREE.SphereGeometry(1, 14, 10), n = V(zf(p[0] - e, p[1]) - zf(p[0] + e, p[1]), 0, 2 * e).normalize();
    g.applyMatrix4(new THREE.Matrix4().makeScale(...r)); g.rotateZ(rot); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n))); g.computeVertexNormals(); g.translate(...p); put(g, color);
  };
  // schmales Band auf der Vorderseite entlang einer Linie
  K.line = (pts, w, color, lift) => {
    const c3 = new THREE.CatmullRomCurve3(pts.map(([a, b]) => V(a, b, 0))), N = 36, p = [], ix = [];
    for (let i = 0; i <= N; i++) { const q = c3.getPoint(i / N), t = c3.getTangent(i / N); for (const s of [-1, 0, 1]) { const x = q.x - t.y * s * w / 2, yy = q.y + t.x * s * w / 2; p.push(x, yy, zf(x, yy) + lift * (s ? 0.3 : 1)); } if (i < N) for (const s of [0, 1]) { const v = i * 3 + s; ix.push(v, v + 1, v + 3, v + 1, v + 4, v + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
    if (g.attributes.normal.getZ(4) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.setIndex(ix); g.computeVertexNormals(); }
    put(g, color);
  };
  K.strip = (x, y0, y1, w, color, lift) => K.line([[x, y0], [x, (y0 + y1) / 2], [x, y1]], w, color, lift);
  const wrist = (s, d) => { const a = V(...J['el' + s]), b = V(...J['wr' + s]), t = b.clone().sub(a).normalize(); return { p: b.addScaledVector(t, d), q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), t), w: [[names.indexOf('arm' + s + '2'), 1]] }; };
  K.band = (s, d, R, h, color) => { const { p, q, w } = wrist(s, d), g = new THREE.TorusGeometry(R, h * 0.5, 8, 28); g.rotateX(Math.PI / 2); g.scale(1, 1.5, 1); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); put(g, color, w); };
  // Ringel eines umgeschlagenen Bündchens (offenes Rohr), der letzte bekommt eine runde Kante nach innen
  K.cuff = (s, d, R, h, color, end) => { const { p, q, w } = wrist(s, d), add = (g) => { g.applyQuaternion(q); g.translate(p.x, p.y, p.z); put(g, color, w); }; add(new THREE.CylinderGeometry(R, R, h, 32, 1, true)); if (end) { const t = new THREE.TorusGeometry(R - h * 0.7, h * 0.7, 8, 32); t.rotateX(Math.PI / 2); t.translate(0, h * 0.4, 0); add(t); const k = new THREE.CircleGeometry(R - h, 24); k.rotateX(-Math.PI / 2); add(k); } };
  K.watch = (s, d, R, h, color) => { const { p, q, w } = wrist(s, d), g = new THREE.SphereGeometry(1, 16, 12); g.scale(R * 0.22, h, h * 0.9); g.translate((s === 'L' ? -1 : 1) * R, 0, 0); g.applyQuaternion(q); g.translate(p.x, p.y, p.z); put(g, color, w); };
  c.extras(K);
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('color', F(col, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', F(sw, 4)); g.setIndex(idx); g.computeBoundingSphere();
  return g;
}

// Reithelm (nur beim Reiten sichtbar): Linda matt schwarz mit Lüftung, Lollo blau mit grünem Rand
function buildHelmet(c, def, hp) {
  const h = c.helmet, { u, cranC: C, cranR: R, hc } = def, g = new THREE.Group(), black = h.kind === 'schwarz', T = 0.55 * Math.PI, N = 48;
  const shellMat = new THREE.MeshPhysicalMaterial({ color: h.shell, roughness: black ? 0.5 : 0.3, clearcoat: black ? 0.25 : 0.9, clearcoatRoughness: black ? 0.5 : 0.15 });
  const rimMat = new THREE.MeshStandardMaterial({ color: h.rim, roughness: 0.5 }), ventMat = new THREE.MeshStandardMaterial({ color: h.vent, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.85 });
  const S = new THREE.Group(); S.position.set(C[0] - hp[0], C[1] - hp[1] + 0.035 * u, C[2] - hp[2] - 0.01 * u); S.rotation.x = -0.2;
  const sc = [R[0] + 0.122 * u, R[1] + 0.095 * u, R[2] + 0.115 * u]; S.scale.set(...sc);
  // Kante vorne etwas höher als im Nacken
  const edge = (a) => T + 0.1 * (1 - Math.cos(a)) * 0.5, geo = new THREE.SphereGeometry(1, N, 24, 0, Math.PI * 2, 0, T), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), a = Math.atan2(v.x, v.z), t = Math.acos(clamp(v.y, -1, 1)) / T * edge(a); p.setXYZ(i, Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)); }
  geo.computeVertexNormals(); shellMat.side = THREE.DoubleSide; S.add(new THREE.Mesh(geo, shellMat));
  const ring = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, t = edge(a); ring.push(V(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t))); }
  S.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 72, black ? 0.02 : 0.032, 8, true), rimMat));
  // Lüftungsschlitze
  const slots = black ? [[0.42, 1.2, 0.13, 0.045, 0], [0.42, 0.72, 0.12, 0.04, 0], [2.5, 0.85, 0.12, 0.04, 0]] : [[0, 0.62, 0.05, 0.16, 0], [0.5, 0.95, 0.05, 0.15, 0.25], [1.25, 0.85, 0.05, 0.16, 0.2], [0.24, 1.22, 0.045, 0.09, 0.1], [2.4, 0.8, 0.05, 0.16, 0]];
  for (const [a, t, w, l, tw] of slots) for (const sx of a ? [-1, 1] : [1]) {
    const n = V(sx * Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)), q = new THREE.Group(); q.position.copy(n); q.lookAt(n.clone().multiplyScalar(2)); q.rotateZ(sx * tw);
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), dark), i = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), ventMat);
    o.scale.set(w, l, 0.016); i.scale.set(w * 0.72, l * 0.72, 0.02); q.add(o, i); S.add(q);
  }
  g.add(S);
  // Ohrpolster und Kinnriemen
  const chin = [0, hc[1] - hp[1] - 0.505 * u, hc[2] - hp[2] + 0.17 * u];
  const strap = (P0) => { // Punkte entlang der Linie auf die Haut legen
    const out = [], q = new THREE.CatmullRomCurve3(P0.map((p) => V(...p))), e = 0.004 * u, D = (p) => def.head.dist(p.x + hp[0], p.y + hp[1], p.z + hp[2]);
    for (let i = 0; i <= 12; i++) {
      const p = q.getPoint(i / 12);
      for (let k = 0; k < 6; k++) { const d = D(p); if (d >= 0.01 * u) break; p.addScaledVector(V(D(p.clone().setX(p.x + e)) - d, D(p.clone().setY(p.y + e)) - d, D(p.clone().setZ(p.z + e)) - d).normalize(), 0.0105 * u - d); }
      out.push(p);
    }
    return out;
  };
  for (const sx of [-1, 1]) {
    const x = sx * (R[0] + 0.045 * u), top = [x, C[1] - hp[1] - 0.12 * u, C[2] - hp[2] + 0.05 * u], low = [sx * 0.3 * u, hc[1] - hp[1] - 0.33 * u, hc[2] - hp[2] + 0.08 * u];
    if (black) { const e = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), dark); e.scale.set(0.035 * u, 0.13 * u, 0.1 * u); e.position.set(x * 0.98, C[1] - hp[1] - 0.17 * u, C[2] - hp[2] - 0.02 * u); g.add(e); }
    for (const pts of [[top, low, chin], [[x, top[1], C[2] - hp[2] - 0.14 * u], low]]) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strap(pts)), 24, 0.0085 * u, 6), dark));
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.visible = false;
  return g;
}

// ---------------------------------------------------------------------------
const cache = new Map();
export function buildGirl(cfg) {
  let e = cache.get(cfg.name);
  if (!e) {
    const t0 = performance.now(), def = girlDef(cfg), boneParents = Object.fromEntries(def.bones.map((b) => [b.name, b.parent]));
    const bodyGeo = meshShape(def.body, { cell: cfg.cell, boneSoft: 0.011 * cfg.height, aoRadius: 0.045 * cfg.height, boneParents });
    const weights = torsoWeights(def.body.bones, def.y, def.P, cfg.scarf ? 0.62 : 0.3);
    reweight(bodyGeo, def.body.bones, weights);
    // Haaransatz: alles hinter der Linie Scheitel – Schläfe – Ohr bekommt Haarfarbe
    const full = meshShape(def.head, { cell: cfg.headCell, skin: false, aoRadius: def.u * 0.14 });
    const headGeo = openFace(full, def, cfg.face); hairline(headGeo, def, cfg);
    const handGeos = def.hands.map((h) => meshShape(h, { cell: cfg.handCell, skin: false, aoRadius: 0.012 }));
    const chestGeos = [['hood', 0.0044], ['scarf', 0.0024]].filter(([k]) => cfg[k]).map(([k, cell]) => { const s = new SDFShape(); cfg[k](s, def); return meshShape(s, { cell, skin: false, aoRadius: 0.03 }); });
    if (cfg.hairTie) for (const sx of [-1, 1]) { const g = V(sx * Math.sin(104 * Math.PI / 180) * Math.cos(-9 * Math.PI / 180), Math.sin(-9 * Math.PI / 180), Math.cos(104 * Math.PI / 180) * Math.cos(-9 * Math.PI / 180)); const q = def.skull.surfacePoint(def.cranC, [g.x, g.y, g.z], def.u); cfg.tie[sx] = [q[0] + g.x * 0.045 * def.u, q[1] + g.y * 0.045 * def.u, q[2] + g.z * 0.045 * def.u]; }
    const text = [girlDef, flyaways, quilt].join('') + JSON.stringify(cfg, (k, v) => (typeof v === 'function' ? String(v) : k === 'tie' ? undefined : v));
    const hairGeo = buildHair({ C: def.cranC, u: def.u, skull: (a, b, d) => def.skull.dist(a, b, d), body: (a, b, d) => def.body.dist(a, b, d), style: (k) => cfg.hairStyle(k), seed: cfg.name.length * 7 + 4, ...cfg.hair }, text);
    const extraGeo = baked('klein' + buildExtras + text, () => buildExtras(cfg, def, def.body.bones, weights));
    e = { def, bodyGeo, headGeo, handGeos, hairGeo, chestGeos, extraGeo };
    cache.set(cfg.name, e);
    console.log('Figur', cfg.name, Math.round(performance.now() - t0), 'ms');
  }
  const { def, bodyGeo, headGeo, handGeos, hairGeo, chestGeos, extraGeo } = e;
  const clothMat = makeToyMaterial({ roughness: 0.86, clearcoat: 0, sheen: 0.45, hairStreak: 0, occColor: [0.46, 0.44, 0.46], occAmt: 0.85 });
  const handMat = makeToyMaterial({ roughness: 0.55, clearcoat: 0.1, clearcoatRoughness: 0.5, hairStreak: 0, occColor: [0.78, 0.46, 0.4], occAmt: 0.6, sss: true });
  const hairMat = makeHairMaterial({ spec: 0.28 });
  const { mesh, bones } = buildSkinned(bodyGeo, def.body, def.bones, clothMat);
  const attach = (geo, mat, bone, shadow = true) => {
    const m = new THREE.Mesh(geo, mat), rp = bone.userData.restPos;
    m.position.set(-rp[0], -rp[1], -rp[2]); m.castShadow = shadow; m.receiveShadow = true; bone.add(m);
    return m;
  };
  const extra = new THREE.SkinnedMesh(extraGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 }));
  extra.bind(mesh.skeleton, mesh.bindMatrix); extra.frustumCulled = false; 
  for (const g of chestGeos) attach(g, clothMat, bones.chest);
  attach(handGeos[0], handMat, bones.armL2); attach(handGeos[1], handMat, bones.armR2);
  const face = buildFace(cfg, def, bones.head), headMesh = attach(headGeo, face.skinMat, bones.head), hairMesh = attach(hairGeo, hairMat, bones.head);
  if (cfg.glasses) buildGlasses(cfg, def, bones.head);
  const hp = bones.head.userData.restPos;
  if (cfg.hairTie) for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.03 * def.u, 0.017 * def.u, 10, 24), new THREE.MeshStandardMaterial({ color: cfg.hairTie.color, roughness: 0.6 })), p = cfg.tie[sx];
    m.position.set(p[0] - hp[0], p[1] - hp[1], p[2] - hp[2]); m.rotation.y = Math.PI / 2; m.rotation.z = sx * 0.3; m.castShadow = true; bones.head.add(m);
  }
  const helmet = buildHelmet(cfg, def, hp); bones.head.add(helmet);
  const group = new THREE.Group(); group.add(mesh, extra);
  const sway = new HairSway(bones.head, hairMat.userData.uniforms, cfg.height < 1.2 ? 1.4 : 1);
  // Lebendigkeit: Blinzeln, Blicksprünge, Lächeln, Haare
  const st = { blink: 2 + Math.random() * 2, bt: -1, sacc: 0.6, gy: 0, gp: 0, ty: 0, tp: 0, grin: 3 + Math.random() * 5, g: 0, laugh: 0 };
  function update(dt, t, lookYaw = 0, lookPitch = 0, joy = 0) {
    st.blink -= dt;
    if (st.blink <= 0) { st.bt = 0; st.blink = 1.8 + Math.random() * 3.5; if (Math.random() < 0.15) st.blink = 0.25; }
    let close = 0;
    if (st.bt >= 0) { st.bt += dt; close = Math.sin(Math.min(1, st.bt / 0.17) * Math.PI); if (st.bt > 0.17) st.bt = -1; }
    st.sacc -= dt;
    if (st.sacc <= 0) { st.sacc = 0.4 + Math.random() * 2.2; st.ty = (Math.random() - 0.5) * 0.3; st.tp = (Math.random() - 0.5) * 0.12; }
    // ab und zu von selbst grinsen; bei Freude (joy) lachen
    st.grin -= dt;
    if (st.grin <= 0) { st.g = st.g ? 0 : 0.7; st.grin = st.g ? 1.5 + Math.random() * 2 : 4 + Math.random() * 7; }
    st.laugh = damp(st.laugh, Math.max(joy, st.g), 7, dt);
    const k = 1 - Math.exp(-dt * 30);
    st.gy += (clamp(st.ty + lookYaw, -0.42, 0.42) - st.gy) * k; st.gp += (clamp(st.tp + lookPitch, -0.25, 0.25) - st.gp) * k;
    face.set(Math.max(close, st.laugh * 0.12 + Math.max(0, st.gp) * 0.3), st.laugh, st.gy, -st.gp);
    sway.update(dt, t);
  }
  return { group, mesh, bones, mat: clothMat, skinMat: face.skinMat, hairMat, headMesh, hairMesh, helmet, face, meta: def.meta, update };
}
// Kopfhaut unter den Haaren in Haarfarbe
function hairline(geo, def, cfg) {
  const p = geo.attributes.position, col = geo.attributes.color = geo.attributes.color.clone(), pat = geo.attributes.aPat = geo.attributes.aPat.clone(), C = V(...def.cranC), k = new THREE.Color(cfg.hair.root), pig = !!cfg.hairTie;
  const D = (s, az, el) => V(s * Math.sin(az * Math.PI / 180) * Math.cos(el * Math.PI / 180), Math.sin(el * Math.PI / 180), Math.cos(az * Math.PI / 180) * Math.cos(el * Math.PI / 180));
  const n = [-1, 1].map((s) => D(s, 0, 43).cross(D(s, pig ? 104 : 82, pig ? -5 : -10)).multiplyScalar(s).normalize()), d = V();
  for (let i = 0; i < p.count; i++) {
    d.set(p.getX(i), p.getY(i), p.getZ(i)).sub(C).normalize();
    const q = d.dot(n[d.x < 0 ? 0 : 1]), low = smoothstep(d.y, -0.62, -0.45), ear = Math.abs(d.x) > 0.93 && d.y < 0 ? 0 : 1, t = smoothstep(q, -0.01, 0.05) * low * ear;
    if (t <= 0) continue;
    col.setXYZ(i, lerp(col.getX(i), k.r, t), lerp(col.getY(i), k.g, t), lerp(col.getZ(i), k.b, t)); pat.setY(i, t);
  }
}
