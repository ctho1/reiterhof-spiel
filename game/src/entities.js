// Tiere: Pferde (reitbar), Fohlen, Hunde, Katzen, Kaninchen, Hühner
import * as THREE from 'three';
import { Tack, makeHorn } from './tack.js';
import { LOD } from './detail.js';
import { buildCreature } from './creatures.js';
import { Bubble, nameSprite } from './fx.js';
import { makeSaddle, makeItemMesh } from './items.js';
import { grassAt, bigDist } from './terrain.js';

const TAU = Math.PI * 2;
const tmpV = new THREE.Vector3();

function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}
function damp(cur, target, rate, dt) { return cur + (target - cur) * (1 - Math.exp(-rate * dt)); }
function rand(a, b) { return a + Math.random() * (b - a); }

// ---------- Basisklasse ----------
class Animal {
  constructor(game, o) {
    this.game = game;
    this.name = o.name;
    this.kind = o.kind;
    this.zone = o.zone;
    this.homeZone = o.zone;
    this.root = new THREE.Group();
    this.root.position.set(o.x, 0, o.z);
    this.pos = this.root.position;
    this.yaw = o.yaw ?? Math.random() * TAU;
    this.speed = 0;
    this.vy = 0;
    this.onGround = true;
    this.t = Math.random() * 10;
    this.phase = Math.random();
    this.mode = 'idle';
    this.timer = rand(1, 4);
    this.target = new THREE.Vector3();
    this.happyT = 0;
    this.lastPos = new THREE.Vector3().copy(this.pos);
    this.stuckT = 0;
    this.radius = o.radius ?? 0.3;
    this.nk = o.kind === 'horse' || o.kind === 'pony' || o.kind === 'foal' ? 'gross' : 'klein';   // Größenklasse für die Wegsuche
    this.needs = { hunger: rand(0.25, 0.8), thirst: rand(0.3, 0.85), dirt: rand(0.1, 0.7), love: rand(0.3, 0.7) };
    game.scene.add(this.root);
  }
  attach(creature, bubbleH, tagH) {
    this.c = creature;
    this.root.add(creature.group);
    this.bubble = new Bubble(this.root, bubbleH);
    this.tag = nameSprite(this.name);
    this.tag.position.y = tagH;
    this.tag.visible = false;
    this.root.add(this.tag);
  }
  // Abdruck an einer Stelle relativ zum Tier (x rechts, z vorne)
  print(kind, x, z, w, l = w, depth = 1) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return this.game.tracks?.add(kind, this.pos.x + x * c + z * s, this.pos.y, this.pos.z - x * s + z * c, this.yaw, w, l, 1, depth);
  }
  fwd(out = tmpV) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  // Ziel in der eigenen Zone: nur Plätze, die frei und wirklich erreichbar sind. false = nichts gefunden
  pickTarget() {
    const z = this.zone, nav = this.game.nav, reach = this.nk === 'gross' ? 15 : 9;
    if (!z) return false;
    const comp = nav ? nav.compAt(this.nk, this.pos.x, this.pos.z) : 0;
    for (let i = 0; i < 24; i++) {
      const x = rand(z.x0, z.x1), z1 = rand(z.z0, z.z1), d = Math.hypot(x - this.pos.x, z1 - this.pos.z);
      if (i < 12 && (d > reach || d < 0.8)) continue;
      if (nav && !nav.good(this.nk, x, z1, comp, i < 16 ? 1 : 0)) continue;
      if (i < 16 && this.nk === 'gross' && this.game.horses.some((h) => h !== this && Math.hypot(h.pos.x - x, h.pos.z - z1) < 1.9)) continue;
      this.setTarget(x, z1); return true;
    }
    this.setTarget(this.pos.x, this.pos.z);
    return false;
  }
  setTarget(x, z) { this.target.set(x, 0, z); this.path = null; this.noWay = false; this.planT = 0; this.fails = 0; }
  // Geht zum Ziel und dabei um Hindernisse herum. true = angekommen oder kein Weg (dann ist noWay gesetzt)
  go(dt, maxSpeed, turnRate = 2.5, arrive = 0.5) {
    const nav = this.game.nav, T = this.target, p = this.pos;
    if (!nav) return this.steer(dt, maxSpeed, turnRate, arrive);
    const G = this.goal ??= new THREE.Vector3(1e9, 0, 0), moved = Math.hypot(T.x - G.x, T.z - G.z);
    this.planT = (this.planT ?? 0) - dt;
    const rest = () => { this.speed = damp(this.speed, 0, 7, dt); return true; };
    if (!this.path && this.noWay && this.planT > 0 && moved < 2) return rest();
    if (!this.path || (moved > 0.6 && this.planT <= 0)) {
      const r = nav.route(this.nk, p, T);
      if (r === undefined) { if (!this.path) { this.speed = damp(this.speed, 0, 4, dt); return false; } }
      else {
        G.copy(T); this.path = r; this.noWay = !r; this.planT = r ? 0.4 : 2;
        if (!r) return rest();
      }
    }
    const P = this.path, near = this.nk === 'gross' ? 0.55 : 0.32;
    while (P.length > 1 && Math.hypot(P[0].x - p.x, P[0].z - p.z) < near) P.shift();
    const w = P[0], last = P.length === 1, dx = w.x - p.x, dz = w.z - p.z, dist = Math.hypot(dx, dz);
    if (last && (dist < Math.min(arrive, 0.5) || Math.hypot(T.x - p.x, T.z - p.z) < arrive)) { this.fails = 0; return rest(); }
    const d = angDiff(this.yaw, Math.atan2(dx, dz));
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), turnRate * dt);
    const sp = Math.cos(d) > 0.5 ? maxSpeed * (last ? Math.min(1, dist / 1.2 + 0.3) : 1) : maxSpeed * 0.2;
    this.speed = damp(this.speed, sp, 3, dt);
    // Kommt es voran? Sonst erst einen neuen Weg suchen, dann aufgeben – nie dauernd gegen etwas laufen
    const L = this.progP ??= p.clone();
    this.progT = (this.progT ?? 0) + dt; this.progD = (this.progD ?? 0) + Math.abs(this.speed) * dt;
    if (this.progT > 0.8) {
      const stuck = this.progD > 0.2 && Math.hypot(p.x - L.x, p.z - L.z) < this.progD * 0.3;
      L.copy(p); this.progT = this.progD = 0;
      this.fails = stuck ? (this.fails ?? 0) + 1 : 0;
      if (this.fails === 1) { this.path = null; this.planT = 0; }
      else if (this.fails > 1) { this.fails = 0; this.path = null; this.noWay = true; this.planT = 2.5; G.copy(T); this.speed = 0; return true; }
    }
    return false;
  }
  // geradewegs aufs Ziel zu, ohne Wegsuche
  steer(dt, maxSpeed, turnRate = 2.5, arrive = 0.5) {
    const dx = this.target.x - this.pos.x, dz = this.target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < arrive) { this.speed = damp(this.speed, 0, 6, dt); return true; }
    const want = Math.atan2(dx, dz);
    const d = angDiff(this.yaw, want);
    this.yaw += Math.sign(d) * Math.min(Math.abs(d), turnRate * dt);
    const facing = Math.cos(d);
    const sp = facing > 0.5 ? maxSpeed * Math.min(1, dist / 1.2 + 0.3) : maxSpeed * 0.25;
    this.speed = damp(this.speed, sp, 3, dt);
    return false;
  }
  integrate(dt, circles, hRange = [0.3, 1.5], step = 0.3) {
    const P = this.game.physics;
    const f = this.fwd();
    this.pos.x += f.x * this.speed * dt;
    this.pos.z += f.z * this.speed * dt;
    // Schwerkraft & Boden
    this.vy -= 18 * dt;
    this.pos.y += this.vy * dt;
    const g = P.groundAt(this.pos.x, this.pos.z, this.pos.y, 0.2, step).h;
    // bergab am Boden bleiben (Hügel, kleine Stufen) statt zu hüpfen
    if (this.onGround && this.vy <= 0 && this.pos.y > g && this.pos.y - g < 0.3) this.pos.y = g;
    if (this.pos.y <= g) {
      if (!this.onGround && this.vy < -4) this.onLand?.(this.vy);
      this.pos.y = g; this.vy = 0; this.onGround = true;
    } else if (this.pos.y > g + 0.05) this.onGround = false;
    // seitliche Kollision mit mehreren Kreisen
    const y0 = this.pos.y + hRange[0], y1 = this.pos.y + hRange[1];
    this.edge = null;
    for (const [off, r] of circles) {
      const cp = { x: this.pos.x + f.x * off, z: this.pos.z + f.z * off };
      const ox = cp.x, oz = cp.z;
      P.resolve(cp, r, y0, y1);
      this.edge ??= P.edge ?? null;
      this.pos.x += cp.x - ox; this.pos.z += cp.z - oz;
    }
    // Spieler & Tiere gegenseitig
    this.root.rotation.y = this.yaw;
  }
  nearestPlayer(maxD = 1e9) {
    let best = null, bd = maxD;
    for (const p of this.game.players) {
      const d = p.pos.distanceTo(this.pos);
      if (d < bd) { bd = d; best = p; }
    }
    return [best, bd];
  }
  updateTag() {
    const [, d] = this.nearestPlayer();
    this.tag.visible = d < 3.2 && !this.rider && !this.game.filming;
  }
  pet(player) {
    this.needs.love = Math.min(1, this.needs.love + 0.35);
    this.happyT = 2;
    this.game.fx.hearts(tmpV.copy(this.pos).add(new THREE.Vector3(0, this.headH ?? 1, 0)), 4);
    this.game.emit('pet', { animal: this, player });
    return true;
  }
}

