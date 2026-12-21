// Das Pferd: anatomisch aufgebautes Modell.
// Rumpf, Hals und Kopf sind "Lofts" (Querschnitte entlang einer Achse, siehe sdf.js) mit den Silhouetten
// eines echten Warmbluts; Muskeln, Gelenke, Sehnen und Hufe kommen als weich verschmolzene Formen dazu.
// Alle Maße gelten für ein Pferd mit legH 0.92, bodyR 0.33, bodyL 0.46 (Stockmaß ca. 1,58) und werden
// für Ponys und Fohlen getrennt nach Rumpf, Hals, Kopf und Beinen skaliert.
import * as THREE from 'three';
import { SDFShape, curveTable } from './sdf.js';


export function horseShape(o, coat) {
  const s = new SDFShape();
  const legH = o.legH ?? 0.92, R = o.bodyR ?? 0.33, L = o.bodyL ?? 0.46;
  const cy = legH + R * 0.92;
  const ky = R / 0.33;                       // Rumpf: Höhe
  const kz = (L + R * 0.9) / 0.757;          // Rumpf: Länge
  const kx = ky * (o.girth ?? 1);            // Rumpf: Breite
  const kn = (o.neckL ?? 0.66) / 0.66;       // Hals
  const kh = (o.headL ?? 0.46) / 0.46;       // Kopf
  const kt = kh * (o.thick ?? 1);            // Halsdicke
  const lr = (o.legR ?? 1);                  // Beinstärke
  const C = coat.body, H = coat.hoof ?? 0x3a2e26, MU = coat.muzzle ?? coat.body;
  const B = { color: C, pat: 1 };
  const sc = (pts, k) => pts.map(([u, v]) => [u, v * k]);

  // ---------- Rumpf ----------
  // Stützpunkte [z, y über/unter cy, halbe Breite]
  const Z0 = -0.80, ZL = 1.495;
  const zt = [[-0.80, 0.02], [-0.76, 0.15], [-0.66, 0.262], [-0.48, 0.325], [-0.27, 0.300], [-0.05, 0.272], [0.10, 0.283], [0.27, 0.335], [0.42, 0.300], [0.55, 0.200], [0.64, 0.095], [0.695, 0.0]];
  const zb = [[-0.80, -0.08], [-0.76, -0.17], [-0.66, -0.23], [-0.48, -0.225], [-0.30, -0.222], [-0.05, -0.285], [0.14, -0.318], [0.30, -0.315], [0.46, -0.278], [0.57, -0.225], [0.64, -0.165], [0.695, -0.08]];
  const zw = [[-0.80, 0.03], [-0.76, 0.11], [-0.66, 0.195], [-0.48, 0.245], [-0.27, 0.243], [-0.05, 0.262], [0.12, 0.250], [0.30, 0.215], [0.46, 0.196], [0.57, 0.166], [0.64, 0.115], [0.695, 0.04]];
  const ze = [[-0.80, 0], [-0.48, -0.16], [-0.05, -0.20], [0.16, -0.26], [0.30, -0.42], [0.46, -0.25], [0.695, 0]];
  const uz = (p) => p.map(([z, v]) => [(z - Z0) / ZL, v]);
  s.add({ t: 'loft', o: [0, cy, Z0 * kz], ax: [0, 0, 1], up: [0, 1, 0], len: ZL * kz, top: sc(uz(zt), ky), bot: sc(uz(zb), ky), wid: sc(uz(zw), kx), egg: uz(ze), k: 0, ...B, bone: 'body' });
  // Punkt am Rumpf in Weltkoordinaten
  const P = (x, y, z) => [x * kx, cy + y * ky, z * kz];
  const rr = (x, y, z) => [x * kx, y * ky, z * kz];
  for (const sx of [-1, 1]) {
    s.add({ t: 'ell', c: P(sx * 0.115, 0.13, -0.50), r: rr(0.125, 0.165, 0.215), k: 0.09, ...B, bone: 'body' });                     // Kruppe
    s.add({ t: 'ell', c: P(sx * 0.125, 0.10, 0.36), r: rr(0.062, 0.165, 0.080), rot: [0.40, 0, 0], k: 0.10, ...B, bone: 'body' }); // Schulterblatt
    s.add({ t: 'ell', c: P(sx * 0.078, -0.105, 0.590), r: rr(0.076, 0.120, 0.072), k: 0.09, ...B, bone: 'body' });                    // Brustmuskel
  }
  s.add({ t: 'ell', c: P(0, -0.075, 0.575), r: rr(0.115, 0.135, 0.125), k: 0.06, ...B, bone: 'body' });   // Vorderbrust
  // Schweifrübe
  const tb = P(0, 0.165, -0.745);
  s.add({ t: 'cone', a: P(0, 0.195, -0.66), b: tb, r1: 0.050 * ky, r2: 0.034 * ky, k: 0.06, ...B, bone: 'body' });

  // ---------- Hals ----------
  const na = (o.neckAng ?? 50) * Math.PI / 180;
  const nAx = [0, Math.sin(na), Math.cos(na)], nUp = [0, Math.cos(na), -Math.sin(na)];
  const nb = P(0, 0.075, 0.40);              // tief in der Schulter
  const nLen = 0.80 * kn;
  const along = (a, ax, d, up, v) => [a[0], a[1] + ax[1] * d + up[1] * v, a[2] + ax[2] * d + up[2] * v];
  const nTop = smooth([[0, 0.235], [0.18, 0.212], [0.38, 0.182], [0.60, 0.158], [0.80, 0.142], [0.93, 0.118], [1, 0.082]]);
  const nBot = smooth([[0, -0.275], [0.18, -0.236], [0.38, -0.176], [0.60, -0.140], [0.80, -0.112], [0.93, -0.094], [1, -0.064]]);
  const nWid = smooth([[0, 0.165], [0.18, 0.146], [0.38, 0.112], [0.60, 0.092], [0.80, 0.080], [0.93, 0.071], [1, 0.050]]);
  const nEgg = [[0, -0.30], [0.4, -0.42], [0.8, -0.34], [1, -0.1]];
  const neckAt = (u0, u1, bone, k) => {
    // Teilstück des Halses, damit jeder Abschnitt seinem eigenen Knochen folgt
    const cut = (pts) => { const out = [[0, lerpAt(pts, u0)]]; for (let i = 1; i < 12; i++) { const u = u0 + (u1 - u0) * i / 12; out.push([i / 12, lerpAt(pts, u)]); } out.push([1, lerpAt(pts, u1)]); return out; };
    s.add({ t: 'loft', o: along(nb, nAx, nLen * u0, nUp, 0), ax: nAx, up: nUp, len: nLen * (u1 - u0), top: sc(cut(nTop), kt * 0.5 + kn * 0.5), bot: sc(cut(nBot), kt * 0.5 + kn * 0.5), wid: sc(cut(nWid), kt), egg: cut(nEgg), k, ...B, bone });
  };
  neckAt(0, 0.60, 'neck', 0.07);
  neckAt(0.40, 1, 'neck2', 0);
  const kNeck = kt * 0.5 + kn * 0.5;
  const nm = along(nb, nAx, nLen * 0.5, nUp, 0.02 * kNeck);
  // Kopf-Hals-Muskel (seitlicher Wulst) und Ansatz der Schulter
  for (const sx of [-1, 1]) {
    const m0 = along(nb, nAx, nLen * 0.10, nUp, -0.10 * kNeck), m1 = along(nb, nAx, nLen * 0.52, nUp, -0.045 * kNeck), m2 = along(nb, nAx, nLen * 0.90, nUp, -0.02 * kNeck);
    s.add({ t: 'cone', a: [sx * 0.085 * kt, m0[1], m0[2]], b: [sx * 0.052 * kt, m1[1], m1[2]], r1: 0.075 * kt, r2: 0.052 * kt, k: 0.06, ...B, bone: 'neck' });
    s.add({ t: 'cone', a: [sx * 0.052 * kt, m1[1], m1[2]], b: [sx * 0.032 * kt, m2[1], m2[2]], r1: 0.052 * kt, r2: 0.036 * kt, k: 0.05, ...B, bone: 'neck2' });
  }

  // ---------- Kopf ----------
  const ha = (o.headAng ?? 56) * Math.PI / 180;
  const hAx = [0, -Math.sin(ha), Math.cos(ha)], hUp = [0, Math.cos(ha), Math.sin(ha)]; // hUp zeigt zur Stirn
  const poll = along(nb, nAx, nLen * 0.985, nUp, 0.035 * kNeck);
  const HL = 0.60 * kh;
  // Maße nach Fotos echter Pferde: Kopftiefe an der Ganasche rund 0,45 der Kopflänge, am Maul rund 0,25;
  // von vorn an den Augen rund 0,38 breit, am Maul rund 0,26. hv/hw strecken alle Kopfpunkte in Höhe und Breite.
  const hv = 1.20, hw = 1.26;
  const hp = (u, v, x = 0) => [x * hw * kh, poll[1] + hAx[1] * u * HL + hUp[1] * v * hv * kh, poll[2] + hAx[2] * u * HL + hUp[2] * v * hv * kh];
  const dish = o.dish ?? 0.006;              // leichter Knick im Nasenrücken
  const hTop = [[0, 0.040], [0.08, 0.069], [0.20, 0.083], [0.32, 0.078], [0.48, 0.063 - dish], [0.64, 0.056 - dish], [0.80, 0.055], [0.90, 0.051], [0.97, 0.034], [1, 0.012]];
  const hBot = [[0, -0.040], [0.10, -0.088], [0.22, -0.130], [0.34, -0.130], [0.50, -0.100], [0.64, -0.079], [0.78, -0.071], [0.88, -0.071], [0.96, -0.056], [1, -0.026]];
  const hWid = [[0, 0.050], [0.08, 0.076], [0.20, 0.089], [0.32, 0.083], [0.48, 0.066], [0.64, 0.055], [0.78, 0.053], [0.88, 0.060], [0.96, 0.048], [1, 0.020]];
  const hEgg = [[0, 0], [0.2, 0.20], [0.5, 0.05], [0.8, 0.04], [1, 0]];
  s.add({ t: 'loft', o: poll, ax: hAx, up: hUp, len: HL, top: sc(hTop, kh * hv), bot: sc(hBot, kh * hv), wid: sc(hWid, kh * hw), egg: hEgg, k: 0.016 * kh, ...B, bone: 'head' });
  const muz = hp(0.87, -0.004);
  const jaw = o.jaw ?? 1;
  for (const sx of [-1, 1]) {
    // Ganasche (große runde Backe), Jochbogen-Leiste, Schläfe
    s.add({ t: 'ell', c: hp(0.235, -0.064, sx * 0.051), r: [0.050 * kh, 0.094 * kh * jaw, 0.104 * kh * jaw], rot: [ha * -1 + 1.2, 0, 0], k: 0.013 * kh, ...B, bone: 'head' });
    s.add({ t: 'cone', a: hp(0.33, 0.004, sx * 0.076), b: hp(0.57, -0.020, sx * 0.049), r1: 0.015 * kh, r2: 0.009 * kh, k: 0.016 * kh, ...B, bone: 'head' });
    // Nüster: weicher Wulst am Kopf, darauf ein feines Netz (tag 'nos') mit der kommaförmigen Öffnung
    s.add({ t: 'ell', c: hp(0.890, 0.014, sx * 0.038), r: [0.026 * kh, 0.036 * kh, 0.034 * kh], rot: [0.5 - ha, 0, 0], k: 0.022 * kh, color: MU, pat: 0.6, bone: 'head' });
    s.cut({ t: 'cone', a: hp(0.912, 0.012, sx * 0.066), b: hp(0.876, 0.026, sx * 0.062), r1: 0.0125 * kh, r2: 0.0080 * kh, k: 0.012 * kh });
    s.add({ t: 'ell', c: hp(0.890, 0.017, sx * 0.043), r: [0.0245 * kh, 0.034 * kh, 0.034 * kh], rot: [0.5 - ha, 0, 0], k: 0.010 * kh, tag: 'nos', color: MU, pat: 0.6, bone: 'head' });
    s.cut({ t: 'cone', a: hp(0.910, 0.012, sx * 0.0645), b: hp(0.874, 0.029, sx * 0.0600), r1: 0.0118 * kh, r2: 0.0058 * kh, k: 0.007 * kh, tag: 'nos' });
  }
  // Ober- und Unterlippe, Kinn
  s.add({ t: 'ell', c: hp(0.950, -0.010), r: [0.052 * kh, 0.044 * kh, 0.034 * kh], rot: [-ha, 0, 0], k: 0.030 * kh, color: MU, pat: 0.5, bone: 'head' });
  s.add({ t: 'ell', c: hp(0.915, -0.058), r: [0.040 * kh, 0.027 * kh, 0.039 * kh], rot: [-ha + 1.57, 0, 0], k: 0.012 * kh, color: MU, pat: 0.5, bone: 'head' });
  s.add({ t: 'sph', c: hp(0.850, -0.066), r: 0.0283 * kh, k: 0.022 * kh, color: MU, pat: 0.5, bone: 'head' });
  // Maulspalte
  for (const sx of [-1, 1]) s.cut({ t: 'cap', a: hp(0.985, -0.040, sx * 0.012), b: hp(0.845, -0.040, sx * 0.052), r: 0.0024 * kh, k: 0.010 * kh });

  // Ohren: blattförmig, spitz, leicht nach außen geneigt, vorne ausgehöhlt (eigenes feines Netz, siehe creatures.js)
  const eL = (o.earL ?? 1) * kh, eS = (p) => p.map(([u, v]) => [u, v * eL]);
  const ef = 0.16, eAx = [0, Math.cos(ef), Math.sin(ef)], eUp = [0, -Math.sin(ef), Math.cos(ef)], eLen = 0.172 * eL;
  for (const sx of [-1, 1]) {
    const e0 = hp(0.050, 0.040, sx * 0.043), lean = sx * 0.13;
    const at = (d) => [e0[0] + lean * d, e0[1] + eAx[1] * d, e0[2] + eAx[2] * d];
    s.add({ t: 'loft', o: e0, ax: eAx, up: eUp, len: eLen, lean, k: 0.016 * kh, tag: 'ear', ...B, bone: 'head',
      top: eS([[0, 0.020], [0.25, 0.021], [0.45, 0.018], [0.70, 0.012], [0.90, 0.006], [1, 0.002]]),
      bot: eS([[0, -0.022], [0.25, -0.025], [0.45, -0.022], [0.70, -0.014], [0.90, -0.006], [1, -0.002]]),
      wid: eS([[0, 0.022], [0.20, 0.028], [0.42, 0.034], [0.62, 0.030], [0.80, 0.019], [0.93, 0.008], [1, 0.002]]) });
    const cup = { t: 'loft', o: at(eLen * 0.24), ax: eAx, up: eUp, len: eLen * 0.66, lean,
      top: eS([[0, 0.030], [1, 0.030]]), bot: eS([[0, 0.006], [0.25, -0.011], [0.55, -0.010], [0.85, -0.002], [1, 0.004]]), wid: eS([[0, 0.006], [0.25, 0.020], [0.5, 0.022], [0.8, 0.012], [1, 0.003]]) };
    s.cut({ ...cup, k: 0.005 * kh, tag: 'ear' });
    s.paint({ ...cup, color: 0x4a3830, soft: 0.005, mix: 0.5, pat: 0 });
  }

  // ---------- Beine ----------
  const ly = legH / 0.92;
  const fx = 0.128 * kx, fz = 0.435 * kz, hx = 0.135 * kx, hz = -0.60 * kz;
  const yv = (y) => y * ly;
  const lk = lr * (0.5 + 0.5 * ly);          // Längsmaße (z) der Beinteile
  const legs = [];
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'L' : 'R';
    const b1 = 'f' + side + '1', b2 = 'f' + side + '2', b3 = 'f' + side + '3';
    // --- Vorderbein ---
    const X = sx * fx;
    const F = (x, y, z) => [X + sx * x * lr, yv(y), fz + z * lk];
    s.add({ t: 'ell', c: P(sx * 0.148, -0.075, 0.475), r: rr(0.068, 0.190, 0.115), rot: [0.42, 0, 0], k: 0.07, ...B, bone: b1 });      // Oberarm
    s.add({ t: 'ell', c: P(sx * 0.150, -0.135, 0.33), r: rr(0.066, 0.120, 0.095), k: 0.06, ...B, bone: b1 });                          // Trizeps
    s.add({ t: 'cone', a: F(0.004, 0.93, 0.0), b: F(0, 0.70, 0.004), r1: 0.078 * lr, r2: 0.059 * lr, k: 0.05, ...B, bone: b1 });       // Unterarm
    s.add({ t: 'cone', a: F(0, 0.70, 0.004), b: F(0, 0.545, 0.004), r1: 0.059 * lr, r2: 0.041 * lr, k: 0.008, ...B, bone: b1 });
    s.add({ t: 'ell', c: F(0, 0.500, 0.008), r: [0.044 * lr, 0.060 * ly, 0.046 * lr], k: 0.016, ...B, bone: b2 });                     // Vorderfußwurzel
    s.add({ t: 'sph', c: F(0, 0.515, -0.034), r: 0.021 * lr, k: 0.024, ...B, bone: b2 });                                              // Erbsenbein
    s.add({ t: 'cone', a: F(0, 0.450, 0.008), b: F(0, 0.225, 0.004), r1: 0.032 * lr, r2: 0.029 * lr, k: 0.020, ...B, bone: b2 });      // Röhrbein
    s.add({ t: 'cone', a: F(0, 0.450, -0.022), b: F(0, 0.225, -0.024), r1: 0.018 * lr, r2: 0.019 * lr, k: 0.014, ...B, bone: b2 });    // Beugesehne
    s.add({ t: 'ell', c: F(0, 0.186, -0.004), r: [0.041 * lr, 0.040 * ly, 0.045 * lr], k: 0.022, ...B, bone: b3 });                    // Fesselkopf
    s.add({ t: 'cone', a: F(0, 0.170, 0.004), b: F(0, 0.098, 0.044), r1: 0.033 * lr, r2: 0.036 * lr, k: 0.020, ...B, bone: b3 });      // Fessel
    hoof(s, F(0, 0, 0.056), lr, H, b3);
    // --- Hinterbein ---
    const c1 = 'h' + side + '1', c2 = 'h' + side + '2', c3 = 'h' + side + '3';
    const X2 = sx * hx;
    const G = (x, y, z) => [X2 + sx * x * lr, yv(y), hz + z * lk];
    s.add({ t: 'ell', c: P(sx * 0.140, -0.085, -0.555), r: rr(0.100, 0.265, 0.185), rot: [-0.12, 0, 0], k: 0.09, ...B, bone: c1 });    // Oberschenkel
    s.add({ t: 'ell', c: P(sx * 0.150, -0.225, -0.44), r: rr(0.072, 0.105, 0.105), k: 0.07, ...B, bone: c1 });                         // Knie
    s.add({ t: 'cone', a: P(sx * 0.140, -0.265, -0.500), b: G(0, 0.690, -0.050), r1: 0.098 * lr * ky, r2: 0.056 * lr, k: 0.06, ...B, bone: c1 }); // Unterschenkel
    s.add({ t: 'cone', a: G(0, 0.690, -0.050), b: G(0, 0.590, -0.085), r1: 0.056 * lr, r2: 0.042 * lr, k: 0.008, ...B, bone: c1 });
    s.add({ t: 'cone', a: P(sx * 0.130, -0.225, -0.665), b: G(0, 0.625, -0.140), r1: 0.040 * lr, r2: 0.019 * lr, k: 0.05, ...B, bone: c1 }); // Achillessehne
    s.add({ t: 'ell', c: G(0, 0.555, -0.092), r: [0.043 * lr, 0.062 * ly, 0.050 * lr], k: 0.024, ...B, bone: c2 });                    // Sprunggelenk
    s.add({ t: 'cone', a: G(0, 0.618, -0.142), b: G(0, 0.520, -0.118), r1: 0.022 * lr, r2: 0.024 * lr, k: 0.026, ...B, bone: c2 });    // Fersenhöcker
    s.add({ t: 'cone', a: G(0, 0.505, -0.088), b: G(0, 0.225, -0.050), r1: 0.036 * lr, r2: 0.031 * lr, k: 0.022, ...B, bone: c2 });    // Röhrbein
    s.add({ t: 'cone', a: G(0, 0.505, -0.120), b: G(0, 0.225, -0.080), r1: 0.019 * lr, r2: 0.019 * lr, k: 0.014, ...B, bone: c2 });
    s.add({ t: 'ell', c: G(0, 0.186, -0.052), r: [0.042 * lr, 0.040 * ly, 0.046 * lr], k: 0.022, ...B, bone: c3 });
    s.add({ t: 'cone', a: G(0, 0.170, -0.044), b: G(0, 0.098, -0.008), r1: 0.034 * lr, r2: 0.036 * lr, k: 0.020, ...B, bone: c3 });
    hoof(s, G(0, 0, 0.004), lr, H, c3);
    // Behang (Ponys)
    if (o.feather) for (const [q, bn] of [[F(0, 0.13, -0.034), b3], [G(0, 0.13, -0.082), c3]]) s.add({ t: 'cone', a: q, b: [q[0], yv(0.055), q[2] - 0.012], r1: 0.032 * lr, r2: 0.022 * lr, k: 0.025, color: coat.feather ?? C, pat: 1, bone: bn });
    legs.push({ side, sh: P(sx * 0.140, -0.02, 0.44), kn: F(0, 0.500, 0), fe: F(0, 0.186, -0.002), hip: P(sx * 0.130, 0.04, -0.50), hk: G(0, 0.565, -0.095), hf: G(0, 0.186, -0.052) });
  }

  // ---------- Augen ----------
  const eyes = [];
  const er = 0.0285 * kh * (o.eyeScale ?? 1);
  for (const sx of [-1, 1]) {
    const inner = hp(0.285, 0.030, sx * 0.02);
    const dir = new THREE.Vector3(sx, 0.10, 0.34).normalize();
    const sp = s.surfacePoint(inner, [dir.x, dir.y, dir.z], 0.4);
    // Achsen im Augenschlitz: A zum Maul hin (vorn etwas tiefer), U zur Stirn
    const A = new THREE.Vector3(...hAx).multiplyScalar(0.985).addScaledVector(new THREE.Vector3(...hUp), 0.10);
    A.addScaledVector(dir, -A.dot(dir)).normalize();
    const U = dir.clone().cross(A); if (U.dot(new THREE.Vector3(...hUp)) < 0) U.negate();
    eyes.push({ pos: sp, dir: [dir.x, dir.y, dir.z], r: er, A: A.toArray(), U: U.toArray() });
  }
  for (const e of eyes) {
    const r = e.r, axes = [e.A, e.U, e.dir];
    const q = (a, u, d) => [0, 1, 2].map((i) => e.pos[i] + (e.A[i] * a + e.U[i] * u + e.dir[i] * d) * r);
    // weiche Augenpartie am Kopf, darin die mandelförmige Öffnung; die Lider selbst sind ein eigenes feines Netz (tag 'lid')
    s.add({ t: 'ell', c: q(-0.1, 0.25, -0.95), r: [r * 2.7, r * 2.1, r * 1.12], axes, k: 0.022 * kh, ...B, bone: 'head' });
    s.cut({ t: 'ell', c: q(0, 0, 0.4), r: [r * 1.35, r * 0.98, r * 1.4], axes, k: r * 0.2 });
    s.add({ t: 'ell', c: q(0, 0.08, -0.62), r: [r * 1.85, r * 1.42, r * 1.06], axes, k: 0.010 * kh, tag: 'lid', ...B, bone: 'head' });
    s.cut({ t: 'ell', c: q(0.02, -0.08, 0.45), r: [r * 1.12, r * 0.64, r * 1.35], axes, k: r * 0.16, tag: 'lid' });
    s.paint({ t: 'ell', c: q(0, 0, -0.1), r: [r * 1.75, r * 1.25, r * 1.4], axes, color: 0x1d1512, soft: r * 0.45, mix: 0.42, pat: 0.3 });
    s.paint({ t: 'ell', c: q(0.02, -0.08, 0.2), r: [r * 1.26, r * 0.78, r * 1.5], axes, color: 0x120c0a, soft: r * 0.12, mix: 0.9, pat: 0 });
  }

  const crest = (t) => {
        // Genick: gleitend vom Kopf auf den Hals, damit hinter den Ohren keine kahle Stelle bleibt
        if (t < 0.12) { const a = hp(0.03, 0.042), b = along(nb, nAx, nLen * 0.93, nUp, lerpAt(nTop, 0.93) * kNeck), f = t / 0.12; return a.map((v, i) => v + (b[i] - v) * f); }
        const u = 0.93 - (t - 0.12) / 0.88 * 0.93;
        return along(nb, nAx, nLen * u, nUp, lerpAt(nTop, Math.max(0, u)) * kNeck);
      };

  // ---------- Farben ----------
  const socks = coat.socks || [], sockCol = coat.sockColor ?? 0xf4efe6;
  const legPos = { FL: [-fx, fz + 0.02], FR: [fx, fz + 0.02], HL: [-hx, hz - 0.05 * lk], HR: [hx, hz - 0.05 * lk] };
  // dunkle Beine und Maul (Brauner), Aalstrich-Schatten auf dem Rücken, heller Bauch
  if (coat.points) {
    for (const k in legPos) { const [x, z] = legPos[k]; s.paint({ t: 'ell', c: [x, 0, z], r: [0.16, yv(0.62), 0.28], color: coat.points, soft: 0.11, pat: 0.4, mix: 0.94 }); }
    s.paint({ t: 'sph', c: hp(0.96, -0.02), r: 0.14 * kh, color: coat.points, soft: 0.055, mix: 0.8, pat: 0 });
  }
  const shade = (hex, f) => new THREE.Color(hex).multiplyScalar(f).getHex();
  s.paint({ t: 'ell', c: P(0, 0.36, -0.12), r: rr(0.17, 0.12, 0.62), color: shade(C, coat.back ?? 0.80), soft: 0.09, mix: 0.6 });
  s.paint({ t: 'ell', c: P(0, -0.36, 0.0), r: rr(0.24, 0.16, 0.48), color: new THREE.Color(C).lerp(new THREE.Color(0xe2c39a), 0.28).getHex(), soft: 0.10, mix: 0.55 });
  if (coat.muzzle) s.paint({ t: 'sph', c: hp(0.97, -0.02), r: 0.112 * kh, color: MU, soft: 0.05, pat: 0, mix: 0.85 });
  for (const sk of socks) {
    const [x, z] = legPos[sk.leg];
    s.paint({ t: 'ell', c: [x, 0, z], r: [0.12, yv(sk.h ?? 0.3), 0.25], color: sockCol, soft: 0.018, pat: 0 });
    s.paint({ t: 'cyl', c: [x, 0.03, z + 0.06], r: 0.11 * lr, h: 0.052, color: 0xb9a48c, soft: 0.01, pat: 0, mix: 0.8 });
  }
  if (coat.blaze) {
    const bc = coat.blazeColor ?? 0xf6f1e8;
    s.paint({ t: 'ell', c: hp(0.255, 0.094), r: [0.034 * kh, 0.034 * kh, 0.046 * kh], color: bc, soft: 0.015, pat: 0 });
    if (coat.blaze !== 'star') {
      s.paint({ t: 'cone', a: hp(0.27, 0.085), b: hp(0.66, 0.056), r1: 0.031 * kh, r2: 0.023 * kh, color: bc, soft: 0.015, pat: 0 });
      s.paint({ t: 'cone', a: hp(0.66, 0.056), b: hp(0.95, 0.040), r1: 0.023 * kh, r2: 0.032 * kh, color: bc, soft: 0.015, pat: 0 });
    }
  }
  for (const sx of [-1, 1]) {
    s.paint({ t: 'cone', a: hp(0.910, 0.012, sx * 0.0610), b: hp(0.874, 0.029, sx * 0.0565), r1: 0.0128 * kh, r2: 0.0066 * kh, color: 0x17100e, soft: 0.0035, pat: 0, mix: 0.95 });
    s.paint({ t: 'cap', a: hp(0.985, -0.040, sx * 0.012), b: hp(0.845, -0.040, sx * 0.052), r: 0.0050 * kh, color: 0x1c1412, soft: 0.004, pat: 0, mix: 0.8 });
  }
  // Haut unter dem Mähnenkamm in Mähnenfarbe: so blitzt zwischen den Strähnen nichts hervor
  if (!coat.maneRainbow && (o.maneFluff ?? 1) >= 0.8) for (let i = 0; i < 6; i++) {
    const a = crest(i / 6), b = crest((i + 1) / 6);
    s.paint({ t: 'cap', a, b, r: 0.020 * kh, color: shade(coat.mane, 0.8), soft: 0.006, mix: 0.92, pat: 0 });
  }
  if (coat.glow) s.paint({ t: 'sph', c: hp(0.93, 0.0), r: 0.09 * kh, color: coat.glow, soft: 0.05, pat: 0, mix: 0.6 });

  // ---------- Knochen ----------
  const t2 = [0, cy - 0.35 * (o.tailL ?? 1) * ky, tb[2] - 0.10 * kz];
  const bones = [
    { name: 'body', parent: 'root', pos: [0, cy, 0] },
    { name: 'neck', parent: 'body', pos: P(0, 0.05, 0.50) },
    { name: 'neck2', parent: 'neck', pos: nm },
    { name: 'head', parent: 'neck2', pos: hp(0.06, -0.03) },
    { name: 'tail1', parent: 'body', pos: tb },
    { name: 'tail2', parent: 'tail1', pos: t2 },
  ];
  for (const l of legs) {
    const f = 'f' + l.side, h = 'h' + l.side;
    bones.push({ name: f + '1', parent: 'body', pos: l.sh }, { name: f + '2', parent: f + '1', pos: l.kn }, { name: f + '3', parent: f + '2', pos: l.fe });
    bones.push({ name: h + '1', parent: 'body', pos: l.hip }, { name: h + '2', parent: h + '1', pos: l.hk }, { name: h + '3', parent: h + '2', pos: l.hf });
  }
  const seat = s.surfacePoint([0, cy, 0.03 * kz], [0, 1, 0], 1);
  const poll2 = hp(0.12, 0.0);
  return {
    shape: s, bones, eyes,
    meta: {
      cy, R, L, legH, saddle: [0, seat[1] - 0.012, seat[2]], poll: poll2, muz, height: poll[1] + 0.20 * kh,
      headR: 0.106 * kh, scaleX: kx, kh, kn, ky, kz, tb, t2,
      // für Mähne und Schweif: Mähnenkamm von Genick bis Widerrist, Stirn
      crest,
      brow: (u, v, x) => hp(u, v, x), hUp, hAx,
      // Trittflächen der Hufe (Spuren im Schnee): Knochen + Ruheposition
      feet: legs.flatMap((l) => { const sx = l.side === 'L' ? -1 : 1; return [{ key: 'F' + l.side, bone: 'f' + l.side + '3', p: [sx * fx, 0, fz + 0.056 * lk] }, { key: 'H' + l.side, bone: 'h' + l.side + '3', p: [sx * hx, 0, hz + 0.004 * lk] }]; }),
      hoofR: 0.066 * lr,
    },
  };
}

function hoof(s, c, lr, color, bone) {
  const y = 0.047 * lr;
  s.add({ t: 'ccone', c: [c[0], y, c[2] + 0.010 * lr], h: y, r1: 0.068 * lr, r2: 0.050 * lr, rb: 0.010, k: 0.010, color, bone, pat: 0 });
  s.add({ t: 'cone', a: [c[0], 0.028 * lr, c[2] + 0.034 * lr], b: [c[0], 0.076 * lr, c[2] + 0.012 * lr], r1: 0.028 * lr, r2: 0.026 * lr, k: 0.03, color, bone, pat: 0 });
}

// Stützpunkte zu einer glatten, dichten Kurve machen
function smooth(pts) { const T = curveTable(pts), out = []; for (let i = 0; i <= 48; i++) out.push([i / 48, T[i * 2]]); return out; }

function lerpAt(pts, u) {
  if (u <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (u - a) / (b - a); }
  return pts[pts.length - 1][1];
}
