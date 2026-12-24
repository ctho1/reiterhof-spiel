// Spielfigur: Steuerung, Animation, Kamera
import * as THREE from 'three';
import { outside } from './terrain.js';
import { buildGirl } from './characters.js';
import { makeItemMesh } from './items.js';

const TAU = Math.PI * 2;
function damp(cur, target, rate, dt) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); }
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; }
const tmp = new THREE.Vector3();

export class Player {
  constructor(game, cfg, idx, spawn) {
    this.game = game;
    this.cfg = cfg;
    this.idx = idx;
    this.name = cfg.name;
    const g = buildGirl(cfg);
    this.c = g;
    this.bones = g.bones;
    this.root = new THREE.Group();
    this.root.add(g.group);
    game.scene.add(this.root);
    this.pos = this.root.position;
    this.pos.copy(spawn);
    this.yaw = Math.PI;
    this.vy = 0;
    this.speed = 0;
    this.onGround = true;
    this.state = 'ground';
    this.r = 0.22 * cfg.scale;
    this.height = g.meta.height;
    this.S = cfg.scale;
    this.climbMax = 1.32 * cfg.scale + 0.1;
    this.fwdHeld = 0;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.item = null;
    this.itemMesh = null;
    this.mount = null;
    this.anim = { t: 0, phase: 0, action: 0, actionType: null, celebrate: 0, land: 0 };
    this.mantle = null;
    this.ladder = null;
    this.stepT = 0;
    this.prompt = '';
    // Kamera
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 640);
    this.camYaw = this.yaw;
    this.camPos = new THREE.Vector3().copy(spawn).add(new THREE.Vector3(0, 3, 5));
    this.camLook = new THREE.Vector3().copy(spawn);
    this.camDist = 5;
    this.camPitch = 0;
    this.cam.position.copy(this.camPos);
    this.lastSafe = new THREE.Vector3().copy(spawn);
  }

  // ---------- Gegenstaende ----------
  setItem(type, variant = null) {
    if (this.itemMesh) { this.itemMesh.parent?.remove(this.itemMesh); this.itemMesh = null; }
    this.item = type;
    this.itemVar = variant;
    if (!type) return;
    const m = makeItemMesh(type, variant ?? 0);
    const hand = this.bones.armR2;
    const meta = this.c.meta;
    const hl = meta.handLocal.R;
    // Arm ist in A-Haltung modelliert: Gegenstand in dieselbe Ruhelage drehen
    const holder = new THREE.Group();
    holder.position.set(hl[0], hl[1] - 0.02 * this.S, hl[2] + 0.02 * this.S);
    holder.rotation.z = meta.armRest ?? 0;
    holder.add(m);
    hand.add(holder);
    this.itemMesh = holder;
    m.position.set(0, -0.02 * this.S, 0);
    if (type === 'fork') { m.rotation.set(0.25, 0, 0); m.position.y += 0.1; }
    if (type === 'bucket' || type === 'water') m.position.y -= 0.12;
    if (type === 'ball') m.scale.setScalar(0.8);
  }

  // ---------- Update ----------
  update(inp, dt) {
    this.anim.t += dt;
    if (this.mount) { this.mount.controlRide(inp, dt); this._inp = inp; return; }
    if (this.mounting) { this.updateMounting(dt); this.animate(dt, inp); return; }
    // Spielplatz: Schaukel, Wippe, Rutsche
    if (this.play) { this.game.playground.updatePlayer(this, inp, dt); this.animate(dt, inp); return; }
    const P = this.game.physics;
    if (this.mantle) { this.updateMantle(dt); this.animate(dt, inp); return; }
    if (this.ladder) { this.updateLadder(inp, dt); this.animate(dt, inp); return; }

    // Drehen & Laufen (Panzersteuerung: vor/zurueck, links/rechts drehen)
    const turn = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
    const turnRate = this.speed > 3.5 ? 2.6 : 3.2;
    this.yaw += turn * turnRate * dt * (inp.analogTurn ?? 1);
    if (inp.fwd) this.fwdHeld += dt; else this.fwdHeld = 0;
    const run = inp.run || this.fwdHeld > 0.7;
    const inWater = P.waterAt(this.pos.x, this.pos.z) && this.pos.y < 0.35;
    let target = 0;
    if (inp.fwd) target = (run ? 5.4 : 3.0) * (0.85 + 0.15 * this.S) * (inWater ? 0.55 : 1) * (inp.analog ?? 1);
    else if (inp.back) target = -1.8;
    const acc = this.onGround ? 14 : 5;
    this.speed = damp(this.speed, target, acc, dt);
    const f = tmp.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.pos.x += f.x * this.speed * dt;
    this.pos.z += f.z * this.speed * dt;

    // Springen
    this.coyote = this.onGround ? 0.12 : Math.max(0, this.coyote - dt);
    this.jumpBuf = inp.jumpPressed ? 0.15 : Math.max(0, this.jumpBuf - dt);
    if (this.jumpBuf > 0 && this.coyote > 0) {
      this.vy = 6.4;
      this.onGround = false; this.coyote = 0; this.jumpBuf = 0;
      this.game.audio.jump(this.S < 1.2);
      this.game.emit('jump', { player: this });
    }
    this.vy -= (inp.jump && this.vy > 0 ? 15 : 22) * dt;
    this.pos.y += this.vy * dt;

    // seitliche Kollision
    const hit = P.resolve(this.pos, this.r, (this.onGround ? Math.max(this.pos.y, this.lastGroundY ?? 0) + 0.37 : this.pos.y + 0.3), this.pos.y + this.height);
    // Boden
    const air = !this.onGround, fall = this.vy;
    const gr = P.groundAt(this.pos.x, this.pos.z, this.pos.y, this.r, 0.38);
    if (gr.col?.tramp && this.pos.y <= gr.h + 0.001 && this.vy <= 0) {
      // Trampolin: federt immer wieder hoch
      this.pos.y = gr.h;
      this.vy = this.game.playground.bounce(this, inp, -this.vy);
      this.onGround = false;
      this.anim.land = 0.5;
    } else if (this.pos.y <= gr.h + 0.001) {
      this.pos.y = gr.h; this.vy = 0; this.onGround = true; this.lastGroundY = gr.h;
      if (gr.h < 0.05 || !gr.col) this.lastSafe.copy(this.pos);
    } else if (this.pos.y > gr.h + 0.08) this.onGround = false;
    else if (this.vy <= 0) { this.pos.y = damp(this.pos.y, gr.h, 25, dt); this.onGround = true; }
    // gelandet: beide Füße drücken sich ein
    if (air && this.onGround && fall < -1.5) {
      const snowy = this.footprint(1, 0.02) | this.footprint(-1, 0.02);
      if (fall < -5) this.game.audio.land(snowy); else this.game.audio.step(snowy ? 1.1 : 0.7, false, snowy);
      if (fall < -7) this.anim.land = 1;
      if (fall < -5) this.game.fx[snowy ? 'snowPuff' : 'dust'](tmp.copy(this.pos).setY(this.pos.y + 0.05), 4);
      this.lastStep = Math.floor(this.anim.phase - 0.5);
    }

    // Rutsche oben am Turm
    if (this.onGround && this.game.playground?.checkSlide(this, inp)) { this.animate(dt, inp); return; }
    // Klettern: gegen eine Kante laufen und springen/in der Luft
    if (hit && inp.fwd && hit.walkable && hit.type === 'solid') this.tryMantle(hit, inp);
    // Leiter
    if (inp.fwd && !this.mantle) {
      const lad = P.ladderAt(this.pos.x, this.pos.z, this.pos.y, this.r);
      if (lad) this.grabLadder(lad);
    }
    // Wasser
    if (inWater && Math.abs(this.speed) > 0.5 && Math.random() < dt * 10) this.game.fx.splash(tmp.copy(this.pos).setY(0.22), 3);
    // Schritte
    // (im Takt der Beine: jeder Fuß, der vorne aufsetzt, macht ein Geräusch und im Schnee einen Abdruck)
    const k = Math.floor(this.anim.phase - 0.5);
    if (k !== this.lastStep && this.onGround && Math.abs(this.speed) > 0.4) {
      const snowy = this.footprint(k & 1 ? -1 : 1, 0.2 * Math.sign(this.speed));
      this.game.audio.step(inWater ? 1.4 : 0.75 + Math.min(0.35, Math.abs(this.speed) * 0.06), inWater, snowy);
      if (snowy && Math.abs(this.speed) > 3.4) this.game.fx.snowPuff(tmp.copy(this.pos).setY(this.pos.y + 0.05), 1);
    }
    this.lastStep = k;
    // Sicherheitsnetz
    if (this.pos.y < -2) { this.pos.copy(this.lastSafe); this.vy = 0; }
    this.root.rotation.y = this.yaw;
    this.animate(dt, inp);
  }

  tryMantle(col, inp) {
    const top = col.y1;
    const rel = top - this.pos.y;
    if (rel <= 0.38 || rel > this.climbMax) return;
    if (!(inp.jumpPressed || !this.onGround || this.jumpBuf > 0)) return;
    // Landepunkt: Strahl in Laufrichtung durch den Quader
    const f = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const [lx, lz] = col.local(this.pos.x, this.pos.z);
    const ld = [f[0] * col.c - f[1] * col.s, f[0] * col.s + f[1] * col.c];
    let t0 = -1e9, t1 = 1e9;
    const o = [lx, lz], h = [col.hx, col.hz];
    for (let a = 0; a < 2; a++) {
      if (Math.abs(ld[a]) < 1e-6) { if (Math.abs(o[a]) > h[a]) return; continue; }
      let ta = (-h[a] - o[a]) / ld[a], tb = (h[a] - o[a]) / ld[a];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    }
    if (t0 > t1 || t1 < 0 || t0 > this.r + 0.6) return;
    const t = Math.max(0, t0) + Math.min(0.35, (t1 - Math.max(0, t0)) / 2);
    const tx = this.pos.x + f[0] * t, tz = this.pos.z + f[1] * t;
    const P = this.game.physics;
    const g = P.groundAt(tx, tz, top + 0.05, 0.05, 0.1);
    if (g.h < top - 0.02) return;
    // Kopffreiheit
    for (const c of P.query(tx, tz, 0.4)) {
      if (c.type === 'solid' && c !== col && c.y0 > g.h && c.y0 < g.h + this.height && P.inside(c, tx, tz, this.r * 0.5)) return;
    }
    this.mantle = { t: 0, dur: 0.32 + rel * 0.16, from: this.pos.clone(), to: new THREE.Vector3(tx, g.h, tz) };
    this.vy = 0;
    this.game.audio.climb();
  }
  updateMantle(dt) {
    const m = this.mantle;
    m.t += dt / m.dur;
    const k = Math.min(1, m.t);
    const up = Math.min(1, k / 0.65);
    const fw = Math.max(0, (k - 0.5) / 0.5);
    this.pos.x = m.from.x + (m.to.x - m.from.x) * fw;
    this.pos.z = m.from.z + (m.to.z - m.from.z) * fw;
    this.pos.y = m.from.y + (m.to.y - m.from.y + 0.08) * (1 - (1 - up) * (1 - up)) - (k > 0.9 ? 0.08 * (k - 0.9) / 0.1 : 0);
    if (k >= 1) {
      this.pos.copy(m.to);
      this.mantle = null;
      this.onGround = true;
      this.speed = 0;
      this.game.emit('climb', { player: this, y: this.pos.y });
    }
    this.root.rotation.y = this.yaw;
  }
  grabLadder(lad) {
    // zur Leiter ausrichten
    const [lx, lz] = lad.local(this.pos.x, this.pos.z);
    const side = lz >= 0 ? 1 : -1;
    // Blickrichtung zur Leiter
    const nx = -side * lad.s, nz = -side * lad.c;
    const ny = Math.atan2(nx, nz);
    if (Math.abs(angDiff(this.yaw, ny)) > 1.2) return;
    this.ladder = { col: lad, side };
    this.yaw = ny;
    const [wx, wz] = lad.world(Math.max(-lad.hx + 0.2, Math.min(lad.hx - 0.2, lx)), side * (lad.hz + this.r * 0.9));
    this.pos.x = wx; this.pos.z = wz;
    this.vy = 0; this.speed = 0;
  }
  updateLadder(inp, dt) {
    const L = this.ladder.col;
    const climb = (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0);
    this.pos.y += climb * 2.0 * dt;
    this.anim.phase += climb * dt * 2.2;
    if (climb && Math.random() < dt * 4) this.game.audio.climb();
    const g = this.game.physics.groundAt(this.pos.x, this.pos.z, this.pos.y, this.r, 0.05).h;
    if (this.pos.y <= g && climb < 0) { this.pos.y = g; this.ladder = null; return; }
    if (inp.jumpPressed) { this.ladder = null; this.vy = 2; this.yaw += Math.PI; this.speed = -1; return; }
    if (this.pos.y + 0.5 >= L.y1) {
      // oben absteigen
      const f = [Math.sin(this.yaw), Math.cos(this.yaw)];
      const tx = this.pos.x + f[0] * 0.9, tz = this.pos.z + f[1] * 0.9;
      const gt = this.game.physics.groundAt(tx, tz, L.y1 + 0.4, 0.1, 0.6).h;
      if (gt > L.y1 - 0.8) {
        this.ladder = null;
        this.mantle = { t: 0, dur: 0.45, from: this.pos.clone(), to: new THREE.Vector3(tx, gt, tz) };
        return;
      }
      this.pos.y = L.y1 - 0.5;
    }
    this.root.rotation.y = this.yaw;
  }

  // ---------- Reiten ----------
  startMount(horse) {
    this.mounting = { horse, t: 0, from: this.pos.clone() };
    this.game.audio.jump(false);
    if (this.item) this.game.dropItem(this);
  }
  updateMounting(dt) {
    const m = this.mounting;
    m.t += dt / 0.45;
    const k = Math.min(1, m.t);
    const h = m.horse;
    h.root.updateMatrixWorld(true);
    const seat = h.seatPos();
    const target = seat.clone().add(new THREE.Vector3(0, -this.c.meta.hip + 0.06, 0));
    this.pos.lerpVectors(m.from, target, k);
    this.pos.y += Math.sin(k * Math.PI) * 0.8;
    this.yaw = damp(this.yaw, h.yaw, 10, dt);
    this.root.rotation.y = this.yaw;
    if (k >= 1) {
      this.mounting = null;
      this.mount = h;
      h.mount(this);
      this.game.emit('mount', { player: this, horse: h });
    }
  }
  dismount() {
    const h = this.mount;
    if (!h) return;
    h.dismount();
    this.mount = null;
    const side = new THREE.Vector3(Math.cos(h.yaw), 0, -Math.sin(h.yaw));
    this.pos.copy(h.pos).addScaledVector(side, -(h.r + this.r + 0.25));
    this.pos.y = h.pos.y;
    this.vy = 2.5;
    this.onGround = false;
    this.yaw = h.yaw;
    this.game.physics.resolve(this.pos, this.r, this.pos.y + 0.3, this.pos.y + this.height);
    this.game.emit('dismount', { player: this, horse: h });
  }
  // nach dem Pferde-Update aufrufen
  syncSeat(dt) {
    const h = this.mount;
    if (!h) return;
    h.root.updateMatrixWorld(true);
    // Sitz: an den Koerperknochen gekoppelt
    const body = h.bones.body;
    body.updateMatrixWorld(true);
    const sp = h.meta.saddle;
    const rp = body.userData.restPos;
    const local = new THREE.Vector3(sp[0] - rp[0], sp[1] - rp[1], sp[2] - rp[2]);
    const seat = local.applyMatrix4(body.matrixWorld);
    this.pos.copy(seat).add(new THREE.Vector3(0, -this.c.meta.hip * 1.0 + 0.085 * (h.scale ?? 1), 0));
    this.yaw = h.yaw;
    this.root.rotation.set(body.rotation.x * 0.6, h.yaw, 0, 'YXZ');
    this.speed = h.speed;
    this.animate(dt, this._inp || {});
    h.tack?.update(this);
  }

  // Schuhabdruck: side -1 links, 1 rechts; z = wie weit der Fuß vorne steht
  footprint(side, z) {
    const S = this.S, x = side * 0.065 * S, c = Math.cos(this.yaw), s = Math.sin(this.yaw), w = 0.42 * S;
    return !!this.game.tracks?.add('shoe', this.pos.x + x * c + z * S * s, this.pos.y, this.pos.z - x * s + z * S * c, this.yaw + side * -0.12, w, w, side);
  }

  // ---------- Animation ----------
  animate(dt, inp) {
    const b = this.bones;
    const a = this.anim;
    const S = this.S;
    const riding = !!this.mount || !!this.mounting;
    if (this.c.helmet && this.c.helmet.visible !== riding) {
      this.c.helmet.visible = riding;
      if (riding) this.game.fx.sparkles(this.pos.clone().setY(this.pos.y + this.height + 0.1), 6);
    }
    const sp = riding ? 0 : Math.abs(this.speed);
    a.phase += (riding || this.ladder ? 0 : this.speed * dt * 1.35 / S);
    const ph = a.phase * TAU * 0.5;
    const run = sp > 3.8 ? 1 : 0;
    a.run = damp(a.run ?? 0, run, 6, dt);
    const amp = Math.min(1, sp / 2.5) * (0.55 + a.run * 0.35);
    a.air = damp(a.air ?? 0, !this.onGround && !riding && !this.mantle && !this.ladder ? 1 : 0, 10, dt);
    a.land = Math.max(0, a.land - dt * 3);
    a.action = Math.max(0, a.action - dt);
    a.celebrate = Math.max(0, a.celebrate - dt);
    const L = THREE.MathUtils.lerp;
    // Grundpose: Laufen
    let legL1 = Math.sin(ph) * amp, legR1 = -Math.sin(ph) * amp;
    let legL2 = Math.max(0, -Math.cos(ph)) * amp * 1.3 + 0.05, legR2 = Math.max(0, Math.cos(ph)) * amp * 1.3 + 0.05;
    let armL1x = -Math.sin(ph) * amp * 0.9, armR1x = Math.sin(ph) * amp * 0.9;
    let armL1z = -0.12, armR1z = 0.12, armL2 = -0.2 - a.run * 0.9, armR2 = -0.2 - a.run * 0.9;
    let spine = a.run * 0.14 + a.land * 0.25, chest = 0, headX = 0;
    let hipsY = 0;
    // Atmen
    const br = Math.sin(a.t * 2.2) * 0.02;
    chest += br; armL1z -= br; armR1z += br;
    // Luft
    if (a.air > 0.01) {
      const up = this.vy > 0 ? 1 : 0;
      legL1 = L(legL1, -0.9, a.air); legR1 = L(legR1, up ? 0.2 : -0.35, a.air);
      legL2 = L(legL2, 1.2, a.air); legR2 = L(legR2, up ? 0.5 : 0.9, a.air);
      armL1x = L(armL1x, -0.4, a.air); armR1x = L(armR1x, -0.4, a.air);
      armL1z = L(armL1z, -1.9, a.air); armR1z = L(armR1z, 1.9, a.air);
    }
    // Klettern
    if (this.mantle) {
      const k = this.mantle.t;
      armL1x = armR1x = -2.7 + k * 1.5; armL2 = armR2 = -0.3; armL1z = -0.15; armR1z = 0.15;
      legL1 = -0.9 * (1 - k); legL2 = 1.4 * (1 - k * 0.6); legR1 = -0.3; legR2 = 0.6;
      spine = 0.3;
    }
    if (this.ladder) {
      const s = Math.sin(a.phase * TAU);
      armL1x = -2.4 + s * 0.4; armR1x = -2.4 - s * 0.4; armL2 = armR2 = -0.5;
      armL1z = -0.1; armR1z = 0.1;
      legL1 = -0.6 + s * 0.4; legR1 = -0.6 - s * 0.4; legL2 = 1.0; legR2 = 1.0;
    }
    // Reiten
    if (riding) {
      const hs = this.mount ? Math.abs(this.mount.speed) : 0;
      const bounce = this.mount ? Math.sin(this.mount.phase * TAU * 2) * Math.min(1, hs / 4) : 0;
      legL1 = -0.45 + bounce * 0.04; legR1 = -0.45 + bounce * 0.04; legL2 = 0.85; legR2 = 0.85;
      armL1x = -0.75 + bounce * 0.05; armR1x = -0.75 + bounce * 0.05; armL2 = -0.9; armR2 = -0.9;
      armL1z = 0.15; armR1z = -0.15;
      spine = hs > 5 ? 0.25 : 0.05;
      chest = bounce * 0.04;
      hipsY = 0;
    }
    // Spielplatz-Posen
    if (this.play) {
      const t = this.play.type;
      a.air = 0;
      if (t === 'swing') {
        const s = this.play.ref, kick = THREE.MathUtils.clamp(-s.vel * 0.35, -0.6, 0.6);
        legL1 = legR1 = -1.35 - kick * 0.3; legL2 = legR2 = 1.1 - kick;
        armL1x = armR1x = -2.55; armL2 = armR2 = -0.35; armR1z = this.S < 1.2 ? 0.72 : 0.31; armL1z = -armR1z;
        spine = -0.1 + kick * 0.15; chest = 0;
      } else if (t === 'seesaw') {
        legL1 = legR1 = -1.25; legL2 = legR2 = 1.25;
        armL1x = armR1x = -1.15; armL2 = armR2 = -0.5; armL1z = -0.05; armR1z = 0.05;
        spine = 0.1;
      } else if (t === 'slide') {
        legL1 = legR1 = -1.45; legL2 = legR2 = 0.12;
        armL1x = armR1x = -0.3; armL1z = -2.3; armR1z = 2.3; armL2 = armR2 = -0.2;
        spine = -0.15;
      }
      hipsY = 0;
    }
    // Tragen
    if (this.item && !riding && !this.play && !this.ladder && !this.mantle) {
      armR1x = L(armR1x, -0.55, 0.85); armR2 = -0.9; armR1z = 0.1;
      if (this.item === 'bucket' || this.item === 'water') { armR1x = -0.1; armR2 = -0.1; armR1z = 0.25; }
      if (this.item === 'fork') { armR1x = -0.6; armR2 = -0.6; }
    }
    // Aktion (Bürsten/Füttern/Streicheln)
    if (a.action > 0) {
      const w = Math.min(1, a.action * 3);
      const s = Math.sin(a.t * (a.actionType === 'brush' ? 14 : 9));
      let ax = -1.3 + s * 0.35, ae = -0.4;
      if (a.actionType === 'fork') { ax = -0.9 + s * 0.6; ae = -0.5; spine = 0.35 + s * 0.1; }
      if (a.actionType === 'throw') { ax = -2.6 + (1 - a.action / 0.5) * 2.4; ae = -0.2; }
      if (a.actionType === 'grain') { ax = -1.0 + s * 0.5; ae = -0.3; }
      armR1x = L(armR1x, ax, w); armR2 = L(armR2, ae, w); armR1z = L(armR1z, 0.05, w);
    }
    // Jubeln
    if (a.celebrate > 0) {
      const w = Math.min(1, a.celebrate * 2);
      const s = Math.sin(a.t * 12);
      armL1z = L(armL1z, -2.6 + s * 0.2, w); armR1z = L(armR1z, 2.6 - s * 0.2, w);
      armL1x = L(armL1x, 0, w); armR1x = L(armR1x, 0, w);
      if (this.onGround && !riding) hipsY = Math.abs(s) * 0.04 * w;
    }
    const AR = this.c.meta.armRest ?? 0, LR = this.c.meta.legRest ?? 0;
    b.legL1.rotation.set(legL1, 0, (riding ? -0.92 : 0) + LR);
    b.legR1.rotation.set(legR1, 0, (riding ? 0.92 : 0) - LR);
    b.legL2.rotation.x = legL2;
    b.legR2.rotation.x = legR2;
    b.armL1.rotation.set(armL1x, 0, armL1z + AR);
    b.armR1.rotation.set(armR1x, 0, armR1z - AR);
    b.armL2.rotation.x = armL2;
    b.armR2.rotation.x = armR2;
    b.spine.rotation.x = damp(b.spine.rotation.x, spine, 10, dt);
    b.chest.rotation.x = chest;
    b.hips.position.y = b.hips.userData.rest.y + hipsY - (riding ? 0 : Math.abs(Math.sin(ph)) * 0.025 * amp) - a.land * 0.06;
    // Kopf: zum naechsten interessanten Ziel schauen
    let look = Math.sin(a.t * 0.5) * 0.15;
    if (this.lookAt) {
      const ang = angDiff(this.yaw, Math.atan2(this.lookAt.x - this.pos.x, this.lookAt.z - this.pos.z));
      if (Math.abs(ang) < 1.4) look = THREE.MathUtils.clamp(ang, -0.8, 0.8);
    }
    a.look = damp(a.look ?? 0, look, 4, dt);
    b.head.rotation.y = a.look;
    b.head.rotation.x = headX - spine * 0.5;
    // Haare schwingen leicht (Kopf neigt)
    b.head.rotation.z = Math.sin(ph) * amp * 0.04;
    // Augen eilen dem Kopf voraus, Blinzeln, Haarschwung
    // Freude: Lachen beim Galopp und Sprung, auf dem Spielplatz und beim Jubeln
    const m = this.mount, joy = a.celebrate > 0 || (m && (Math.abs(m.speed) > 5.5 || !m.onGround)) ? 1 : this.play ? 0.9 : a.air * 0.6;
    this.c.update?.(dt, a.t, (look - a.look) * 1.2, riding ? 0.1 : 0, joy);
  }

  // ---------- Kamera ----------
  updateCamera(dt, aspect) {
    const target = this.mount ? this.mount : this;
    const riding = !!this.mount;
    // lookYaw: zum Umsehen gedrehte Kamera (Wischen auf dem iPhone); beim Losgehen schwenkt sie langsam zurück
    if (this.lookYaw) {
      if (!this.lookHeld && Math.abs(target.speed) > 0.4) this.lookYaw *= Math.exp(-1.2 * dt);
      if (Math.abs(this.lookYaw) < 1e-3) this.lookYaw = 0;
    }
    const yaw = target.yaw + (this.lookYaw || 0);
    this.camYaw += angDiff(this.camYaw, yaw) * (1 - Math.exp(-(this.lookHeld ? 14 : riding ? 3.2 : 3.6) * dt));
    const spd = Math.abs(target.speed);
    const dist = riding ? 6.2 + spd * 0.12 : 4.6 + spd * 0.08;
    // draußen zu Pferd etwas tiefer und mit mehr Horizont: So sieht man die weite Landschaft vor sich
    const open = riding && this.game.physics.terrain ? 1 : 0;
    const height = riding ? 3.2 - open * 0.55 : 2.5;
    const look = tmp.copy(target.pos).add(new THREE.Vector3(0, riding ? 1.8 : this.height * 0.85, 0));
    this.camLook.x = damp(this.camLook.x, look.x, 12, dt);
    this.camLook.z = damp(this.camLook.z, look.z, 12, dt);
    this.camLook.y = damp(this.camLook.y, look.y, 6, dt);
    const want = new THREE.Vector3(
      this.camLook.x - Math.sin(this.camYaw) * dist,
      this.camLook.y + height - 0.6,
      this.camLook.z - Math.cos(this.camYaw) * dist,
    );
    // Hindernisse zwischen Ziel und Kamera
    const P = this.game.physics;
    const t = P.raycast(this.camLook.x, this.camLook.y, this.camLook.z, want.x, want.y, want.z, 0.0);
    if (t < 1) {
      const k = Math.max(0.12, t - 0.06);
      const full = want.clone();
      want.lerpVectors(this.camLook, full, k);
      const lift = (1 - k) * 1.2;
      // nur anheben, wenn darueber frei ist (sonst klebt die Kamera in Decken)
      const t2 = P.raycast(this.camLook.x, this.camLook.y, this.camLook.z, want.x, want.y + lift, want.z, 0.0);
      if (t2 >= 1) want.y += lift;
      else want.lerpVectors(this.camLook, full, Math.max(0.12, Math.min(k, t2 - 0.06)));
    }
    // Raumgrenzen
    if (P.terrain) {
      // draußen: nicht in den Wald geraten und immer über dem Boden bleiben
      for (let i = 0; i < 6 && outside(want.x, want.z) > 1.6; i++) want.lerp(this.camLook, 0.15);
      want.y = Math.min(40, Math.max(want.y, P.terrain(want.x, want.z) + 0.6));
    } else {
      want.x = THREE.MathUtils.clamp(want.x, -33.3, (P.bounds?.maxX ?? 33.6) - 0.3);
      want.z = THREE.MathUtils.clamp(want.z, -19.3, 25.3);
      want.y = THREE.MathUtils.clamp(want.y, 0.6, 30);
    }
    this.camPos.lerp(want, 1 - Math.exp(-8 * dt));
    this.cam.position.copy(this.camPos);
    this.cam.lookAt(this.camLook.x, this.camLook.y + (this.camUp = damp(this.camUp ?? 0, open * 0.55, 3, dt)), this.camLook.z);
    this.cam.aspect = aspect;
    const fov = 55 + (riding ? Math.min(12, spd * 1.2) : 0);
    this.cam.fov = damp(this.cam.fov, fov, 3, dt);
    this.cam.updateProjectionMatrix();
  }
}
