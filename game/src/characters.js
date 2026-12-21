// Spielfiguren: Linda (die Ältere) und Lollo (die Jüngere) – nach den Fotos modelliert.
// Körper (mit Skelett), fein aufgelöster Kopf, Hände mit Fingern, echte Augen mit Lidern,
// Haare aus einzelnen Strähnen.
import * as THREE from 'three';
import { SDFShape, meshShape, buildSkinned, makeToyMaterial } from './sdf.js';
import { buildHair, makeHairMaterial, HairSway } from './hair.js';

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// ---------------------------------------------------------------------------
function girlDef(c) {
  const H = c.height;
  const y = (v) => v * H;
  const P = c.prop;
  const body = new SDFShape();
  const head = new SDFShape();
  const hands = [new SDFShape(), new SDFShape()];
  const shX = y(P.shX), legX = y(P.legX);
  // Arme und Beine werden in leichter A-Haltung modelliert (Abstand zum Rumpf), sonst verschmelzen
  // Ärmel und Pullover und ziehen sich beim Bewegen lang. Die Animation gleicht den Winkel aus.
  const AA = c.armA ?? 0.5, LA = c.legA ?? 0.1;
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
  const limb = (shape, piv, th) => ({ add: (d) => shape.add(xf(d, piv, th)), paint: (d) => shape.paint(xf(d, piv, th)), cut: (d) => shape.cut(xf(d, piv, th)) });
  const J0 = {}, J = {};
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R';
    J0['sh' + s] = [sx * shX, y(P.shoulderY - 0.02), -y(0.004)];
    J0['el' + s] = [sx * (shX + y(0.016)), y(P.elbowY), -y(0.014)];
    J0['wr' + s] = [sx * (shX + y(0.028)), y(P.wristY), y(0.002)];
    J0['hip' + s] = [sx * legX, y(P.hipJ), 0];
    J0['kn' + s] = [sx * legX * 0.98, y(P.knee), y(0.006)];
    J0['an' + s] = [sx * legX * 0.96, y(P.ankle), -y(0.006)];
    J['sh' + s] = J0['sh' + s]; J['hip' + s] = J0['hip' + s];
    for (const k of ['el', 'wr']) J[k + s] = rotAbout(J0[k + s], J0['sh' + s], sx * AA);
    for (const k of ['kn', 'an']) J[k + s] = rotAbout(J0[k + s], J0['hip' + s], sx * LA);
  }
  const armL = (sx) => limb(body, J0['sh' + (sx < 0 ? 'L' : 'R')], sx * AA);
  const legL = (sx) => limb(body, J0['hip' + (sx < 0 ? 'L' : 'R')], sx * LA);
  const neckJ = [0, y(P.shoulderY + 0.012), -y(0.01)];
  const ctx = { H, y, P, shX, legX, J, J0, body, armL, legL };

  // ---------- Beine & Schuhe ----------
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R';
    const an = J0['an' + s], kn = J0['kn' + s], hp = J0['hip' + s];
    const leg2 = 'leg' + s + '2', leg1 = 'leg' + s + '1';
    const L = legL(sx);
    c.shoe(L, { an, sx, y, bone: leg2 });
    L.add({ t: 'cone', a: add3(an, [0, y(0.012), 0]), b: kn, r1: y(c.shinR[0]), r2: y(c.shinR[1]), k: y(0.008), color: c.legColor, bone: leg2, cloth: c.legCloth });
    L.add({ t: 'sph', c: add3(kn, [0, 0, y(0.002)]), r: y(c.shinR[1] * 1.04), k: y(0.008), color: c.legColor, bone: leg2, bw: 0.6, cloth: c.legCloth });
    L.add({ t: 'cone', a: kn, b: hp, r1: y(c.thighR[0]), r2: y(c.thighR[1]), k: y(0.012), color: c.legColor, bone: leg1, cloth: c.legCloth });
    c.legDetail?.(L, { sx, an, kn, hp, y, bone: leg2, bone1: leg1 });
  }
  // ---------- Arme (Ärmel) ----------
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R';
    const sh = J0['sh' + s], el = J0['el' + s], wr = J0['wr' + s];
    const A = armL(sx);
    A.add({ t: 'cone', a: sh, b: el, r1: y(c.armR[0]), r2: y(c.armR[1]), k: y(0.01), color: c.top, bone: 'arm' + s + '1', pat: c.topPat, cloth: c.topCloth });
    A.add({ t: 'sph', c: el, r: y(c.armR[1] * 1.02), k: y(0.008), color: c.top, bone: 'arm' + s + '2', pat: c.topPat, cloth: c.topCloth, bw: 0.7 });
    A.add({ t: 'cone', a: el, b: add3(wr, [0, y(0.008), 0]), r1: y(c.armR[1]), r2: y(c.armR[2]), k: y(0.008), color: c.top, bone: 'arm' + s + '2', pat: c.topPat, cloth: c.topCloth });
    // Bündchen
    A.add({ t: 'tor', c: add3(wr, [0, y(0.012), 0]), R: y(c.armR[2] * 0.82), r: y(0.0065), k: y(0.004), color: c.top, bone: 'arm' + s + '2', cloth: 1 });
    // Handgelenk (steckt im Bündchen)
    A.add({ t: 'cap', a: add3(wr, [0, y(0.02), 0]), b: add3(wr, [0, -y(0.012), 0]), r: y(0.016), k: y(0.004), color: c.skin, bone: 'arm' + s + '2' });
    if (c.wristband && sx < 0) A.add({ t: 'tor', c: wr, R: y(0.019), r: y(0.0042), k: y(0.002), color: 0x1d1f2e, bone: 'armL2' });
  }
  c.torso(body, ctx);

  // ---------- Kopf (eigenes, feines Netz) ----------
  const u = y(P.HH);
  const hc = [0, y(P.chin) + u * 0.5, y(0.004)];
  const f = (x, yy, z) => [hc[0] + x * u, hc[1] + yy * u, hc[2] + z * u];
  const F = c.face;
  const SK = c.skin;
  head.add({ t: 'cone', a: [0, y(P.shoulderY - 0.035), -y(0.008)], b: f(0, -0.3, -0.07), r1: y(c.neckR), r2: y(c.neckR * 0.95), k: u * 0.05, color: SK, bone: 'head' });
  head.add({ t: 'ell', c: f(...F.cranC), r: F.cranR.map((v) => v * u), k: u * 0.02, color: SK, bone: 'head' });
  head.add({ t: 'ell', c: f(0, -0.17, 0.08), r: [F.jawR[0] * u, F.jawR[1] * u, F.jawR[2] * u], k: u * 0.09, color: SK, bone: 'head' });
  head.add({ t: 'sph', c: f(0, F.chinY, 0.2), r: 0.1 * u, k: u * 0.08, color: SK, bone: 'head' });
  for (const sx of [-1, 1]) {
    head.add({ t: 'sph', c: f(sx * F.cheekX, F.cheekY, 0.27), r: F.cheekR * u, k: u * 0.09, color: SK, bone: 'head' });
    // Ohren
    head.add({ t: 'ell', c: f(sx * F.earX, -0.03, -0.02), r: [0.045 * u, 0.095 * u, 0.065 * u], rot: [0, -sx * 0.35, sx * 0.1], k: u * 0.025, color: SK, bone: 'head' });
  }
  head.add({ t: 'ell', c: f(0, F.eyeY + 0.085, 0.32), r: [0.26 * u, 0.045 * u, 0.09 * u], k: u * 0.1, color: SK, bone: 'head' }); // Brauenbogen
  // Nase
  const N = F.nose;
  head.add({ t: 'cap', a: f(0, F.eyeY - 0.01, N.bridgeZ), b: f(0, N.tipY + 0.01, N.tipZ - 0.01), r: N.bridgeR * u, k: u * 0.035, color: SK, bone: 'head' });
  head.add({ t: 'sph', c: f(0, N.tipY, N.tipZ), r: N.tipR * u, k: u * 0.03, color: SK, bone: 'head' });
  for (const sx of [-1, 1]) {
    head.add({ t: 'sph', c: f(sx * N.alaX, N.tipY - 0.015, N.tipZ - 0.03), r: N.alaR * u, k: u * 0.022, color: SK, bone: 'head' });
    head.cut({ t: 'sph', c: f(sx * N.alaX * 0.62, N.tipY - 0.035, N.tipZ - 0.012), r: 0.011 * u, k: u * 0.008 });
  }
  // Mund & Lippen
  const M = F.mouth;
  head.add({ t: 'ell', c: f(0, M.y - 0.018, M.z - 0.012), r: [M.w * 0.7 * u, 0.016 * u, 0.022 * u], k: u * 0.025, color: SK, bone: 'head' });
  if (M.open) {
    head.cut({ t: 'ell', c: f(0, M.y - 0.002, M.z + 0.03), r: [M.w * 0.8 * u, M.open * u, 0.05 * u], k: u * 0.012 });
  }
  // Punkte exakt auf der Hautoberfläche (von innen nach vorne gesucht)
  const S = (x, yy, back = 0) => {
    const p = head.surfacePoint(f(x, yy, 0.1), [0, 0, 1], u);
    p[2] -= back * u;
    return p;
  };
  // Augenhöhlen
  const eyes = [];
  for (const sx of [-1, 1]) {
    const E = f(sx * F.eyeX, F.eyeY, F.eyeZ);
    const re = F.re * u;
    head.cut({ t: 'ell', c: add3(E, [0, F.openY * u, re * 0.62]), r: [re * 0.96, re * F.openH, re * 0.75], rot: [0, 0, -sx * F.tilt], k: u * 0.012 });
    eyes.push({ c: E, re, sx });
  }
  // Bemalung: Lippen, Wangen, Brauen, Wimpernkranz, Mundinneres
  for (const sx of [-1, 1]) {
    head.paint({ t: 'cap', a: S(sx * M.w * 0.9, M.y + M.smile * 0.7 + 0.006), b: S(sx * 0.012, M.y + 0.016), r: 0.012 * u, color: c.lip, soft: u * 0.007, mix: 0.8 });
    head.paint({ t: 'cap', a: S(sx * M.w * 0.75, M.y + M.smile * 0.5 - 0.012), b: S(0, M.y - 0.02), r: 0.015 * u, color: c.lip, soft: u * 0.008, mix: 0.8 });
    head.paint({ t: 'cap', a: S(sx * M.w * 1.03, M.y + M.smile), b: S(0, M.y), r: 0.0065 * u, color: 0x8a4744, soft: u * 0.005, mix: 0.85 });
  }
  if (M.open) {
    head.paint({ t: 'ell', c: f(0, M.y - 0.002, M.z + 0.0), r: [M.w * 0.8 * u, M.open * 0.9 * u, 0.06 * u], color: 0x6e2a2a, soft: u * 0.008, mix: 0.95 });
    head.paint({ t: 'ell', c: f(0, M.y + M.open * 0.55, M.z + 0.0), r: [M.w * 0.62 * u, M.open * 0.5 * u, 0.06 * u], color: 0xf6f1ea, soft: u * 0.005, mix: 1 });
  }
  for (const sx of [-1, 1]) {
    const E = eyes[sx < 0 ? 0 : 1].c, re = F.re * u;
    head.paint({ t: 'sph', c: f(sx * (F.cheekX + 0.02), F.cheekY + 0.02, 0.34), r: 0.075 * u, color: c.blush, soft: 0.07 * u, mix: c.blushAmt });
    const b0 = S(sx * (F.eyeX - 0.07), F.eyeY + 0.085), b1 = S(sx * F.eyeX, F.eyeY + 0.1 + F.browArch), b2 = S(sx * (F.eyeX + 0.08), F.eyeY + 0.09 + F.browArch * 0.5);
    head.paint({ t: 'cone', a: b0, b: b1, r1: 0.015 * u, r2: 0.013 * u, color: c.brows, soft: 0.007 * u, mix: 0.8 });
    head.paint({ t: 'cone', a: b1, b: b2, r1: 0.013 * u, r2: 0.008 * u, color: c.brows, soft: 0.007 * u, mix: 0.8 });
    head.paint({ t: 'cap', a: add3(E, [-sx * re * 0.85, re * (F.openY + 0.25), re * 0.78]), b: add3(E, [sx * re * 0.95, re * (F.openY + 0.32), re * 0.5]), r: 0.012 * u, color: 0x3a2822, soft: 0.006 * u, mix: 0.85 });
    // Lidfalte leicht dunkler
    head.paint({ t: 'cap', a: add3(E, [-sx * re * 0.7, re * (F.openY + 0.75), re * 0.8]), b: add3(E, [sx * re * 0.85, re * (F.openY + 0.8), re * 0.55]), r: 0.012 * u, color: 0xc89a88, soft: 0.01 * u, mix: 0.35 });
  }
  // Kopfhaut unter den Strähnen in Haarfarbe
  const hairRegion = (p) => {
    const qx = (p[0] - hc[0]) / u, qy = (p[1] - hc[1]) / u, qz = (p[2] - hc[2]) / u;
    const R = F.hairR, C = F.hairC;
    return ((qx - C[0]) / R[0]) ** 2 + ((qy - C[1]) / R[1]) ** 2 + ((qz - C[2]) / R[2]) ** 2;
  };
  head.paint({ t: 'ell', c: f(...F.hairC), r: F.hairR.map((v) => v * u), color: c.hairRoot, soft: 0.035 * u, hair: 1, mix: 1 });

  // ---------- Hände ----------
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R';
    const h = limb(hands[sx < 0 ? 0 : 1], J0['sh' + s], sx * AA);
    const wr = J0['wr' + s];
    const hs = c.handScale;
    const Y = (v) => y(v * hs);
    const bone = 'arm' + s + '2';
    h.add({ t: 'cap', a: add3(wr, [0, y(0.012), 0]), b: add3(wr, [0, -Y(0.012), Y(0.002)]), r: Y(0.0145), k: Y(0.006), color: SK, bone });
    // Handteller (Innenseite zum Körper)
    h.add({ t: 'box', c: add3(wr, [sx * Y(0.001), -Y(0.032), Y(0.004)]), h: [Y(0.0075), Y(0.022), Y(0.019)], rad: Y(0.007), rot: [0.1, 0, -sx * 0.08], k: Y(0.008), color: SK, bone });
    const knY = wr[1] - Y(0.054);
    const fz = [0.0155, 0.0055, -0.0045, -0.0135], fl = [0.03, 0.034, 0.032, 0.026];
    for (let i = 0; i < 4; i++) {
      const a = [wr[0] + sx * Y(0.0015), knY, wr[2] + Y(fz[i] + 0.004)];
      const m = add3(a, [-sx * Y(0.003), -Y(fl[i] * 0.55), Y(0.002)]);
      const b = add3(a, [-sx * Y(0.009), -Y(fl[i]), Y(0.004)]);
      const fr = Y(c.fingerR);
      h.add({ t: 'cap', a, b: m, r: fr, k: Y(0.004), color: SK, bone });
      h.add({ t: 'cone', a: m, b, r1: fr, r2: fr * 0.88, k: Y(0.003), color: SK, bone });
      // Fingernagel
      h.paint({ t: 'sph', c: add3(b, [sx * Y(0.002), -Y(0.001), 0]), r: fr * 0.9, color: 0xf2c8c0, soft: fr * 0.3, mix: 0.5 });
    }
    // Daumen
    const ta = add3(wr, [-sx * Y(0.004), -Y(0.022), Y(0.02)]);
    const tm = add3(ta, [-sx * Y(0.007), -Y(0.016), Y(0.012)]);
    const tb = add3(tm, [-sx * Y(0.005), -Y(0.014), Y(0.006)]);
    h.add({ t: 'cap', a: ta, b: tm, r: Y(c.fingerR * 1.25), k: Y(0.006), color: SK, bone });
    h.add({ t: 'cone', a: tm, b: tb, r1: Y(c.fingerR * 1.15), r2: Y(c.fingerR), k: Y(0.004), color: SK, bone });
  }

  const bones = [
    { name: 'hips', parent: 'root', pos: [0, y(P.hipJ), 0] },
    { name: 'spine', parent: 'hips', pos: [0, y(P.waist), 0] },
    { name: 'chest', parent: 'spine', pos: [0, y(P.chest), 0] },
    { name: 'head', parent: 'chest', pos: neckJ },
  ];
  for (const sx of [-1, 1]) {
    const s = sx < 0 ? 'L' : 'R';
    bones.push({ name: 'arm' + s + '1', parent: 'chest', pos: J['sh' + s] });
    bones.push({ name: 'arm' + s + '2', parent: 'arm' + s + '1', pos: J['el' + s] });
    bones.push({ name: 'leg' + s + '1', parent: 'hips', pos: J['hip' + s] });
    bones.push({ name: 'leg' + s + '2', parent: 'leg' + s + '1', pos: J['kn' + s] });
  }

  // ---------- Haare ----------
  const cran = f(...F.cranC);
  const hairOpts = Object.assign({
    center: cran,
    radii: F.cranR.map((v) => v * u),
    isHair: (p) => hairRegion([p.x, p.y, p.z]) < 0.97 && (p.y - hc[1]) / u > -0.3,
    collide: (px, py, pz) => {
      // Gesicht freihalten: unsichtbarer Schild vor dem Gesicht
      const qx = (px - hc[0]) / (0.27 * u), qy = (py - hc[1] + 0.13 * u) / (0.36 * u), qz = (pz - hc[2] - 0.32 * u) / (0.26 * u);
      const shield = (Math.sqrt(qx * qx + qy * qy + qz * qz) - 1) * 0.26 * u;
      return Math.min(head.dist(px, py, pz), body.dist(px, py, pz), shield);
    },
    avoid: (p, lift) => {
      const lx = p.x - hc[0], ly = (p.y - hc[1]) / u, lz = (p.z - hc[2]) / u;
      const W = 0.35 * u + lift;
      if (lz > 0.16 && ly < 0.24 && ly > -1.15 && Math.abs(lx) < W) p.x = hc[0] + (Math.sign(lx) || 1) * W;
    },
  }, c.hairStyle({ y, u, P }));

  return {
    body, head, hands, bones, eyes, hairOpts, u, hc,
    meta: { headC: hc[1], hr: u * 0.42, height: y(1), hand: y(P.wristY - 0.03), shoulder: y(P.shoulderY), hip: y(P.hipJ), armRest: AA, legRest: LA,
      footLocal: { L: J.anL.map((v, i) => v - J.knL[i]), R: J.anR.map((v, i) => v - J.knR[i]) },
      handLocal: { L: J.wrL.map((v, i) => (v - J.elL[i]) * 1.22), R: J.wrR.map((v, i) => (v - J.elR[i]) * 1.22) } },
  };
}

