// Partikel & schwebende Symbole
import * as THREE from 'three';
import { emojiTex, radialTex } from './textures.js';

function starTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,240,170,0.9)'); gr.addColorStop(1, 'rgba(255,220,100,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, r = i % 2 ? 5 : 30;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.parts = [];
    this.pool = [];
    this.tex = {
      heart: emojiTex('❤️', 128, false),
      star: starTex(),
      dust: radialTex('rgba(190,160,120,0.7)', 'rgba(190,160,120,0)'),
      snow: radialTex('rgba(255,255,255,0.8)', 'rgba(235,243,255,0)'),
      water: radialTex('rgba(120,190,255,0.9)', 'rgba(120,190,255,0)'),
      hay: radialTex('rgba(240,200,90,1)', 'rgba(240,200,90,0)'),
      dirt: radialTex('rgba(110,70,35,0.9)', 'rgba(110,70,35,0)'),
      grain: radialTex('rgba(240,200,100,1)', 'rgba(240,200,100,0.0)'),
      note: emojiTex('🎵', 128, false),
      sparkle: emojiTex('✨', 128, false),
    };
    this.confettiGeo = new THREE.PlaneGeometry(0.12, 0.07);
    this.confettiMats = [0xff5d8f, 0xffd84a, 0x4fc3ff, 0x7ee07a, 0xb58cff, 0xff9a3c].map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
  }
  sprite(texName, opts = {}) {
    let s = this.pool.pop();
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    }
    s.material.map = this.tex[texName];
    s.material.color.set(opts.color ?? 0xffffff);
    s.material.opacity = 1;
    s.material.blending = opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    s.material.needsUpdate = true;
    s.visible = true;
    this.scene.add(s);
    return s;
  }
  emit(type, pos, n = 1, o = {}) {
    for (let i = 0; i < n; i++) {
      const p = { life: 0, max: o.life ?? 1, vel: new THREE.Vector3(), grav: o.grav ?? 0, size: o.size ?? 0.3, grow: o.grow ?? 0, spin: 0 };
      if (type === 'confetti') {
        const m = new THREE.Mesh(this.confettiGeo, this.confettiMats[(Math.random() * this.confettiMats.length) | 0]);
        p.obj = m; p.mesh = true;
        p.vel.set((Math.random() - 0.5) * 6, 4 + Math.random() * 5, (Math.random() - 0.5) * 6);
        p.grav = -9; p.max = 2.5 + Math.random(); p.spin = (Math.random() - 0.5) * 20;
        m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
        this.scene.add(m);
      } else {
        const s = this.sprite(o.tex ?? type, o);
        p.obj = s;
        const sp = o.spread ?? 0.4;
        p.vel.set((Math.random() - 0.5) * sp * 2, (o.up ?? 1) * (0.6 + Math.random() * 0.8), (Math.random() - 0.5) * sp * 2);
        if (o.vel) p.vel.add(o.vel);
        p.size *= 0.7 + Math.random() * 0.6;
        s.scale.setScalar(p.size);
      }
      p.obj.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * (o.jitter ?? 0.3), (Math.random() - 0.5) * (o.jitter ?? 0.3) * 0.5, (Math.random() - 0.5) * (o.jitter ?? 0.3)));
      this.parts.push(p);
    }
  }
  hearts(pos, n = 4) { this.emit('heart', pos, n, { life: 1.4, size: 0.35, up: 1.2, spread: 0.5 }); }
  sparkles(pos, n = 8) { this.emit('star', pos, n, { life: 0.9, size: 0.4, up: 1.5, spread: 1.2, additive: true, grav: -2 }); }
  trail(pos, n = 2) { this.emit('star', pos, n, { life: 1.1, size: 0.2, up: 0.35, spread: 0.3, additive: true, grav: 0.3, jitter: 0.25 }); }
  dust(pos, n = 2) { this.emit('dust', pos, n, { life: 0.8, size: 0.5, up: 0.4, spread: 0.6, grow: 1.2, jitter: 0.4 }); }
  snowPuff(pos, n = 2) { this.emit('snow', pos, n, { life: 0.55, size: 0.16, up: 1.1, spread: 0.7, grav: -4, grow: 0.5, jitter: 0.12 }); }
  splash(pos, n = 10) { this.emit('water', pos, n, { life: 0.7, size: 0.22, up: 3, spread: 1.5, grav: -12 }); }
  hay(pos, n = 8) { this.emit('hay', pos, n, { life: 0.8, size: 0.15, up: 1.8, spread: 1.2, grav: -8 }); }
  dirt(pos, n = 10) { this.emit('dirt', pos, n, { life: 0.8, size: 0.25, up: 2.2, spread: 1.4, grav: -9 }); }
  confetti(pos, n = 60) { this.emit('confetti', pos, n); }
  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life += dt;
      const o = p.obj;
      p.vel.y += p.grav * dt;
      o.position.addScaledVector(p.vel, dt);
      const k = p.life / p.max;
      if (p.mesh) {
        o.rotation.x += p.spin * dt; o.rotation.y += p.spin * 0.7 * dt;
        p.vel.multiplyScalar(1 - 1.5 * dt);
        if (o.position.y < 0.03) { o.position.y = 0.03; p.vel.set(0, 0, 0); p.spin = 0; }
      } else {
        o.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        o.scale.setScalar(p.size * (1 + p.grow * k));
      }
      if (p.life >= p.max) {
        this.scene.remove(o);
        if (!p.mesh) this.pool.push(o);
        this.parts.splice(i, 1);
      }
    }
  }
}

// Gedankenblase ueber Tieren
export class Bubble {
  constructor(parent, height) {
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    this.sprite.scale.setScalar(0.55);
    this.sprite.position.set(0, height, 0);
    this.sprite.visible = false;
    this.sprite.renderOrder = 5;
    parent.add(this.sprite);
    this.cur = null;
    this.t = Math.random() * 5;
    this.base = height;
  }
  set(emoji) {
    if (emoji === this.cur) return;
    this.cur = emoji;
    if (!emoji) { this.sprite.visible = false; return; }
    this.sprite.material.map = emojiTex(emoji, 128, true);
    this.sprite.material.needsUpdate = true;
    this.sprite.visible = true;
  }
  update(dt) {
    this.t += dt;
    if (this.sprite.visible) this.sprite.position.y = this.base + Math.sin(this.t * 2.5) * 0.06;
  }
}

// Namensschild
const nameCache = {};
export function nameSprite(text, color = '#5b2a86') {
  let tex = nameCache[text];
  if (!tex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 72;
    const g = c.getContext('2d');
    g.font = 'bold 40px "Avenir Next", "Helvetica Neue", sans-serif';
    const w = Math.min(250, g.measureText(text).width + 36);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.beginPath(); g.roundRect((256 - w) / 2, 8, w, 56, 28); g.fill();
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 38);
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    nameCache[text] = tex;
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true }));
  s.scale.set(0.7, 0.2, 1);
  s.renderOrder = 6;
  return s;
}
