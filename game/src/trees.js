// Bäume, Büsche, Hecken und Tannen mit echtem Laub: viele kleine Blattbüschel (ausgestanzte Karten) auf
// Astwerk. Die Normalen zeigen aus der Krone heraus, dadurch fällt das Licht weich und plastisch darauf.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './textures.js';
import { LOD } from './detail.js';

export const windU = { uTreeT: { value: 0 }, uTreeW: { value: 1 } };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let TEX = null;
function textures() {
  if (TEX) return TEX;
  const r = rng(4711);
  // Atlas: links Laubbüschel, rechts Tannenzweig
  const leaf = canvasTex(1024, 512, (g) => {
    for (let i = 0; i < 150; i++) {
      const a = r() * 6.283, d = Math.pow(r(), 0.6) * 205, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
      const l = 30 + r() * 24, w = l * (0.42 + r() * 0.12), v = 150 + r() * 100 - (1 - i / 150) * 60;
      g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.8);
      g.fillStyle = `rgb(${v * 0.97 | 0},${v | 0},${v * 0.86 | 0})`;
      g.beginPath(); g.moveTo(-l * 0.5, 0); g.quadraticCurveTo(-l * 0.1, -w, l * 0.55, 0); g.quadraticCurveTo(-l * 0.1, w, -l * 0.5, 0); g.fill();
      g.strokeStyle = 'rgba(255,255,235,0.28)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l * 0.45, 0); g.lineTo(l * 0.45, 0); g.stroke();
      g.restore();
    }
    // Tannenzweig: von links (Stamm) nach rechts (Spitze)
    g.lineCap = 'round';
    const twig = (x0, y0, x1, y1, n, len) => {
      g.strokeStyle = '#8a7a66'; g.lineWidth = 5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const ang = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, v = 120 + r() * 120;
        g.strokeStyle = `rgb(${v * 0.9 | 0},${v | 0},${v * 0.92 | 0})`; g.lineWidth = 3.4;
        for (const s of [-1, 1]) { const a = ang + s * (0.75 + r() * 0.35), l = len * (0.7 + r() * 0.5) * (1 - t * 0.35); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      }
    };
    for (let k = 0; k < 7; k++) { const x = 530 + k * 58, l = 205 * (1 - k / 8.2); for (const s of [-1, 1]) twig(x, 256, x + l * 0.62, 256 + s * l, 30, 27); }
    twig(516, 256, 1005, 256, 90, 32);
  });
  const bark = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#8b7560'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const x = r() * w, y = r() * h, l = 30 + r() * 110;
      g.strokeStyle = r() < 0.6 ? `rgba(52,38,28,${0.15 + r() * 0.4})` : `rgba(190,170,145,${0.1 + r() * 0.3})`; g.lineWidth = 1 + r() * 4;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 16, y + l / 2, x + (r() - 0.5) * 8, y + l); g.stroke();
    }
  });
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  return (TEX = { leaf, bark });
}