// ---------------------------------------------------------------------------
// Linda: ca. 8 Jahre – grauer Sweater mit Quernaht, Jeans, lange hellbraune Haare, runde Brille
export const LINDA = {
  name: 'Linda',
  scale: 1.35,
  height: 1.36,
  prop: { HH: 0.186, chin: 0.816, shoulderY: 0.788, chest: 0.705, waist: 0.6, hipJ: 0.5, knee: 0.27, ankle: 0.046,
    shX: 0.104, legX: 0.046, elbowY: 0.6, wristY: 0.44 },
  cell: 0.0088, headCell: 0.0026, handCell: 0.0022,
  skin: 0xeebc9f, lip: 0xc8716f, blush: 0xec9d92, blushAmt: 0.28, brows: 0x6f523d,
  hairRoot: 0x5e4a3a, hairColor: 0x806752, hairTip: 0xa08670,
  iris: 0x5e4b3b,
  top: 0xa9aaad, topPat: 0, topCloth: 3, legColor: 0x7d9bc2, legCloth: 2,
  shinR: [0.031, 0.033], thighR: [0.036, 0.047], armR: [0.033, 0.029, 0.025], neckR: 0.03,
  handScale: 1.0, fingerR: 0.0056,
  glasses: true,
  helmet: 0x26346a, helmetTrim: 0xdde2ea,
  pattern: 0,
  face: {
    cranC: [0, 0.07, -0.05], cranR: [0.37, 0.44, 0.47], jawR: [0.3, 0.31, 0.33], chinY: -0.385,
    cheekX: 0.17, cheekY: -0.14, cheekR: 0.13, earX: 0.355,
    eyeX: 0.138, eyeY: -0.012, eyeZ: 0.308, re: 0.070, openY: 0.03, openH: 0.74, tilt: 0.06, browArch: 0.012,
    nose: { bridgeZ: 0.385, bridgeR: 0.022, tipY: -0.13, tipZ: 0.424, tipR: 0.030, alaX: 0.034, alaR: 0.026 },
    mouth: { y: -0.235, z: 0.372, w: 0.085, smile: 0.018, open: 0 },
    hairC: [0, 0.14, -0.1], hairR: [0.42, 0.44, 0.49],
  },
  lidOpen: -0.66,
  shoe(s, { an, sx, y, bone }) {
    s.add({ t: 'box', c: add3(an, [0, -y(0.034), y(0.026)]), h: [y(0.031), y(0.009), y(0.072)], rad: y(0.008), k: y(0.004), color: 0xe4e0d9, bone });
    s.add({ t: 'ell', c: add3(an, [0, -y(0.016), y(0.022)]), r: [y(0.03), y(0.026), y(0.066)], k: y(0.01), color: 0xf4f2ee, bone });
    s.paint({ t: 'cap', a: add3(an, [sx * y(0.03), -y(0.02), -y(0.02)]), b: add3(an, [sx * y(0.03), -y(0.012), y(0.06)]), r: y(0.006), color: 0xe58aa8, soft: y(0.003) });
    s.paint({ t: 'cap', a: add3(an, [0, y(0.0), y(0.02)]), b: add3(an, [0, -y(0.008), y(0.06)]), r: y(0.008), color: 0xdcd8d2, soft: y(0.003), mix: 0.8 });
  },
  torso(s, { y, P, shX, J }) {
    const T = this.top;
    // Jeans: Gesäß / Becken
    s.add({ t: 'ell', c: [0, y(P.hipJ + 0.028), -y(0.004)], r: [y(0.091), y(0.062), y(0.062)], k: y(0.015), color: this.legColor, bone: 'hips', cloth: 2 });
    // Sweater (locker, etwas weit)
    s.add({ t: 'ell', c: [0, y(0.565), y(0.002)], r: [y(0.094), y(0.04), y(0.068)], k: y(0.02), color: T, bone: 'hips', cloth: 3 });
    s.add({ t: 'ell', c: [0, y(P.waist + 0.005), y(0.004)], r: [y(0.090), y(0.098), y(0.066)], k: y(0.03), color: T, bone: 'spine', cloth: 3 });
    s.add({ t: 'ell', c: [0, y(P.chest - 0.006), -y(0.002)], r: [y(0.094), y(0.110), y(0.058)], k: y(0.045), color: T, bone: 'chest', cloth: 3 });
    s.add({ t: 'cap', a: [-shX + y(0.022), y(P.shoulderY - 0.018), -y(0.006)], b: [shX - y(0.022), y(P.shoulderY - 0.018), -y(0.006)], r: y(0.035), k: y(0.035), color: T, bone: 'chest', cloth: 3 });
    // Rippbündchen am Saum, Rundhals
    s.paint({ t: 'box', c: [0, y(0.548), 0], h: [y(0.12), y(0.016), y(0.1)], rad: 0.001, color: 0x9d9ea1, soft: y(0.003), mix: 0.8 });
    s.add({ t: 'tor', c: [0, y(P.shoulderY + 0.006), y(0.002)], R: y(0.035), r: y(0.008), rot: [-0.22, 0, 0], k: y(0.008), color: 0x9fa0a3, bone: 'chest', cloth: 3 });
    // Quernaht über der Brust, kleines Logo
    s.paint({ t: 'box', c: [0, y(0.665), 0], h: [y(0.096), y(0.0028), y(0.1)], rad: 0.001, color: 0x86878a, soft: y(0.0025), mix: 0.9 });
    s.paint({ t: 'ell', c: [y(0.05), y(0.728), y(0.060)], r: [y(0.013), y(0.0065), y(0.02)], color: 0x18181a, soft: y(0.002), mix: 1 });
    // Jeans: Gesäßtaschen, aufgehellte Knie/Oberschenkel
    for (const sx of [-1, 1]) s.paint({ t: 'box', c: [sx * y(0.042), y(0.49), -y(0.06)], h: [y(0.027), y(0.03), y(0.02)], rad: y(0.006), color: 0x6f8db4, soft: y(0.003), mix: 0.55 });
  },
  legDetail(L, { an, kn, hp, y, bone }) {
    // aufgehellte Oberschenkel/Knie, umgeschlagener Saum
    L.paint({ t: 'ell', c: [(kn[0] + hp[0]) / 2, y(0.39), y(0.04)], r: [y(0.03), y(0.08), y(0.02)], color: 0x9ab3d3, soft: y(0.02), mix: 0.35 });
    L.paint({ t: 'ell', c: [kn[0], y(0.27), y(0.035)], r: [y(0.025), y(0.035), y(0.02)], color: 0x9ab3d3, soft: y(0.015), mix: 0.3 });
    L.add({ t: 'tor', c: add3(an, [0, y(0.015), 0]), R: y(0.029), r: y(0.0055), k: y(0.004), color: 0x7392ba, bone, cloth: 2 });
  },
  hairStyle({ y, u, P }) {
    return {
      seed: 11, guides: 560, children: 6, segs: 20, width: 0.005, clump: 0.007,
      color: this.hairColor, tip: this.hairTip, root: this.hairRoot,
      partX: u * 0.03, sideK: 1.0, back: 0.35, frontBack: 0.75,
      lift: 0.002, volume: 0.011, gravity: 1.0,
      maxLen: y(0.36),
      cutY: (R) => y(P.shoulderY - 0.085) + (R() - 0.5) * y(0.024),
      wild: 0.01, wildLift: 0.02,
    };
  },
};

