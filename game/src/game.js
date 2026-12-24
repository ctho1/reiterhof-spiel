// Spiellogik: Welt, Tiere, Spieler, Interaktionen, Aufgaben, Parcours
import * as THREE from 'three';
import { displaySaddle } from './tack.js';
import { buildWorld } from './world.js';
import { Horse, Dog, Rabbit, Chicken, Ball } from './entities.js';
import { Player } from './player.js';
import { FX } from './fx.js';
import { makeItemMesh, makeHorseshoe, makeManure, ITEM_INFO, itemName } from './items.js';
import { BLANKETS } from './blankets.js';
import { Playground } from './playground.js';
import { HORSE, PONY, FOAL, COATS } from './coats.js';
import { LINDA, LOLLO } from './characters.js';

const tmp = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const PADS = [0xf06aa8, 0x2e6fd8, 0x7a3fb0, 0x2f9a4a, 0xf3b31c, 0xd8282d, 0x4fb8d8];

// Tastenbeschriftung in den Hinweisen (auf iPhone/iPad ersetzt touch.js sie durch Knopf-Symbole)
export const KEYS = {
  Linda: { act: 'E', drop: 'Q', jump: 'Leertaste' },
  Lollo: { act: 'Enter', drop: ',', jump: '⇧' },
};
export const KEYS_TEXT = {
  Linda: 'W A S D laufen · Leertaste springen · E Aktion · Q ablegen/absteigen · ⇧ rennen',
  Lollo: 'Pfeiltasten laufen · ⇧ rechts / - springen · Enter / . Aktion · , ablegen/absteigen',
};

