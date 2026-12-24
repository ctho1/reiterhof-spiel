// Der zweite Teil des Zimmers (rechts): große Pferdewiese mit Unterstand, Galoppierfeld mit Sandbahn
// und Strohballen-Sprüngen, und ein Spielplatz mit Schaukel, Rutschturm, Trampolin, Wippe und Sandkasten.
// Die beweglichen Spielplatz-Teile werden hier gebaut und in W.playground abgelegt (Ablauf: playground.js).
import * as THREE from 'three';
import * as T from './textures.js';
import { makeTree } from './trees.js';
import { BLANKETS, blanketTex } from './blankets.js';

export const ANNEX = { x0: 34, x1: 88, z0: -20, z1: 26 };
export const MEADOW = { x0: 37.5, x1: 63, z0: -18.5, z1: 7.5 };
export const FIELD = { x0: 65.5, x1: 86.5, z0: -18.5, z1: 24.5 };
export const PLAY = { x0: 37.5, x1: 63, z0: 10, z1: 24.8 };
// Sandbahn rund ums Feld (Abstand vom Rand, Breite)
const TRACK = { inset: 0.7, w: 3.0 };

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c, rep = [1, 1]) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep);
  return t;
}
// Farbe an einer Stelle der Zeichenfläche (für die Grasbüschel)
function sampler(c, area) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  return (x, z) => {
    const u = THREE.MathUtils.clamp((x - area.x0) / (area.x1 - area.x0), 0, 0.999), v = THREE.MathUtils.clamp((z - area.z0) / (area.z1 - area.z0), 0, 0.999);
    const i = ((v * c.height | 0) * c.width + (u * c.width | 0)) * 4;
    return [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
  };
}
function segDist(px, pz, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = THREE.MathUtils.clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
    best = Math.min(best, Math.hypot(px - ax - dx * t, pz - az - dz * t));
  }
  return best;
}

