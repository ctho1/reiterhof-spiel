// Prozedurale Canvas-Texturen
import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, repeat = [1, 1], srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// ---------- Fototexturen (aus den Hof-Fotos, siehe tools/photo_textures.py) ----------
export const PHOTO = {};
const PHOTO_NAMES = ['pine', 'pinelight', 'laminate', 'sawdust', 'carpet', 'plaster', 'matgrass', 'matpath', 'brick'];
const PHOTO_NORMALS = ['pine', 'laminate', 'sawdust', 'carpet', 'plaster', 'matgrass', 'matpath'];
export async function loadPhotos(base = 'assets/tex/') {
  const load = (n) => new Promise((res) => {
    const im = new Image();
    im.onload = () => { PHOTO[n] = im; res(); };
    im.onerror = () => { console.warn('Textur fehlt', n); res(); };
    im.src = base + n + '.jpg';
  });
  await Promise.all([...PHOTO_NAMES.map(load), ...PHOTO_NORMALS.map((n) => load(n + '_n'))]);
}
const photoCache = new Map();
// gemeinsame Bildquelle, eigene Wiederholung je Aufruf (die GPU laedt das Bild nur einmal)
export function photoTex(name, repeat = [1, 1]) {
  if (!PHOTO[name]) return null;
  let base = photoCache.get(name);
  if (!base) {
    base = new THREE.Texture(PHOTO[name]);
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.anisotropy = 12;
    base.colorSpace = name.endsWith('_n') ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    base.needsUpdate = true;
    photoCache.set(name, base);
  }
  const t = base.clone();
  t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  return t;
}

function hex(c) { return '#' + new THREE.Color(c).getHexString(); }
function shade(c, f) { const col = new THREE.Color(c); col.multiplyScalar(f); return hex(col); }

// Einfaches Wertrauschen fuer Canvas
function noise2(seed) {
  const r = rng(seed);
  const N = 256;
  const p = new Float32Array(N * N);
  for (let i = 0; i < p.length; i++) p[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const g = (a, b) => p[((a & 255) + (b & 255) * N)];
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
}

const cache = {};
function cached(key, fn) { return cache[key] || (cache[key] = fn()); }

// ---------- Holz ----------
export function woodTex(key, o = {}) {
  return cached('wood' + key, () => {
    const W = o.w ?? 512, H = o.h ?? 512;
    const c = canvas(W, H), g = c.getContext('2d');
    const r = rng(o.seed ?? 7);
    const n = noise2(o.seed ?? 7);
    const base = new THREE.Color(o.base ?? 0xd9b17a);
    const dark = new THREE.Color(o.dark ?? 0xa8743e);
    const img = g.createImageData(W, H);
    const knots = [];
    for (let i = 0; i < (o.knots ?? 3); i++) knots.push([r() * W, r() * H, 6 + r() * 12]);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let gx = x, gy = y;
        let warp = n(x * 0.01, y * 0.004) * 30;
        for (const [kx, ky, kr] of knots) {
          const dx = x - kx, dy = (y - ky) * 0.35;
          const d = Math.sqrt(dx * dx + dy * dy);
          warp += (kr * 40) / (d + kr) * Math.sign(dx);
        }
        const ring = Math.sin((gx + warp) * (o.freq ?? 0.12) + n(gx * 0.02, gy * 0.01) * 4);
        let t = 0.5 + 0.5 * ring;
        t = Math.pow(t, o.sharp ?? 3);
        const fine = n(gx * 0.5, gy * 0.02) * 0.25;
        const v = Math.min(1, t * 0.75 + fine) * (o.contrast ?? 0.55);
        let col = base.clone().lerp(dark, v);
        for (const [kx, ky, kr] of knots) {
          const dx = x - kx, dy = (y - ky) * 0.5;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < kr) col.lerp(dark.clone().multiplyScalar(0.6), (1 - d / kr) * 0.9);
        }
        const i = (y * W + x) * 4;
        img.data[i] = col.r * 255; img.data[i + 1] = col.g * 255; img.data[i + 2] = col.b * 255; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    if (o.planks) {
      g.strokeStyle = 'rgba(60,40,20,0.35)';
      g.lineWidth = 2;
      for (let i = 1; i < o.planks; i++) { g.beginPath(); g.moveTo(i * W / o.planks, 0); g.lineTo(i * W / o.planks, H); g.stroke(); }
    }
    return tex(c, o.repeat ?? [1, 1]);
  });
}