// ============================================================
// PFERD
// ============================================================
const GAITS = {
  walk: { off: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, duty: 0.62, A: 0.32, F: 0.9, stride: 1.9 },
  trot: { off: { FL: 0, HR: 0, FR: 0.5, HL: 0.5 }, duty: 0.45, A: 0.45, F: 1.35, stride: 2.9 },
  canter: { off: { HL: 0, HR: 0.28, FL: 0.3, FR: 0.56 }, duty: 0.4, A: 0.62, F: 1.45, stride: 4.4 },
};

export class Horse extends Animal {
  constructor(game, o) {
    super(game, { ...o, kind: o.foal ? 'foal' : o.pony ? 'pony' : 'horse' });
    this.foal = !!o.foal;
    this.pony = !!o.pony;
    this.rideable = !o.foal;
    this.scale = o.scale ?? 1;
    const c = buildCreature('horse', o.build, o.coat, o.mat);
    c.group.scale.setScalar(this.scale);
    this.meta = c.meta;
    const h = c.meta.height * this.scale;
    this.headH = h * 0.85;
    this.attach(c, h + 0.35, h + 0.05);
    this.bones = c.bones;
    this.shape = c.shape;
    this.build = o.build ?? {};
    this.padColor = o.pad ?? 0xf06aa8;
    this.legOff = { ...GAITS.walk.off };
    this.lastP = {};
    this.hoofs = Object.fromEntries(c.meta.feet.map((f) => [f.key, f]));
    this.headDown = 0;
    this.lookYaw = 0;
    this.air = 0;
    this.walkSpeed = (this.foal ? 1.2 : 1.3) * this.scale;
    this.rider = null;
    this.saddle = null;
    this.eatT = 0;
    this.drinkT = 0;
    this.whinnyT = rand(10, 40);
    this.r = 0.38 * this.scale;
    this.len = (this.meta.L + this.meta.R * 0.6) * this.scale;
    this.mother = null;
    this.baseBodyY = this.bones.body.position.y;
    this.jumpCount = 0;
    this.c.mat.userData.uniforms.uDirt.value = this.needs.dirt;
    this.course = null;
    this.saddled = false;   // Sattel und Trense: nur solange jemand reitet
    this.roam = false;      // irgendwo abgestellt: sucht sich selbst einen schönen Platz
    this.slope = 0;
    this.leader = null;     // wer das Pferd gerade am Strick führt
    this.blanket = null;    // Farbnummer der aufgelegten Decke
    this.needs.warm = rand(0.6, 1);
    this.unicorn = !!o.unicorn;
    if (this.unicorn) {
      this.horn = makeHorn(this);
      // nachts leuchtet das Horn richtig (am Handy nur der Schein, ohne Extra-Licht)
      if (!LOD.mobile) {
        this.hornLight = new THREE.PointLight(0xffb8f0, 0, 5, 1.6);
        this.hornLight.position.copy(this.horn.tip);
        this.horn.group.add(this.hornLight);
      }
    }
  }
  ensureTack() {
    if (!this.tack) this.tack = new Tack(this, this.shape, this.build);
    return this.tack;
  }
  refreshTack() {
    const t = this.tack;
    if (!t) return;
    const led = !!this.leader;
    t.set({ saddle: this.saddled, bridle: this.saddled && !led, halter: led, rope: led, blanket: this.blanket, rear: this.saddled });
  }
  setBlanket(i) {
    this.blanket = i;
    this.needs.warm = 1;
    this.ensureTack();
    this.refreshTack();
    this.game.fx.sparkles(tmpV.copy(this.pos).setY(this.pos.y + this.meta.cy * this.scale + 0.3), 12);
  }
  removeBlanket() {
    const i = this.blanket;
    this.blanket = null;
    this.refreshTack();
    return i;
  }
  inZone(z, m = 0.5) { const p = this.pos; return !!z && p.x > z.x0 - m && p.x < z.x1 + m && p.z > z.z0 - m && p.z < z.z1 + m; }
  // Box, in der das Pferd gerade steht
  boxHere() { const Z = this.game.world.zones; return [...Z.holz, ...Z.reit].find((z) => z.door && this.inZone(z, 0.45)) ?? null; }
  // losgelassen: Koppel, Wiese, Fohlenweide oder Box? Sonst ist es frei und spaziert bald von selbst davon
  settle() {
    const Z = this.game.world.zones;
    this.zone = this.boxHere() ?? [this.homeZone, Z.meadow, Z.paddock, Z.foals].find((z) => this.inZone(z)) ?? null;
    this.roam = !this.zone; this.leave = true; this.path = null;
  }
  // Steht die Boxentür offen (oder gibt es gar keine), kommt es überall hin
  isLoose() {
    const nav = this.game.nav; if (!nav || this.foal) return false;
    if (this.zone && !this.zone.door) return false;
    return nav.compAt('gross', this.pos.x, this.pos.z) === nav.compAt('gross', -1.4, 9);
  }
  // nächster Platz auf dem Spaziergang: am liebsten Gras, nie in fremde Boxen
  // Kein Weg nach draußen? Dann mit einem Satz über den Zaun (höchstens gut 6 m weit)
  hopOut() {
    const nav = this.game.nav, M = nav.maps.gross, k = nav.near(M, this.pos.x, this.pos.z, 16, nav.compAt('gross', -1.4, 9));
    if (k < 0) return false;
    const b = new THREE.Vector3(nav.px(k), 0, nav.pz(k)); b.y = this.game.physics.groundAt(b.x, b.z, 1, 0.2, 0.3).h;
    const dx = b.x - this.pos.x, dz = b.z - this.pos.z;
    this.hop = { k: 0, a: this.pos.clone(), b, yaw: Math.atan2(dx, dz), dur: 0.55 + Math.hypot(dx, dz) * 0.09 };
    return true;
  }
  roamTarget() {
    const g = this.game, nav = g.nav, Z = g.world.zones, p = this.pos, comp = nav.compAt('gross', p.x, p.z), inBox = !!this.boxHere(), inBig = nav.inBig(p.x, p.z);
    const boxes = [...Z.holz, ...Z.reit], trip = Math.random();
    let best = null, bs = -1;
    for (let i = 0; i < 26; i++) {
      let x, z;
      if (nav.big && !inBig && trip < 0.2 && i < 8) { x = rand(5, 45); z = rand(36, 62); }
      else { const a = this.yaw + rand(-1.9, 1.9), d = inBox ? rand(9, 24) : rand(4, inBig ? 22 : 15); x = p.x + Math.sin(a) * d; z = p.z + Math.cos(a) * d; }
      if (!nav.good('gross', x, z, comp, 2) || boxes.some((b) => x > b.x0 - 1.4 && x < b.x1 + 1.4 && z > b.z0 - 0.8 && z < b.z1 + 0.8)) continue;
      if (inBig && bigDist(x, z) > -6) continue;
      if (g.horses.some((h) => h !== this && Math.hypot(h.pos.x - x, h.pos.z - z) < 2.2)) continue;
      const s = grassAt(x, z) + Math.random() * 0.5; if (s > bs) { bs = s; best = [x, z]; }
      if (s > 1.2) break;
    }
    if (!best) return false;
    this.setTarget(best[0], best[1]); return true;
  }
  startLead(player) {
    this.leader = player;
    this.mode = 'led';
    this.zone = null;
    this.speed = 0;
    this.ensureTack();
    this.refreshTack();
  }
  stopLead() {
    this.leader = null;
    this.mode = 'idle';
    this.timer = 4;
    this.speed = 0; this.wait = 0;
    this.settle();
    this.refreshTack();
  }
  // geht hinter/neben der Führenden her: Schritt, wenn sie geht – Trab, wenn sie rennt
  followLeader(dt) {
    const p = this.leader;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const keep = this.len * 0.55 + 0.7;
    if (d > keep + 0.12) {
      this.target.set(p.pos.x - dx / d * keep, 0, p.pos.z - dz / d * keep);
      const want = Math.min(5.8, Math.max(Math.abs(p.speed) * 1.05, (d - keep) * 2.4));
      // steht etwas im Weg, geht es außen herum
      if (this.go(dt, want, 3.4, 0.15) && this.noWay) this.steer(dt, want, 3.4, 0.15);
    } else {
      this.speed = damp(this.speed, 0, 7, dt);
      if (d > 0.3) this.facePoint(p.pos);
    }
    return d;
  }
  // ein Huf setzt auf: Abdruck im Schnee, Geräusch und etwas Schneestaub – alles im Takt der Gangart
  footfall(key, front, A) {
    const f = this.hoofs[key], S = this.scale, g = this.game, sp = Math.abs(this.speed);
    const x = f.p[0] * S, z = (f.p[2] + Math.sin(A * (front ? 1 : 0.9)) * this.meta.legH * 0.82) * S, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const wx = this.pos.x + x * c + z * s, wz = this.pos.z - x * s + z * c, w = this.meta.hoofR * S * 3.7;
    const snow = g.tracks?.add('hoof', wx, this.pos.y, wz, this.yaw, w, w * 1.05, 1, 1);
    g.audio.hoof(tmpV.set(wx, this.pos.y, wz), { pony: this.pony || this.foal, speed: sp, snow: snow || !!g.tracks?.snowAt(wx, this.pos.y, wz), mine: !!this.rider || !!this.leader });
    if (sp > 3.5 && (snow || Math.random() > 0.8 * grassAt(wx, wz))) g.fx[snow ? 'snowPuff' : 'dust'](new THREE.Vector3(wx, this.pos.y + 0.05, wz), snow ? 2 : 1);
  }
  circles() {
    const l = this.len * 0.55;
    return [[l, this.r], [-l, this.r], [0, this.r * 1.05]];
  }
  wantsBubble() {
    const n = this.needs;
    if (this.rider || this.game.filming) return null;
    if (n.thirst < 0.3) return '💧';
    if (n.hunger < 0.35) return '🌾';
    if (n.dirt > 0.6) return '🧽';
    if (n.warm < 0.3 && this.blanket == null) return '🥶';
    return null;
  }
  feed(item, player) {
    if (this.eatT > 0) return false;
    if (item === 'hay') this.needs.hunger = Math.min(1, this.needs.hunger + 0.65);
    else { this.needs.hunger = Math.min(1, this.needs.hunger + 0.3); this.needs.love = Math.min(1, this.needs.love + 0.3); }
    this.eatT = item === 'hay' ? 3 : 1.6;
    this.facePoint(player.pos);
    this.mode = 'eat';
    this.game.audio.munch();
    if (Math.random() < 0.5) this.game.audio.nicker(this.pos, this.foal ? 1.6 : this.pony ? 1.3 : 1, 0.26);
    this.game.fx.hearts(tmpV.copy(this.pos).setY(this.pos.y + this.headH), 3);
    if (item === 'hay') this.game.fx.hay(tmpV.copy(this.pos).add(this.fwd(new THREE.Vector3()).multiplyScalar(this.len)).setY(this.pos.y + 0.5), 8);
    this.game.emit('feed', { animal: this, item, player });
    return true;
  }
  drink(player) {
    this.needs.thirst = 1;
    this.drinkT = 2.4;
    this.mode = 'eat';
    this.facePoint(player.pos);
    this.game.audio.slurp();
    this.game.emit('drink', { animal: this, player });
    return true;
  }
  brush(player) {
    const before = this.needs.dirt;
    this.needs.dirt = Math.max(0, this.needs.dirt - 0.34);
    this.needs.love = Math.min(1, this.needs.love + 0.1);
    this.game.fx.sparkles(tmpV.copy(this.pos).setY(this.pos.y + this.meta.cy * this.scale + 0.2), 10);
    this.game.audio.brush();
    if (before > 0.02 && this.needs.dirt <= 0.02) {
      this.game.fx.hearts(tmpV.copy(this.pos).setY(this.pos.y + this.headH), 5);
      this.game.emit('brushClean', { animal: this, player });
      this.game.audio.whinny(this.pony ? 1.3 : 1);
    }
    this.game.emit('brush', { animal: this, player });
    return true;
  }
  facePoint(p) {
    this.targetYaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
  }
  mount(player) {
    if (this.leader) this.game.stopLead(this.leader, true);
    this.rider = player;
    this.mode = 'ridden';
    this.speed = 0;
    // Sattel und Trense werden beim Aufsteigen angelegt und verschwinden beim Absteigen wieder
    this.ensureTack();
    if (!this.saddled) {
      this.saddled = true;
      this.game.fx.sparkles(this.seatPos().setY(this.pos.y + 1.6), 14);
    }
    this.refreshTack();
    this.zone = null;
    if (this.unicorn) this.game.audio.magic?.(this.pos);
  }
  dismount() {
    this.rider = null;
    this.mode = 'idle';
    this.timer = 4;
    this.speed = 0;
    if (this.saddled && !this.game.filming) this.game.fx.sparkles(this.seatPos().setY(this.pos.y + 1.5), 10);
    this.saddled = false; this.wait = 0;
    this.refreshTack();
    this.settle();
  }
  pet(player) {
    super.pet(player);
    if (this.unicorn) {
      this.game.audio.magic?.(this.pos);
      this.game.fx.sparkles(tmpV.copy(this.pos).setY(this.pos.y + this.headH + 0.2), 16);
    } else this.game.audio.nicker(this.pos, this.foal ? 1.6 : this.pony ? 1.3 : 1);
    return true;
  }
  seatPos() {
    // Weltposition des Sattels
    const sp = this.meta.saddle;
    return new THREE.Vector3(sp[0], sp[1], sp[2]).multiplyScalar(this.scale).applyMatrix4(this.root.matrixWorld);
  }
  // Steuerung durch Reiter
  controlRide(inp, dt) {
    // analog (Gamepad-Stick, iPhone-Joystick): halb gedrückt = gemütlicher, ganz = Galopp
    // jedes gefundene goldene Hufeisen macht den Galopp ein bisschen schneller
    const bonus = this.game.gallopBonus?.() ?? 0;
    const maxSp = (inp.run ? 9.5 : 7.6) * (this.pony ? 0.82 : 1) * (1 + bonus) * Math.max(0.3, inp.analog ?? 1);
    if (inp.fwd) this.speed = this.speed > maxSp ? Math.max(maxSp, this.speed - 3 * dt) : Math.min(maxSp, this.speed + (this.speed < 2.4 ? 2.6 : 2.0 * (1 + bonus * 0.8)) * dt);
    else if (inp.back) this.speed = Math.max(-1.3, this.speed - 7 * dt);
    else this.speed = this.speed > 0 ? Math.max(0, this.speed - 4.5 * dt) : Math.min(0, this.speed + 4 * dt);
    const turn = (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
    const tr = 2.4 - Math.min(1.1, Math.abs(this.speed) * 0.12);
    this.yaw += turn * tr * dt * (this.onGround ? 1 : 0.5) * (inp.analogTurn ?? 1);
    if (inp.jumpPressed && this.onGround) {
      this.vy = this.speed > 1.5 ? 6.9 : 4.2;
      this.onGround = false;
      this.game.audio.jumpHorse();
      if (this.speed > 1.5) this.game.audio.snort(this.pos);
    }
  }
  update(dt) {
    this.t += dt;
    const n = this.needs;
    n.hunger = Math.max(0, n.hunger - dt / 420);
    n.thirst = Math.max(0, n.thirst - dt / 360);
    n.dirt = Math.min(1, n.dirt + dt / (this.rider ? 240 : 700));
    n.love = Math.max(0, n.love - dt / 500);
    this.c.mat.userData.uniforms.uDirt.value = damp(this.c.mat.userData.uniforms.uDirt.value, n.dirt, 2, dt);
    this.eatT = Math.max(0, this.eatT - dt);
    this.drinkT = Math.max(0, this.drinkT - dt);
    this.happyT = Math.max(0, this.happyT - dt);
    // Regen/Schnee: ohne Decke wird es kalt
    const wx = this.game.badWeather ?? 0;
    if (this.blanket != null) n.warm = Math.min(1, n.warm + dt / 15);
    else if (wx > 0.5) n.warm = Math.max(0, n.warm - dt / 160);
    else n.warm = Math.min(1, n.warm + dt / 60);

    if (this.leader) {
      const d = this.followLeader(dt);
      if (d > 7.5) this.game.stopLead(this.leader, false, '😮 Der Strick ist abgerutscht!');
    } else if (!this.rider) this.ai(dt);
    // Rand der Weiten Wiese: das Pferd dreht von selbst sanft um, statt gegen den Wald zu laufen
    else if (this.edge && this.speed > 0.5) {
      const e = this.edge, f = this.fwd(), out = f.x * e.x + f.z * e.z;
      if (out > -0.25) this.yaw += ((f.z * e.x - f.x * e.z) > 0 ? -1 : 1) * 2.6 * dt;
    }
    if (this.targetYaw !== undefined && !this.rider) {
      const d = angDiff(this.yaw, this.targetYaw);
      this.yaw += Math.sign(d) * Math.min(Math.abs(d), 2.5 * dt);
      if (Math.abs(d) < 0.05) this.targetYaw = undefined;
    }
    const wasAir = !this.onGround;
    const preY = this.pos.y;
    this.integrate(dt, this.circles(), [0.32 * this.scale, 1.7 * this.scale], 0.32);
    if (wasAir && this.onGround) {
      this.game.fx.dust(tmpV.copy(this.pos).setY(this.pos.y + 0.1), 6);
      const snowy = this.game.tracks?.snowAt(this.pos.x, this.pos.y, this.pos.z);
      this.game.audio.land(snowy);
      this.lastP = {};
      if (snowy) for (const k in this.hoofs) this.footfall(k, k[0] === 'F', 0.2);
    }
    // Wasser
    const w = this.game.physics.waterAt(this.pos.x, this.pos.z);
    if (w && Math.abs(this.speed) > 1 && Math.random() < dt * 8) this.game.fx.splash(tmpV.copy(this.pos).setY(0.25), 4);
    // Hügel: Pferd neigt sich mit dem Hang
    const ter = this.game.physics.terrain, fw = this.fwd();
    const sl = ter && this.pos.z > 29 ? Math.atan2(ter(this.pos.x + fw.x * 0.8, this.pos.z + fw.z * 0.8) - ter(this.pos.x - fw.x * 0.8, this.pos.z - fw.z * 0.8), 1.6) : 0;
    this.slope = damp(this.slope, this.onGround ? sl : 0, 8, dt);
    this.root.rotation.set(-this.slope * 0.85, this.yaw, 0, 'YXZ');
    this.animate(dt);
    this.bubble.set(this.wantsBubble());
    this.bubble.update(dt);
    this.updateTag();
    // gelegentliches Wiehern
    this.whinnyT -= dt;
    if (this.whinnyT < 0) {
      this.whinnyT = rand(25, 70);
      const [, d] = this.nearestPlayer();
      const pitch = this.foal ? 1.6 : this.pony ? 1.3 : 1;
      // aus der Nähe meist leises Brummeln oder Schnauben, aus der Ferne ein Wiehern
      const q = Math.random();
      if (d < 14) { if (d < 6 && q < 0.45) this.game.audio.nicker(this.pos, pitch); else if (d < 6 && q < 0.75) this.game.audio.snort(this.pos); else this.game.audio.whinny(pitch, Math.max(0.1, 0.42 - d / 32)); }
    }
    if (this.unicorn) this.updateUnicorn(dt);
  }
  // Horn pulsiert (nachts heller), beim Galopp und Springen glitzert eine Funkelspur
  updateUnicorn(dt) {
    const night = this.game.day?.cur?.lamps ?? 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 2.4);
    this.horn.mat.emissiveIntensity = 0.9 + night * 0.5 + pulse * 0.4;
    this.horn.glow.material.opacity = 0.42 + night * 0.1 + pulse * 0.16;
    this.horn.glow.scale.setScalar(0.36 + night * 0.08 + pulse * 0.05);
    if (this.hornLight) this.hornLight.intensity = night * (0.7 + pulse * 0.45);
    const sp = Math.abs(this.speed);
    // leiser Zauberklang beim Galopp (nicht öfter als alle 1,5 s)
    this.magicT = (this.magicT ?? 0) - dt;
    if (sp > 5.6 && this.magicT <= 0) { this.magicT = 1.6 + Math.random() * 1.2; this.game.audio.magic?.(this.pos); }
    if ((sp > 3.2 || !this.onGround) && Math.random() < dt * (sp > 6 ? 22 : 10)) {
      const f = this.fwd(new THREE.Vector3());
      this.game.fx.trail(tmpV.copy(this.pos).addScaledVector(f, -this.len * 0.45).setY(this.pos.y + 0.25 + Math.random() * 0.5), 2);
    }
  }
  ai(dt) {
    const g = this.game;
    // Fohlen folgen der Mutter
    this.momT = Math.max(0, (this.momT ?? 0) - dt);
    if (this.mother && this.mode !== 'eat' && this.mode !== 'film' && !this.momT) {
      const md = this.mother.pos.distanceTo(this.pos);
      if (md > 3.5) { this.target.copy(this.mother.pos); this.mode = 'follow'; }
    }
    // Leckerli in der Hand? -> folgen
    const treat = this.leader ? null : g.nearestTreat(this.pos, 7);
    if (treat && this.mode !== 'eat') {
      this.mode = 'treat';
      this.target.copy(treat.pos);
    } else if (this.mode === 'treat') { this.mode = 'idle'; this.timer = 1; }
    // Kind mit leeren Haenden kommt naeher -> stehen bleiben, hinschauen und warten,
    // damit man in Ruhe aufsteigen kann (statt dass das Pferd davonspaziert)
    if (this.rideable && (this.mode === 'wander' || this.mode === 'idle' || this.mode === 'graze')) {
      const [pl] = this.nearestPlayer(3);
      if (pl && !pl.mount && (!pl.item || pl.pos.distanceTo(this.pos) < 2.2)) {
        // … aber nicht ewig: Nach einer Weile spaziert es trotzdem los
        this.wait = (this.wait ?? 0) + dt;
        if (this.wait < 8) { this.mode = 'idle'; this.timer = Math.max(this.timer, 1.5); }
      } else if (this.wait && !this.nearestPlayer(5)[0]) this.wait = Math.max(0, this.wait - dt * 3);
    }

    switch (this.mode) {
      case 'idle': {
        this.speed = damp(this.speed, 0, 5, dt);
        this.timer -= dt;
        if (this.timer < 0) {
          const loose = this.isLoose();
          if (loose && !this.roam) { this.roam = true; this.leave = true; this.zone = null; }   // Boxentür steht offen: raus hier
          // unterwegs auf Wiese oder Koppel gelandet: dort gefällt es ihm meistens
          if (this.roam && !this.leave && Math.random() < 0.25) { const Z = g.world.zones, z = [Z.meadow, Z.paddock].find((q) => this.inZone(q, -1)); if (z) { this.zone = z; this.roam = false; } }
          const walk = this.leave || Math.random() < 0.55;
          if (walk && (this.roam ? this.roamTarget() : this.pickTarget())) { this.mode = 'wander'; this.leave = false; }
          else if (walk && this.roam && !loose && this.hopOut()) this.mode = 'hop';   // eingesperrt (z. B. im Hühnerhof): hinausspringen
          else { this.mode = 'graze'; this.timer = this.leave ? 1.5 : rand(3, 8); }
        }
        break;
      }
      case 'hop': {
        const H = this.hop, d = angDiff(this.yaw, H.yaw);
        if (H.k <= 0 && Math.abs(d) > 0.12) { this.yaw += Math.sign(d) * Math.min(Math.abs(d), 1.8 * dt); this.speed = damp(this.speed, 0, 6, dt); break; }
        if (!H.k) { H.a.copy(this.pos); this.game.audio.jumpHorse(); }
        H.k = Math.min(1, H.k + dt / H.dur);
        this.pos.lerpVectors(H.a, H.b, H.k); this.pos.y += 4 * 1.35 * H.k * (1 - H.k);
        this.speed = 3.5; this.vy = 0; this.onGround = false;
        if (H.k >= 1) { this.speed = 1; this.mode = 'idle'; this.timer = 1; this.leave = true; }
        break;
      }
      case 'graze': {
        this.speed = damp(this.speed, 0, 5, dt);
        this.timer -= dt;
        if (this.timer < 0) { this.mode = 'idle'; this.timer = rand(1, 4); }
        break;
      }
      case 'wander': {
        if (this.go(dt, this.walkSpeed, 1.6, 0.6)) { this.mode = 'idle'; this.timer = rand(2, 6); }
        break;
      }
      case 'follow': {
        if (this.go(dt, this.walkSpeed * 1.6, 2.5, 1.6)) { this.mode = 'idle'; this.timer = rand(1, 3); if (this.noWay) this.momT = rand(5, 10); }
        break;
      }
      case 'treat': {
        if (this.go(dt, this.walkSpeed * 1.4, 2.2, 1.5 * this.scale + 0.6)) this.facePoint(this.target);
        break;
      }
      case 'eat': {
        this.speed = damp(this.speed, 0, 6, dt);
        if (this.eatT <= 0 && this.drinkT <= 0) { this.mode = 'idle'; this.timer = rand(1, 3); }
        break;
      }
    }
    // Aus der Koppel oder Wiese geraten? Auf dem richtigen Weg zurück – oder, wenn es keinen gibt, frei umherziehen
    if (this.zone && (this.mode === 'idle' || this.mode === 'graze') && !this.zone.door && !this.inZone(this.zone, 1) && this.timer < 3) {
      const z = this.zone, nav = g.nav;
      if (nav?.route('gross', this.pos, { x: (z.x0 + z.x1) / 2, z: (z.z0 + z.z1) / 2 }) === null && !this.foal) { this.zone = null; this.roam = true; }
      else if (this.pickTarget()) this.mode = 'wander';
      else this.timer = 4;
    }
  }
  animate(dt) {
    const b = this.bones;
    const sp = Math.abs(this.speed) / this.scale;
    const gaitName = sp < 2.8 ? 'walk' : sp < 5.6 ? 'trot' : 'canter';
    const G = GAITS[gaitName];
    // Beinphasen weich umblenden
    for (const k of Object.keys(this.legOff)) {
      const d = ((G.off[k] - this.legOff[k] + 1.5) % 1) - 0.5;
      this.legOff[k] += d * Math.min(1, dt * 6);
    }
    this.gA = damp(this.gA ?? 0, sp > 0.08 ? G.A : 0, 6, dt);
    this.gF = damp(this.gF ?? 0, sp > 0.08 ? G.F : 0, 6, dt);
    this.duty = damp(this.duty ?? 0.6, G.duty, 4, dt);
    this.phase += (this.speed / this.scale) / G.stride * dt;
    const A = this.gA * Math.min(1, sp / 0.8 + 0.2), F = this.gF * Math.min(1, sp / 0.8 + 0.2);
    const duty = this.duty;
    this.air = damp(this.air, this.onGround ? 0 : 1, 10, dt);
    const air = this.air;
    const leg = (key, front) => {
      let p = (this.phase + this.legOff[key]) % 1;
      if (p < 0) p += 1;
      // Auffußen: Phase springt auf 0 zurück (beim Rückwärtsgehen umgekehrt)
      const lp = this.lastP[key]; this.lastP[key] = p;
      if (lp !== undefined && this.onGround && Math.abs(this.speed) > 0.25 && Math.abs(p - lp) > 0.5) this.footfall(key, front, A);
      let up, flex;
      if (p < duty) { up = -A + 2 * A * (p / duty); flex = 0; }
      else {
        const q = (p - duty) / (1 - duty);
        const s = q * q * (3 - 2 * q);
        up = A - 2 * A * s;
        flex = Math.sin(q * Math.PI) * F;
      }
      const side = key[1];
      const n1 = (front ? 'f' : 'h') + side + '1', n2 = n1.slice(0, 2) + '2', n3 = n1.slice(0, 2) + '3';
      if (front) {
        b[n1].rotation.x = THREE.MathUtils.lerp(up, -1.05, air);
        b[n2].rotation.x = THREE.MathUtils.lerp(flex * 1.25, 2.0, air);
        b[n3].rotation.x = THREE.MathUtils.lerp(flex * 0.5, 0.5, air);
      } else {
        const asc = this.vy > 0 ? 1 : 0;
        b[n1].rotation.x = THREE.MathUtils.lerp(up * 0.9, asc ? 0.55 : -0.35, air);
        b[n2].rotation.x = THREE.MathUtils.lerp(-flex * 0.95, asc ? 0.1 : -1.0, air);
        b[n3].rotation.x = THREE.MathUtils.lerp(flex * 0.8, 0.6, air);
      }
    };
    leg('FL', true); leg('FR', true); leg('HL', false); leg('HR', false);
    // Koerper
    const ph = this.phase * TAU;
    let bob = 0, pitch = 0;
    if (sp > 0.1) {
      if (gaitName === 'walk') bob = Math.sin(ph * 2) * 0.012;
      else if (gaitName === 'trot') bob = -Math.abs(Math.sin(ph * 2)) * 0.05 + 0.02;
      else { bob = Math.sin(ph + 0.8) * 0.06; pitch = Math.sin(ph) * 0.09; }
    }
    const breathe = Math.sin(this.t * 1.6) * 0.006;
    pitch += -THREE.MathUtils.clamp(this.vy * 0.045, -0.35, 0.35) * air;
    b.body.position.y = this.baseBodyY + (bob + breathe) / this.scale;
    b.body.rotation.x = damp(b.body.rotation.x, pitch, 12, dt);
    // Kopf & Hals
    let hd = 0;
    if (this.mode === 'graze') hd = 1;
    else if (this.eatT > 0 || this.drinkT > 0) hd = this.drinkT > 0 ? 0.95 : 0.55 + Math.sin(this.t * 9) * 0.06;
    this.headDown = damp(this.headDown, hd, 3, dt);
    const gallopNeck = gaitName === 'canter' ? 0.25 : gaitName === 'trot' ? 0.08 : 0;
    const nod = sp > 0.1 ? Math.sin(ph * 2) * (gaitName === 'walk' ? 0.05 : 0.03) : 0;
    // zum Spieler schauen
    let look = 0;
    const [pl, pd] = this.nearestPlayer(5);
    if (pl && !this.rider && this.headDown < 0.3) {
      const a = angDiff(this.yaw, Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z));
      if (Math.abs(a) < 1.8) look = THREE.MathUtils.clamp(a, -0.9, 0.9);
    }
    if (this.mode === 'graze') look = Math.sin(this.t * 0.4) * 0.3;
    this.lookYaw = damp(this.lookYaw, look, 3, dt);
    b.neck.rotation.x = 0.85 * this.headDown + gallopNeck - pitch * 0.6 + nod - air * 0.15;
    b.neck2.rotation.x = 0.75 * this.headDown + gallopNeck * 0.5;
    b.head.rotation.x = 0.25 * this.headDown - gallopNeck * 0.6 + (this.eatT > 0 ? Math.sin(this.t * 14) * 0.05 : 0);
    b.neck.rotation.y = this.lookYaw * 0.45;
    b.neck2.rotation.y = this.lookYaw * 0.3;
    b.head.rotation.z = this.lookYaw * -0.15;
    // Mähne und Schweif schwingen nach, weit entfernt reicht die grobe Fassung
    const hu = this.c.hair.material.userData.uniforms;
    hu.uHTime.value = this.t;
    hu.uHWind.value = damp(hu.uHWind.value, 0.35 + Math.min(1.6, sp * 0.22), 2, dt);
    const back = Math.min(0.16, sp * 0.02), hop = THREE.MathUtils.clamp(-this.vy * 0.018, -0.08, 0.10) + Math.sin(ph * 2) * 0.012 * Math.min(1, sp / 3);
    hu.uHSway.value.set(0, damp(hu.uHSway.value.y, back * 0.35 + hop, 8, dt), damp(hu.uHSway.value.z, -back, 4, dt));
    let near = 1e9; for (const c of this.game.viewCams ?? []) near = Math.min(near, c.position.distanceTo(this.pos) * c.fov / 55);
    this.c.setFar(near > (LOD.mobile ? 7 : 10));
    // Schweif
    const swish = Math.sin(this.t * 1.3) * 0.12 + Math.sin(this.t * 3.1) * 0.05 * (this.happyT > 0 ? 3 : 1);
    b.tail1.rotation.z = swish;
    b.tail1.rotation.x = -0.15 * (sp / 7) - 0.35 * air;
    b.tail2.rotation.z = damp(b.tail2.rotation.z, swish * 1.5, 4, dt);
    b.tail2.rotation.x = -0.25 * (sp / 7);
  }
}