// Lollo: ca. 3–4 Jahre – rosa Strickjacke mit weißen Herzen, Jeanskleid, weiße Strumpfhose,
// schulterlange, feine dunkelblonde Haare
export const LOLLO = {
  name: 'Lollo',
  scale: 1.0,
  height: 1.0,
  prop: { HH: 0.219, chin: 0.784, shoulderY: 0.752, chest: 0.668, waist: 0.575, hipJ: 0.45, knee: 0.225, ankle: 0.042,
    shX: 0.114, legX: 0.05, elbowY: 0.59, wristY: 0.44 },
  cell: 0.0072, headCell: 0.0023, handCell: 0.0019,
  skin: 0xf3c4a8, lip: 0xd27873, blush: 0xf09a92, blushAmt: 0.4, brows: 0xb0916f,
  hairRoot: 0x8f6e4d, hairColor: 0xb8966b, hairTip: 0xd9be94,
  iris: 0x5a3a22,
  top: 0xf4b4c6, topPat: 1, topCloth: 1, legColor: 0xf6f2ee, legCloth: 1,
  shinR: [0.036, 0.04], thighR: [0.044, 0.056], armR: [0.037, 0.034, 0.031], neckR: 0.036,
  handScale: 0.95, fingerR: 0.0068,
  armA: 0.55, legA: 0.13,
  glasses: false,
  helmet: 0xef6a9e, helmetTrim: 0xffffff,
  pattern: 4,
  face: {
    cranC: [0, 0.08, -0.06], cranR: [0.4, 0.45, 0.48], jawR: [0.31, 0.3, 0.33], chinY: -0.37,
    cheekX: 0.165, cheekY: -0.16, cheekR: 0.14, earX: 0.38,
    eyeX: 0.138, eyeY: -0.035, eyeZ: 0.312, re: 0.075, openY: 0.02, openH: 0.72, tilt: 0.0, browArch: 0.018,
    nose: { bridgeZ: 0.39, bridgeR: 0.019, tipY: -0.135, tipZ: 0.420, tipR: 0.031, alaX: 0.035, alaR: 0.028 },
    mouth: { y: -0.232, z: 0.372, w: 0.085, smile: 0.03, open: 0 },
    hairC: [0, 0.15, -0.1], hairR: [0.45, 0.45, 0.5],
  },
  lidOpen: -0.72,
  shoe(s, { an, sx, y, bone }) {
    s.add({ t: 'box', c: add3(an, [0, -y(0.03), y(0.022)]), h: [y(0.034), y(0.009), y(0.064)], rad: y(0.008), k: y(0.004), color: 0xd8738f, bone });
    s.add({ t: 'ell', c: add3(an, [0, -y(0.014), y(0.02)]), r: [y(0.034), y(0.026), y(0.06)], k: y(0.01), color: 0xec93ad, bone });
    s.add({ t: 'tor', c: add3(an, [0, y(0.004), y(0.006)]), R: y(0.034), r: y(0.0045), rot: [0.15, 0, 0], k: y(0.003), color: 0xd8738f, bone });
  },
  torso(s, { y, P, shX }) {
    const T = this.top, D = 0x6e91c3;
    // Jeanskleid: Rock bis über die Knie
    s.add({ t: 'ccone', c: [0, y(0.4), 0], h: y(0.095), r1: y(0.16), r2: y(0.1), rb: y(0.012), k: y(0.02), color: D, bone: 'hips', cloth: 2 });
    s.add({ t: 'ell', c: [0, y(P.hipJ + 0.04), 0], r: [y(0.1), y(0.06), y(0.075)], k: y(0.02), color: D, bone: 'hips', cloth: 2 });
    // Strickjacke über rundem Bauch
    s.add({ t: 'ell', c: [0, y(P.waist + 0.008), y(0.008)], r: [y(0.098), y(0.075), y(0.08)], k: y(0.03), color: T, bone: 'spine', pat: 1, cloth: 1 });
    s.add({ t: 'ell', c: [0, y(P.chest), 0], r: [y(0.103), y(0.082), y(0.074)], k: y(0.035), color: T, bone: 'chest', pat: 1, cloth: 1 });
    s.add({ t: 'cap', a: [-shX + y(0.024), y(P.shoulderY - 0.02), -y(0.006)], b: [shX - y(0.024), y(P.shoulderY - 0.02), -y(0.006)], r: y(0.038), k: y(0.035), color: T, bone: 'chest', pat: 1, cloth: 1 });
    // Latz des Kleides schaut unten zwischen der offenen Jacke hervor
    s.paint({ t: 'cone', a: [0, y(0.635), y(0.08)], b: [0, y(0.535), y(0.09)], r1: y(0.004), r2: y(0.055), color: D, soft: y(0.004), pat: 0, cloth: 2, mix: 1 });
    // Knopfleiste und Knöpfe
    s.paint({ t: 'box', c: [0, y(0.7), y(0.08)], h: [y(0.008), y(0.06), y(0.03)], rad: y(0.003), color: 0xeea6b9, soft: y(0.002), pat: 0, mix: 0.9 });
    for (const by of [0.66, 0.705, 0.745]) s.add({ t: 'sph', c: [0, y(by), y(0.074)], r: y(0.0075), k: y(0.002), color: 0xfbf4ee, bone: 'chest' });
    // weißer Blusenkragen
    s.add({ t: 'tor', c: [0, y(P.shoulderY + 0.004), y(0.004)], R: y(0.04), r: y(0.009), rot: [-0.2, 0, 0], k: y(0.008), color: 0xfbf7f2, bone: 'chest', cloth: 1 });
  },
  hairStyle({ y, u, P }) {
    return {
      seed: 23, guides: 520, children: 6, segs: 18, width: 0.0045, clump: 0.007,
      color: this.hairColor, tip: this.hairTip, root: this.hairRoot,
      partX: u * 0.02, sideK: 0.45, back: 0.85, frontBack: 1.0,
      lift: 0.002, volume: 0.013, gravity: 1.0,
      maxLen: y(0.33),
      cutY: (R) => y(P.shoulderY - 0.02) + (R() - 0.5) * y(0.06),
      wild: 0.05, wildLift: 0.025,
    };
  },
};

