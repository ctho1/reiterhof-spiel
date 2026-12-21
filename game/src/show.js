// Regie: setzt Linda und Lollo auf ihre Pferde und dreht damit das Menübild und den kleinen Film zum Spielstart.
// Jede Einstellung hat: dur (Sekunden), enter(S) = Aufstellung, tick(S, t, dt) = Bewegung, cam(S, t, k) = Kamera,
// optional light (Tageszeit nur für diese Einstellung), slow(t) = Zeitlupe, line = Textzeile.
// Zwischen den Einstellungen wird weich überblendet (letztes Bild auf einer Leinwand über dem Spiel).
import * as THREE from 'three';
import { Player } from './player.js';
import { LINDA, LOLLO } from './characters.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp, sst = THREE.MathUtils.smoothstep;
const ease = (k) => k * k * (3 - 2 * k);

export class Show {
  constructor(game, canvas, mixEl) {
    this.game = game; this.canvas = canvas; this.mix = mixEl;
    this.cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 420);
    this.look = V(0, 0, 0); this.focus = 10; this.on = false; this.actors = null; this.saved = null;
  }
  horse(n) { return this.game.horses.find((h) => h.name === n); }
  // ---------- Besetzung ----------
  cast() {
    if (this.saved) return;
    const g = this.game;
    this.saved = ['Karamell', 'Funkel', 'Pünktchen', 'Rosi', 'Hüpfer', 'Nebel'].map((n) => this.horse(n)).map((h) => ({ h, pos: h.pos.clone(), yaw: h.yaw, zone: h.zone, saddled: h.saddled, mother: h.mother, dirt: h.needs.dirt, mode: h.mode }));
    if (!this.actors) this.actors = [LINDA, LOLLO].map((c, i) => new Player(g, c, i, V(50 + i, 0, -6)));
    this.linda = this.actors[0]; this.lollo = this.actors[1];
    for (const [p, n] of [[this.linda, 'Karamell'], [this.lollo, 'Funkel']]) {
      const h = this.horse(n);
      p.root.visible = true;
      if (h.rider !== p) { h.saddled = true; h.mount(p); p.mount = h; }
      h.needs.dirt = 0;
    }
    g.filming = true;
  }
  release() {
    if (!this.saved) return;
    for (const p of this.actors) { p.root.visible = false; p.mount = null; }
    for (const s of this.saved) {
      const h = s.h;
      if (h.rider && this.actors.includes(h.rider)) h.dismount();
      h.pos.copy(s.pos); h.yaw = s.yaw; h.zone = s.zone; h.saddled = s.saddled; h.mother = s.mother; h.needs.dirt = s.dirt;
      h.speed = 0; h.vy = 0; h.mode = 'idle'; h.timer = 2; h.targetYaw = undefined; h.lastP = {};
      if (h.tack) h.refreshTack();
    }
    this.saved = null; this.game.filming = false;
  }
  // Pferd aufstellen
  put(h, x, z, yaw, speed = 0) {
    h.pos.set(x, 0, z); h.yaw = yaw; h.speed = speed; h.vy = 0; h.onGround = true; h.targetYaw = undefined; h.lastP = {}; h.root.rotation.y = yaw;
    h.mode = h.rider ? 'ridden' : 'film'; h.timer = 99; h.zone = null;
  }
  // ---------- Ablauf ----------
  play(shots, { loop = false, onEnd = null } = {}) {
    this.cast();
    Object.assign(this, { shots, loop, onEnd, i: -1, t: 0, on: true });
    this.job = null; this.next();
  }
  next() {
    this.i++; this.busy = false;
    if (this.i >= this.shots.length) { if (this.loop) this.i = 0; else { const f = this.onEnd; this.stop(); f?.(); return; } }
    const s = this.shots[this.i];
    this.t = 0; this.did = {};
    this.light(s.light ?? null);
    s.enter?.(this);
    this.frameCam();
    this.onShot?.(s);
  }
  // nach dem nächsten gezeichneten Bild umschalten und das alte Bild weich ausblenden
  then(sec, fn) { this.job = { sec, fn }; }
  stop() { if (!this.on) return; this.on = false; this.job = null; this.light(null); this.release(); }
  get slow() { return this.on ? this.shots[this.i].slow?.(this.t) ?? 1 : 1; }
  // Tageszeit nur fürs Bild wechseln (ohne die Einstellung der Kinder zu ändern)
  light(phase) {
    const d = this.game.day, want = phase && d.phase === 'tag' ? phase : null;
    if ((this.lit ?? null) === want) return;
    this.lit = want;
    d.k = 1; d.apply(d.P(want ?? d.phase), d.P(want ?? d.phase), 1); d.envDirty = true;
  }
  // einmalige Ereignisse in einer Einstellung
  once(k, cond, fn) { if (cond && !this.did[k]) { this.did[k] = 1; fn(); } }
  // vor dem Update der Tiere
  // raw: echte Zeit (Kamera), dt: Spielzeit (langsamer bei Zeitlupe)
  pre(raw, dt) {
    if (!this.on) return;
    this.t += raw;
    const s = this.shots[this.i];
    if (this.t >= s.dur && !this.busy) { this.busy = true; this.then(s.fade ?? 0.9, () => this.next()); }
    s.tick?.(this, this.t, dt);
    for (const p of this.actors) { p.anim.t += dt; p._inp = {}; }
  }
  // danach: Reiterinnen in den Sattel setzen, Kamera
  post(dt) {
    if (!this.on) return;
    for (const p of this.actors) if (p.mount) p.syncSeat(dt);
    this.frameCam();
  }
  frameCam() {
    const s = this.shots[this.i], k = Math.min(1, this.t / s.dur), c = s.cam(this, this.t, k);
    this.cam.position.copy(c.p); this.look.copy(c.l); this.cam.lookAt(c.l);
    if (c.roll) this.cam.rotateZ(c.roll);
    // Hochformat/schmal: etwas weiter aufziehen, damit das Motiv im Bild bleibt
    const a = this.cam.aspect; this.cam.fov = (c.fov ?? 40) * (a < 1.5 ? Math.min(1.5, 1.5 / a) : 1); this.cam.updateProjectionMatrix();
    this.focus = c.f ? c.p.distanceTo(c.f) : c.p.distanceTo(c.l);
  }
  // ---------- Überblendung ----------
  // direkt nach dem Zeichnen aufrufen (solange das Bild noch im Puffer steht)
  grab() {
    const j = this.job; if (!j) return;
    this.job = null;
    const m = this.mix, c = this.canvas;
    m.width = Math.min(1600, c.width); m.height = Math.round(m.width * c.height / c.width);
    m.getContext('2d').drawImage(c, 0, 0, m.width, m.height);
    m.style.transition = 'none'; m.style.opacity = 1; m.getBoundingClientRect();
    j.fn?.();
    // erst nach zwei Bildern ausblenden, damit das neue Bild (und neue Shader) schon fertig sind
    requestAnimationFrame(() => requestAnimationFrame(() => { m.style.transition = `opacity ${j.sec}s ease-in-out`; m.style.opacity = 0; }));
  }
}