let MATS = null;
export function treeMaterials() {
  if (MATS) return MATS;
  const T = textures();
  const leaf = new THREE.MeshStandardMaterial({ map: T.leaf, vertexColors: true, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.78 });
  leaf.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, windU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTreeT, uTreeW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec4 tw = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  tw = instanceMatrix * tw;
  #endif
  tw = modelMatrix * tw;
  float g = sin(uTreeT * 0.9 + tw.x * 0.12 + tw.z * 0.09) * 0.6 + sin(uTreeT * 1.9 + tw.x * 0.3) * 0.4;
  float fl = sin(uTreeT * 3.7 + tw.x * 3.1 + tw.y * 4.3 + tw.z * 2.7);
  transformed.x += (g * 0.035 * position.y * 0.5 + fl * 0.014) * uTreeW;
  transformed.z += (g * 0.018 * position.y * 0.5 + fl * 0.010) * uTreeW; }`);
    // Rückseiten nicht umdrehen (Normalen sind Kronen-Normalen), Licht scheint etwas durchs Laub
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * diffuseColor.rgb * reflectedLight.directDiffuse * 0.0 + diffuseColor.rgb * 0.05;\n#include <opaque_fragment>');
  };
  leaf.customProgramCacheKey = () => 'leaf1';
  const bark = new THREE.MeshStandardMaterial({ map: T.bark, bumpMap: T.bark, bumpScale: 3, vertexColors: true, roughness: 0.95 });
  return (MATS = { leaf, bark });
}

// ---------- Geometrie ----------
function limb(pts, r0, r1, seg = 7) {
  const curve = new THREE.CatmullRomCurve3(pts), n = Math.max(3, pts.length * 2);
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const F = curve.computeFrenetFrames(n);
  const L = curve.getLength();
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = curve.getPointAt(t), rad = r0 + (r1 - r0) * Math.pow(t, 0.8);
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2, q = F.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[i], Math.sin(a));
      pos.push(p.x + q.x * rad, p.y + q.y * rad, p.z + q.z * rad); nor.push(q.x, q.y, q.z); uv.push(j / seg * 1.0, t * L * 0.6); col.push(1, 1, 1);
    }
  }
  const P = seg + 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * P + j; idx.push(a, a + 1, a + P, a + 1, a + P + 1, a + P); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
class Cards {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; }
  // Karte um c, aufgespannt von a und b
  quad(c, a, b, n, col, u0 = 0.005, u1 = 0.495) {
    const i = this.pos.length / 3;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(c.x + a.x * s + b.x * t, c.y + a.y * s + b.y * t, c.z + a.z * s + b.z * t);
      this.nor.push(n.x, n.y, n.z); this.uv.push(s < 0 ? u0 : u1, t < 0 ? 0.01 : 0.99); this.col.push(col.r, col.g, col.b);
    }
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    return g;
  }
}
const rndDir = (r) => { const z = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - z * z); return V(s * Math.cos(a), z, s * Math.sin(a)); };
function blobLeaves(C, r, c, rad, n, size, cen, hue, yLo, yHi) {
  for (let i = 0; i < n; i++) {
    const d = rndDir(r); if (d.y < -0.35) d.y *= -0.6; d.normalize();
    const p = c.clone().addScaledVector(d, rad * (0.72 + 0.32 * r()));
    const N = d.clone().multiplyScalar(0.55).add(p.clone().sub(cen).normalize().multiplyScalar(0.6)); N.y += 0.18; N.normalize();
    const f = d.clone().add(rndDir(r).multiplyScalar(0.75)).normalize();
    const a = V(0, 1, 0).cross(f).normalize(); if (a.lengthSq() < 0.1) a.set(1, 0, 0);
    const b = f.clone().cross(a), s = size * (0.75 + 0.5 * r()), w = r() * 6.28;
    const A = a.clone().multiplyScalar(Math.cos(w) * s).addScaledVector(b, Math.sin(w) * s), Bq = b.multiplyScalar(Math.cos(w) * s).addScaledVector(a, -Math.sin(w) * s);
    const k = THREE.MathUtils.smoothstep(p.y, yLo, yHi);
    const col = new THREE.Color().setHSL(hue + (r() - 0.5) * 0.035, 0.52 + r() * 0.12, (0.20 + 0.17 * k) * (0.85 + 0.3 * r()));
    C.quad(p, A, Bq, N, col);
  }
}
const cache = new Map();
// kind: tree | big | bush | hedge | spruce  →  { leaf, bark, deko }
export function treeGeo(kind, seed, q = 1) {
  const key = kind + seed + '/' + q; if (cache.has(key)) return cache.get(key);
  const r = rng(seed * 7919 + 13), C = new Cards(), wood = []; let deko = null;
  const Q = q * (LOD.mobile ? 0.6 : 1), sz = 1 / Math.sqrt(Q);
  if (kind === 'tree') {
    const top = V((r() - 0.5) * 0.3, 1.9, (r() - 0.5) * 0.3), cen = V(0, 2.55, 0), hue = 0.255 + (r() - 0.5) * 0.05;
    wood.push(limb([V(0, -0.15, 0), V(0.03, 0.5, 0.02), V(top.x * 0.6, 1.2, top.z * 0.6), top.clone(), V(top.x, 2.7, top.z)], 0.21, 0.05, 9));
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + seed; wood.push(limb([V(Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1), V(Math.cos(a) * 0.32, -0.06, Math.sin(a) * 0.32)], 0.1, 0.03, 5)); }
    const blobs = [[V(0, 3.15, 0), 0.72]];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.283 + r() * 0.6, R = 0.62 + r() * 0.24, y = 2.15 + r() * 0.65, c = V(Math.cos(a) * R, y, Math.sin(a) * R);
      blobs.push([c, 0.56 + r() * 0.2]); wood.push(limb([V(top.x * 0.7, 1.35 + r() * 0.4, top.z * 0.7), V(c.x * 0.5, y - 0.45, c.z * 0.5), c], 0.075, 0.02, 5));
    }
    for (const [c, R] of blobs) blobLeaves(C, r, c, R, Math.round(62 * Q), 0.26 * sz, cen, hue, 1.7, 3.6);
    // Äpfel oder Blüten
    const ap = [], red = seed % 3 !== 0;
    for (let i = 0; i < (red ? 26 : 80) * q; i++) { const [c, R] = blobs[(r() * blobs.length) | 0], d = rndDir(r); d.y = d.y * 0.6 - 0.1; d.normalize(); const g = new THREE.IcosahedronGeometry(red ? 0.055 : 0.03, 1); const p = c.clone().addScaledVector(d, R * 1.02); g.translate(p.x, p.y, p.z); ap.push(g); }
    if (ap.length) { deko = mergeGeometries(ap); deko.userData.color = red ? 0xc81e1e : 0xffb7d2; }
  } else if (kind === 'big') {
    wood.push(limb([V(0, -0.2, 0), V(0.04, 0.8, 0), V(0, 1.7, 0.05), V(0, 2.8, 0)], 0.27, 0.10, 10));
    for (let i = 0; i < 5; i++) { const a = i * 1.257; wood.push(limb([V(Math.cos(a) * 0.14, 0.14, Math.sin(a) * 0.14), V(Math.cos(a) * 0.45, -0.08, Math.sin(a) * 0.45)], 0.13, 0.03, 5)); }
    const cen = V(0, 3.1, 0);
    for (let i = 0; i < 9; i++) { const a = i / 8 * 6.283, R = i === 8 ? 0 : 0.95 + r() * 0.25, y = i === 8 ? 3.75 : 2.75 + r() * 0.65, c = V(Math.cos(a) * R, y, Math.sin(a) * R); wood.push(limb([V(0, 1.95 + r() * 0.3, 0), V(c.x * 0.5, y - 0.4, c.z * 0.5), c], 0.1, 0.025, 6)); blobLeaves(C, r, c, 0.62 + r() * 0.15, Math.round(72 * Q), 0.24 * sz, cen, 0.26, 2.2, 4.2); }
  } else if (kind === 'bush' || kind === 'hedge') {
    const hue = 0.27 + (r() - 0.5) * 0.05;
    if (kind === 'bush') for (let i = 0; i < 6; i++) { const a = r() * 6.283; blobLeaves(C, r, V(Math.cos(a) * 0.36, 0.34 + r() * 0.26, Math.sin(a) * 0.36), 0.36 + r() * 0.12, Math.round(34 * Q), 0.19 * sz, V(0, 0.2, 0), hue, 0, 1.0); }
    else for (let i = 0; i < 12; i++) blobLeaves(C, r, V(-2.75 + i * 0.5, 0.55 + (i % 2) * 0.42, (r() - 0.5) * 0.12), 0.46, Math.round(40 * Q), 0.2 * sz, V(-2.75 + i * 0.5, 0.4, 0), hue, 0, 1.4);
  } else { // Tanne, Höhe 5: dichte Etagen aus liegenden und hängenden Zweigen, dazu eine volle Spitze
    const H = 5, R = 1.42, n = Math.round(15 * Math.sqrt(q)), hue = 0.325 + (r() - 0.5) * 0.04;
    wood.push(limb([V(0, -0.3, 0), V(0, 1.2, 0), V(0, H * 0.8, 0)], 0.15, 0.02, 6));
    const tint = (t, k = 1) => new THREE.Color().setHSL(hue + r() * 0.03, 0.40, (0.135 + 0.10 * t) * k * (0.82 + 0.36 * r()));
    for (let i = 0; i < n; i++) {
      const t = i / n, y = 0.62 + (H - 1.0) * Math.pow(t, 0.95), rad = R * Math.pow(1 - t, 0.82) * (0.88 + r() * 0.24) + 0.20, m = Math.max(5, Math.round((9 - 3.5 * t) * Math.sqrt(q)));
      for (let j = 0; j < m; j++) {
        const a = (j + (i % 2) * 0.5 + (r() - 0.5) * 0.4) / m * 6.283, o = V(Math.cos(a), 0, Math.sin(a)), dr = 0.40 + r() * 0.25, L = rad * (0.85 + 0.3 * r());
        const dir = V(o.x, -dr, o.z).normalize().multiplyScalar(L * 0.54), c = V(0, y, 0).add(dir), N = V(o.x * 0.8, 0.62, o.z * 0.8).normalize();
        C.quad(c, dir, V(-o.z, 0, o.x).multiplyScalar(L * 0.54), N, tint(t), 0.503, 0.995);
        // hängend: von der Seite gesehen schließt das die Lücken zwischen den Etagen
        if (j % 2 === i % 2 || q > 0.45) C.quad(c.clone().add(V(0, -0.06, 0)), dir, V(-o.z * 0.35, 0.94, o.x * 0.35).multiplyScalar(Math.min(0.42, L * 0.40)), V(o.x, 0.35, o.z).normalize(), tint(t, 0.86), 0.503, 0.995);
      }
    }
    for (let j = 0; j < 3; j++) { const a = j * 1.047, o = V(Math.cos(a), 0, Math.sin(a)); C.quad(V(0, H - 0.42, 0), V(0, 0.62, 0), o.clone().multiplyScalar(0.30), V(-o.z * 0.7, 0.6, o.x * 0.7).normalize(), tint(1), 0.503, 0.995); }
  }
  const out = { leaf: C.geo(), bark: wood.length ? mergeGeometries(wood) : null, deko };
  cache.set(key, out);
  return out;
}
export function makeTree(kind, seed) {
  const G = treeGeo(kind, seed), M = treeMaterials(), g = new THREE.Group();
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.userData.noTop = true; g.add(m); return m; };
  add(G.leaf, M.leaf).userData.leaf = true;
  if (G.bark) add(G.bark, M.bark);
  if (G.deko) add(G.deko, new THREE.MeshStandardMaterial({ color: G.deko.userData.color, roughness: 0.4 }));
  return g;
}
