// Pferdedecken: Farben, Muster und Stofftextur (für Deckenständer, Hand und Pferd)
import * as THREE from 'three';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function blanketCanvas(col, motif) {
  const c = canvas(512, 512), g = c.getContext('2d');
  g.fillStyle = col; g.fillRect(0, 0, 512, 512);
  const light = 'rgba(255,255,255,0.75)';
  if (motif === 'herz') {
    g.fillStyle = light;
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
      const cx = x * 86 + (y % 2) * 43 + 20, cy = y * 86 + 30, s = 13;
      g.beginPath(); g.moveTo(cx, cy + s * 1.2);
      g.bezierCurveTo(cx - s * 1.8, cy, cx - s, cy - s * 1.3, cx, cy - s * 0.4);
      g.bezierCurveTo(cx + s, cy - s * 1.3, cx + s * 1.8, cy, cx, cy + s * 1.2); g.fill();
    }
  } else if (motif === 'stern') {
    g.fillStyle = '#fff2a8';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
      const cx = x * 86 + (y % 2) * 43 + 20, cy = y * 86 + 30;
      g.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 6 : 15; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      g.fill();
    }
  } else if (motif === 'karo') {
    g.fillStyle = 'rgba(255,255,255,0.22)';
    for (let k = 0; k < 512; k += 64) { g.fillRect(k, 0, 22, 512); g.fillRect(0, k, 512, 22); }
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 32; k < 512; k += 64) { g.fillRect(k, 0, 6, 512); g.fillRect(0, k, 512, 6); }
  } else {
    g.fillStyle = light;
    for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { g.beginPath(); g.arc(x * 58 + (y % 2) * 29 + 12, y * 58 + 16, 9, 0, 7); g.fill(); }
  }
  // Steppnaht-Rauten
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
  for (let i = -512; i < 1024; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 512, 512); g.stroke(); g.beginPath(); g.moveTo(i, 512); g.lineTo(i + 512, 0); g.stroke(); }
  return c;
}
export const BLANKETS = [
  { name: 'rosa mit Herzen', col: '#ec5f9c', trim: 0xffffff, motif: 'herz' },
  { name: 'blau mit Sternen', col: '#3566c9', trim: 0xffd84a, motif: 'stern' },
  { name: 'lila kariert', col: '#8a4fc0', trim: 0xffffff, motif: 'karo' },
  { name: 'mintgrün mit Punkten', col: '#3fae8c', trim: 0xfff4d6, motif: 'punkte' },
];


const texCache = new Map();
export function blanketTex(i) {
  if (!texCache.has(i)) {
    const b = BLANKETS[i % BLANKETS.length];
    const t = new THREE.CanvasTexture(blanketCanvas(b.col, b.motif));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    texCache.set(i, t);
  }
  return texCache.get(i);
}
const matCache = new Map();
export function blanketMat(i) {
  if (!matCache.has(i)) matCache.set(i, new THREE.MeshPhysicalMaterial({ map: blanketTex(i), roughness: 0.82, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide }));
  return matCache.get(i);
}
const trimCache = new Map();
export function blanketTrim(i) {
  if (!trimCache.has(i)) trimCache.set(i, new THREE.MeshPhysicalMaterial({ color: BLANKETS[i % BLANKETS.length].trim, roughness: 0.6, sheen: 0.4, side: THREE.DoubleSide }));
  return trimCache.get(i);
}