// ---------------------------------------------------------------------------
// Augen: Augapfel mit Iris-Shader, Lid (blinzelt) mit Wimpern
const eyeballGeo = new THREE.SphereGeometry(1, 32, 24);
function makeEyeMat(iris) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.02, ior: 1.38 });
  const u = { uIris: { value: new THREE.Color(iris) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vEP; uniform vec3 uIris;
float eh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float en(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(eh(i), eh(i+vec2(1,0)), f.x), mix(eh(i+vec2(0,1)), eh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vEP);
  float a = acos(clamp(n.z, -1.0, 1.0));
  float ang = atan(n.y, n.x);
  const float IR = 0.6, PR = 0.24;
  vec3 sclera = mix(vec3(0.95, 0.93, 0.9), vec3(0.9, 0.74, 0.72), smoothstep(0.9, 1.7, a));
  float fib = en(vec2(ang * 9.0, a * 14.0)) * 0.6 + en(vec2(ang * 23.0, a * 30.0)) * 0.4;
  vec3 iris = uIris * (0.55 + 0.75 * fib);
  iris = mix(iris, uIris * 1.9 + vec3(0.06, 0.05, 0.0), smoothstep(IR * 0.62, PR * 1.1, a) * 0.55);
  iris *= mix(1.0, 0.3, smoothstep(IR * 0.78, IR, a));
  vec3 col = mix(iris, sclera, smoothstep(IR - 0.02, IR + 0.03, a));
  col = mix(vec3(0.012), col, smoothstep(PR - 0.015, PR + 0.015, a));
  diffuseColor.rgb = col;
}`);
  };
  m.customProgramCacheKey = () => 'eye1';
  return m;
}
const LID_T = 0.56 * Math.PI;
const lidGeo = new THREE.SphereGeometry(1.045, 28, 14, 0, Math.PI * 2, 0, LID_T);
function makeLashGeo() {
  const pos = [], idx = [];
  const N = 18;
  for (let j = 0; j <= N; j++) {
    const t = j / N;
    const phi = Math.PI / 2 + (t - 0.5) * 2.5;
    const lift = Math.sin(t * Math.PI);
    for (const [r, th] of [[1.04, LID_T - 0.02], [1.16 + 0.06 * lift, LID_T + 0.1 + 0.08 * lift]]) {
      pos.push(-Math.cos(phi) * Math.sin(th) * r, Math.cos(th) * r, Math.sin(phi) * Math.sin(th) * r);
    }
    if (j < N) { const v = j * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const lashGeo = makeLashGeo();
const lashMat = new THREE.MeshStandardMaterial({ color: 0x2a1c16, roughness: 0.8, side: THREE.DoubleSide });

const glassMat = new THREE.MeshStandardMaterial({ color: 0xd9b8ab, metalness: 1, roughness: 0.28 });
const lensMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.1, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false });
function rod(a, b, r, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 6, 1), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

// ---------------------------------------------------------------------------
const cache = new Map();
export function buildGirl(cfg) {
  let entry = cache.get(cfg.name);
  if (!entry) {
    const t0 = performance.now();
    const def = girlDef(cfg);
    const boneParents = Object.fromEntries(def.bones.map((b) => [b.name, b.parent]));
    const bodyGeo = meshShape(def.body, { cell: cfg.cell, boneSoft: 0.011 * cfg.height, aoRadius: 0.05 * cfg.height, boneParents });
    const headGeo = meshShape(def.head, { cell: cfg.headCell, skin: false, aoRadius: def.u * 0.14 });
    const handGeos = def.hands.map((h) => meshShape(h, { cell: cfg.handCell, skin: false, aoRadius: 0.012 }));
    const hairGeo = buildHair(def.hairOpts, girlDef + JSON.stringify(cfg, (k, v) => (typeof v === 'function' ? String(v) : v)));
    entry = { def, bodyGeo, headGeo, handGeos, hairGeo };
    cache.set(cfg.name, entry);
    console.log('Figur', cfg.name, Math.round(performance.now() - t0), 'ms');
  }
  const { def, bodyGeo, headGeo, handGeos, hairGeo } = entry;
  const clothMat = makeToyMaterial({ pattern: cfg.pattern, patColor: 0xfdf6f3, patScale: 6.2, roughness: 0.9, clearcoat: 0, sheen: 0.7, hairStreak: 0, occColor: [0.55, 0.52, 0.5], occAmt: 0.75 });
  const skinMat = makeToyMaterial({ roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.45, hairStreak: 0.3, occColor: [0.74, 0.46, 0.42], occAmt: 0.55, sss: true });
  const hairMat = makeHairMaterial({ spec: 0.4 });
  const { mesh, bones } = buildSkinned(bodyGeo, def.body, def.bones, clothMat);
  const attach = (geo, mat, bone, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    const rp = bone.userData.restPos;
    m.position.set(-rp[0], -rp[1], -rp[2]);
    m.castShadow = shadow; m.receiveShadow = true;
    bone.add(m);
    return m;
  };
  const headMesh = attach(headGeo, skinMat, bones.head);
  attach(handGeos[0], skinMat, bones.armL2);
  attach(handGeos[1], skinMat, bones.armR2);
  const hairMesh = attach(hairGeo, hairMat, bones.head, false);
  const hp = bones.head.userData.restPos;
  // Augen
  const eyeMat = makeEyeMat(cfg.iris);
  const lidMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(cfg.skin).multiplyScalar(0.93), roughness: 0.55 });
  const eyes = def.eyes.map((e) => {
    const g = new THREE.Group();
    g.position.set(e.c[0] - hp[0], e.c[1] - hp[1], e.c[2] - hp[2]);
    g.scale.setScalar(e.re);
    const ball = new THREE.Mesh(eyeballGeo, eyeMat);
    g.add(ball);
    const lid = new THREE.Mesh(lidGeo, lidMat);
    lid.add(new THREE.Mesh(lashGeo, lashMat));
    lid.rotation.x = cfg.lidOpen;
    g.add(lid);
    bones.head.add(g);
    return { g, ball, lid, sx: e.sx };
  });
  // Brille
  if (cfg.glasses) {
    const u = def.u;
    const gl = new THREE.Group();
    const R = 0.098 * u, tube = 0.0095 * u;
    const ring = new THREE.TorusGeometry(R, tube, 8, 40);
    const lensG = new THREE.CircleGeometry(R, 32);
    const ez = def.eyes[0].c[2] + def.eyes[0].re + 0.06 * u;
    for (const e of def.eyes) {
      const p = [e.c[0] - hp[0] + e.sx * 0.006 * u, e.c[1] - hp[1] + 0.004 * u, ez - hp[2]];
      const r = new THREE.Mesh(ring, glassMat); r.position.set(...p); r.rotation.y = e.sx * 0.08; gl.add(r);
      const l = new THREE.Mesh(lensG, lensMat); l.position.set(...p); l.rotation.y = e.sx * 0.08; gl.add(l);
      // Bügel zum Ohr
      const a = [p[0] + e.sx * R * 0.98, p[1] + R * 0.25, p[2] - 0.01 * u];
      const b = [e.sx * 0.372 * u, def.hc[1] - hp[1], def.hc[2] - hp[2] - 0.03 * u];
      gl.add(rod(a, b, tube * 0.9, glassMat));
    }
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.042 * u, tube * 0.85, 6, 16, Math.PI), glassMat);
    bridge.position.set(0, def.eyes[0].c[1] - hp[1] + 0.012 * u, ez - hp[2] - 0.004 * u);
    gl.add(bridge);
    for (const m of gl.children) m.castShadow = false;
    bones.head.add(gl);
  }
  // Reithelm (nur beim Reiten sichtbar)
  const helmet = new THREE.Group();
  {
    const u = def.u;
    const C = def.hairOpts.center, R = def.hairOpts.radii;
    const shellMat = new THREE.MeshPhysicalMaterial({ color: cfg.helmet ?? 0x2c3a6e, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.15 });
    const trimMat = new THREE.MeshStandardMaterial({ color: cfg.helmetTrim ?? 0xd9dde3, metalness: 0.6, roughness: 0.3 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.7 });
    const shell = new THREE.Group();
    shell.position.set(C[0] - hp[0], C[1] - hp[1] + 0.012 * u / 0.2, C[2] - hp[2] - 0.004);
    shell.rotation.x = -0.3;
    const off = 0.026;
    shell.scale.set(R[0] + off, R[1] + off, R[2] + off);
    const T = 0.56 * Math.PI;
    shell.add(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, T), shellMat));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.sin(T), 0.035, 8, 56), trimMat);
    rim.rotation.x = Math.PI / 2; rim.position.y = Math.cos(T); shell.add(rim);
    const ridge = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.03, 6, 40, Math.PI), trimMat);
    ridge.rotation.y = Math.PI / 2; ridge.scale.setScalar(1.01); shell.add(ridge);
    // Schirm vorne
    const visor = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 3, Math.PI / 2 - 0.85, 1.7, T - 0.02, 0.09 * Math.PI), shellMat);
    visor.scale.set(1.12, 0.75, 1.28); visor.position.y = 0.08; shell.add(visor);
    helmet.add(shell);
    // Kinnriemen
    const chin = [0, def.hc[1] - hp[1] - 0.5 * u, def.hc[2] - hp[2] + 0.16 * u];
    for (const sx of [-1, 1]) {
      const top = [sx * (R[0] + 0.012), C[1] - hp[1] - 0.16 * u, C[2] - hp[2] + 0.04 * u];
      helmet.add(rod(top, chin, 0.0035, strapMat));
    }
    helmet.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    helmet.visible = false;
    bones.head.add(helmet);
  }
  const group = new THREE.Group();
  group.add(mesh);
  const sway = new HairSway(bones.head, hairMat.userData.uniforms, cfg.height < 1.2 ? 1.2 : 1);
  // Lebendigkeit: Blinzeln, Blicksprünge, Haare
  const st = { blink: 2 + Math.random() * 2, bt: -1, sacc: 0.6, gy: 0, gp: 0, ty: 0, tp: 0 };
  function update(dt, t, lookYaw = 0, lookPitch = 0) {
    st.blink -= dt;
    if (st.blink <= 0) { st.bt = 0; st.blink = 1.8 + Math.random() * 3.5; if (Math.random() < 0.15) st.blink = 0.25; }
    let close = 0;
    if (st.bt >= 0) { st.bt += dt; close = Math.sin(Math.min(1, st.bt / 0.16) * Math.PI); if (st.bt > 0.16) st.bt = -1; }
    st.sacc -= dt;
    if (st.sacc <= 0) { st.sacc = 0.4 + Math.random() * 2.2; st.ty = (Math.random() - 0.5) * 0.35; st.tp = (Math.random() - 0.5) * 0.15; }
    const k = 1 - Math.exp(-dt * 30);
    st.gy += (THREE.MathUtils.clamp(st.ty + lookYaw, -0.5, 0.5) - st.gy) * k;
    st.gp += (THREE.MathUtils.clamp(st.tp + lookPitch, -0.3, 0.3) - st.gp) * k;
    for (const e of eyes) {
      e.ball.rotation.set(-st.gp, st.gy, 0);
      e.lid.rotation.x = THREE.MathUtils.lerp(cfg.lidOpen - st.gp * 0.35, 0.62, close);
    }
    sway.update(dt, t);
  }
  return { group, mesh, bones, mat: clothMat, skinMat, hairMat, headMesh, hairMesh, helmet, meta: def.meta, update };
}
