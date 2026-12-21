// Spielplatz: Schaukel (selbst Schwung holen), Rutsche, Trampolin, Wippe und Sandkasten.
// Die Geräte selbst baut meadow.js; hier steckt, was die Kinder damit machen können.
import * as THREE from 'three';

const tmp = new THREE.Vector3();
const G = 9.8;

export class Playground {
  constructor(game) {
    this.game = game;
    this.pg = game.world.playground;
    this.castles = [];
  }

  // mögliche Aktionen für die Aktionstaste
  candidates(p, front, add) {
    const pg = this.pg;
    if (!pg || p.item || p.mount || p.leading || !p.onGround || p.pos.y > 0.6) return;
    if (Math.abs(p.pos.x - 50) > 15 || p.pos.z < 8) return;
    for (const s of pg.swings) {
      if (s.rider) continue;
      const d = Math.hypot(front.x - s.x, front.z - s.z);
      if (d < 1.0) add(d, '🎠 Schaukeln', () => this.sit(p, 'swing', s));
    }
    const ss = pg.seesaw;
    if (ss) for (let i = 0; i < 2; i++) {
      if (ss.riders[i]) continue;
      const sx = (i ? 1 : -1) * (ss.half - 0.3);
      const d = Math.hypot(front.x - (ss.x + sx), front.z - ss.z);
      if (d < 1.0) add(d, '⚖️ Wippen', () => this.sit(p, 'seesaw', i));
    }
    const sb = pg.sandbox;
    if (sb && Math.abs(front.x - sb.x) < sb.s + 0.4 && Math.abs(front.z - sb.z) < sb.s + 0.4) add(0.7, '🏰 Sandburg bauen', () => this.castle(p, front));
  }

  // ---------- Hinsetzen / Aufstehen ----------
  sit(p, type, ref) {
    const g = this.game;
    p.speed = 0; p.vy = 0;
    if (type === 'swing') {
      ref.rider = p;
      p.play = { type, ref, high: false, leave: 'Absteigen', prompt: (K) => `<kbd>${K.act === 'E' ? 'W' : '↑'}</kbd> Schwung holen · <kbd>${K.jump}</kbd> abspringen` };
      if (!p.swingTip) { p.swingTip = true; g.hud.toast(`🎠 ${p.name}: Vorwärts drücken = Schwung holen, Springen = im hohen Bogen abspringen!`); }
    } else if (type === 'seesaw') {
      this.pg.seesaw.riders[ref] = p;
      p.play = { type, ref, n: 0, leave: 'Aufstehen', prompt: (K) => `<kbd>${K.jump}</kbd> abspringen · <kbd>${K.act}</kbd> aufstehen` };
    }
    g.audio.pickup();
  }
  leave(p, jump = false) {
    const pl = p.play;
    if (!pl) return;
    p.play = null;
    p.root.rotation.set(0, p.yaw, 0);
    if (pl.type === 'swing') {
      const s = pl.ref;
      s.rider = null;
      // Abspringen: mit dem Schwung der Schaukel
      const v = -s.vel * s.L * Math.cos(s.ang);
      p.yaw = 0;
      p.speed = jump ? THREE.MathUtils.clamp(v, -2, 7) : 0;
      p.vy = jump ? 4.5 + Math.max(0, v) * 0.25 : 1.5;
      p.onGround = false;
      if (!jump) { p.pos.z = s.z + 0.65; p.pos.y = Math.max(p.pos.y, 0.05); }
      s.vel *= 0.6;
    } else if (pl.type === 'seesaw') {
      const ss = this.pg.seesaw;
      ss.riders[pl.ref] = null;
      const side = pl.ref ? 1 : -1;
      p.pos.z = ss.z + 0.6; p.pos.x = ss.x + side * (ss.half - 0.3);
      p.vy = jump ? 5.5 : 1.5; p.onGround = false;
      p.yaw = 0;
    } else if (pl.type === 'slide') {
      p.speed = jump ? 4 : 0;
    }
    this.game.physics.resolve(p.pos, p.r, p.pos.y + 0.3, p.pos.y + p.height);
  }