// ============================================================
// HUND & KATZE (Vierbeiner mit 2-Knochen-Beinen)
// ============================================================
export class Dog extends Animal {
  constructor(game, o) {
    super(game, { ...o, kind: o.cat ? 'cat' : 'dog' });
    this.cat = !!o.cat;
    const c = buildCreature(this.cat ? 'cat' : 'dog', o.build, o.coat, o.mat);
    this.attach(c, c.meta.height + 0.4, c.meta.height + 0.15);
    this.bones = c.bones;
    this.headH = c.meta.height;
    this.r = this.cat ? 0.15 : 0.25;
    this.walkSpeed = this.cat ? 1.0 : 1.6;
    this.follow = o.follow ?? false;
    this.sit = 0;
    this.sitP = c.meta.sit;
    this.ball = null;
    this.carry = null;
    this.barkT = rand(5, 20);
    this.baseBodyY = this.bones.body.position.y;
    this.perch = o.perch ?? null; // Katze auf Mauer
    if (this.perch) { this.pos.set(this.perch.x, this.perch.y, this.perch.z); this.yaw = this.perch.yaw; this.mode = 'perch'; }
  }
  wantsBubble() {
    if (this.happyT > 0) return null;
    if (this.cat) return this.needs.love < 0.3 ? '💗' : null;
    return this.needs.love < 0.3 ? '🎾' : null;
  }
  update(dt) {
    this.t += dt;
    this.needs.love = Math.max(0, this.needs.love - dt / 300);
    this.happyT = Math.max(0, this.happyT - dt);
    if (this.mode === 'perch') {
      this.speed = 0;
      this.sit = damp(this.sit, 1, 3, dt);
      const [pl] = this.nearestPlayer(8);
      if (pl) this.yaw += angDiff(this.yaw, Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z)) * Math.min(1, dt * 1.5) * 0.4;
      this.root.rotation.y = this.yaw;
    } else {
      this.ai(dt);
      this.integrate(dt, [[0, this.r]], [0.1, 0.5], 0.3);
    }
    this.animate(dt);
    this.bubble.set(this.wantsBubble());
    this.bubble.update(dt);
    this.updateTag();
    if (!this.cat) {
      this.barkT -= dt;
      if (this.barkT < 0) {
        this.barkT = rand(15, 40);
        const [, d] = this.nearestPlayer();
        if (d < 12) this.game.audio.bark(this.pos, this.name === 'Bruno' ? 0.75 : 1);
      }
    }
  }
  ai(dt) {
    const g = this.game;
    // Ball holen
    const ball = g.ball;
    if (!this.cat && ball && ball.thrown && !ball.held && !this.carry) {
      this.mode = 'fetch';
      this.target.copy(ball.pos);
      const there = this.go(dt, 4.2, 5, 0.45);
      if (there && this.noWay) { ball.thrown = false; this.mode = 'idle'; this.timer = 2; return; }   // Ball liegt unerreichbar
      if (there || this.pos.distanceTo(ball.pos) < 0.55) {
        this.carry = ball;
        ball.heldBy = this;
        ball.thrown = false;
        g.audio.bark(this.pos, 1.1);
      }
      return;
    }
    if (this.carry) {
      const p = this.carry.thrower ?? this.nearestPlayer()[0];
      if (p) {
        this.target.copy(p.pos);
        if (this.go(dt, 3.6, 5, 1.2)) {
          // ablegen
          const ball = this.carry;
          ball.heldBy = null;
          ball.pos.copy(this.pos).add(this.fwd(new THREE.Vector3()).multiplyScalar(0.6));
          ball.pos.y = 0.22;
          ball.vel.set(0, 0, 0);
          this.carry = null;
          this.happyT = 3;
          g.fx.hearts(tmpV.copy(this.pos).setY(0.9), 4);
          g.emit('fetch', { animal: this, player: p });
          this.mode = 'idle'; this.timer = 2;
        }
      }
      return;
    }
    if (this.follow) {
      const [pl, d] = this.nearestPlayer(48);
      if (pl && d > 3.2) {
        this.target.copy(pl.pos);
        this.mode = 'follow';
        const there = this.go(dt, d > 14 ? 7 : d > 7 ? 4.2 : 2.4, 4, 2.4);
        this.sit = damp(this.sit, there ? 1 : 0, 6, dt);
        if (there) this.yaw += angDiff(this.yaw, Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z)) * Math.min(1, dt * 3);
        return;
      }
    }
    switch (this.mode) {
      case 'follow':
      case 'idle': {
        this.speed = damp(this.speed, 0, 6, dt);
        this.sit = damp(this.sit, this.timer < 4 ? 1 : 0, 3, dt);
        this.timer -= dt;
        // wer mitläuft und seine Kinder verloren hat, trottet nach Hause
        if (this.timer < 0 && this.zone && (!this.follow || !this.nearestPlayer(48)[0])) { if (this.pickTarget()) this.mode = 'wander'; else this.timer = 4; }
        if (this.timer < -6) this.timer = rand(3, 8);
        const [pl] = this.nearestPlayer(6);
        if (pl) this.targetYaw = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
        if (this.targetYaw !== undefined) {
          const d = angDiff(this.yaw, this.targetYaw);
          this.yaw += Math.sign(d) * Math.min(Math.abs(d), 2 * dt);
        }
        break;
      }
      case 'wander': {
        this.sit = damp(this.sit, 0, 6, dt);
        if (this.go(dt, this.walkSpeed, 3, 0.4)) { this.mode = 'idle'; this.timer = rand(4, 9); }
        break;
      }
    }
  }
  animate(dt) {
    const b = this.bones;
    const sp = Math.abs(this.speed);
    this.phase += sp / (this.cat ? 0.6 : 0.9) * dt;
    const A = Math.min(0.6, sp * 0.3);
    const ph = this.phase * TAU;
    const s = this.sit;
    // Pfotenabdrücke: die beiden diagonalen Beinpaare setzen abwechselnd auf
    const half = Math.floor(this.phase * 2 + 0.5);
    if (half !== this.lastHalf && sp > 0.15 && this.onGround) {
      const o = half % 2 ? 1 : -1, w = this.cat ? 0.075 : 0.12, sx = this.cat ? 0.045 : 0.075, l = this.cat ? 0.13 : 0.2;
      this.print(this.cat ? 'cat' : 'paw', -o * sx, l, w); this.print(this.cat ? 'cat' : 'paw', o * sx, -l * 0.8, w);
    }
    this.lastHalf = half;
    const q = this.sitP;   // Winkel fürs Hinsetzen
    b.fL1.rotation.x = Math.sin(ph) * A + s * q.th;
    b.hR1.rotation.x = Math.sin(ph) * A + s * q.hip;
    b.fR1.rotation.x = Math.sin(ph + Math.PI) * A + s * q.th;
    b.hL1.rotation.x = Math.sin(ph + Math.PI) * A + s * q.hip;
    b.fL2.rotation.x = Math.max(0, Math.cos(ph)) * A * 1.4;
    b.fR2.rotation.x = Math.max(0, -Math.cos(ph)) * A * 1.4;
    b.hL2.rotation.x = -Math.max(0, -Math.cos(ph)) * A * 1.2 + s * q.knee;
    b.hR2.rotation.x = -Math.max(0, Math.cos(ph)) * A * 1.2 + s * q.knee;
    b.body.rotation.x = -s * q.th;
    b.body.position.y = this.baseBodyY + s * q.dy + Math.abs(Math.sin(ph)) * 0.02 * Math.min(1, sp);
    const wag = this.happyT > 0 || this.follow ? 14 : 4;
    b.tail1.rotation.y = Math.sin(this.t * wag) * (this.cat ? 0.25 : 0.55);
    b.tail1.rotation.x = s * (q.th + (this.cat ? 0.05 : -0.25)) + Math.sin(this.t * 0.7) * (this.cat ? 0.14 : 0.04);
    b.head.rotation.x = s * q.th * 0.92 + Math.sin(this.t * 1.3) * 0.05;
    b.head.rotation.y = Math.sin(this.t * 0.6) * 0.25;
  }
  pet(player) {
    super.pet(player);
    if (this.cat) { this.game.audio[Math.random() < 0.6 ? 'purr' : 'meow'](this.pos); } else this.game.audio.bark(this.pos, this.name === 'Bruno' ? 0.75 : 1.1);
    return true;
  }
}