export class Game {
  constructor(scene, audio, hud) {
    this.scene = scene;
    this.audio = audio;
    this.hud = hud;
    this.listeners = [];
    this.time = 0;
    this.save = this.loadSave();
  }
  loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem('lindaLolloHof') || '{}');
      return { stars: s.stars ?? 0, found: s.found ?? [], best: s.best ?? {}, tasksDone: s.tasksDone ?? 0 };
    } catch { return { stars: 0, found: [], best: {}, tasksDone: 0 }; }
  }
  persist() { localStorage.setItem('lindaLolloHof', JSON.stringify(this.save)); }
  // je mehr goldene Hufeisen, desto schneller der Galopp (bis +60 %)
  gallopBonus() { return Math.min(0.6, 0.035 * this.save.found.length); }
  level() { return Math.floor(this.save.stars / 5) + 1; }

  build() {
    const W = this.world = buildWorld(this.scene);
    this.physics = W.physics;
    this.fx = new FX(this.scene);
    this.animals = [];
    this.horses = [];
    this.players = [];
    this.dropped = [];
    let padI = 0;
    const addHorse = (name, zone, build, o = {}) => {
      const [coat, mat] = COATS[name];
      const x = o.x ?? (zone.x0 + zone.x1) / 2, z = o.z ?? (zone.z0 + zone.z1) / 2;
      const h = new Horse(this, { name, zone, build, coat, mat: { ...mat }, x, z, yaw: o.yaw, pad: PADS[padI++ % PADS.length], pony: o.pony, foal: o.foal, scale: o.scale, unicorn: o.unicorn });
      this.animals.push(h); this.horses.push(h);
      return h;
    };
    for (const z of W.zones.holz) if (z.name) addHorse(z.name, z, HORSE, { yaw: Math.random() * 6 });
    for (const z of W.zones.reit) if (z.name) addHorse(z.name, z, HORSE, { yaw: Math.random() * 6 });
    addHorse('Wolke', W.zones.paddock, HORSE, { x: 9, z: 4 });
    addHorse('Paula', W.zones.paddock, HORSE, { x: 12, z: 1 });
    addHorse('Shetty', W.zones.paddock, PONY, { x: 14.5, z: 6.5, pony: true });
    const rosi = addHorse('Rosi', W.zones.foals, HORSE, { x: 26, z: 0 });
    const f1 = addHorse('Pünktchen', W.zones.foals, FOAL, { x: 28, z: 2, foal: true });
    const f2 = addHorse('Hüpfer', W.zones.foals, FOAL, { x: 24, z: -2, foal: true });
    f1.mother = rosi; f2.mother = rosi;
    addHorse('Bonbon', W.zones.pink, FOAL, { foal: true });
    // große Wiese: das Einhorn Funkel und zwei Freunde
    if (W.zones.meadow) {
      addHorse('Funkel', W.zones.meadow, HORSE, { x: 50, z: -9, yaw: 2.2, unicorn: true });
      addHorse('Karamell', W.zones.meadow, HORSE, { x: 44, z: 0, yaw: 0.6 });
      addHorse('Nebel', W.zones.meadow, PONY, { x: 57, z: 2, yaw: 4, pony: true });
    }
    // Hunde & Katzen
    const matZone = { x0: -10, x1: 3, z0: -6, z1: 10 };
    this.animals.push(new Dog(this, { name: 'Tupfi', zone: matZone, x: 0, z: 5, follow: true, build: { floppy: true }, coat: { body: 0xf7f5f1, ear: 0xf7f5f1 }, mat: { pattern: 2, patColor: 0x141212, patScale: 24 } }));
    this.animals.push(new Dog(this, { name: 'Bruno', zone: { x0: -10, x1: 2, z0: -8, z1: -4.5 }, x: -8, z: -7, build: { floppy: true, bodyR: 0.17, legH: 0.32, fluffyTail: true }, coat: { body: 0x1b1614, chest: 0xf4f0ea, blaze: 0xf4f0ea, cheeks: 0xa0562a, paw: 0xf4f0ea, tail: 0x1b1614 } }));
    this.animals.push(new Dog(this, { name: 'Mimi', cat: true, zone: { x0: 5.5, x1: 11, z0: -15.5, z1: -14 }, x: 8, z: -14.5, build: {}, coat: { body: 0xe08a3c, ear: 0xe08a3c }, mat: { pattern: 1, patColor: 0xf6efe6, patScale: 6 } }));
    this.animals.push(new Dog(this, { name: 'Leo', cat: true, perch: { x: -0.6, y: 2.2, z: -9.9, yaw: 0.2 }, build: {}, coat: { body: 0x222022, ear: 0x222022 } }));
    this.animals.push(new Dog(this, { name: 'Schatten', cat: true, zone: { x0: -21.2, x1: -18.8, z0: -18, z1: -6 }, x: -20, z: -8, build: {}, coat: { body: 0x8a8a90, ear: 0x8a8a90 }, mat: { pattern: 1, patColor: 0xf2f2f2, patScale: 5 } }));
    // Kaninchen & Huehner
    const rz = W.zones.rabbits;
    this.animals.push(new Rabbit(this, { name: 'Hoppel', zone: rz, x: 29.4, z: 15.4, coat: { body: 0xf4f2ee, ear: 0xf4f2ee } }));
    this.animals.push(new Rabbit(this, { name: 'Möhrchen', zone: rz, x: 30.6, z: 16.2, coat: { body: 0x8a6a4a, ear: 0x8a6a4a, snout: 0xe8ddd0 } }));
    const cz = W.zones.chickens;
    const chickenCols = [[0x9a5a2a, 0x6a3a1a], [0xf2efe8, 0xe8e4dc], [0x2a2a2a, 0x1f3a2a], [0xc07a3a, 0x2f5a3a]];
    ['Henni', 'Flöckchen', 'Rabea', 'Gockel'].forEach((n, i) => {
      this.animals.push(new Chicken(this, { name: n, zone: cz, x: rand(cz.x0, cz.x1), z: rand(cz.z0, cz.z1), coat: { body: chickenCols[i][0], tail: chickenCols[i][1], wing: chickenCols[i][0] }, scale: i === 3 ? 1.25 : 1 }));
    });
    // echte Sättel in der Sattelkammer
    const ref = this.horses.find((h) => !h.pony && !h.foal);
    (W.saddleRacks || []).forEach((p, i) => {
      const d = displaySaddle(ref, ref.shape, ref.build, PADS[(i + 2) % PADS.length]);
      d.position.copy(p); d.rotation.y = Math.PI / 2; d.scale.setScalar(ref.scale ?? 1);
      this.scene.add(d);
    });
    // aufgerollte Führstricke an den Haken
    for (const hk of W.leadHooks ?? []) {
      const m = makeItemMesh('lead');
      m.position.set(hk.x, hk.y, hk.z); m.rotation.y = hk.rot;
      this.scene.add(m);
    }
    this.ball = new Ball(this, -3, 4);
    this.playground = new Playground(this);
    this.blanketNext = 0;
    // Hufeisen
    this.horseshoes = W.horseshoes.map((p, i) => {
      const m = makeHorseshoe();
      m.position.set(p[0], p[1] + 0.35, p[2]);
      const found = this.save.found.includes(i);
      m.visible = !found;
      this.scene.add(m);
      return { id: i, mesh: m, found, base: p[1] + 0.35 };
    });
    // Mist
    this.manure = W.manureSpots.map(([x, z]) => {
      const m = makeManure();
      m.position.set(x, 0.08, z);
      m.rotation.y = Math.random() * 6;
      m.visible = Math.random() < 0.5;
      this.scene.add(m);
      return { mesh: m, active: m.visible, shrink: 0 };
    });
    this.manureT = 40;
    this.doors = W.doors;
    this.tasks = [];
    for (let i = 0; i < 3; i++) this.newTask();
    this.courseState = null;
    this.rosettes = [];
    this.updateRosettes();
  }

  addPlayers(mode) {
    const cfgs = mode === 'both' ? [LINDA, LOLLO] : mode === 'lollo' ? [LOLLO] : [LINDA];
    this.players = cfgs.map((c, i) => {
      const p = new Player(this, c, i, this.world.spawn[i].clone());
      p.keysText = KEYS_TEXT[c.name];
      return p;
    });
    this.audio.listeners = this.players;
  }

  on(fn) { this.listeners.push(fn); }
  emit(type, data = {}) {
    for (const t of this.tasks) if (!t.done && t.onEvent) {
      const r = t.onEvent(type, data);
      if (r) { t.prog = Math.min(t.need, t.prog + (r === true ? 1 : r)); if (t.prog >= t.need) this.completeTask(t, data.player); }
    }
    for (const fn of this.listeners) fn(type, data);
  }
  nearestTreat(pos, maxD) {
    let best = null, bd = maxD;
    for (const p of this.players) {
      if (p.mount || (p.item !== 'carrot' && p.item !== 'apple')) continue;
      const d = p.pos.distanceTo(pos);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // ---------- Aufgaben ----------
  newTask() {
    const H = this.horses.filter((h) => !h.foal);
    const active = new Set(this.tasks.filter((t) => !t.done).map((t) => t.kind));
    const gens = [
      () => { const h = pick(this.horses.filter((x) => x.needs.hunger < 0.7)); return h && { kind: 'hay', icon: '🌾', text: `Gib ${h.name} Heu`, need: 1, onEvent: (t, d) => t === 'feed' && d.animal === h && d.item === 'hay' }; },
      () => { const h = pick(this.horses); return { kind: 'treat', icon: '🥕', text: `Gib ${h.name} eine Karotte oder einen Apfel`, need: 1, onEvent: (t, d) => t === 'feed' && d.animal === h && (d.item === 'carrot' || d.item === 'apple') }; },
      () => { const h = pick(this.horses.filter((x) => x.needs.thirst < 0.8)); return h && { kind: 'water', icon: '💧', text: `Bring ${h.name} einen Eimer Wasser`, need: 1, onEvent: (t, d) => t === 'drink' && d.animal === h }; },
      () => { const h = pick(H.filter((x) => x.needs.dirt > 0.25)); return h && { kind: 'brush', icon: '🪮', text: `Bürste ${h.name} ganz sauber`, need: 1, onEvent: (t, d) => t === 'brushClean' && d.animal === h }; },
      () => this.manure.filter((m) => m.active).length >= 2 && { kind: 'muck', icon: '💩', text: 'Miste 2 Boxen mit der Mistgabel aus', need: 2, onEvent: (t) => t === 'muck' },
      () => { const h = pick(H); return { kind: 'ride', icon: '🐴', text: `Reite auf ${h.name}`, need: 1, onEvent: (t, d) => t === 'mount' && d.horse === h }; },
      () => ({ kind: 'jumps', icon: '🏇', text: 'Springe mit einem Pferd über 3 Hindernisse', need: 3, onEvent: (t) => t === 'obstacle' }),
      () => ({ kind: 'course', icon: '🏁', text: 'Reite den ganzen Parcours von 1 bis 6', need: 1, onEvent: (t) => t === 'course' }),
      () => ({ kind: 'race', icon: '🏆', text: 'Reite ein Rennen auf der Rennbahn: durchs Start-Tor!', need: 1, onEvent: (t) => t === 'race' }),
      () => ({ kind: 'fetch', icon: '⚽', text: 'Wirf Tupfi den Ball zum Apportieren', need: 2, onEvent: (t) => t === 'fetch' }),
      () => ({ kind: 'chickens', icon: '🐔', text: 'Füttere die Hühner mit Körnern', need: 1, onEvent: (t) => t === 'grain' }),
      () => ({ kind: 'rabbits', icon: '🐰', text: 'Gib den Kaninchen Karotten', need: 2, onEvent: (t, d) => t === 'feed' && d.animal.kind === 'rabbit' }),
      () => { const a = pick(this.animals.filter((x) => x.kind === 'cat' || x.kind === 'dog')); return { kind: 'pet', icon: a.kind === 'cat' ? '🐱' : '🐶', text: `Streichle ${a.name}`, need: 1, onEvent: (t, d) => t === 'pet' && d.animal === a }; },
      () => this.save.found.length < this.horseshoes.length && { kind: 'shoe', icon: '✨', text: 'Finde ein goldenes Hufeisen', need: 1, onEvent: (t) => t === 'horseshoe' },
      () => ({ kind: 'chest', icon: '🧗', text: 'Klettere auf die große Holztruhe', need: 1, onEvent: (t, d) => t === 'climb' && d.player.pos.y > 3.4 && d.player.pos.x < -27 }),
      () => ({ kind: 'tree', icon: '🌳', text: 'Klettere ins Baumhaus am Teich', need: 1, onEvent: (t, d) => t === 'climb' && d.player.pos.y > 2.4 && d.player.pos.x > 26 && d.player.pos.z < -15 }),
      () => ({ kind: 'roof', icon: '🏠', text: 'Klettere aufs Dach vom Clubhaus', need: 1, onEvent: (t, d) => t === 'climb' && d.player.pos.y > 4.5 }),
      () => ({ kind: 'foals', icon: '🍼', text: 'Streichle ein Fohlen', need: 1, onEvent: (t, d) => t === 'pet' && d.animal.foal }),
      () => this.world.zones.meadow && { kind: 'lead', icon: '🪢', text: 'Führe ein Pferd am Strick auf die Blumenwiese und lass es dort los', need: 1, onEvent: (t, d) => t === 'release' && d.zone === this.world.zones.meadow },
      () => { const h = pick(this.horses.filter((x) => x.blanket == null && !x.rider)); return h && { kind: 'blanket', icon: '🧣', text: `Leg ${h.name} eine Decke auf`, need: 1, onEvent: (t, d) => t === 'blanket' && d.animal === h }; },
      () => this.horses.some((h) => h.unicorn) && { kind: 'unicorn', icon: '🦄', text: 'Reite auf dem Einhorn Funkel', need: 1, onEvent: (t, d) => t === 'mount' && d.horse.unicorn },
      () => this.world.playground && { kind: 'swing', icon: '🎠', text: 'Schaukle ganz hoch auf dem Spielplatz', need: 1, onEvent: (t) => t === 'swingHigh' },
      () => this.world.playground && { kind: 'slide', icon: '🛝', text: 'Rutsch die Rutsche hinunter', need: 1, onEvent: (t) => t === 'slide' },
      () => this.world.playground && { kind: 'tramp', icon: '🤸', text: 'Hüpf 5-mal auf dem Trampolin', need: 5, onEvent: (t) => t === 'tramp' },
      () => this.world.playground && { kind: 'seesaw', icon: '⚖️', text: 'Wippe auf der Wippe', need: 1, onEvent: (t) => t === 'seesaw' },
      () => this.physics.terrain && { kind: 'big', icon: '🌄', text: 'Galoppiere durch das große Tor auf die Weite Wiese', need: 1, onEvent: (t) => t === 'bigRide' },
      () => { const h = this.horses.find((x) => !x.foal && x.homeZone?.door && x.roam && !x.rider); return h && { kind: 'home', icon: '🏡', text: `${h.name} spaziert umher: Bring es in eine Box und mach die Tür zu`, need: 1, onEvent: (t, d) => t === 'doorShut' && d.inside.includes(h) }; },
      () => this.world.fieldJumps && { kind: 'field', icon: '🌾', text: 'Galoppiere auf dem Feld über 3 Strohballen', need: 3, onEvent: (t) => t === 'fieldJump' },
    ];
    for (let tries = 0; tries < 30; tries++) {
      const t = pick(gens)();
      if (!t || active.has(t.kind)) continue;
      t.prog = 0; t.done = false;
      this.tasks.push(t);
      return;
    }
  }
  completeTask(t, player) {
    if (t.done) return;
    t.done = true;
    const before = this.level();
    this.save.stars += 1;
    this.save.tasksDone++;
    this.persist();
    this.audio.success();
    this.hud.toast(`⭐ Geschafft: ${t.text}!`, 'good');
    for (const p of this.players) { p.anim.celebrate = 1.5; this.fx.confetti(tmp.copy(p.pos).setY(p.pos.y + 1.5), 25); }
    if (this.level() > before) {
      setTimeout(() => {
        this.audio.fanfare();
        this.hud.toast(`🏆 Level ${this.level()}! Eine neue Rosette hängt im Clubhaus!`, 'big');
        for (const p of this.players) this.fx.confetti(tmp.copy(p.pos).setY(p.pos.y + 2), 80);
        this.updateRosettes();
      }, 900);
    }
    setTimeout(() => {
      this.tasks = this.tasks.filter((x) => x !== t);
      this.newTask();
    }, 2200);
  }
  updateRosettes() {
    const n = Math.min(10, this.level() - 1);
    const shelf = this.world.trophyShelf;
    const cols = [0xd8282d, 0x2e6fd8, 0xf3b31c, 0x2f9a4a, 0x7a3fb0, 0xf06aa8];
    while (this.rosettes.length < n) {
      const i = this.rosettes.length;
      const g = new THREE.Group();
      const c = cols[i % cols.length];
      const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 20), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
      disk.rotation.x = Math.PI / 2; g.add(disk);
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0xffd84a, metalness: 0.6, roughness: 0.3 }));
      mid.rotation.x = Math.PI / 2; mid.position.z = 0.01; g.add(mid);
      for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.01), disk.material);
        rib.position.set(sx * 0.05, -0.25, 0); rib.rotation.z = sx * 0.2; g.add(rib);
      }
      g.position.set(shelf.x - 1.0 + (i % 5) * 0.5, shelf.y + 0.35 + Math.floor(i / 5) * 0.6, shelf.z - 0.15);
      this.scene.add(g);
      this.rosettes.push(g);
    }
  }

  // ---------- Interaktion ----------
  horseDist(h, p) {
    // Abstand von Punkt p zur Pferdeachse
    const f = h.fwd(new THREE.Vector3());
    const l = h.len * 0.75;
    const dx = p.x - h.pos.x, dz = p.z - h.pos.z;
    const t = THREE.MathUtils.clamp(dx * f.x + dz * f.z, -l, l);
    return Math.hypot(dx - f.x * t, dz - f.z * t) - h.r;
  }
  findInteraction(p) {
    if (p.mount) return { label: 'Absteigen', run: () => p.dismount() };
    if (p.play) return { label: p.play.leave ?? 'Aufstehen', run: () => this.playground.leave(p) };
    if (p.mantle || p.ladder || p.mounting) return null;
    const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const front = p.pos.clone().addScaledVector(f, 0.55);
    const cands = [];
    const add = (d, label, run, pri = 0, extra) => cands.push({ d: d - pri, label, run, ...extra });
    const item = p.item;
    const reachY = (y) => Math.abs(y - p.pos.y) < 1.4;
    for (const a of this.animals) {
      if (a.rider || !reachY(a.pos.y)) continue;
      const isHorse = a instanceof Horse;
      const d = isHorse ? this.horseDist(a, front) : front.distanceTo(tmp.copy(a.pos).setY(p.pos.y)) - 0.2;
      // zum Aufsteigen, Führen und Eindecken darf man etwas weiter weg stehen
      if (d > (isHorse && (!item || item === 'lead' || item === 'blanket') ? 1.25 : 0.9)) continue;
      if (isHorse && p.leading === a) {
        if (a.rideable) add(d, `🐴 Auf ${a.name} aufsteigen`, () => { this.stopLead(p, true); p.setItem(null); p.startMount(a); }, 0.1, { rideHorse: a });
        continue;
      }
      if (isHorse && item === 'lead') { if (!p.leading && !a.leader) add(d, `🪢 ${a.name} am Strick führen`, () => this.leadHorse(p, a), 0.15); continue; }
      if (isHorse && item === 'blanket') { add(d, a.blanket != null ? `🧣 ${a.name} die Decke tauschen` : `🧣 ${a.name} die Decke auflegen`, () => this.putBlanket(p, a), 0.1); continue; }
      if (item === 'hay' && isHorse) add(d, `${a.name} Heu geben`, () => { if (a.feed('hay', p)) { this.consume(p); p.anim.action = 0.6; p.anim.actionType = 'feed'; } });
      else if ((item === 'carrot' || item === 'apple') && (isHorse || a.kind === 'rabbit')) add(d, `${a.name} ${item === 'carrot' ? 'die Karotte' : 'den Apfel'} geben`, () => { if (a.feed(item, p)) { this.consume(p); p.anim.action = 0.6; p.anim.actionType = 'feed'; } });
      else if (item === 'water' && isHorse) add(d, `${a.name} Wasser geben`, () => { a.drink(p); p.setItem('bucket'); p.anim.action = 0.8; p.anim.actionType = 'feed'; });
      else if (item === 'brush' && isHorse) add(d, `${a.name} bürsten`, () => { a.brush(p); p.anim.action = 0.6; p.anim.actionType = 'brush'; });
      else if (!item && isHorse && a.rideable && !a.leader) add(d, `${a.unicorn ? '🦄' : '🐴'} Auf ${a.name} aufsteigen`, () => p.startMount(a), 0.1, { rideHorse: a });
      else if (!item && (!isHorse || a.foal)) add(d, `${a.name} streicheln`, () => { a.pet(p); p.anim.action = 0.8; p.anim.actionType = 'pet'; });
      else if (isHorse && !item) add(d, `${a.name} streicheln`, () => { a.pet(p); p.anim.action = 0.8; p.anim.actionType = 'pet'; });
    }
    if (item === 'fork') {
      for (const m of this.manure) {
        if (!m.active) continue;
        const d = front.distanceTo(tmp.copy(m.mesh.position).setY(p.pos.y));
        if (d < 1.1 && reachY(0)) add(d, 'Ausmisten', () => this.muck(m, p));
      }
    }
    if (item === 'grain') {
      const cz = this.world.zones.chickens;
      if (p.pos.x > cz.x0 - 3 && p.pos.x < cz.x1 + 3 && p.pos.z > cz.z0 - 3 && p.pos.z < cz.z1 + 3) add(0.5, 'Körner streuen', () => this.scatterGrain(p));
    }
    if (item === 'ball') add(1.5, 'Ball werfen', () => this.throwBall(p));
    this.playground?.candidates(p, front, add);
    // Stationen
    const giveFor = { hay: 'hay', carrot: 'carrot', apple: 'apple', brush: 'brush', fork: 'fork', water: 'water', grain: 'grain', lead: 'lead', blanket: 'blanket' };
    if (!p.leading) for (const s of this.world.stations) {
      const d = tmp.set(s.pos.x - front.x, 0, s.pos.z - front.z).length();
      if (d > s.r || !reachY(s.pos.y)) continue;
      const give = giveFor[s.type];
      if (!give) continue;
      if (item === 'bucket' && s.type === 'water') { add(d - 0.5, `Eimer füllen (${s.label})`, () => { p.setItem('water'); this.audio.splash(); this.fx.splash(tmp.copy(front).setY(p.pos.y + 0.5), 8); }); continue; }
      if (give === 'blanket') {
        // am Deckenständer: jedes Mal eine andere Farbe
        const v = item === 'blanket' ? ((p.itemVar ?? 0) + 1) % BLANKETS.length : this.blanketNext % BLANKETS.length;
        add(d + 0.3, item === 'blanket' ? `🧣 Andere Decke nehmen (${BLANKETS[v].name})` : `🧣 Decke nehmen (${BLANKETS[v].name})`, () => { p.setItem('blanket', v); this.blanketNext = v + 1; this.audio.rustle?.(); });
        continue;
      }
      if (item === give || (item === 'water' && s.type === 'water')) continue;
      const label = s.type === 'water' ? `Wassereimer füllen (${s.label})` : `${ITEM_INFO[give].icon} ${ITEM_INFO[give].name} nehmen`;
      add(d + 0.3, label, () => { p.setItem(give); this.audio.pickup(); });
    }
    // Tueren
    if (!item || true) {
      for (const door of this.doors) {
        const d = front.distanceTo(tmp.set(door.mesh.position.x, p.pos.y, door.mesh.position.z));
        if (d < 1.2 && p.pos.y < 0.5) add(d + 0.2, door.open ? 'Tür schließen' : 'Tür öffnen', () => this.toggleDoor(door));
      }
    }
    // Gegenstaende am Boden
    if (!item) {
      for (const it of this.dropped) {
        const d = front.distanceTo(tmp.copy(it.mesh.position).setY(p.pos.y));
        if (d < 1.0 && Math.abs(it.mesh.position.y - p.pos.y) < 1) add(d, `${itemName(it.type, it.variant)} aufheben`, () => this.pickupDropped(it, p));
      }
      const b = this.ball;
      if (!b.held && !b.heldBy) {
        const d = front.distanceTo(tmp.copy(b.pos).setY(p.pos.y));
        if (d < 1.0) add(d, 'Ball aufheben', () => { b.held = p; b.thrown = false; p.setItem('ball'); this.audio.pickup(); });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => a.d - b.d);
    return cands[0];
  }
  consume(p) { p.setItem(null); }
  // ---------- Führen am Strick ----------
  leadHorse(p, h) {
    p.leading = h;
    h.startLead(p);
    this.audio.clip?.();
    this.audio.snort?.(h.pos);
    p.anim.action = 0.5; p.anim.actionType = 'pet';
    const K = KEYS[p.name] || KEYS.Linda;
    if (!p.leadTipShown) { p.leadTipShown = true; this.hud.toast(`🪢 ${p.name} führt ${h.name}. Einfach losgehen! <kbd>${K.drop}</kbd> = loslassen · <kbd>${K.act}</kbd> = aufsteigen`); }
    this.emit('lead', { player: p, horse: h });
  }
  stopLead(p, mounting = false, msg = null) {
    const h = p.leading;
    if (!h) return;
    p.leading = null;
    h.stopLead();
    if (msg) this.hud.toast(msg);
    if (!mounting) {
      this.audio.clip?.();
      if (!msg) {
        const box = h.zone?.door;
        if (h.zone === this.world.zones.meadow) this.hud.toast(`🌼 ${h.name} darf jetzt auf der Blumenwiese grasen!`);
        else if (box?.open) this.hud.toast(`🚪 Mach die Boxentür zu, sonst spaziert ${h.name} wieder hinaus!`);
      }
      this.emit('release', { player: p, horse: h, zone: h.zone });
    }
  }
  // ---------- Decken ----------
  putBlanket(p, h) {
    const v = p.itemVar ?? 0, old = h.blanket;
    h.setBlanket(v);
    if (old != null) p.setItem('blanket', old); else p.setItem(null);
    p.anim.action = 0.7; p.anim.actionType = 'brush';
    this.audio.rustle?.();
    this.hud.toast(`🧣 ${h.name} trägt jetzt die Decke ${BLANKETS[v].name}!`);
    this.emit('blanket', { animal: h, player: p });
  }
  takeBlanket(p, h) {
    const v = h.removeBlanket();
    if (v == null) return;
    p.setItem('blanket', v);
    p.anim.action = 0.6; p.anim.actionType = 'brush';
    this.audio.rustle?.();
  }
  nearBlanketHorse(p) {
    const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const front = p.pos.clone().addScaledVector(f, 0.55);
    let best = null, bd = 1.1;
    for (const h of this.horses) {
      if (h.blanket == null || h.rider || Math.abs(h.pos.y - p.pos.y) > 1.2) continue;
      const d = this.horseDist(h, front);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }
  dropItem(p) {
    if (!p.item) return;
    const type = p.item, variant = p.itemVar;
    p.setItem(null);
    if (type === 'ball') {
      this.ball.held = null;
      this.ball.pos.copy(p.pos).add(new THREE.Vector3(Math.sin(p.yaw) * 0.6, 0.5, Math.cos(p.yaw) * 0.6));
      this.ball.vel.set(0, 0, 0);
      return;
    }
    const m = makeItemMesh(type, variant ?? 0);
    const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    m.position.copy(p.pos).addScaledVector(f, 0.5);
    const g = this.physics.groundAt(m.position.x, m.position.z, p.pos.y + 0.2, 0.05).h;
    m.position.y = g + 0.1;
    m.rotation.y = Math.random() * 6;
    if (type === 'fork') { m.rotation.z = Math.PI / 2; m.position.y = g + 0.05; }
    this.scene.add(m);
    this.dropped.push({ type, variant, mesh: m });
    this.audio.drop();
  }
  pickupDropped(it, p) {
    this.scene.remove(it.mesh);
    this.dropped = this.dropped.filter((x) => x !== it);
    p.setItem(it.type, it.variant);
    this.audio.pickup();
  }
  throwBall(p) {
    const b = this.ball;
    p.setItem(null);
    b.held = null;
    const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    b.pos.copy(p.pos).addScaledVector(f, 0.5).setY(p.pos.y + p.height * 0.8);
    b.vel.copy(f).multiplyScalar(7.5 + Math.abs(p.speed)).setY(4.5);
    b.thrown = true; b.thrower = p;
    p.anim.action = 0.5; p.anim.actionType = 'throw';
    this.audio.jump(true);
  }
  muck(m, p) {
    m.shrink += 0.5;
    p.anim.action = 0.7; p.anim.actionType = 'fork';
    this.audio.fork();
    this.fx.dirt(tmp.copy(m.mesh.position).setY(0.3), 8);
    if (m.shrink >= 1) {
      m.active = false;
      m.mesh.visible = false;
      m.shrink = 0;
      this.fx.sparkles(tmp.copy(m.mesh.position).setY(0.4), 8);
      this.audio.sparkle();
      this.emit('muck', { player: p });
      this.hud.toast('✨ Box ist wieder sauber!');
    }
  }
  scatterGrain(p) {
    p.setItem(null);
    p.anim.action = 0.8; p.anim.actionType = 'grain';
    const f = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const at = p.pos.clone().addScaledVector(f, 1.6);
    const cz = this.world.zones.chickens;
    at.x = THREE.MathUtils.clamp(at.x, cz.x0, cz.x1); at.z = THREE.MathUtils.clamp(at.z, cz.z0, cz.z1);
    this.fx.emit('grain', at.clone().setY(0.6), 30, { life: 1.2, size: 0.08, up: 1.5, spread: 1.5, grav: -6, tex: 'grain' });
    for (const a of this.animals) if (a instanceof Chicken) { a.goGrain(at); }
    this.audio.cluck(at);
    setTimeout(() => this.audio.cluck(at), 400);
    this.emit('grain', { player: p });
  }
  toggleDoor(door) {
    door.open = !door.open;
    this.audio.door();
    if (!door.open) {
      const inside = this.horses.filter((h) => !h.rider && h.boxHere()?.door === door);
      for (const h of inside) h.settle();
      if (inside.length) this.emit('doorShut', { inside });
    }
  }

  // ---------- Parcours ----------
  updateCourse(dt) {
    for (const p of this.players) {
      const h = p.mount;
      if (!h) continue;
      for (const j of this.world.jumps) {
        const [lx, lz] = j.col.local(h.pos.x, h.pos.z);
        const key = 'jz' + j.idx;
        const prev = h[key];
        h[key] = lz;
        if (prev === undefined || Math.sign(prev) === Math.sign(lz) || Math.abs(lx) > j.half + 0.3 || Math.abs(lz) > 1.5) continue;
        // ueber das Hindernis!
        this.emit('obstacle', { player: p, horse: h, idx: j.idx });
        this.fx.sparkles(tmp.set(j.x, j.h + 0.4, j.z), 10);
        this.audio.coin();
        const c = this.courseState;
        if (j.idx === 0 && (!c || !c.active || c.player !== p)) {
          this.courseState = { active: true, player: p, next: 1, time: 0 };
          this.hud.toast(`🏁 ${p.name} startet den Parcours!`);
        } else if (c && c.active && c.player === p && j.idx === c.next) {
          c.next++;
          if (c.next >= this.world.jumps.length) {
            c.active = false;
            const best = this.save.best[p.name];
            const nb = !best || c.time < best;
            if (nb) { this.save.best[p.name] = c.time; this.persist(); }
            this.hud.toast(`🏆 ${p.name} hat den Parcours in ${c.time.toFixed(1)} s geschafft!${nb ? ' Neuer Rekord!' : ` (Rekord: ${best.toFixed(1)} s)`}`, 'big');
            this.audio.fanfare();
            this.fx.confetti(tmp.copy(h.pos).setY(2.5), 80);
            this.emit('course', { player: p, time: c.time });
          }
        }
      }
    }
    // Strohballen-Sprünge auf dem Galoppierfeld
    for (const p of this.players) {
      const h = p.mount;
      if (!h) continue;
      (this.world.fieldJumps ?? []).forEach((j, i) => {
        const a = j.along ? h.pos.x - j.x : h.pos.z - j.z;
        const o = j.along ? h.pos.z - j.z : h.pos.x - j.x;
        const key = 'fj' + i, prev = h[key];
        h[key] = a;
        if (prev === undefined || Math.sign(prev) === Math.sign(a) || Math.abs(o) > 1.5 || Math.abs(a) > 1.5) return;
        this.emit('fieldJump', { player: p, horse: h });
        this.fx.sparkles(tmp.set(j.x, 1.1, j.z), 10);
        this.audio.coin();
      });
    }
    const c = this.courseState;
    if (c && c.active) {
      c.time += dt;
      if (c.time > 120 || !c.player.mount) { c.active = false; }
    }
    // naechstes Hindernis hervorheben
    for (const j of this.world.jumps) {
      const isNext = c && c.active ? j.idx === c.next : j.idx === 0;
      const s = isNext ? 1.3 + Math.sin(this.time * 6) * 0.15 : 1;
      j.num.scale.setScalar(s);
    }
  }

  // Pferde laufen nicht durcheinander hindurch, sondern weichen sich sanft aus
  spread(dt) {
    const H = this.horses;
    for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) {
      const a = H[i], b = H[j], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, m = (a.r + b.r) * 1.5, d = Math.hypot(dx, dz);
      if (d >= m || d < 1e-4 || Math.abs(a.pos.y - b.pos.y) > 1) continue;
      const fa = !a.rider && a.mode !== 'film', fb = !b.rider && b.mode !== 'film', k = Math.min(m - d, 0.9 * dt) / d;
      if (fa) { a.pos.x -= dx * k; a.pos.z -= dz * k; }
      if (fb) { b.pos.x += dx * k; b.pos.z += dz * k; }
    }
  }
  // ---------- Hauptschleife ----------
  update(dt, inputs) {
    this.time += dt;
    // Spieler
    this.players.forEach((p, i) => {
      const inp = inputs[i];
      p.update(inp, dt);
      // Interaktion
      const best = this.findInteraction(p);
      const K = KEYS[p.name] || KEYS.Linda;
      const k = K.act, dropK = K.drop;
      let prompt = best ? `<kbd>${k}</kbd> ${best.label}` : '';
      p.unblanket = !p.item && !p.mount && !p.play && !p.mounting ? this.nearBlanketHorse(p) : null;
      if (p.leading) prompt += `${prompt ? '<br>' : ''}<kbd>${dropK}</kbd> ${p.leading.name} loslassen`;
      else if (p.item && (!best || best.label !== 'Ball werfen')) prompt += `${prompt ? '<br>' : ''}<kbd>${dropK}</kbd> ablegen`;
      else if (p.unblanket) prompt += `${prompt ? '<br>' : ''}<kbd>${dropK}</kbd> ${p.unblanket.name} die Decke abnehmen`;
      if (p.mount) prompt = `<kbd>${K.jump}</kbd> springen · <kbd>${dropK}</kbd> absteigen`;
      if (p.play) prompt = p.play.prompt?.(K) ?? `<kbd>${k}</kbd> aufstehen`;
      p.prompt = prompt;
      p.best = best;
      // einmaliger Reit-Tipp, wenn man zum ersten Mal neben einem Pferd steht
      if (best?.rideHorse && !p.rideTipShown) {
        p.rideTipShown = true;
        this.hud.toast(`🐴 ${p.name}: Drück <kbd>${k}</kbd> und reite auf ${best.rideHorse.name}! Vorwärts halten = Schritt, Trab, Galopp`);
      }
      if (inp.actionPressed && best) best.run();
      if (inp.dropPressed) {
        if (p.mount) p.dismount();
        else if (p.play) this.playground.leave(p);
        else if (p.leading) this.stopLead(p);
        else if (p.item) this.dropItem(p);
        else if (p.unblanket) this.takeBlanket(p, p.unblanket);
      }
      p.lookAt = null;
    });
    // Tiere
    for (const a of this.animals) a.update(dt);
    this.spread(dt);
    for (const p of this.players) if (p.mount) p.syncSeat(dt);
    for (const h of this.horses) if (h.tack && !h.rider) h.tack.update(null);
    // Spieler vs. Tiere (sanft wegschieben)
    for (const p of this.players) {
      if (p.mount || p.mounting) continue;
      for (const a of this.animals) {
        if (a.rider || a.mode === 'perch') continue;
        if (Math.abs(a.pos.y - p.pos.y) > 1.2) continue;
        let d, nx, nz;
        if (a instanceof Horse) {
          const f = a.fwd(new THREE.Vector3());
          const l = a.len * 0.6;
          const dx = p.pos.x - a.pos.x, dz = p.pos.z - a.pos.z;
          const t = THREE.MathUtils.clamp(dx * f.x + dz * f.z, -l, l);
          nx = dx - f.x * t; nz = dz - f.z * t; d = Math.hypot(nx, nz);
          const minD = a.r + p.r;
          if (d < minD && d > 1e-4) { p.pos.x += nx / d * (minD - d); p.pos.z += nz / d * (minD - d); }
        } else {
          nx = p.pos.x - a.pos.x; nz = p.pos.z - a.pos.z; d = Math.hypot(nx, nz);
          const minD = (a.r ?? 0.2) + p.r;
          if (d < minD && d > 1e-4) { a.pos.x -= nx / d * (minD - d) * 0.5; a.pos.z -= nz / d * (minD - d) * 0.5; p.pos.x += nx / d * (minD - d) * 0.5; p.pos.z += nz / d * (minD - d) * 0.5; }
        }
      }
    }
    // Spieler untereinander
    if (this.players.length === 2) {
      const [a, b] = this.players;
      if (!a.mount && !b.mount && Math.abs(a.pos.y - b.pos.y) < 1) {
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = a.r + b.r;
        if (d < m && d > 1e-4) { const k = (m - d) / 2 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
      }
    }
    // Ball in der Hand
    this.ball.update(dt);
    this.playground?.update(dt);
    // Tueren animieren
    for (const d of this.doors) {
      d.t += ((d.open ? 1 : 0) - d.t) * Math.min(1, dt * 5);
      d.mesh.position.lerpVectors(d.closed, d.opened, d.t);
      d.col.enabled = d.t < 0.5;
    }
    // Hufeisen
    for (const s of this.horseshoes) {
      if (s.found) continue;
      s.mesh.rotation.y += dt * 2;
      s.mesh.position.y = s.base + Math.sin(this.time * 2 + s.id) * 0.08;
      for (const p of this.players) {
        const ref = p.mount ? p.mount.pos : p.pos;
        const d = tmp.copy(s.mesh.position).sub(ref);
        const dy = d.y - (p.mount ? 1.5 : 0.6);
        if (Math.hypot(d.x, d.z) < 0.85 && Math.abs(dy) < 1.0) {
          s.found = true;
          s.mesh.visible = false;
          this.save.found.push(s.id);
          this.persist();
          this.fx.sparkles(s.mesh.position, 20);
          this.audio.horseshoe();
          const n = this.save.found.length;
          this.hud.toast(`🌟 ${p.name} hat ein goldenes Hufeisen gefunden! (${n}/${this.horseshoes.length}) · Die Pferde galoppieren jetzt ${Math.round(this.gallopBonus() * 100)} % schneller! 🐎💨`, 'gold');
          this.emit('horseshoe', { player: p });
          if (n === this.horseshoes.length) {
            setTimeout(() => { this.hud.toast('🏆 Alle Hufeisen gefunden! Ihr seid Hufeisen-Meisterinnen!', 'big'); this.audio.fanfare(); for (const q of this.players) this.fx.confetti(tmp.copy(q.pos).setY(2), 100); }, 1200);
          }
          break;
        }
      }
    }
    // Mist wächst nach
    this.manureT -= dt;
    if (this.manureT < 0) {
      this.manureT = rand(45, 90);
      const free = this.manure.filter((m) => !m.active);
      if (free.length) { const m = pick(free); m.active = true; m.mesh.visible = true; }
    }
    this.updateCourse(dt);
    for (const p of this.players) if (p.mount && p.mount.pos.z > 44 && Math.abs(p.mount.speed) > 5.5) this.emit('bigRide', { player: p });
    // Wasser animieren
    for (const w of this.world.waterSurfaces) w.position.y = 0.2 + Math.sin(this.time * 1.5) * 0.008;
    this.fx.update(dt);
  }
}