  // ---------- pro Bild für sitzende Kinder ----------
  updatePlayer(p, inp, dt) {
    const pl = p.play, g = this.game;
    if (pl.type === 'swing') {
      const s = pl.ref;
      if (inp.jumpPressed) { this.leave(p, true); g.audio.jump(p.S < 1.2); return; }
      // Schwung holen: in Bewegungsrichtung anschieben (unten am stärksten)
      // höchstens bis etwa 55° (Energie des Pendels begrenzt)
      const E = 0.5 * s.vel * s.vel + (G / s.L) * (1 - Math.cos(s.ang));
      if (inp.fwd && E < (G / s.L) * (1 - Math.cos(0.95))) s.vel += Math.sign(s.vel || 1) * 1.25 * dt * Math.cos(s.ang);
      if (inp.back) s.vel *= Math.exp(-2.2 * dt);
      this.swingStep(s, dt, 0.06);
      if (Math.abs(s.ang) > 0.8 && !pl.high) { pl.high = true; g.emit('swingHigh', { player: p }); g.fx.sparkles(tmp.copy(p.pos).setY(p.pos.y + 1), 8); }
      const top = s.pivot.position;
      p.yaw = 0;
      p.pos.set(top.x, top.y - s.L * Math.cos(s.ang) - p.c.meta.hip + 0.06, top.z - s.L * Math.sin(s.ang) - 0.06);
      p.root.rotation.set(s.ang * 0.85, 0, 0, 'YXZ');
      p.speed = 0;
    } else if (pl.type === 'seesaw') {
      if (inp.jumpPressed) { this.leave(p, true); g.audio.jump(p.S < 1.2); return; }
      const ss = this.pg.seesaw, i = pl.ref, sx = (i ? 1 : -1) * (ss.half - 0.3);
      const c = Math.cos(ss.ang), sn = Math.sin(ss.ang), ly = 0.12;
      p.yaw = i ? -Math.PI / 2 : Math.PI / 2;
      p.pos.set(ss.x + c * sx - sn * ly, ss.y + sn * sx + c * ly - p.c.meta.hip + 0.04, ss.z);
      p.root.rotation.set((i ? 1 : -1) * ss.ang * 0.6, p.yaw, 0, 'YXZ');
      p.speed = 0;
    } else if (pl.type === 'slide') {
      const sl = this.pg.slide;
      const len = sl.len ?? (sl.len = sl.curve.getLength());
      const tg = sl.curve.getTangentAt(Math.min(1, pl.s));
      pl.v = Math.max(1.4, pl.v + (-G * tg.y - 0.5 * pl.v) * dt);
      pl.s += pl.v * dt / len;
      if (pl.s >= 1) {
        p.play = null;
        p.root.rotation.set(0, p.yaw, 0);
        p.speed = Math.min(5, pl.v * 0.8); p.vy = 1.2; p.onGround = false;
        g.emit('slide', { player: p });
        g.fx.sparkles(tmp.copy(p.pos).setY(p.pos.y + 0.6), 8);
        return;
      }
      const q = sl.curve.getPointAt(pl.s);
      p.yaw = Math.PI / 2;
      p.pos.set(q.x, q.y - 0.1 - p.c.meta.hip, q.z);
      p.root.rotation.set(Math.asin(THREE.MathUtils.clamp(-tg.y, -1, 1)) * 0.8, p.yaw, 0, 'YXZ');
      p.speed = pl.v;
    }
  }

  // Rutsche: oben am Ausgang des Turms losrutschen
  checkSlide(p, inp) {
    const sl = this.pg?.slide;
    if (!sl || p.play || p.item === 'water' || !inp.fwd) return false;
    const e = sl.entry;
    if (Math.abs(p.pos.y - e.y) > 0.25 || p.pos.x < e.x0 || p.pos.x > e.x1 || p.pos.z < e.z0 || p.pos.z > e.z1) return false;
    if (Math.sin(p.yaw) < 0.5) return false;
    p.play = { type: 'slide', s: 0, v: 1.6, leave: 'Aufstehen' };
    this.game.audio.slide?.();
    return true;
  }

  // Trampolin: Landung -> neuer Schwung nach oben (mit Springen immer höher)
  bounce(p, inp, vin) {
    const t = this.pg.tramp;
    const boost = inp.jump || inp.jumpPressed;
    const v = boost ? Math.min(12.5, vin * 0.92 + 3.2) : Math.max(5.2, vin * 0.8);
    t.dipV -= v * 0.06;
    this.game.audio.boing?.(p.pos, v / 12);
    if (v > 11) this.game.fx.sparkles(tmp.copy(p.pos).setY(p.pos.y + 0.6), 4);
    this.game.emit('tramp', { player: p });
    return v;
  }