// ============================================================
// KANINCHEN
// ============================================================
export class Rabbit extends Animal {
  constructor(game, o) {
    super(game, { ...o, kind: 'rabbit' });
    const c = buildCreature('rabbit', {}, o.coat, o.mat);
    this.attach(c, 0.75, 0.55);
    this.bones = c.bones;
    this.headH = 0.3;
    this.hopT = 0;
  }
  wantsBubble() { return this.needs.hunger < 0.35 ? '🥕' : null; }
  feed(item, player) {
    if (item === 'hay') return false;
    this.needs.hunger = 1;
    this.happyT = 2;
    this.game.audio.munch();
    this.game.fx.hearts(tmpV.copy(this.pos).setY(0.5), 3);
    this.game.emit('feed', { animal: this, item, player });
    return true;
  }
  update(dt) {
    this.t += dt;
    this.needs.hunger = Math.max(0, this.needs.hunger - dt / 300);
    this.happyT = Math.max(0, this.happyT - dt);
    this.timer -= dt;
    if (this.mode === 'idle' && this.timer < 0) { if (this.pickTarget()) this.mode = 'wander'; else this.timer = 2; }
    if (this.mode === 'wander') {
      // huepfend
      this.hopT -= dt;
      if (this.hopT <= 0 && this.onGround) { this.vy = 3.2; this.onGround = false; this.hopT = 0.45; }
      if (this.go(dt, this.onGround ? 0.3 : 1.8, 5, 0.3)) { this.mode = 'idle'; this.timer = rand(2, 6); }
    } else this.speed = damp(this.speed, 0, 8, dt);
    const air = !this.onGround;
    this.integrate(dt, [[0, 0.15]], [0.05, 0.3], 0.2);
    if (air && this.onGround && this.mode !== 'idle') this.print('rabbit', 0, 0.03, 0.2, 0.3);
    const b = this.bones;
    b.body.scale.y = this.onGround ? 1 : 1.12;
    b.head.rotation.x = this.mode === 'idle' ? Math.sin(this.t * 6) * 0.05 + 0.1 : -0.1;
    this.bubble.set(this.wantsBubble());
    this.bubble.update(dt);
    this.updateTag();
  }
}

