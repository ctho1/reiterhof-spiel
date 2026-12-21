// Pferderennen: Rennbahn vorne im Zimmer, Leuchtringe, zwei Runden, Zeitlupe im Ziel
import * as THREE from 'three';
import * as T from './textures.js';

const LAPS = 2;
const RINGS = 8; // inkl. Start-/Zieltor (Index 0)
// Mittellinie: zwei Geraden + zwei Halbkreise
const ZA = 15.8, ZB = 23.6, XL = -19, XR = 11, R = (ZB - ZA) / 2, CZ = (ZA + ZB) / 2, GX = -4;
const SEG = [XR - GX, Math.PI * R, XR - XL, Math.PI * R, GX - XL];
const LEN = SEG.reduce((a, b) => a + b, 0);

function along(s) {
  s = ((s % LEN) + LEN) % LEN;
  if (s < SEG[0]) return { p: new THREE.Vector3(GX + s, 0, ZA), t: new THREE.Vector3(1, 0, 0) };
  s -= SEG[0];
  if (s < SEG[1]) { const a = -Math.PI / 2 + s / R; return { p: new THREE.Vector3(XR + Math.cos(a) * R, 0, CZ + Math.sin(a) * R), t: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)) }; }
  s -= SEG[1];
  if (s < SEG[2]) return { p: new THREE.Vector3(XR - s, 0, ZB), t: new THREE.Vector3(-1, 0, 0) };
  s -= SEG[2];
  if (s < SEG[3]) { const a = Math.PI / 2 + s / R; return { p: new THREE.Vector3(XL + Math.cos(a) * R, 0, CZ + Math.sin(a) * R), t: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)) }; }
  s -= SEG[3];
  return { p: new THREE.Vector3(XL + s, 0, ZA), t: new THREE.Vector3(1, 0, 0) };
}

function checkerTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192;
  const g = c.getContext('2d');
  for (let x = 0; x < 64; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#1c1c22' : '#ffffff'; g.fillRect(x * 16, y * 16, 16, 16); g.fillRect(x * 16, 160 + y * 16, 16, 16); }
  g.fillStyle = '#e8578f'; g.fillRect(0, 32, 1024, 128);
  g.fillStyle = '#fff'; g.font = 'bold 96px "Avenir Next", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('🏁  START · ZIEL  🏁', 512, 100);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Race {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    // ---------- Bahn ----------
    const W = 4.4, N = 260;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * LEN, { p, t } = along(s);
      const n = new THREE.Vector3(-t.z, 0, t.x);
      for (const k of [-1, 1]) { const q = p.clone().addScaledVector(n, k * W / 2); pos.push(q.x, 0.032, q.z); uv.push(s / 1.6, (k + 1) / 2 * (W / 1.6)); }
      if (i < N) { const v = i * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    tg.setIndex(idx); tg.computeVertexNormals();
    const sand = T.photoTex('matpath', [1, 1]);
    const sandN = T.photoTex('matpath_n', [1, 1]);
    const tm = new THREE.MeshStandardMaterial({ color: sand ? 0xf3e6d0 : 0xc8a878, map: sand || null, normalMap: sandN || null, roughness: 0.95 });
    if (sand) { sand.wrapS = sand.wrapT = THREE.RepeatWrapping; }
    if (sandN) { sandN.wrapS = sandN.wrapT = THREE.RepeatWrapping; }
    const track = new THREE.Mesh(tg, tm);
    track.receiveShadow = true;
    scene.add(track);
    // weiße Randlinien (Plastikschiene)
    for (const k of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= N; i++) { const { p, t } = along((i / N) * LEN); pts.push(p.clone().addScaledVector(new THREE.Vector3(-t.z, 0, t.x), k * (W / 2 + 0.05)).setY(0.07)); }
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), N, 0.05, 6, true), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
      rail.castShadow = true; scene.add(rail);
    }
    // ---------- Start-/Zieltor ----------
    const g0 = along(0);
    const gate = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 });
    for (const k of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 4.6, 14), postMat);
      post.position.set(0, 2.3, k * (W / 2 + 0.35)); post.castShadow = true; gate.add(post);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshStandardMaterial({ color: 0xe8578f, roughness: 0.3 }));
      ball.position.set(0, 4.7, k * (W / 2 + 0.35)); gate.add(ball);
    }
    const bt = new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.6 });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, W + 0.7), [bt, bt, postMat, postMat, postMat, postMat]);
    banner.position.y = 4.1;
    gate.add(banner);
    banner.castShadow = true;
    gate.position.copy(g0.p);
    scene.add(gate);
    game.physics.box?.(g0.p.x, g0.p.z - (W / 2 + 0.35), 0.15, 0.15, 0, 4.6);
    game.physics.box?.(g0.p.x, g0.p.z + (W / 2 + 0.35), 0.15, 0.15, 0, 4.6);
    // Lichterkette am Tor
    if (game.day) {
      const a = [g0.p.x, 4.55, g0.p.z - W / 2 - 0.35], b = [g0.p.x, 4.55, g0.p.z + W / 2 + 0.35];
      const s = []; for (let i = 0; i <= 14; i++) { const t = i / 14; s.push(new THREE.Vector3(a[0], 4.55 - Math.sin(t * Math.PI) * 0.35, a[2] + (b[2] - a[2]) * t)); }
      game.day.addStrings([s]);
    }
    // Schild
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.8), new THREE.MeshStandardMaterial({ map: T.textTex('🏁 Rennbahn', { w: 512, h: 170, bg: '#fff8e8', color: '#c2386e', size: 80, border: '#c2386e' }), roughness: 0.6 }));
    sign.position.set(GX - 2.2, 1.6, ZA - W / 2 - 0.9); sign.rotation.y = Math.PI; sign.castShadow = true; scene.add(sign);
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8), postMat); sp.position.set(GX - 2.2, 0.7, ZA - W / 2 - 0.92); scene.add(sp);
    // ---------- Ringe ----------
    const ringGeo = new THREE.TorusGeometry(1.75, 0.055, 12, 72);
    this.gates = [];
    for (let i = 0; i < RINGS; i++) {
      const { p, t } = along((i / RINGS) * LEN);
      const g = { i, c: p.clone().setY(2.05), t, n: new THREE.Vector3(-t.z, 0, t.x) };
      if (i > 0) {
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
        const m = new THREE.Mesh(ringGeo, mat);
        m.position.copy(g.c);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t);
        m.renderOrder = 4;
        scene.add(m);
        g.mesh = m;
      }
      this.gates.push(g);
    }
    // Richtungspfeile über den Reitern
    this.arrowGeo = new THREE.ConeGeometry(0.22, 0.6, 16);
    this.arrowGeo.rotateX(Math.PI / 2);
    this.arrowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 0.6) });
    // ---------- Anzeige ----------
    const hudRoot = game.hud.root;
    this.el = document.createElement('div'); this.el.id = 'race'; this.el.className = 'hidden'; hudRoot.appendChild(this.el);
    this.big = document.createElement('div'); this.big.id = 'bigmsg'; hudRoot.appendChild(this.big);
    this.state = new Map();
    this.slow = 0;
    this.track = { along, LEN };
  }

  say(text, cls = '') {
    this.big.className = ''; void this.big.offsetWidth;
    this.big.innerHTML = text; this.big.className = 'pop ' + cls;
  }

  st(p) {
    let s = this.state.get(p);
    if (!s) { s = { phase: 'idle', next: 1, lap: 1, time: 0, prev: new Map(), arrow: null }; this.state.set(p, s); }
    return s;
  }

  crossed(s, g, h) {
    const d = h.pos.clone().sub(g.c).setY(0);
    const along = d.dot(g.t), lat = Math.abs(d.dot(g.n));
    const prev = s.prev.get(g.i);
    s.prev.set(g.i, along);
    return prev !== undefined && prev < 0 && along >= 0 && lat < 2.5;
  }

  update(dt, realDt) {
    const game = this.game;
    if (this.slow > 0) { this.slow -= realDt; game.timeScale = this.slow > 0 ? 0.3 : 1; }
    const racing = [];
    for (const p of game.players) {
      const s = this.st(p);
      const h = p.mount;
      if (!h) { if (s.phase === 'run') { s.phase = 'idle'; this.say(`${p.name} ist abgestiegen – Rennen vorbei`, 'small'); } s.prev.clear(); this.hideArrow(s); continue; }
      const gate = this.gates[0];
      if (s.phase !== 'run') {
        if (this.crossed(s, gate, h)) {
          Object.assign(s, { phase: 'run', next: 1, lap: 1, time: 0 });
          this.say('LOS! 🏇');
          game.audio.horseshoe();
          game.hud.toast(`🏁 ${p.name} startet das Rennen! ${LAPS} Runden durch alle Ringe.`);
          this.raceStart = this.raceStart && performance.now() - this.raceStart < 8000 ? this.raceStart : performance.now();
          s.startedAt = this.raceStart;
        }
        continue;
      }
      s.time += dt;
      racing.push(s);
      // Ringe und Tor in Reihenfolge
      for (const g of this.gates) {
        const hit = this.crossed(s, g, h);
        if (!hit || g.i !== s.next) continue;
        if (g.i !== 0) {
          game.audio.coin();
          game.fx.sparkles(g.c, 18);
          s.next = (s.next + 1) % RINGS;
        } else if (s.lap < LAPS) {
          s.lap++; s.next = 1;
          this.say(`Runde ${s.lap}! ⏱ ${s.time.toFixed(1)} s`);
          game.audio.horseshoe();
        } else { this.finish(p, s, h); break; }
      }
      if (s.time > 300) { s.phase = 'idle'; this.hideArrow(s); }
      // Pfeil zum naechsten Ziel
      if (s.phase === 'run') {
        if (!s.arrow) { s.arrow = new THREE.Mesh(this.arrowGeo, this.arrowMat); game.scene.add(s.arrow); }
        const tgt = this.gates[s.next].c;
        s.arrow.position.copy(h.pos).setY(h.pos.y + 3.5 + Math.sin(game.time * 5) * 0.08);
        s.arrow.lookAt(tgt.x, s.arrow.position.y, tgt.z);
      }
    }
    // Ringe einfaerben
    const t = game.time;
    for (const g of this.gates) {
      if (!g.mesh) continue;
      const isNext = racing.some((s) => s.next === g.i);
      const m = g.mesh.material;
      if (isNext) { const k = 2.2 + Math.sin(t * 7) * 0.6; m.color.setRGB(k * 1.3, k, 0.35); m.opacity = 1; g.mesh.rotation.z += dt * 1.5; }
      else { m.color.setRGB(1, 1, 1.1); m.opacity = racing.length ? 0.2 : 0.1; }
      // Ringe dicht vor einer Kamera ausblenden (sonst große weiße Balken im Bild)
      let dmin = 99;
      for (const p of game.players) dmin = Math.min(dmin, p.cam.position.distanceTo(g.c));
      m.opacity *= THREE.MathUtils.smoothstep(dmin, 2.2, 5.5);
      g.mesh.visible = m.opacity > 0.01;
    }
    // Anzeige
    if (racing.length) {
      this.el.classList.remove('hidden');
      this.el.innerHTML = racing.map((s) => { const p = [...this.state].find(([, v]) => v === s)[0]; return `🏁 <b>${p.name}</b> · Runde ${s.lap}/${LAPS} · Ring ${s.next === 0 ? 'Ziel' : s.next + '/' + (RINGS - 1)} · ⏱ ${s.time.toFixed(1)} s`; }).join('<br>');
    } else this.el.classList.add('hidden');
  }

  finish(p, s, h) {
    const game = this.game;
    s.phase = 'done';
    this.hideArrow(s);
    const others = [...this.state].filter(([q, v]) => q !== p && v.phase === 'run' && v.startedAt === s.startedAt);
    const best = game.save.best['Rennen'];
    const nb = !best || s.time < best;
    if (nb) { game.save.best['Rennen'] = s.time; game.persist(); }
    const win = others.length ? `🏆 ${p.name} gewinnt!` : '🏆 ZIEL!';
    this.say(`${win}<small>${s.time.toFixed(1)} s${nb ? ' · Neuer Rekord!' : ` · Rekord ${best.toFixed(1)} s`}</small>`, 'gold');
    game.audio.fanfare();
    this.slow = 1.6;
    const g = this.gates[0];
    for (let i = 0; i < 4; i++) setTimeout(() => game.fx.confetti(g.c.clone().addScaledVector(g.n, (i - 1.5) * 1.2).setY(4.4), 60), i * 180);
    game.fx.sparkles(h.pos.clone().setY(2.5), 30);
    game.emit('race', { player: p, time: s.time });
  }

  hideArrow(s) { if (s.arrow) { this.game.scene.remove(s.arrow); s.arrow = null; } }
}