  castle(p, at) {
    const sb = this.pg.sandbox, g = this.game;
    const x = THREE.MathUtils.clamp(at.x, sb.x - sb.s + 0.4, sb.x + sb.s - 0.4), z = THREE.MathUtils.clamp(at.z, sb.z - sb.s + 0.4, sb.z + sb.s - 0.4);
    if (!this.castleMat) this.castleMat = g.world.MAT?.sand ?? new THREE.MeshStandardMaterial({ color: 0xd8bd84, roughness: 0.95 });
    const grp = new THREE.Group();
    const k = 0.7 + Math.random() * 0.5;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * k, 0.2 * k, 0.32 * k, 14), this.castleMat);
    tower.position.y = 0.2 + 0.16 * k;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.15 * k, 0.2 * k, 14), this.castleMat);
    roof.position.y = 0.2 + 0.42 * k;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.07), new THREE.MeshStandardMaterial({ color: [0xd8282d, 0x2e6fd8, 0xf06aa8, 0xf3b31c][this.castles.length % 4], side: THREE.DoubleSide }));
    flag.position.set(0.05, 0.2 + 0.58 * k, 0);
    for (const m of [tower, roof]) { m.castShadow = true; m.receiveShadow = true; }
    grp.add(tower, roof, flag);
    grp.position.set(x, 0, z);
    grp.scale.setScalar(0.01);
    g.scene.add(grp);
    this.castles.push({ g: grp, t: 0 });
    if (this.castles.length > 8) { const c = this.castles.shift(); g.scene.remove(c.g); }
    p.anim.action = 0.8; p.anim.actionType = 'grain';
    g.fx.dust(tmp.set(x, 0.3, z), 4);
    g.audio.rustle?.();
    g.emit('castle', { player: p });
  }

  // Pendel: Winkelbeschleunigung aus Schwerkraft, etwas Reibung
  swingStep(s, dt, damping) {
    const n = 2, h = dt / n;
    for (let i = 0; i < n; i++) {
      s.vel += -(G / s.L) * Math.sin(s.ang) * h;
      s.vel *= Math.exp(-damping * h);
      s.vel = THREE.MathUtils.clamp(s.vel, -3.2, 3.2);
      const prev = s.ang;
      s.ang += s.vel * h;
      // Quietschen unten im Durchgang
      if (Math.sign(prev) !== Math.sign(s.ang) && Math.abs(s.vel) > 0.9) this.game.audio.swing?.(s.pivot.position, Math.min(1, Math.abs(s.vel) / 3));
    }
    s.pivot.rotation.x = s.ang;
  }

  update(dt) {
    const pg = this.pg;
    if (!pg) return;
    for (const s of pg.swings) if (!s.rider) this.swingStep(s, dt, 0.5);
    // Wippe: mit Kind drauf auf und ab, unten ein kleiner Stoß
    const ss = pg.seesaw;
    if (ss) {
      const n = (ss.riders[0] ? 1 : 0) + (ss.riders[1] ? 1 : 0);
      if (n) {
        ss.t += dt * (n === 2 ? 2.3 : 1.9);
        const raw = Math.sin(ss.t);
        const target = 0.27 * THREE.MathUtils.clamp(raw * 1.5, -1, 1);
        const was = Math.abs(ss.ang) > 0.25;
        ss.ang = target;
        if (!was && Math.abs(ss.ang) > 0.25) {
          this.game.audio.seesaw?.(tmp.set(ss.x + Math.sign(ss.ang) * ss.half, 0.1, ss.z));
          for (const p of ss.riders) if (p && p.play) { p.play.n++; if (p.play.n === 4) this.game.emit('seesaw', { player: p }); }
        }
        ss.last = Math.sign(ss.ang) || 1;
      } else ss.ang += ((ss.last ?? 1) * 0.27 - ss.ang) * Math.min(1, dt * 2);
      ss.beam.rotation.z = ss.ang;
    }
    // Trampolinmatte federt nach
    const t = pg.tramp;
    if (t) {
      t.dipV += (-t.dip * 120 - t.dipV * 9) * dt;
      t.dip += t.dipV * dt;
      t.pad.position.y = t.h - 0.02 + t.dip;
    }
    for (const c of this.castles) if (c.t < 1) { c.t = Math.min(1, c.t + dt * 3); c.g.scale.setScalar(0.01 + 0.99 * c.t * c.t * (3 - 2 * c.t)); }
  }
}
