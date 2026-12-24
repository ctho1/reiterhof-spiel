// Tageszeiten: Tag, Abendrot und Nacht – mit Lichterketten, Laternen, Glühwürmchen und Mondlicht
import * as THREE from 'three';

import { landY } from './terrain.js';
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3();
const C = (h) => new THREE.Color(h);
const GREY = new THREE.Color(0xa9b0ba);
export const PHASES = {
  tag: {
    name: 'Tag ☀️', sunCol: C(0xfff0da), sunI: 2.7, sunPos: [-42, 40, 16], hemiSky: C(0xf4f6ff), hemiGround: C(0x6b5a4a), hemiI: 0.75,
    fillCol: C(0xdfe8ff), fillI: 0.55, env: 1, fog: C(0xe9e6e0), beam: C(0xffe6b8), beamS: 0.11, dust: C(0xe6cca6),
    lamps: 0, fairy: 0.0, fire: 0, bloom: 0.18, expo: 1.25, sat: 1.22, sky: 'day',
  },
  abend: {
    name: 'Abendrot 🌅', sunCol: C(0xff9a4a), sunI: 3.3, sunPos: [-46, 17, 22], hemiSky: C(0xffc8a6), hemiGround: C(0x553528), hemiI: 0.5,
    fillCol: C(0x8a98ff), fillI: 0.22, env: 0.5, fog: C(0xc9a088), beam: C(0xff9a50), beamS: 0.24, dust: C(0xffb070),
    lamps: 0.45, fairy: 0.85, fire: 0.15, bloom: 0.3, expo: 1.3, sat: 1.28, sky: 'dusk',
  },
  nacht: {
    name: 'Nacht 🌙', sunCol: C(0x8aa6ff), sunI: 0.7, sunPos: [-40, 30, -4], hemiSky: C(0x3a4c86), hemiGround: C(0x17131f), hemiI: 0.42,
    fillCol: C(0x4a5aa0), fillI: 0.1, env: 0.16, fog: C(0x1a1d2e), beam: C(0x8fb4ff), beamS: 0.09, dust: C(0x9fc0ff),
    lamps: 1, fairy: 1.0, fire: 1, bloom: 0.55, expo: 1.45, sat: 1.12, sky: 'night',
  },
};
// Draußen: eigene Lichtwerte und Himmelsfarben (zen = oben, hor = Horizont, glow = um die Sonne, cl/cd = Wolken hell/dunkel, mt = Berge)
const SKY = {
  tag: { zen: C(0x1559cc), hor: C(0xaed8f7), glow: C(0xffe2a8), cl: C(0xffffff), cd: C(0x9fb4cc), mt: C(0x6d83a0), stars: 0 },
  abend: { zen: C(0x34427f), hor: C(0xffb083), glow: C(0xff8f45), cl: C(0xffc49a), cd: C(0x8a5f86), mt: C(0x6a5580), stars: 0.12 },
  nacht: { zen: C(0x070d26), hor: C(0x24386c), glow: C(0x3a4f94), cl: C(0x46588c), cd: C(0x131b38), mt: C(0x1c294e), stars: 1 },
};
const OUT = {
  tag: { sunCol: C(0xfff1d6), sunI: 3.5, sunPos: [-42, 38, 20], hemiSky: C(0xbfdcff), hemiGround: C(0x6f7a48), hemiI: 0.72, fillI: 0.22, env: 0.85, fog: C(0xb9d3ea), fogN: 110, fogF: 720, bloom: 0.17, expo: 1.16, sat: 1.3 },
  abend: { sunCol: C(0xffa865), sunI: 3.9, sunPos: [-48, 15, 20], hemiSky: C(0xa3a4e0), hemiGround: C(0x5a3f34), hemiI: 0.62, fillI: 0.25, env: 0.75, fog: C(0xb98a9a), fogN: 70, fogF: 520, bloom: 0.34, expo: 1.2, sat: 1.22 },
  nacht: { sunCol: C(0x9db8ff), sunI: 1.15, sunPos: [-34, 30, -30], hemiSky: C(0x4a62b0), hemiGround: C(0x1c2036), hemiI: 0.62, fillI: 0.14, env: 0.7, fog: C(0x1d2c57), fogN: 50, fogF: 380, bloom: 0.55, expo: 1.5, sat: 1.15 },
};
for (const k in PHASES) { Object.assign(PHASES[k], SKY[k], { fogN: 60, fogF: 140 }); PHASES[k].out = { ...PHASES[k], ...OUT[k] }; }
export const ORDER = ['tag', 'abend', 'nacht'];