// ============================================================
// HUHN
// ============================================================
export class Chicken extends Animal {
  constructor(game, o) {
    super(game, { ...o, kind: 'chicken' });
    const c = buildCreature('chicken', {}, o.coat, o.mat);
    if (o.scale) c.group.scale.setScalar(o.scale);
    this.attach(c, 0.95, 0.75);
    this.bones = c.bones;
    this.headH = 0.5;
    this.peck = 0;
    this.grainT = 0;
  }
  wantsBubble() { return this.needs.hunger < 0.3 ? '🌽' : null; }
  goGrain(p) { this.mode = 'grain'; this.setTarget(p.x + rand(-0.6, 0.6), p.z + rand(-0.6, 0.6)); this.grainT = 5; }
  update(dt) {
    this.t += dt;
    this.needs.hunger = Math.max(0, this.needs.hunger - dt / 260);
    this.timer -= dt;
    if (this.mode === 'idle' && this.timer < 0) { if (this.pickTarget()) this.mode = 'wander'; else this.timer = 2; }
    if (this.mode === 'wander') { if (this.go(dt, 0.9, 5, 0.3)) { this.mode = 'idle'; this.timer = rand(1, 4); } }
    else if (this.mode === 'grain') {
      if (this.go(dt, 2.6, 7, 0.25)) {
        this.grainT -= dt;
        this.needs.hunger = Math.min(1, this.needs.hunger + dt * 0.4);
        if (this.grainT < 0) { this.mode = 'idle'; this.timer = 2; }
      }
    } else this.speed = damp(this.speed, 0, 8, dt);
    this.integrate(dt, [[0, 0.15]], [0.05, 0.4], 0.2);
    const b = this.bones;
    const sp = this.speed;
    const h0 = Math.floor(this.phase * 2);
    this.phase += sp * dt * 3;
    const h1 = Math.floor(this.phase * 2);
    if (h1 !== h0 && sp > 0.1) this.print('chicken', h1 % 2 ? 0.035 : -0.035, 0.04, 0.12, 0.12, 0.8);
    b.legL.rotation.x = Math.sin(this.phase * TAU) * 0.5 * Math.min(1, sp);
    b.legR.rotation.x = -Math.sin(this.phase * TAU) * 0.5 * Math.min(1, sp);
    const pecking = this.mode === 'idle' || (this.mode === 'grain' && sp < 0.2);
    this.peck = pecking ? Math.max(0, Math.sin(this.t * 7)) : 0;
    b.head.rotation.x = this.peck * 0.9 + Math.sin(this.phase * TAU * 2) * 0.15;
    b.body.rotation.x = this.peck * 0.25;
    this.bubble.set(this.wantsBubble());
    this.bubble.update(dt);
    this.updateTag();
  }
}