// Fohlen Pünktchen seitlich vor der Kamera, Mutter dahinter, die anderen aus dem Bild
function foals(S) {
  const p = S.horse('Pünktchen'); p.mother = null; S.put(p, 26.0, 1.5, 1.15);
  S.put(S.horse('Rosi'), 25.4, -0.7, 1.35); const q = S.horse('Hüpfer'); q.mother = null; S.put(q, 23.6, -3.4, 0.9); q.mode = 'graze';
}

// ---------- Menü ----------
// Bildaufbau: Text und Knöpfe stehen links, das Motiv sitzt rechts der Mitte.
const side = (cam, l, r) => { // Blickpunkt nach links versetzen, damit das Motiv rechts steht
  const d = l.clone().sub(cam), n = V(-d.z, 0, d.x).normalize();
  return l.clone().addScaledVector(n, -r * d.length());
};
export function menuShots(shift = 0.24) {
  const cam = (p, l, fov, f = l) => ({ p, l: side(p, l, shift), f, fov });
  return [
    { dur: 18, fade: 1.4,
      enter(S) { S.put(S.horse('Funkel'), 51.7, -8.2, 0.35); S.put(S.horse('Karamell'), 54.0, -9.2, 0.05); },
      cam(S, t, k) { const a = -0.28 + 0.34 * k; return cam(V(52.7 + Math.sin(a) * 6.6, 1.55 + 0.25 * k, -8.6 + Math.cos(a) * 6.6), V(52.8, 1.95, -8.6), 36); } },
    { dur: 11, fade: 1.4,
      enter: foals,
      cam(S, t, k) { return cam(V(29.6 - 0.6 * k, 1.15, 5.6 - 0.3 * k), V(26.4, 1.2, 1.2), 36, V(26.2, 1.2, 1.6)); } },
    { dur: 12, fade: 1.4,
      cam(S, t, k) { return cam(V(mix(-34, -24, k), mix(17, 15, k), 34), V(2, 1, -6), 42); } },
  ];
}