function skyTex(kind, snow = false, rain = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 384);
  if (kind === 'day') { gr.addColorStop(0, '#dcecff'); gr.addColorStop(1, '#f4f9ff'); }
  if (kind === 'dusk') { gr.addColorStop(0, '#5a5fa8'); gr.addColorStop(0.45, '#e0789a'); gr.addColorStop(0.8, '#ffb35c'); gr.addColorStop(1, '#ffd890'); }
  if (kind === 'night') { gr.addColorStop(0, '#060a1c'); gr.addColorStop(1, '#1b2850'); }
  g.fillStyle = gr; g.fillRect(0, 0, 512, 384);
  if (kind === 'dusk') {
    const s = g.createRadialGradient(330, 330, 0, 330, 330, 120);
    s.addColorStop(0, 'rgba(255,240,200,1)'); s.addColorStop(0.15, 'rgba(255,200,120,0.9)'); s.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = s; g.fillRect(0, 0, 512, 384);
  }
  if (kind === 'night') {
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * 512, y = Math.random() * 384, r = Math.random() * 1.3 + 0.3;
      g.fillStyle = `rgba(255,255,${200 + Math.random() * 55},${0.4 + Math.random() * 0.6})`;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    const m = g.createRadialGradient(150, 110, 0, 150, 110, 90);
    m.addColorStop(0, 'rgba(255,250,225,1)'); m.addColorStop(0.32, 'rgba(255,248,220,1)'); m.addColorStop(0.36, 'rgba(200,215,255,0.35)'); m.addColorStop(1, 'rgba(120,150,255,0)');
    g.fillStyle = m; g.fillRect(0, 0, 512, 384);
    g.fillStyle = 'rgba(210,205,180,0.5)';
    for (const [x, y, r] of [[140, 100, 6], [160, 122, 4], [132, 124, 3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  }
  if (snow) {
    // verschneite Hügel, Tannen und Flocken
    const light = kind === 'night' ? '#9fb0d8' : kind === 'dusk' ? '#f4d6dc' : '#f6f9ff';
    const dark = kind === 'night' ? '#26324f' : kind === 'dusk' ? '#5a4a6a' : '#5f7a6a';
    for (let i = 0; i < 14; i++) {
      const x = i * 40 - 10 + Math.random() * 20, h = 60 + Math.random() * 50, y = 300 - Math.random() * 20;
      g.fillStyle = dark; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x - h * 0.35, y); g.lineTo(x + h * 0.35, y); g.fill();
      g.fillStyle = light; g.beginPath(); g.moveTo(x, y - h); g.lineTo(x - h * 0.12, y - h * 0.62); g.lineTo(x + h * 0.12, y - h * 0.62); g.fill();
    }
    g.fillStyle = light;
    g.beginPath(); g.moveTo(0, 384);
    for (let x = 0; x <= 512; x += 16) g.lineTo(x, 300 + Math.sin(x * 0.02) * 14 + Math.sin(x * 0.051) * 8);
    g.lineTo(512, 384); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 220; i++) { g.beginPath(); g.arc(Math.random() * 512, Math.random() * 384, Math.random() * 2.2 + 0.6, 0, 7); g.fill(); }
  }
  if (rain) {
    // grauer Schleier, dicke Wolken und Regenstriche
    g.fillStyle = kind === 'night' ? 'rgba(20,24,34,0.55)' : 'rgba(150,160,172,0.72)'; g.fillRect(0, 0, 512, 384);
    const cl = kind === 'night' ? [40, 46, 60] : kind === 'dusk' ? [130, 115, 125] : [120, 128, 140];
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * 560 - 24, y = Math.random() * 150, r = 40 + Math.random() * 60;
      const gr2 = g.createRadialGradient(x, y, 0, x, y, r);
      gr2.addColorStop(0, `rgba(${cl},0.85)`); gr2.addColorStop(1, `rgba(${cl},0)`);
      g.fillStyle = gr2; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = kind === 'night' ? 'rgba(160,180,220,0.35)' : 'rgba(235,242,255,0.55)'; g.lineWidth = 1.2;
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * 530, y = Math.random() * 384, l = 10 + Math.random() * 16;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.25, y + l); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Kettenlinie zwischen zwei Punkten
function sagLine(a, b, sag, step = 0.42) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const n = Math.max(2, Math.round(A.distanceTo(B) / step));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = A.clone().lerp(B, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  return pts;
}

export class Daylight {
  constructor({ scene, sun, hemi, fill, world, atmo, envBase }) {
    Object.assign(this, { scene, sun, hemi, fill, world, atmo, envBase });
    this.cur = {};
    this.from = null; this.to = null; this.k = 1;
    this.phase = new URLSearchParams(location.search).get('zeit') || localStorage.getItem('hofZeit') || 'tag';
    if (!PHASES[this.phase]) this.phase = 'tag';
    this.skies = { day: skyTex('day'), dusk: skyTex('dusk'), night: skyTex('night'), day_s: skyTex('day', true), dusk_s: skyTex('dusk', true), night_s: skyTex('night', true),
      day_r: skyTex('day', false, true), dusk_r: skyTex('dusk', false, true), night_r: skyTex('night', false, true) };
    this.snow = false;
    this.rain = 0;          // 0..1 bewölkt (Regen)
    this.focus = { x: 0, z: 2, s: 44 };   // Schattenausschnitt: Mitte und halbe Größe (folgt den Kindern)
    this.uTime = { value: 0 };
    this.buildFairyLights();
    this.buildLamps();
    this.buildFireflies();
    this.apply(this.P(), this.P(), 1);
  }
  get land() { return this.world.landscape; }
  P(k = this.phase) { return this.land?.on ? PHASES[k].out : PHASES[k]; }
  // Umgebung umgeschaltet (draußen / Kinderzimmer)
  refresh() { this.k = 1; this.apply(this.P(), this.P(), 1); this.envDirty = true; }

  // ---------- Lichterketten ----------
  buildFairyLights() {
    const strings = [];
    const edge = (x0, x1, y, z, n, sag = 0.28) => { for (let i = 0; i < n; i++) strings.push(sagLine([x0 + (x1 - x0) * i / n, y, z], [x0 + (x1 - x0) * (i + 1) / n, y, z], sag)); };
    edge(-11.2, 3.2, 2.62, -9.72, 4);          // Reitstall
    edge(-25.2, -14.8, 2.42, -4.5, 3);         // Holzstall
    edge(4.3, 12.3, 5.12, -13.1, 2, 0.35);     // Clubhaus-Dach
    // Koppel: rundherum von Pfosten zu Pfosten
    const K = [[4.2, -6], [17.2, -6], [17.2, 10.6], [4.2, 10.6], [4.2, -6]];
    for (let s = 0; s < 4; s++) {
      const [ax, az] = K[s], [bx, bz] = K[s + 1];
      const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4.2);
      for (let i = 0; i < n; i++) strings.push(sagLine([ax + (bx - ax) * i / n, 1.12, az + (bz - az) * i / n], [ax + (bx - ax) * (i + 1) / n, 1.12, az + (bz - az) * (i + 1) / n], 0.3));
    }
    // Rosenbogen
    const arc = [];
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; arc.push(new THREE.Vector3(-5.5 + Math.cos(a) * 1.32, 2.4 + Math.sin(a) * 1.32, -1.5)); }
    strings.push(arc);
    for (const s of this.world.fairyStrings ?? []) strings.push(s);
    this.addStrings(strings);
  }
  addStrings(strings) {
    const pal = [0xffd9a0, 0xffd9a0, 0xff8fb8, 0xffe07a, 0x9fd8ff, 0xb8ff9a, 0xffd9a0, 0xd7a8ff];
    const pts = [];
    const wires = [];
    for (const s of strings) {
      for (let i = 0; i < s.length; i++) if (i > 0 || pts.length === 0 || !pts[pts.length - 1].equals(s[0])) pts.push(s[i]);
      wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s), Math.max(4, s.length * 2), 0.012, 4, false));
    }
    const geo = new THREE.SphereGeometry(0.06, 10, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true });
    const uTime = this.uTime;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying float vTw;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fi = float(gl_InstanceID);\nvTw = 0.62 + 0.38 * sin(uTime * 1.7 + fi * 0.9) * sin(uTime * 0.6 + fi * 0.31);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTw;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTw;');
    };
    mat.customProgramCacheKey = () => 'fairy';
    const im = new THREE.InstancedMesh(geo, mat, pts.length);
    const m = new THREE.Matrix4();
    pts.forEach((p, i) => {
      m.makeTranslation(p.x, p.y - 0.05, p.z);
      im.setMatrixAt(i, m);
      im.setColorAt(i, new THREE.Color(pal[i % pal.length]));
    });
    im.instanceColor.needsUpdate = true;
    this.scene.add(im);
    this.bulbs = (this.bulbs || []);
    this.bulbs.push(im);
    // Kabel
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x2f4a2a, roughness: 0.7 });
    for (const w of wires) { const mm = new THREE.Mesh(w, wireMat); this.scene.add(mm); }
  }

  // ---------- Laternen (Punktlichter) ----------
  buildLamps() {
    const spots = [
      [8.3, 1.9, -16.4, 0xffb56b, 9],   // Clubhaus
      [-4, 2.1, -14.7, 0xffb064, 9],    // Reitstall-Gang
      [-20, 2.0, -12, 0xffb064, 9],     // Holzstall-Gang
      [24.8, 1.4, -15, 0x7fe0ff, 8],    // Teich (kühl)
      [57.5, 2.0, -14.6, 0xffb064, 10],  // Unterstand auf der Wiese
    ];
    this.lamps = spots.map(([x, y, z, col, dist]) => {
      const l = new THREE.PointLight(col, 0, dist, 1.6);
      l.position.set(x, y, z);
      this.scene.add(l);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), new THREE.MeshBasicMaterial({ color: col }));
      glow.position.set(x, y + 0.25, z);
      this.scene.add(glow);
      return { l, glow, base: new THREE.Color(col), max: 22 };
    });
  }

  // ---------- Glühwürmchen ----------
  buildFireflies() {
    const areas = [[-12, 18, -9, 12], [19, 31, -19, -10], [-27, -13, -2, 13], [8, 44, 27, 52], ...(this.world.fireflyAreas ?? [])];
    const N = 80 * areas.length;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = areas[i % areas.length];
      pos[i * 3] = a[0] + Math.random() * (a[1] - a[0]);
      pos[i * 3 + 1] = 0.3 + Math.random() * 2.4;
      pos[i * 3 + 2] = a[2] + Math.random() * (a[3] - a[2]);
      pos[i * 3 + 1] += landY(pos[i * 3], pos[i * 3 + 2]);
      seed[i] = Math.random() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.fireU = { uTime: this.uTime, uA: { value: 0 }, uScale: { value: 90 } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.fireU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aSeed; uniform float uTime, uScale; varying float vA;
void main(){ vec3 p = position;
  p.x += sin(uTime*0.4 + aSeed)*0.9 + sin(uTime*1.3 + aSeed*2.0)*0.2;
  p.y += sin(uTime*0.7 + aSeed*1.7)*0.35;
  p.z += cos(uTime*0.35 + aSeed*0.7)*0.9;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  vA = pow(0.5 + 0.5*sin(uTime*2.1 + aSeed*5.0), 3.0);
  gl_PointSize = min(uScale * 0.12 / -mv.z * 10.0, 26.0); }`,
      fragmentShader: `uniform float uA; varying float vA;
void main(){ vec2 q = gl_PointCoord - 0.5; float r = dot(q, q); if (r > 0.25) discard;
  float a = exp(-r * 22.0) + exp(-r * 4.0) * 0.25; gl_FragColor = vec4(vec3(1.0, 0.95, 0.45) * a * vA * uA * 2.2, 1.0); }`,
    });
    this.fire = new THREE.Points(g, m);
    this.fire.frustumCulled = false;
    this.scene.add(this.fire);
  }

  set(phase) {
    if (!PHASES[phase]) return;
    this.from = { ...this.snapshot() };
    this.to = this.P(phase);
    this.k = 0;
    this.phase = phase;
    localStorage.setItem('hofZeit', phase);
  }
  next() { const i = ORDER.indexOf(this.phase); this.set(ORDER[(i + 1) % ORDER.length]); return PHASES[this.phase].name; }
  snapshot() { return this.cur; }

  apply(a, b, k) {
    const L = (x, y) => x + (y - x) * k;
    const LC = (x, y) => x.clone().lerp(y, k);
    const c = this.cur = {
      sunCol: LC(a.sunCol, b.sunCol), sunI: L(a.sunI, b.sunI), sunPos: a.sunPos.map((v, i) => L(v, b.sunPos[i])),
      hemiSky: LC(a.hemiSky, b.hemiSky), hemiGround: LC(a.hemiGround, b.hemiGround), hemiI: L(a.hemiI, b.hemiI),
      fillCol: LC(a.fillCol, b.fillCol), fillI: L(a.fillI, b.fillI), env: L(a.env, b.env), fog: LC(a.fog, b.fog),
      beam: LC(a.beam, b.beam), beamS: L(a.beamS, b.beamS), dust: LC(a.dust, b.dust),
      lamps: L(a.lamps, b.lamps), fairy: L(a.fairy, b.fairy), fire: L(a.fire, b.fire), bloom: L(a.bloom, b.bloom),
      expo: L(a.expo, b.expo), sat: L(a.sat, b.sat), sky: k < 0.5 ? a.sky : b.sky,
      zen: LC(a.zen, b.zen), hor: LC(a.hor, b.hor), glow: LC(a.glow, b.glow), cl: LC(a.cl, b.cl), cd: LC(a.cd, b.cd), mt: LC(a.mt, b.mt),
      stars: L(a.stars, b.stars), fogN: L(a.fogN, b.fogN), fogF: L(a.fogF, b.fogF),
    };
    // Regen: Sonne gedämpft und grauer, Himmel diffuser
    const r = this.rain, land = this.land?.on ? this.land : null, sn = this.snowK ?? 0;
    this.sun.color.copy(c.sunCol).lerp(GREY, r * 0.5); this.sun.intensity = c.sunI * (1 - r * 0.55);
    this.placeSun(c.sunPos);
    this.hemi.color.copy(c.hemiSky).lerp(GREY, r * 0.35); this.hemi.groundColor.copy(c.hemiGround); this.hemi.intensity = c.hemiI * (1 + r * 0.12);
    this.fill.color.copy(c.fillCol); this.fill.intensity = c.fillI;
    this.scene.environmentIntensity = this.envBase * c.env * (1 - r * 0.2);
    this.scene.fog?.color.copy(c.fog).lerp(GREY, r * 0.3);
    if (this.scene.background?.isColor) this.scene.background.copy(c.fog);
    if (this.scene.fog) { this.scene.fog.near = c.fogN * (1 - 0.5 * Math.max(r, sn * 0.5)); this.scene.fog.far = c.fogF * (1 - 0.45 * Math.max(r, sn * 0.5)); }
    if (land) {
      land.apply(c, c.sunPos, sn, r);
      this.scene.fog?.color.copy(land.fogCol);
      // Schnee wirft viel Himmelslicht zurück: Bodenlicht heller und bläulich, dafür Belichtung zurück
      this.hemi.groundColor.lerp(new THREE.Color(0xaec4e6), sn * 0.55 * (1 - c.stars * 0.6));
      this.sun.intensity *= 1 - 0.18 * sn; this.sun.color.lerp(GREY, sn * 0.12);
    }
    if (this.atmo) this.atmo.group.visible = !land;
    if (this.atmo) this.atmo.setColor(c.beam, c.beamS, c.dust);
    for (const im of this.bulbs) im.material.color.setScalar(0.55 + c.fairy * 5.5);
    for (const L2 of this.lamps) {
      L2.l.intensity = c.lamps * L2.max;
      L2.glow.material.color.copy(L2.base).multiplyScalar(0.4 + c.lamps * 6);
    }
    this.fireU.uA.value = c.fire;
    this.fire.visible = c.fire > 0.01;
    const sky = this.skies[c.sky + (this.snow ? '_s' : this.rain > 0.5 ? '_r' : '')];
    for (const win of this.wins()) {
      if (win.material.map !== sky) { win.material.map = sky; win.material.needsUpdate = true; }
      win.material.color.setScalar((c.sky === 'night' ? 1.3 : c.sky === 'dusk' ? 1.5 : 1.15) * (1 - r * 0.15));
    }
  }
  wins() { return [this.world.winGlow, ...(this.world.winGlows ?? [])].filter(Boolean); }
  // Schattenausschnitt umsetzen: Die Sonne wandert in ganzen Schattenpunkten mit, dadurch bleiben alle Schatten
  // scharf und flimmern nicht. step = kleinste Bewegung in m (am Handy grob, weil dort selten neu gezeichnet wird)
  setFocus(x, z, s, step = 0) {
    const f = this.focus, size = Math.abs(s - f.s) > f.s * 0.06, st = step || (2 * f.s) / this.sun.shadow.mapSize.x;
    if (!size && Math.hypot(x - f.x, z - f.z) < st) return false;
    f.x = x; f.z = z;
    if (size || !this.camSet) {
      f.s = s; this.camSet = true; const cam = this.sun.shadow.camera;
      cam.left = cam.bottom = -s; cam.right = cam.top = s; cam.near = 2; cam.far = 170; cam.updateProjectionMatrix();
      this.sun.shadow.normalBias = 0.02 + s * 0.00035;
    }
    this.placeSun(this.cur.sunPos);
    return true;
  }
  placeSun(p) {
    const f = this.focus, d = V1.set(p[0], p[1], p[2] - 2), R = V2.set(0, 1, 0).cross(d).normalize(), U = V3.copy(d).cross(R).normalize();
    const tx = (2 * f.s) / this.sun.shadow.mapSize.x, y = this.land?.on ? landY(f.x, f.z) : 0, C = V4.set(f.x, y, f.z), a = C.dot(R), b = C.dot(U);
    C.addScaledVector(R, Math.round(a / tx) * tx - a).addScaledVector(U, Math.round(b / tx) * tx - b);
    this.sun.target.position.copy(C); this.sun.position.copy(C).addScaledVector(d, 80 / d.length());
  }
  setSnow(k) { if (Math.abs(k - (this.snowK ?? 0)) < 1e-4) return; this.snowK = k; if (this.k >= 1) this.apply(this.cur, this.cur, 1); if (k === 0 || k === 1) this.envDirty = true; }
  setRain(r) {
    if (Math.abs(r - this.rain) < 1e-4) return;
    const wasR = this.rain > 0.5;
    this.rain = r; if (r === 0 || r === 1) this.envDirty = true;
    if (this.k >= 1) this.apply(this.cur, this.cur, 1);
    if (wasR !== r > 0.5) this.refreshSky();
  }

  refreshSky() {
    for (const win of this.wins()) {
      win.material.map = this.skies[this.cur.sky + (this.snow ? '_s' : this.rain > 0.5 ? '_r' : '')];
      win.material.needsUpdate = true;
    }
  }
  update(dt, t, views = []) {
    this.uTime.value = t;
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / 2.5);
      const e = this.k * this.k * (3 - 2 * this.k);
      this.apply(this.from, this.to, e);
      if (this.k >= 1) this.envDirty = true;
    }
    for (const v of views) v.view?.setGrade?.(this.cur.bloom, this.cur.expo, this.cur.sat);
  }
}