// ============================================================
// Ball (zum Werfen)
// ============================================================
export class Ball {
  constructor(game, x, z) {
    this.game = game;
    this.mesh = makeItemMesh('ball');
    this.pos = this.mesh.position;
    this.pos.set(x, 0.22, z);
    this.vel = new THREE.Vector3();
    this.held = null;
    this.heldBy = null;
    this.thrown = false;
    game.scene.add(this.mesh);
  }
  update(dt) {
    if (this.held) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    if (this.heldBy) {
      const d = this.heldBy;
      const f = d.fwd(new THREE.Vector3());
      this.pos.copy(d.pos).addScaledVector(f, 0.45).setY(d.pos.y + 0.45);
      return;
    }
    const P = this.game.physics;
    this.vel.y -= 14 * dt;
    this.pos.addScaledVector(this.vel, dt);
    const g = P.groundAt(this.pos.x, this.pos.z, this.pos.y, 0.1, 0.25).h + 0.22;
    if (this.pos.y < g) {
      this.pos.y = g;
      if (this.vel.y < -1.5) { this.vel.y *= -0.55; this.game.audio.bounce(this.pos); } else this.vel.y = 0;
      this.vel.x *= 0.985; this.vel.z *= 0.985;
    }
    const before = { x: this.pos.x, z: this.pos.z };
    const cp = { x: this.pos.x, z: this.pos.z };
    const hit = P.resolve(cp, 0.22, this.pos.y - 0.2, this.pos.y + 0.2);
    if (hit) {
      const nx = cp.x - before.x, nz = cp.z - before.z;
      const l = Math.hypot(nx, nz) || 1;
      const dot = (this.vel.x * nx + this.vel.z * nz) / l;
      if (dot < 0) { this.vel.x -= 1.6 * dot * nx / l; this.vel.z -= 1.6 * dot * nz / l; }
      this.pos.x = cp.x; this.pos.z = cp.z;
    }
    // Spieler kicken den Ball
    for (const p of this.game.players) {
      if (p.mount) continue;
      const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.45 && Math.abs(this.pos.y - p.pos.y) < 0.8) {
        const push = Math.max(2.5, p.speed * 1.4);
        this.vel.x = dx / d * push; this.vel.z = dz / d * push; this.vel.y = 1.5;
        this.thrown = true; this.thrower = p;
      }
    }
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.01) {
      const ax = new THREE.Vector3(this.vel.z, 0, -this.vel.x).normalize();
      this.mesh.rotateOnWorldAxis(ax, sp * dt / 0.22);
    }
    if (sp < 0.2 && this.vel.y === 0) { this.vel.x = this.vel.z = 0; }
  }
}