// ---------- Texturen ----------
function meadowCanvas(area, path) {
  const W = 1536, H = Math.round(W * (area.z1 - area.z0) / (area.x1 - area.x0));
  const c = canvas(W, H), g = c.getContext('2d');
  const r = T.rng(311);
  g.fillStyle = '#4f9a3a'; g.fillRect(0, 0, W, H);
  // weiche Flecken (helles Gras, dunkler Klee)
  for (let i = 0; i < 520; i++) {
    const x = r() * W, y = r() * H, s = 30 + r() * 140;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    const col = r() < 0.5 ? [120, 190, 70] : [40, 110, 40];
    gr.addColorStop(0, `rgba(${col},${0.18 + r() * 0.2})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  // Halme
  for (let i = 0; i < 70000; i++) {
    const x = r() * W, y = r() * H;
    g.fillStyle = r() < 0.5 ? 'rgba(28,80,24,0.32)' : 'rgba(160,215,95,0.28)';
    g.fillRect(x, y, 1.5, 4 + r() * 3);
  }
  // Trampelpfad
  const toPx = ([x, z]) => [(x - area.x0) / (area.x1 - area.x0) * W, (z - area.z0) / (area.z1 - area.z0) * H];
  g.lineCap = 'round'; g.lineJoin = 'round';
  const pxPerM = W / (area.x1 - area.x0);
  for (const [w, col] of [[2.3, '#8a7148'], [1.9, '#c9ae7c'], [1.3, '#d9c290']]) {
    g.strokeStyle = col; g.lineWidth = w * pxPerM;
    g.beginPath(); path.map(toPx).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  for (let i = 0; i < 5000; i++) {
    const t = r() * (path.length - 1), k = t | 0, f = t - k;
    const a = path[k], b = path[Math.min(path.length - 1, k + 1)];
    const [x, y] = toPx([a[0] + (b[0] - a[0]) * f + (r() - 0.5) * 1.4, a[1] + (b[1] - a[1]) * f + (r() - 0.5) * 1.4]);
    g.fillStyle = r() < 0.5 ? 'rgba(110,85,50,0.35)' : 'rgba(240,225,190,0.4)';
    g.beginPath(); g.arc(x, y, 1 + r() * 2.5, 0, 7); g.fill();
  }
  // gedruckte Blümchen
  const fl = ['#ffffff', '#fff27a', '#ff9ec8', '#b9a6ff', '#ffffff'];
  for (let i = 0; i < 900; i++) {
    const x = r() * W, y = r() * H;
    const wx = area.x0 + x / pxPerM, wz = area.z0 + y / pxPerM;
    if (segDist(wx, wz, path) < 1.4) continue;
    const s = 3 + r() * 3;
    g.fillStyle = fl[(r() * fl.length) | 0];
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * s, y + Math.sin(a) * s, s * 0.7, 0, 7); g.fill(); }
    g.fillStyle = '#ffc928'; g.beginPath(); g.arc(x, y, s * 0.6, 0, 7); g.fill();
  }
  return c;
}

function fieldCanvas(area) {
  const W = 1024, H = Math.round(W * (area.z1 - area.z0) / (area.x1 - area.x0));
  const c = canvas(W, H), g = c.getContext('2d');
  const r = T.rng(523);
  const pxPerM = W / (area.x1 - area.x0);
  g.fillStyle = '#d6b45c'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H, s = 40 + r() * 120;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    const col = r() < 0.5 ? [240, 214, 130] : [170, 130, 60];
    gr.addColorStop(0, `rgba(${col},0.22)`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  // Stoppelreihen längs
  for (let x = 0; x < W; x += pxPerM * 0.55) {
    g.fillStyle = 'rgba(120,85,30,0.22)'; g.fillRect(x, 0, pxPerM * 0.12, H);
  }
  for (let i = 0; i < 40000; i++) {
    const x = r() * W, y = r() * H;
    g.fillStyle = r() < 0.6 ? 'rgba(250,230,150,0.55)' : 'rgba(120,80,30,0.4)';
    g.fillRect(x, y, 1.5, 3 + r() * 3);
  }
  // Sandbahn (abgerundetes Rechteck)
  const ins = TRACK.inset * pxPerM, tw = TRACK.w * pxPerM;
  const rr = (o, col) => {
    g.fillStyle = col;
    const x = ins + o, y = ins + o, w = W - 2 * (ins + o), h = H - 2 * (ins + o), rad = Math.max(10, (4.5 - o / pxPerM) * pxPerM);
    g.beginPath(); g.roundRect(x, y, w, h, rad); g.fill();
  };
  rr(-4, '#8f7650'); rr(0, '#c8a979');
  for (let i = 0; i < 26000; i++) {
    const x = r() * W, y = r() * H;
    g.fillStyle = r() < 0.5 ? 'rgba(120,95,60,0.35)' : 'rgba(245,230,200,0.4)';
    g.fillRect(x, y, 2, 2);
  }
  // Innenfläche wieder Stoppelfeld
  rr(tw, '#d6b45c');
  g.save();
  g.beginPath(); g.roundRect(ins + tw, ins + tw, W - 2 * (ins + tw), H - 2 * (ins + tw), Math.max(10, 1.5 * pxPerM)); g.clip();
  // Stoppel neu zeichnen
  for (let x = 0; x < W; x += pxPerM * 0.55) { g.fillStyle = 'rgba(120,85,30,0.22)'; g.fillRect(x, 0, pxPerM * 0.12, H); }
  for (let i = 0; i < 30000; i++) {
    const x = r() * W, y = r() * H;
    g.fillStyle = r() < 0.6 ? 'rgba(250,230,150,0.55)' : 'rgba(120,80,30,0.4)';
    g.fillRect(x, y, 1.5, 3 + r() * 3);
  }
  g.restore();
  // Innenkante der Bahn
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(ins + tw, ins + tw, W - 2 * (ins + tw), H - 2 * (ins + tw), Math.max(10, 1.5 * pxPerM)); g.stroke();
  return c;
}

function rubberCanvas() {
  const c = canvas(512, 512), g = c.getContext('2d');
  const r = T.rng(77);
  const cols = ['#7cc6a4', '#8ab8e8', '#7cc6a4', '#f2b0c8'];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = cols[(x + y * 2) % cols.length]; g.fillRect(x * 128, y * 128, 128, 128);
  }
  for (let i = 0; i < 30000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.1)'; g.fillRect(r() * 512, r() * 512, 2, 2); }
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 3;
  for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 128, 0); g.lineTo(k * 128, 512); g.stroke(); g.beginPath(); g.moveTo(0, k * 128); g.lineTo(512, k * 128); g.stroke(); }
  return c;
}

// ---------- Rutsche: Rinne entlang einer Kurve ----------
function troughGeo(curve, segs = 40) {
  const pos = [], nor = [], uv = [], idx = [];
  const prof = [];
  const NP = 14;
  for (let i = 0; i <= NP; i++) { const a = (i / NP) * Math.PI; prof.push([0.36 * Math.cos(a), 0.14 - 0.26 * Math.sin(a)]); }
  const S = new THREE.Vector3(0, 0, 1);
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    const p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    const N = S.clone().cross(tg).normalize(); // nach oben
    prof.forEach(([s, n], i) => {
      const q = p.clone().addScaledVector(S, s).addScaledVector(N, n);
      pos.push(q.x, q.y, q.z);
      const nn = N.clone().multiplyScalar(-n + 0.14).addScaledVector(S, -s).normalize();
      nor.push(nn.x, nn.y, nn.z);
      uv.push(i / NP, t * 4);
    });
  }
  const P = NP + 1;
  for (let k = 0; k < segs; k++) for (let i = 0; i < NP; i++) {
    const a = k * P + i, b = a + 1, c = a + P, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================
export function buildAnnex(ctx) {
  const { W, B, M, scene, station, toyTree, toyMat, hayBale, ladder, plastic, std } = ctx;
  const A = ANNEX, P = W.physics;
  const add = (o) => { o.castShadow = o.castShadow ?? true; o.receiveShadow = true; scene.add(o); return o; };

  // ---------- Zimmer weiter nach rechts ----------
  {
    B.tag = 'room';
    const room = (o) => { scene.add(o); B.tagged('room').push(o); };
    const w = A.x1 - A.x0, cx = (A.x0 + A.x1) / 2;
    const fg = new THREE.PlaneGeometry(w, 46);
    const uv = fg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 68);
    const floor = new THREE.Mesh(fg, M.carpet);
    floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, 3); floor.receiveShadow = true; room(floor);
    const wallMat = M.wall.normalMap ? M.wall.clone() : M.wall;
    if (M.wall.normalMap) { wallMat.normalMap = M.wall.normalMap.clone(); wallMat.normalMap.repeat.set(9.7 * w / 68, 18); }
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, 32), wallMat); back.position.set(cx, 16, A.z0); back.receiveShadow = true; room(back);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w, 32), wallMat); front.rotation.y = Math.PI; front.position.set(cx, 16, A.z1); front.receiveShadow = true; room(front);
    const sideMat = M.wall.normalMap ? M.wall.clone() : M.wall;
    if (M.wall.normalMap) { sideMat.normalMap = M.wall.normalMap.clone(); sideMat.normalMap.repeat.set(6.6, 18); }
    const right = new THREE.Mesh(new THREE.PlaneGeometry(46, 32), sideMat); right.rotation.y = -Math.PI / 2; right.position.set(A.x1, 16, 3); right.receiveShadow = true; room(right);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, 46), M.ceiling); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, 32, 3); room(ceil);
    B.box(w, 0.7, 0.15, cx, 0, A.z0 + 0.07, M.base, { collide: false, round: 0.02 });
    B.box(w, 0.7, 0.15, cx, 0, A.z1 - 0.07, M.base, { collide: false, round: 0.02 });
    B.box(0.15, 0.7, 46, A.x1 - 0.07, 0, 3, M.base, { collide: false, round: 0.02 });
    // Durchgang: Wandstücke hinten und vorne, Sturz oben
    const stub = std({ color: 0xf2efe8, roughness: 0.95 });
    B.box(0.6, 32, 6, A.x0, 0, A.z0 + 3, stub, { round: 0.04 });
    B.box(0.6, 32, 4, A.x0, 0, A.z1 - 2, stub, { round: 0.04 });
    B.box(0.6, 7, 36, A.x0, 25, 4, stub, { round: 0.04, collide: false });
    for (const z of [A.z0 + 6, A.z1 - 4]) B.box(0.8, 0.7, 0.2, A.x0, 0, z, M.base, { collide: false, round: 0.02 });
    // Fenster rechts (Tageslicht)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(14, 11), new THREE.MeshBasicMaterial({ color: 0xeaf4ff }));
    glow.rotation.y = -Math.PI / 2; glow.position.set(A.x1 - 0.05, 15, -2); room(glow);
    W.winGlows = [glow];
    B.box(0.4, 0.5, 15, A.x1 - 0.2, 9.25, -2, M.white, { collide: false });
    B.box(0.4, 0.5, 15, A.x1 - 0.2, 20.5, -2, M.white, { collide: false });
    B.box(0.4, 11.5, 0.5, A.x1 - 0.2, 9.5, -9.25, M.white, { collide: false });
    B.box(0.4, 11.5, 0.5, A.x1 - 0.2, 9.5, 5.25, M.white, { collide: false });
    B.box(0.4, 11.5, 0.3, A.x1 - 0.2, 9.5, -2, M.white, { collide: false });
    B.box(1.2, 0.3, 15.5, A.x1 - 0.6, 9.0, -2, M.white, { collide: false });
    B.tag = null;
    // Schild am Durchgang
    const sm = std({ map: T.textTex('Wiese · Feld · Spielplatz ▶', { w: 1024, h: 160, size: 82, bg: '#fff8e8', color: '#2e6b2e', border: '#2e6b2e' }), roughness: 0.6 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.72), sm);
    sign.position.set(A.x0 - 0.32, 3.4, A.z0 + 5.6); sign.rotation.y = -Math.PI / 2; scene.add(sign);
    const sign2 = sign.clone(); sign2.position.set(A.x0 - 0.32, 3.4, A.z1 - 4.6); scene.add(sign2);
  }

  // ---------- Hilfen ----------
  const fence = (ax, az, bx, bz, mat = M.white, post = M.white) => {
    const len = Math.hypot(bx - ax, bz - az);
    const rot = -Math.atan2(bz - az, bx - ax);
    const n = Math.max(1, Math.ceil(len / 2.2));
    for (let i = 0; i <= n; i++) {
      const px = ax + (bx - ax) * i / n, pz = az + (bz - az) * i / n;
      B.box(0.2, 1.05, 0.2, px, 0, pz, post, { collide: false, round: 0.04 });
    }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    B.box(len, 0.12, 0.07, mx, 0.45, mz, mat, { rot, collide: false, round: 0.03 });
    B.box(len, 0.12, 0.07, mx, 0.85, mz, mat, { rot, collide: false, round: 0.03 });
    P.box(mx, mz, len / 2, 0.12, 0, 0.95, rot).walkable = false;
  };
  const addTree = (kind, seed, x, z, s = 1) => {
    const t = kind === 'sunflower' ? new THREE.Mesh(toyTree(kind, seed), toyMat) : makeTree(kind, seed);
    t.position.set(x, 0, z); t.scale.setScalar(s); t.rotation.y = seed;
    add(t);
    if (kind === 'tree') P.box(x, z, 0.24 * s, 0.24 * s, 0, 2.0 * s);
    return t;
  };
  const rug = (area, mat, h = 0.045, rr = 0.6) => {
    const w = area.x1 - area.x0, d = area.z1 - area.z0;
    const shape = new THREE.Shape();
    const x0 = -w / 2, z0 = -d / 2;
    shape.moveTo(x0 + rr, z0); shape.lineTo(x0 + w - rr, z0); shape.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + rr);
    shape.lineTo(x0 + w, z0 + d - rr); shape.quadraticCurveTo(x0 + w, z0 + d, x0 + w - rr, z0 + d);
    shape.lineTo(x0 + rr, z0 + d); shape.quadraticCurveTo(x0, z0 + d, x0, z0 + d - rr);
    shape.lineTo(x0, z0 + rr); shape.quadraticCurveTo(x0, z0, x0 + rr, z0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 });
    geo.rotateX(Math.PI / 2); geo.translate(0, h + 0.012, 0);
    // Texturkoordinaten von oben (0..1 über die Fläche)
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / w, 1 - (p.getZ(i) - z0) / d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((area.x0 + area.x1) / 2, 0, (area.z0 + area.z1) / 2);
    m.receiveShadow = true; scene.add(m);
    return m;
  };

  // ============================================================
  // GROSSE WIESE
  // ============================================================
  const Me = MEADOW;
  const mPath = [[Me.x0 - 0.5, -2.5], [42, -3.2], [47, -5.5], [52, -6.2], [57, -5.2], [Me.x1 + 0.5, -6.5]];
  const mPath2 = [[48.5, Me.z1 + 0.5], [48.6, 3], [49.5, -1], [52, -6.2]];
  const mc = meadowCanvas(Me, mPath);
  // zweiten Pfad (zum Spielplatz) nachzeichnen
  {
    const g = mc.getContext('2d'), Wd = mc.width, Hd = mc.height;
    const toPx = ([x, z]) => [(x - Me.x0) / (Me.x1 - Me.x0) * Wd, (z - Me.z0) / (Me.z1 - Me.z0) * Hd];
    const pxPerM = Wd / (Me.x1 - Me.x0);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [w, col] of [[1.9, '#8a7148'], [1.5, '#c9ae7c'], [1.0, '#d9c290']]) {
      g.strokeStyle = col; g.lineWidth = w * pxPerM;
      g.beginPath(); mPath2.map(toPx).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    }
  }
  const meadowMat = std({ map: texOf(mc), roughness: 0.95 });
  const matN = T.photoTex('matgrass_n', [(Me.x1 - Me.x0) / 2.4, (Me.z1 - Me.z0) / 2.4]);
  if (matN) { meadowMat.normalMap = matN; meadowMat.normalScale = new THREE.Vector2(0.9, 0.9); }
  (W.indoor ??= []).push(rug(Me, meadowMat));   // draußen übernimmt der durchgehende Boden (terrain.js)
  const mColor = sampler(mc, Me);
  W.grassAreas = W.grassAreas || [];
  W.grassAreas.push({
    ...Me, y: 0.06, density: 0.7, height: 1.35, indoor: true,
    colorAt: mColor,
    isGrass: (x, z) => x > Me.x0 + 0.4 && x < Me.x1 - 0.4 && z > Me.z0 + 0.4 && z < Me.z1 - 0.4 && segDist(x, z, mPath) > 1.3 && segDist(x, z, mPath2) > 1.05,
  });
  // Zaun mit drei Toren (West zum Zimmer, Süd zum Spielplatz, Ost zum Feld)
  const gW = [-5.2, 0.2], gS = [45.8, 51.2], gE = [-9.2, -3.6];
  fence(Me.x0, Me.z0, Me.x1, Me.z0);
  fence(Me.x0, Me.z0, Me.x0, gW[0]); fence(Me.x0, gW[1], Me.x0, Me.z1);
  fence(Me.x0, Me.z1, gS[0], Me.z1); fence(gS[1], Me.z1, Me.x1, Me.z1);
  fence(Me.x1, Me.z0, Me.x1, gE[0]); fence(Me.x1, gE[1], Me.x1, Me.z1);
  for (const [x, z] of [[Me.x0, gW[0]], [Me.x0, gW[1]], [gS[0], Me.z1], [gS[1], Me.z1], [Me.x1, gE[0]], [Me.x1, gE[1]]]) {
    B.box(0.28, 1.35, 0.28, x, 0, z, M.lightGreen, { round: 0.05 });
    B.box(0.36, 0.14, 0.36, x, 1.35, z, M.white, { collide: false, round: 0.05 });
  }
  W.zones.meadow = { x0: Me.x0 + 1.4, x1: Me.x1 - 1.4, z0: Me.z0 + 1.4, z1: Me.z1 - 1.4 };
  // Führstricke am Westtor
  {
    const hx = Me.x0 - 0.35, hz = gW[0] - 1.0;
    B.box(0.22, 1.5, 0.22, hx, 0, hz, M.pineDark, { round: 0.04 });
    W.leadHooks = (W.leadHooks || []).concat([{ x: hx - 0.13, y: 1.25, z: hz, rot: -Math.PI / 2 }, { x: hx - 0.13, y: 0.95, z: hz, rot: -Math.PI / 2 }]);
    station('lead', hx - 0.5, 0, hz, 1.4, 'Führstricke');
  }
  // Bäume und Büsche
  addTree('tree', 31, 44, -12.5, 1.35);
  addTree('tree', 33, 54.5, 2.6, 1.1);
  addTree('tree', 35, 39.8, 4.8, 0.95);
  addTree('bush', 37, 39.6, -17.2, 1.0);
  addTree('bush', 39, 61.2, 5.6, 0.9);
  addTree('bush', 41, 47.6, -17.6, 0.85);
  // Unterstand mit Deckenständer, Heuraufe und Tränke
  {
    const sx0 = 55.6, sx1 = 62.4, sz0 = -18.3, sz1 = -14.0, h = 2.3;
    B.box(sx1 - sx0, h, 0.2, (sx0 + sx1) / 2, 0, sz0 + 0.1, M.pine, { uv: 1.5 });
    B.box(0.2, h, sz1 - sz0, sx1 - 0.1, 0, (sz0 + sz1) / 2, M.pine, { uv: 1.5 });
    B.box(0.2, h, 1.6, sx0 + 0.1, 0, sz0 + 0.8, M.pine, { uv: 1.5 });
    for (const x of [sx0 + 0.1, sx1 - 0.1]) B.box(0.22, h, 0.22, x, 0, sz1 - 0.1, M.pineDark, { round: 0.03 });
    B.box(sx1 - sx0 + 0.6, 0.18, sz1 - sz0 + 0.7, (sx0 + sx1) / 2, h, (sz0 + sz1) / 2 + 0.2, M.red, { round: 0.05 });
    B.box(sx1 - sx0 + 0.3, 0.1, sz1 - sz0 + 0.4, (sx0 + sx1) / 2, h - 0.1, (sz0 + sz1) / 2 + 0.2, M.pineDark, { round: 0.02, collide: false });
    B.box(sx1 - sx0 - 0.4, 0.03, sz1 - sz0 - 0.4, (sx0 + sx1) / 2, 0.06, (sz0 + sz1) / 2, M.sawdust, { collide: false, round: 0, uv: 2 });
    // Deckenständer: Stange mit vier bunten Decken
    const rx0 = 56.4, rx1 = 59.4, rz = sz0 + 0.7;
    for (const x of [rx0, rx1]) B.box(0.1, 1.3, 0.1, x, 0, rz, M.metal, { collide: false, round: 0.02 });
    B.rod([rx0, 1.28, rz], [rx1, 1.28, rz], 0.04, M.metal);
    P.box((rx0 + rx1) / 2, rz, (rx1 - rx0) / 2 + 0.1, 0.25, 0, 1.3).walkable = false;
    BLANKETS.forEach((b, i) => {
      const bm = std({ map: blanketTex(i), roughness: 0.85, side: THREE.DoubleSide });
      const geo = new THREE.BoxGeometry(0.62, 0.9, 0.06, 1, 6, 1);
      const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setZ(k, p.getZ(k) + Math.sin((y + 0.45) * 3.2) * 0.07); }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, bm);
      m.position.set(rx0 + 0.42 + i * 0.72, 0.85, rz); add(m);
    });
    station('blanket', 57.9, 0, rz + 0.6, 1.8, 'Deckenständer');
    // Heuraufe
    B.box(1.6, 0.9, 0.9, 61.3, 0, -16.6, M.black, { round: 0.1 });
    B.box(1.4, 0.2, 0.75, 61.3, 0.88, -16.6, M.hay, { collide: false, round: 0.06 });
    station('hay', 61.0, 0, -15.6, 1.6, 'Heuraufe');
    // Tränke vor dem Unterstand
    B.box(1.9, 0.55, 0.7, 54.2, 0, -13.4, plastic(0x8d9aa8), { round: 0.08 });
    const tw = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.5), M.water); tw.position.set(54.2, 0.5, -13.4); scene.add(tw);
    station('water', 54.2, 0, -13.4, 1.6, 'Tränke');
    // Strohballen zum Raufklettern aufs Dach (oben wartet ein Hufeisen)
    hayBale(B, M, 54.6, -16.8, Math.PI / 2);
    hayBale(B, M, 54.6, -17.2, Math.PI / 2, 0.6);
    hayBale(B, M, 54.6, -17.6, Math.PI / 2, 1.2);
    W.horseshoes.push([58.6, h + 0.18, -16.4]);
  }

  // ============================================================
  // GALOPPIERFELD
  // ============================================================
  const F = FIELD;
  const fc = fieldCanvas(F);
  rug(F, std({ map: texOf(fc), roughness: 0.95 }), 0.04, 1.2);
  const fColor = sampler(fc, F);
  const inTrack = (x, z) => {
    const ix = Math.min(x - F.x0, F.x1 - x), iz = Math.min(z - F.z0, F.z1 - z);
    const d = Math.min(ix, iz);
    return d > TRACK.inset - 0.2 && d < TRACK.inset + TRACK.w + 0.3;
  };
  W.grassAreas.push({
    ...F, y: 0.05, density: 0.32, height: 0.8, stubble: true,
    colorAt: (x, z) => { const c = fColor(x, z); return [c[0] * 1.05, c[1] * 1.0, c[2] * 0.7]; },
    isGrass: (x, z) => !inTrack(x, z) && x > F.x0 + 0.3 && x < F.x1 - 0.3 && z > F.z0 + 0.3 && z < F.z1 - 0.3,
  });
  W.zones.field = { ...F };
  // Strohballen-Sprünge quer über die Sandbahn
  const tc = TRACK.inset + TRACK.w / 2;
  W.fieldJumps = [];
  for (const [x, z] of [[F.x0 + tc, -6], [F.x0 + tc, 12], [F.x1 - tc, 12], [F.x1 - tc, -6], [(F.x0 + F.x1) / 2, F.z0 + tc], [(F.x0 + F.x1) / 2, F.z1 - tc]]) {
    const along = Math.abs(z - (F.z0 + tc)) < 0.1 || Math.abs(z - (F.z1 - tc)) < 0.1;
    if (along) { hayBale(B, M, x, z - 0.72, Math.PI / 2); hayBale(B, M, x, z + 0.72, Math.PI / 2); }
    else { hayBale(B, M, x - 0.72, z, 0); hayBale(B, M, x + 0.72, z, 0); }
    // Fähnchen an den Seiten
    for (const s of [-1, 1]) {
      const fx = along ? x : x + s * 1.7, fz = along ? z + s * 1.7 : z;
      B.box(0.06, 1.3, 0.06, fx, 0, fz, M.white, { collide: false, round: 0.01 });
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.28), new THREE.MeshStandardMaterial({ color: s < 0 ? 0xd8282d : 0xffffff, side: THREE.DoubleSide, roughness: 0.6 }));
      flag.position.set(fx + (along ? 0 : 0.2), 1.12, fz + (along ? 0.2 : 0)); flag.rotation.y = along ? Math.PI / 2 : 0;
      add(flag);
    }
    W.fieldJumps.push({ x, z, along });
  }
  // Rundballen auf dem Feld
  const roundBale = (x, z, rot, y = 0) => {
    const g = new THREE.CylinderGeometry(0.68, 0.68, 1.25, 28, 1);
    g.rotateZ(Math.PI / 2);
    B.mesh(g, M.hay, x, y + 0.68, z, rot);
    const wrap = new THREE.CylinderGeometry(0.69, 0.69, 0.08, 28, 1, true); wrap.rotateZ(Math.PI / 2);
    for (const o of [-0.4, 0.4]) B.mesh(wrap, std({ color: 0xe9e2cc, roughness: 0.7 }), x + Math.cos(rot) * o, y + 0.68, z - Math.sin(rot) * o, rot);
    P.box(x, z, 0.65, 0.65, y, y + 1.3, rot);
  };
  roundBale(73.5, -10, 0.3); roundBale(78.8, 1.5, 1.2); roundBale(74, 14.5, 2.1); roundBale(75.4, 14.8, 1.9);
  // Strohballen-Turm mit Hufeisen
  hayBale(B, M, 80.4, 18.6, 0); hayBale(B, M, 80.4, 19.5, 0); hayBale(B, M, 80.4, 19.05, 0, 0.6);
  W.horseshoes.push([80.4, 1.2, 19.05]);
  // Vogelscheuche
  {
    const sx = 76.5, sz = -3.5;
    B.box(0.12, 2.3, 0.12, sx, 0, sz, M.pineDark, { round: 0.02 });
    B.box(1.7, 0.1, 0.1, sx, 1.75, sz, M.pineDark, { round: 0.02, collide: false });
    B.box(0.6, 0.75, 0.32, sx, 1.15, sz, plastic(0x3f74c8, { rough: 0.9 }), { round: 0.08, collide: false });
    for (const s of [-1, 1]) B.box(0.55, 0.2, 0.22, sx + s * 0.5, 1.68, sz, plastic(0x3f74c8, { rough: 0.9 }), { round: 0.06, collide: false });
    B.mesh(new THREE.SphereGeometry(0.24, 16, 12), std({ color: 0xe8d7a8, roughness: 0.9 }), sx, 2.2, sz);
    B.mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20), std({ color: 0xc89a48, roughness: 0.8 }), sx, 2.36, sz);
    B.mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.25, 16), std({ color: 0xc89a48, roughness: 0.8 }), sx, 2.38, sz);
    for (const s of [-1, 1]) B.mesh(new THREE.SphereGeometry(0.03, 8, 6), M.black, sx + s * 0.08, 2.25, sz + 0.22);
    B.mesh(new THREE.ConeGeometry(0.035, 0.14, 8), M.orange, sx, 2.17, sz + 0.28, 0, { rx: Math.PI / 2 });
    P.box(sx, sz, 0.2, 0.2, 0, 2.3);
  }
  // Mohn und Kornblumen am Feldrand
  {
    const n = 220, stem = new THREE.CylinderGeometry(0.008, 0.01, 0.34, 4); stem.translate(0, 0.17, 0);
    const head = new THREE.SphereGeometry(0.06, 8, 6); head.scale(1, 0.55, 1); head.translate(0, 0.36, 0);
    const sm = new THREE.InstancedMesh(stem, std({ color: 0x4c8a2e, roughness: 0.8 }), n);
    const hm = new THREE.InstancedMesh(head, std({ color: 0xffffff, roughness: 0.6 }), n);
    const r = T.rng(91), m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const side = i % 4;
      const t = r();
      const x = side < 2 ? F.x0 + 0.25 + (side ? F.x1 - F.x0 - 0.5 : 0) + (r() - 0.5) * 0.3 : F.x0 + t * (F.x1 - F.x0);
      const z = side < 2 ? F.z0 + t * (F.z1 - F.z0) : F.z0 + 0.25 + (side === 3 ? F.z1 - F.z0 - 0.5 : 0) + (r() - 0.5) * 0.3;
      const s = 0.8 + r() * 0.6;
      m4.compose(new THREE.Vector3(x, 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.3)), new THREE.Vector3(s, s, s));
      sm.setMatrixAt(i, m4); hm.setMatrixAt(i, m4);
      hm.setColorAt(i, col.set(r() < 0.65 ? 0xe8242c : 0x4a6ee0));
    }
    sm.castShadow = hm.castShadow = false;
    scene.add(sm, hm);
  }

  // ============================================================
  // SPIELPLATZ
  // ============================================================
  const Pl = PLAY;
  rug(Pl, std({ map: texOf(rubberCanvas(), [(Pl.x1 - Pl.x0) / 4, (Pl.z1 - Pl.z0) / 4]), roughness: 0.9 }), 0.05, 0.8);
  const pg = W.playground = { swings: [], seesaw: null, slide: null, tramp: null };
  // --- Schaukel ---
  {
    const xa = 40.2, xb = 46.6, z = 14.2, top = 3.25;
    const frame = plastic(0x2e6fd8);
    for (const x of [xa, xb]) {
      B.rod([x, 0, z - 1.3], [x, top, z], 0.07, frame);
      B.rod([x, 0, z + 1.3], [x, top, z], 0.07, frame);
      B.rod([x, 1.1, z - 0.86], [x, 1.1, z + 0.86], 0.04, frame);
      for (const s of [-1, 1]) P.box(x, z + s * 1.15, 0.15, 0.2, 0, 1.8).walkable = false;
    }
    B.rod([xa - 0.2, top, z], [xb + 0.2, top, z], 0.08, M.yellow);
    const seatMat = plastic(0xd8282d), chain = std({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.35 });
    const L = 2.35;
    for (const x of [41.9, 44.9]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, top - 0.05, z);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.3), seatMat);
      seat.position.y = -L; seat.castShadow = true; pivot.add(seat);
      for (const s of [-1, 1]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, L, 6), chain);
        c.position.set(s * 0.29, -L / 2, 0); c.castShadow = true; pivot.add(c);
      }
      scene.add(pivot);
      pg.swings.push({ pivot, seat, L, ang: 0, vel: 0, rider: null, x, z, swingT: 0 });
    }
  }
  // --- Rutschturm ---
  {
    const cx = 51.2, cz = 13.0, h = 2.2, hw = 1.2;
    const post = plastic(0x2f9a4a);
    for (const [ox, oz] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) {
      B.box(0.16, 3.7, 0.16, cx + ox, 0, cz + oz, post, { round: 0.03 });
    }
    B.box(hw * 2 + 0.2, 0.15, hw * 2 + 0.2, cx, h - 0.15, cz, M.pine, { round: 0.03, collide: false });
    const deck = P.box(cx, cz, hw + 0.1, hw + 0.1, h - 0.15, h);
    deck.walkable = true;
    // Dach
    const roof = new THREE.ConeGeometry(1.95, 0.9, 4, 1); roof.rotateY(Math.PI / 4);
    B.mesh(roof, M.red, cx, 3.7 + 0.45, cz);
    // Geländer (Westseite offen für die Leiter, Ostseite offen für die Rutsche)
    const rail = plastic(0xf3b31c);
    for (const s of [-1, 1]) {
      B.box(hw * 2, 0.75, 0.08, cx, h, cz + s * hw, rail, { round: 0.03, collide: false });
      P.box(cx, cz + s * hw, hw, 0.08, h, h + 0.8).walkable = false;
    }
    for (const s of [-1, 1]) {
      B.box(0.08, 0.75, 0.75, cx + hw, h, cz + s * 0.82, rail, { round: 0.03, collide: false });
      P.box(cx + hw, cz + s * 0.82, 0.08, 0.38, h, h + 0.8).walkable = false;
      B.box(0.08, 0.75, 0.62, cx - hw, h, cz + s * 0.88, rail, { round: 0.03, collide: false });
      P.box(cx - hw, cz + s * 0.88, 0.08, 0.31, h, h + 0.8).walkable = false;
    }
    ladder(B, M, W, cx - hw - 0.1, 0, cz, h + 0.1, Math.PI / 2, M.yellow);
    // Rutsche
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx + hw - 0.1, h + 0.02, cz), new THREE.Vector3(cx + hw + 1.2, h - 0.45, cz),
      new THREE.Vector3(cx + hw + 2.9, 1.0, cz), new THREE.Vector3(cx + hw + 4.4, 0.42, cz), new THREE.Vector3(cx + hw + 5.4, 0.36, cz),
    ], false, 'centripetal');
    const sMat = new THREE.MeshPhysicalMaterial({ color: 0xffb21c, roughness: 0.25, clearcoat: 0.8, side: THREE.DoubleSide });
    const slideMesh = new THREE.Mesh(troughGeo(curve, 48), sMat);
    add(slideMesh);
    // Stützen und Kollision unter der Rutsche (nicht begehbar)
    for (const [t, y0] of [[0.45, 0], [0.82, 0]]) {
      const p = curve.getPointAt(t);
      for (const s of [-1, 1]) B.box(0.08, p.y - 0.2, 0.08, p.x, y0, cz + s * 0.3, post, { collide: false, round: 0.02 });
    }
    for (let k = 0; k < 5; k++) {
      const a = curve.getPointAt(k / 5), b = curve.getPointAt((k + 1) / 5);
      const c = P.box((a.x + b.x) / 2, cz, Math.abs(b.x - a.x) / 2, 0.42, 0, Math.max(a.y, b.y));
      c.walkable = false; c.noCam = true;
    }
    pg.slide = { curve, entry: { x0: cx + hw - 0.75, x1: cx + hw + 0.25, z0: cz - 0.42, z1: cz + 0.42, y: h }, exitYaw: Math.PI / 2 };
    W.horseshoes.push([cx - 0.5, h, cz - 0.6]);
  }
  // --- Trampolin ---
  {
    const tx = 57.6, tz = 19.6, R = 1.65, h = 0.55;
    const ringMat = plastic(0x2e6fd8);
    const padMat = std({ color: 0x1c1c22, roughness: 0.75 });
    const ring = new THREE.TorusGeometry(R + 0.12, 0.14, 10, 48); ring.rotateX(Math.PI / 2);
    B.mesh(ring, ringMat, tx, h, tz);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.3;
      B.rod([tx + Math.cos(a) * (R + 0.1), h, tz + Math.sin(a) * (R + 0.1)], [tx + Math.cos(a) * (R + 0.2), 0, tz + Math.sin(a) * (R + 0.2)], 0.04, M.metal);
    }
    const pad = new THREE.Mesh(new THREE.CircleGeometry(R, 40), padMat);
    pad.rotation.x = -Math.PI / 2; pad.position.set(tx, h - 0.02, tz); pad.receiveShadow = true; scene.add(pad);
    const col = P.box(tx, tz, R * 0.8, R * 0.8, 0, h);
    col.tramp = true;
    pg.tramp = { x: tx, z: tz, R, h, pad, col, dip: 0, dipV: 0 };
    W.horseshoes.push([tx, 3.5, tz]);
  }
  // --- Wippe ---
  {
    const wx = 41.4, wz = 21.0, ph = 0.5, half = 1.75;
    B.box(0.5, ph - 0.05, 0.35, wx, 0, wz, M.metal, { round: 0.06 });
    const beam = new THREE.Group(); beam.position.set(wx, ph, wz);
    const board = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.1, 0.32), plastic(0xf06aa8)); board.castShadow = true; beam.add(board);
    for (const s of [-1, 1]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.4), plastic(0xf3b31c)); seat.position.set(s * (half - 0.3), 0.08, 0); beam.add(seat);
      const grip = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 16, Math.PI), M.metal); grip.position.set(s * (half - 0.65), 0.08, 0); grip.rotation.y = Math.PI / 2; beam.add(grip);
    }
    scene.add(beam);
    P.box(wx, wz, half, 0.18, 0, 0.45).walkable = false;
    pg.seesaw = { beam, x: wx, z: wz, y: ph, half, ang: 0, phase: 0, riders: [null, null], t: 0 };
  }
  // --- Sandkasten ---
  {
    const sx = 49.6, sz = 20.4, s = 1.8;
    pg.sandbox = { x: sx, z: sz, s };
    for (const [ox, oz, w, d] of [[0, -s, s * 2 + 0.3, 0.3], [0, s, s * 2 + 0.3, 0.3], [-s, 0, 0.3, s * 2 - 0.3], [s, 0, 0.3, s * 2 - 0.3]]) B.box(w, 0.32, d, sx + ox, 0, sz + oz, M.pine, { uv: 1.2 });
    B.box(s * 2 - 0.3, 0.2, s * 2 - 0.3, sx, 0, sz, M.sand, { collide: false, round: 0.04, uv: 1.5 });
    // Sandburg, Eimer, Schaufel
    B.mesh(new THREE.ConeGeometry(0.4, 0.5, 18), M.sand, sx - 0.5, 0.2 + 0.25, sz - 0.3);
    B.mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.3, 14), M.sand, sx - 0.05, 0.35, sz - 0.6);
    B.mesh(new THREE.ConeGeometry(0.16, 0.25, 14), M.sand, sx - 0.05, 0.62, sz - 0.6);
    B.mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.25, 14, 1, true), plastic(0x2e6fd8), sx + 0.7, 0.32, sz + 0.4, 0, { rx: 0.2 });
    B.box(0.12, 0.03, 0.5, sx + 0.3, 0.21, sz + 0.8, plastic(0xf06aa8), { collide: false, rot: 0.5 });
  }
  // Bank am Spielplatz
  B.box(2.2, 0.12, 0.7, 60.2, 0.55, 12.4, M.pine, { collide: false });
  for (const sx of [-0.9, 0.9]) B.box(0.15, 0.55, 0.6, 60.2 + sx, 0, 12.4, M.pineDark, { collide: false });
  P.box(60.2, 12.4, 1.1, 0.35, 0, 0.67);
  // Lichterketten für die Nacht
  const sag = (a, b, s = 0.3) => { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * s, a[2] + (b[2] - a[2]) * t)); } return pts; };
  W.fairyStrings = [
    sag([40.2, 3.2, 14.2], [46.6, 3.2, 14.2], 0.2),
    sag([Me.x0, 1.05, gW[0]], [Me.x0, 1.05, Me.z0], 0.35), sag([Me.x0, 1.05, Me.z0], [Me.x1, 1.05, Me.z0], 0.6),
    sag([Me.x0, 1.05, gW[1]], [Me.x0, 1.05, Me.z1], 0.35), sag([Me.x0, 1.05, Me.z1], [gS[0], 1.05, Me.z1], 0.3),
  ];
  W.fireflyAreas = [[Me.x0 + 1, Me.x1 - 1, Me.z0 + 1, Me.z1 - 1]];
}