// ---------- Film zum Spielstart ----------
export function introShots(goal, game) {
  const room = !game.world.landscape?.on;
  const J = game.world.fieldJumps[0], E = game.world.fieldJumps[2], JX = J.x, JZ = J.z, EX = E.x;
  // Hindernis voraus? Dann springen
  const leap = (S, h, dir) => { for (const f of game.world.fieldJumps) { const d = (f.z - h.pos.z) * dir; if (!f.along && Math.abs(f.x - h.pos.x) < 2 && d > 0 && d < 2.7 && h.onGround) { h.vy = 6.7; h.onGround = false; game.audio.jumpHorse(); } } };
  const gallop = (S, h, v, yaw, dt, x) => { h.speed += (v - h.speed) * Math.min(1, dt * 3); h.yaw = yaw; if (x !== undefined) h.pos.x += (x - h.pos.x) * Math.min(1, dt * 4); };
  return [
    // 1. Morgenrot über den Bergen: aus der Höhe hinab zum Hof (im Kinderzimmer: durchs Zimmer, ohne Wände im Bild)
    room ? { dur: 5.6, light: 'abend', fade: 1.1, line: 'Mitten im Kinderzimmer, da steht ein kleiner Hof …',
      cam(S, t, k) { const e = ease(k); return { p: V(mix(27, 13, e), mix(17, 7.5, e), mix(23, 18, e)), l: V(mix(-6, -2, e), mix(4, 2, e), -10), fov: mix(46, 40, e) }; } }
    : { dur: 5.6, light: 'abend', fade: 1.1, line: 'Hoch oben in den Bergen, da liegt ein kleiner Hof …',
      cam(S, t, k) { const e = ease(k); return { p: V(mix(72, 44, e), mix(34, 13, e), mix(74, 38, e)), l: V(mix(30, 24, e), mix(25, 4, e), mix(-70, -14, e)), fov: mix(46, 40, e), roll: mix(-0.05, 0, e) }; } },
    // 2. Einhorn Funkel mit Lollo im Galopp, Kamera fliegt nebenher
    { dur: 4.6, fade: 0.7, line: '… da galoppieren Pferde, so schnell wie der Wind …',
      enter(S) { S.put(S.horse('Funkel'), EX, 19, Math.PI, 7.6); S.put(S.horse('Karamell'), 70, -12, 0); },
      tick(S, t, dt) { const h = S.horse('Funkel'); gallop(S, h, 7.9, Math.PI, dt, EX); leap(S, h, -1); },
      cam(S, t, k) { const h = S.horse('Funkel').pos, e = ease(k); return { p: V(h.x - mix(5.4, 3.6, e), mix(0.75, 1.5, e), h.z - mix(-1.6, 4.0, e)), l: V(h.x, 1.55, h.z - 0.5), fov: 44, roll: mix(0.03, -0.02, e) }; } },
    // 3. Fohlen Pünktchen mit Mutter Rosi, ganz nah
    { dur: 4.2, fade: 0.7, line: '… und jeden Tag wartet ein neues Abenteuer.',
      enter: foals,
      tick(S, t) { const p = S.horse('Pünktchen'); p.mode = t < 0.8 ? 'graze' : 'film'; S.once('laut', t > 1.5, () => game.audio.whinny(1.6, 0.26)); },
      cam(S, t, k) { const e = ease(k); return { p: V(mix(29.6, 28.9, e), mix(0.85, 1.15, e), mix(5.3, 4.9, e)), l: V(26.6, mix(1.0, 1.3, e), 1.3), fov: 38, f: V(26.2, 1.2, 1.6) }; } },
    // 4. Linda und Lollo Seite an Seite über den Strohballen – in Zeitlupe, dazu der Titel
    { dur: 7.4, fade: 1.2, title: 3.5,
      slow: (t) => (t > 1.3 && t < 3.3 ? 0.26 : 1),
      enter(S) { S.put(S.horse('Karamell'), JX - 0.8, JZ - 11.6, 0, 7.4); S.put(S.horse('Funkel'), JX + 0.85, JZ - 12.3, 0, 7.4); },
      tick(S, t, dt) {
        for (const [n, x] of [['Karamell', JX - 0.8], ['Funkel', JX + 0.85]]) { const h = S.horse(n); gallop(S, h, h.pos.z > JZ + 9.5 ? 0 : h.pos.z > JZ + 6 ? 2.2 : 7.6, 0, dt, x); leap(S, h, 1); }
        for (let i = 0; i < 7; i++) S.once('glitzer' + i, t > 1.5 + i * 0.22, () => game.fx.sparkles(V(JX + (i % 2 ? 2.1 : -2.1) * (0.8 + 0.1 * i), 1.2 + (i * 0.37) % 1.6, JZ + 0.5 + i * 0.3), 4));
      },
      cam(S, t, k) { const e = ease(k), w = sst(t, 2.8, 4.6), h = S.horse('Karamell').pos; return { p: V(JX + mix(2.6, -1.2, e), mix(0.7, 1.7, e), JZ + mix(7.0, 19.5, e)), l: V(JX, mix(1.9, 3.5, w), mix(JZ - 1, h.z, 0.75)), fov: mix(38, 44, e), f: h }; } },
    // 5. über den Hof hinab zu den Spielerinnen
    { dur: 5.2, fade: 0.9, untitle: 1.6,
      cam(S, t, k) {
        const e = ease(k), g = goal();
        const p = V(mix(24, -2, Math.min(1, e * 1.6)), mix(16, 5, e), mix(room ? 23 : 30, 17, e)), l = V(mix(2, 0, e), mix(3, 1.4, e), mix(-12, 4, e)), w = sst(k, 0.35, 1);
        return { p: p.lerp(g.position, w), l: l.lerp(g.look, w), fov: mix(42, g.fov, w) };
      } },
  ];
}