// ---------- Raufaser-Putz ----------
export function plasterTex() {
  return cached('plaster', () => {
    const W = 512, c = canvas(W, W), g = c.getContext('2d');
    const r = rng(3);
    g.fillStyle = '#808080'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 9000; i++) {
      const x = r() * W, y = r() * W, s = 1 + r() * 3.5;
      const v = 100 + r() * 120;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.ellipse(x, y, s, s * (0.6 + r() * 0.6), r() * 3, 0, Math.PI * 2); g.fill();
    }
    const t = tex(c, [10, 5], false);
    return t;
  });
}

// ---------- Teppich ----------
export function carpetTex() {
  return cached('carpet', () => {
    const W = 512, c = canvas(W, W), g = c.getContext('2d');
    const img = g.createImageData(W, W);
    const r = rng(11);
    const n = noise2(5);
    for (let i = 0; i < W * W; i++) {
      const x = i % W, y = (i / W) | 0;
      const v = 40 + r() * 26 + n(x * 0.05, y * 0.05) * 10;
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v + 3; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return tex(c, [24, 18]);
  });
}

export function carpetBump() {
  return cached('carpetBump', () => {
    const W = 256, c = canvas(W, W), g = c.getContext('2d');
    const img = g.createImageData(W, W);
    const r = rng(12);
    for (let i = 0; i < W * W; i++) {
      const v = r() * 255;
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return tex(c, [48, 36], false);
  });
}

// ---------- Saegespaene ----------
export function sawdustTex() {
  return cached('sawdust', () => {
    const W = 512, c = canvas(W, W), g = c.getContext('2d');
    const r = rng(21);
    g.fillStyle = '#e8cfa4'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 14000; i++) {
      const x = r() * W, y = r() * W;
      const t = r();
      g.fillStyle = t < 0.4 ? '#b86f35' : t < 0.7 ? '#d49a5c' : t < 0.9 ? '#f3e3c6' : '#8d4f22';
      g.beginPath(); g.ellipse(x, y, 1 + r() * 3, 0.6 + r() * 1.4, r() * 3.14, 0, Math.PI * 2); g.fill();
    }
    return tex(c, [1, 1]);
  });
}

// ---------- Stroh/Heu ----------
export function hayTex() {
  return cached('hay', () => {
    const W = 256, c = canvas(W, W), g = c.getContext('2d');
    const r = rng(31);
    g.fillStyle = '#d9a63c'; g.fillRect(0, 0, W, W);
    for (let i = 0; i < 1500; i++) {
      const x = r() * W, y = r() * W, a = (r() - 0.5) * 0.9, l = 10 + r() * 30;
      g.strokeStyle = r() < 0.5 ? '#f2cc66' : r() < 0.5 ? '#b78325' : '#ffe08a';
      g.lineWidth = 1 + r() * 1.5;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    return tex(c, [1, 1]);
  });
}

// ---------- Backstein ----------
export function brickTex(key = 'orange', o = {}) {
  return cached('brick' + key, () => {
    const W = 512, c = canvas(W, W), g = c.getContext('2d');
    const r = rng(41);
    g.fillStyle = o.mortar ?? '#d9b79a'; g.fillRect(0, 0, W, W);
    const bh = 32, bw = 80;
    for (let row = 0; row < W / bh; row++) {
      const off = (row % 2) * bw / 2;
      for (let col = -1; col < W / bw + 1; col++) {
        const x = col * bw + off, y = row * bh;
        const base = new THREE.Color(o.color ?? 0xd8703a).multiplyScalar(0.85 + r() * 0.25);
        g.fillStyle = hex(base);
        g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
        for (let k = 0; k < 20; k++) {
          g.fillStyle = `rgba(${r() < 0.5 ? '255,220,180' : '90,40,20'},0.12)`;
          g.fillRect(x + 3 + r() * (bw - 10), y + 3 + r() * (bh - 10), 3, 2);
        }
      }
    }
    return tex(c, [1, 1]);
  });
}

// ---------- Fliesen (Waschplatz) ----------
export function cobbleTex() {
  return cached('cobble', () => {
    const W = 512, c = canvas(W, W), g = c.getContext('2d');
    const r = rng(51);
    g.fillStyle = '#7d7d82'; g.fillRect(0, 0, W, W);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = 150 + r() * 50;
      g.fillStyle = `rgb(${v},${v},${v + 6})`;
      const px = x * 64 + 4 + r() * 4, py = y * 64 + 4 + r() * 4;
      g.beginPath();
      g.roundRect(px, py, 54 + r() * 4, 54 + r() * 4, 12);
      g.fill();
    }
    return tex(c, [1, 1]);
  });
}

// ---------- Sand (Reitplatz) ----------
export function sandTex() {
  return cached('sand', () => {
    const W = 512, c = canvas(W, W), g = c.getContext('2d');
    const img = g.createImageData(W, W);
    const r = rng(61);
    const n = noise2(62);
    for (let i = 0; i < W * W; i++) {
      const x = i % W, y = (i / W) | 0;
      const v = n(x * 0.03, y * 0.03) * 25 + r() * 30;
      img.data[i * 4] = 205 + v * 0.6; img.data[i * 4 + 1] = 178 + v * 0.5; img.data[i * 4 + 2] = 135 + v * 0.3; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // Hufspuren
    for (let i = 0; i < 160; i++) {
      const x = r() * W, y = r() * W;
      g.strokeStyle = 'rgba(120,90,60,0.35)'; g.lineWidth = 3;
      g.beginPath(); g.arc(x, y, 6, 0.3, Math.PI * 2 - 0.3); g.stroke();
    }
    return tex(c, [4, 4]);
  });
}

// ---------- Spielmatte ----------
// Liefert {texture, isGrass(u,v)}; u,v in [0,1]
export function playMatTex(paths, extras) {
  return cached('mat', () => {
    const W = 4096, H = 3072;
    const c = canvas(W, H), g = c.getContext('2d');
    const r = rng(71);
    const n = noise2(72);
    // Grasgrund (klein berechnet, hochskaliert)
    {
      const sw = 1024, sh = 768;
      const sc = canvas(sw, sh), sg = sc.getContext('2d');
      const img = sg.createImageData(sw, sh);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const v = n(x * 0.016, y * 0.016) * 0.6 + n(x * 0.12, y * 0.12) * 0.25 + r() * 0.15;
          const i = (y * sw + x) * 4;
          img.data[i] = 55 + v * 40; img.data[i + 1] = 135 + v * 60; img.data[i + 2] = 45 + v * 25; img.data[i + 3] = 255;
        }
      }
      sg.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(sc, 0, 0, W, H);
      if (PHOTO.matgrass) {
        // echter Teppichflor aus dem Foto, grossflaechige Variation darueber
        const pat = g.createPattern(PHOTO.matgrass, 'repeat');
        pat.setTransform(new DOMMatrix().scale(0.62));
        g.fillStyle = pat; g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.7;
        g.drawImage(sc, 0, 0, W, H);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
      // feine Halm-Struktur
      for (let i = 0; i < (PHOTO.matgrass ? 0 : 60000); i++) {
        const x = r() * W, y = r() * H;
        g.fillStyle = r() < 0.5 ? 'rgba(30,90,25,0.35)' : 'rgba(150,210,90,0.3)';
        g.fillRect(x, y, 2, 5);
      }
    }
    // Teppichgrün in ein natürliches Wiesengrün rücken
    g.globalCompositeOperation = 'color'; g.globalAlpha = 0.5; g.fillStyle = 'rgb(116,136,62)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    // Kleepolster mit Blüten (wie auf dem Teppich gedruckt)
    for (let i = 0; i < 38; i++) {
      const x = r() * W, y = r() * H, s = 26 + r() * 40;
      for (let k = 0; k < 9; k++) {
        g.fillStyle = `rgba(${44 + r() * 22},${84 + r() * 26},${40 + r() * 16},0.5)`;
        g.beginPath(); g.arc(x + (r() - 0.5) * s * 1.3, y + (r() - 0.5) * s, s * (0.28 + r() * 0.3), 0, Math.PI * 2); g.fill();
      }
      for (let k = 0; k < 14; k++) {
        g.fillStyle = r() < 0.6 ? 'rgba(214,70,140,0.9)' : 'rgba(250,170,210,0.9)';
        g.beginPath(); g.arc(x + (r() - 0.5) * s * 1.4, y + (r() - 0.5) * s * 1.1, 2.5 + r() * 3, 0, Math.PI * 2); g.fill();
      }
    }
    // Wege
    for (const p of paths) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = '#8f7a62'; g.lineWidth = p.w * W + 26;
      g.beginPath(); p.pts.forEach(([u, v], i) => (i ? g.lineTo(u * W, v * H) : g.moveTo(u * W, v * H))); g.stroke();
      g.strokeStyle = '#cdb394';
      if (PHOTO.matpath) { const pp = g.createPattern(PHOTO.matpath, 'repeat'); pp.setTransform(new DOMMatrix().scale(0.5)); g.strokeStyle = pp; }
      g.lineWidth = p.w * W;
      g.beginPath(); p.pts.forEach(([u, v], i) => (i ? g.lineTo(u * W, v * H) : g.moveTo(u * W, v * H))); g.stroke();
    }
    // Kies-Punkte auf Wegen: per Pixeltest
    const id = g.getImageData(0, 0, W, H);
    const isPath = (x, y) => { const i = (y * W + x) * 4; return id.data[i] > 180 && id.data[i + 1] > 160; };
    for (let i = 0; i < (PHOTO.matpath ? 0 : 70000); i++) {
      const x = (r() * W) | 0, y = (r() * H) | 0;
      if (!isPath(x, y)) continue;
      const v = 150 + r() * 80;
      g.fillStyle = `rgb(${v},${v * 0.9},${v * 0.78})`;
      g.beginPath(); g.arc(x, y, 1.5 + r() * 3.5, 0, Math.PI * 2); g.fill();
    }
    if (extras) extras(g, W, H, r);
    // Blumen
    for (let i = 0; i < 400; i++) {
      const x = r() * W, y = r() * H;
      const cols = ['#ffffff', '#ffd84a', '#ff8fb0', '#b58cff', '#ffffff'];
      g.fillStyle = cols[(r() * cols.length) | 0];
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#ffcc33'; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    }
    const final = g.getImageData(0, 0, W, H).data;
    const isGrass = (u, v) => {
      const x = Math.max(0, Math.min(W - 1, (u * W) | 0)), y = Math.max(0, Math.min(H - 1, (v * H) | 0));
      const i = (y * W + x) * 4;
      return final[i + 1] > final[i] * 1.35 && final[i + 1] > 110;
    };
    const colorAt = (u, v) => {
      const x = Math.max(0, Math.min(W - 1, (u * W) | 0)), y = Math.max(0, Math.min(H - 1, (v * H) | 0));
      const i = (y * W + x) * 4;
      return [final[i] / 255, final[i + 1] / 255, final[i + 2] / 255];
    };
    const t = tex(c, [1, 1]);
    t.anisotropy = 16;
    return { texture: t, isGrass, colorAt };
  });
}

// ---------- Schilder / Text ----------
export function textTex(text, o = {}) {
  const W = o.w ?? 512, H = o.h ?? 128;
  const c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = o.bg ?? '#f5efe0'; g.fillRect(0, 0, W, H);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10); }
  g.fillStyle = o.color ?? '#3a2a1a';
  g.font = `${o.weight ?? 'bold'} ${o.size ?? 64}px ${o.font ?? '"Chalkboard SE", "Marker Felt", "Comic Sans MS", sans-serif'}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = String(text).split('\n'), room = W - (o.border ? 44 : 16), wide = Math.max(...lines.map((l) => g.measureText(l).width));
  if (wide > room) g.font = g.font.replace(/[\d.]+px/, ((o.size ?? 64) * room / wide).toFixed(1) + 'px');   // lange Texte passen sich dem Schild an
  lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * (o.size ?? 64) * 1.15));
  return tex(c, [1, 1]);
}

export function emojiTex(emoji, size = 128, bubble = true) {
  return cached('emoji' + emoji + bubble, () => {
    const c = canvas(size, size), g = c.getContext('2d');
    if (bubble) {
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath(); g.arc(size / 2, size / 2 - 6, size * 0.4, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(size * 0.42, size * 0.8); g.lineTo(size * 0.5, size * 0.98); g.lineTo(size * 0.58, size * 0.8); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3;
      g.beginPath(); g.arc(size / 2, size / 2 - 6, size * 0.4, 0, Math.PI * 2); g.stroke();
    }
    g.font = `${size * 0.48}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(emoji, size / 2, size / 2 - 3);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

export function radialTex(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  return cached('radial' + inner + outer, () => {
    const c = canvas(64, 64), g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  });
}

export { shade, hex };
