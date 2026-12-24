// Einstieg: Renderer, Licht, Splitscreen, Menü, Eingabe
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { View, QUALITY, captureEnv, warmup } from './post.js';
import { loadPhotos } from './textures.js';
import { Game } from './game.js';
import { Audio } from './audio.js';
import { HUD } from './hud.js';
import { addGrass } from './grass.js';
import { addAtmosphere } from './atmosphere.js';
import { Daylight, PHASES } from './daylight.js';
import { Race } from './race.js';
import { Ambient } from './ambient.js';
import { Snow } from './snow.js';
import { Tracks } from './tracks.js';
import { buildTopMap, topU } from './skymap.js';
import { maskFromTop } from './terrain.js';
import { Nav } from './nav.js';
import { waterU } from './world.js';
import { Rain } from './rain.js';
import { KEYS, KEYS_TEXT } from './game.js';
import { TOUCH, Touch, SVG } from './touch.js';
import { LOD } from './detail.js';
import { loadBake, closeBake, exportBake, bake } from './bake.js';
import { buildGirl, LINDA, LOLLO } from './characters.js';
import { BlobShadows } from './blobshadow.js';
import { PlayTimer } from './timer.js';
import { Show, menuShots, introShots } from './show.js';

const params = new URLSearchParams(location.search);
window.__errs = [];
addEventListener('error', (e) => window.__errs.push(String(e.message)));
addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.25;
window.__renderer = renderer;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9e6e0);
scene.fog = new THREE.Fog(0xe9e6e0, 60, 140);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.42;

// Licht: Tageslicht durchs Fenster links + weiches Raumlicht
const hemi = new THREE.HemisphereLight(0xf4f6ff, 0x6b5a4a, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0da, 2.7);
sun.position.set(-42, 40, 16);
sun.target.position.set(0, 0, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(TOUCH ? 2048 : 4096, TOUCH ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 34, bottom: -34, near: 5, far: 130 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 2.5;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.55);
fill.position.set(30, 25, 30);
scene.add(fill);

// Sprites (Namensschilder, Blasen, Partikel) liegen auf Ebene 1 und werden
// aus den Normalen-/Tiefen-Durchgaengen der Umgebungsverdeckung herausgehalten.
scene.onBeforeRender = (r, s, cam) => { if (s.overrideMaterial) cam.layers.disable(1); };
scene.onAfterRender = (r, s, cam) => { cam.layers.enable(1); };
const _origAdd = THREE.Object3D.prototype.add;
THREE.Object3D.prototype.add = function (...objs) {
  for (const o of objs) if (o && o.isSprite) { o.layers.set(1); o.material.depthWrite = false; }
  return _origAdd.apply(this, objs);
};

const audio = new Audio();
const hud = new HUD(document.getElementById('hud'));
const game = new Game(scene, audio, hud);
window.__game = game;
// Regie für Menübild und Film zum Spielstart
const show = window.__show = new Show(game, canvas, document.getElementById('mix'));
// Spielzeit für Eltern: ist die Zeit um, hält das Spiel an und die Kamera kreist hinter dem Nachthimmel
const timer = window.__timer = new PlayTimer({
  hud, audio,
  onEnd: () => {
    if (intro) endIntro(true);
    show.stop();
    paused = true; keys.clear(); touch?.reset();
    menu.classList.add('hidden'); help.classList.add('hidden');
    setupViews([menuCam]);
  },
  onFree: () => {
    if (!mode) startMenuShow();
    setupViews();
    menu.classList.remove('hidden');
    menu.classList.toggle('ingame', !!mode);
  },
});

let mode = null; // 'linda' | 'lollo' | 'both'
let paused = true;
let quality = params.get('q') || localStorage.getItem('hofQuality') || (TOUCH ? 'mittel' : 'hoch');
// iPhone/iPad: Auflösung passt sich automatisch an, damit es flüssig bleibt (prScale 0.6 … 1)
let prScale = TOUCH ? 0.8 : 1;
const auto = { on: TOUCH && !params.has('q') && !params.has('noauto'), t: 0, n: 0, good: 0, ceil: 1, step: true };
let views = [];

// ---------- Postprocessing pro Ansicht ----------
function makeView(cam) {
  const v = { cam, view: null };
  // Handy: ohne Miniatur-Tiefenunschaerfe (48 Texturzugriffe pro Bildpunkt sind dort zu teuer)
  if (quality !== 'niedrig') v.view = new View(renderer, scene, cam, { ...(QUALITY[quality] ?? QUALITY.hoch), ...(LOD.mobile ? { dof: 0 } : {}) });
  return v;
}
function setupViews(override) {
  for (const v of views) v.view?.dispose();
  const cams = override || (show.on ? [show.cam] : mode ? game.players.map((p) => p.cam) : [menuCam]);
  game.viewCams = cams;
  for (const c of cams) c.layers.enable(1);
  views = cams.map(makeView);
  auto.warm = 3;
  window.__quality = quality;
  // Aufloesung: Nachbearbeitung + FXAA glaetten genug, volle Retina-Aufloesung kostet zu viel
  applyPR(cams.length > 1);
}
function applyPR(split = views.length > 1) {
  // kleine, scharfe iPhone-Bildschirme vertragen etwas mehr Aufloesung, der Rest regelt prScale
  const cap = TOUCH ? 1.5 : quality === 'hoch' ? (split ? 1.25 : 1.2) : quality === 'mittel' ? (split ? 1.0 : 1.25) : 1;
  // sehr große Fenster: Gesamtzahl der Bildpunkte begrenzen, damit es flüssig bleibt
  const big = Math.sqrt(3.9e6 / Math.max(1, innerWidth * innerHeight));
  renderer.setPixelRatio(Math.min(devicePixelRatio, cap, Math.max(0.8, big)) * prScale);
  window.__pr = renderer.getPixelRatio();
  resize();
}
function autoQuality(raw) {
  if (!auto.on || !mode || paused || intro || document.hidden) { auto.t = auto.n = 0; return; }
  if (auto.warm > 0) { auto.warm -= raw; return; } // nach Start/Umschalten kompiliert das iPhone erst Shader
  auto.t += raw; auto.n++;
  if (auto.t < 2.5) return;
  const fps = auto.n / auto.t; auto.t = auto.n = 0;
  window.__fps = Math.round(fps);
  if (fps < 48) {
    auto.good = 0;
    if (prScale > 0.62) { auto.ceil = prScale * 0.97; prScale = Math.max(0.6, prScale * (fps < 35 ? 0.8 : 0.9)); applyPR(); }
    else if (auto.step && quality === 'hoch') { quality = 'mittel'; prScale = auto.ceil = 0.9; applyQuality(); }
    else if (auto.step && !TOUCH && quality === 'mittel' && fps < 40) { quality = 'niedrig'; prScale = auto.ceil = 1; applyQuality(); }
    document.getElementById('qsel').value = quality;
  } else if (fps > 57 && prScale < auto.ceil && ++auto.good >= 3) {
    auto.good = 0; prScale = Math.min(auto.ceil, prScale * 1.08); applyPR();
  }
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  const pr = renderer.getPixelRatio();
  const n = views.length;
  views.forEach((v, i) => {
    v.x = Math.floor(i * w / n); v.w = Math.floor(w / n); v.h = h;
    v.cam.aspect = v.w / v.h; v.cam.updateProjectionMatrix();
    v.view?.setSize(v.w, v.h, pr);
  });
}
addEventListener('resize', () => applyPR());

// ---------- Menü-Kamera ----------
const menuCam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 640);
let menuT = 0;
let peek = null;
function updateMenuCam(dt) {
  // Messhilfe: feste Kamera (hof.peek)
  if (peek) { menuCam.position.set(peek[0], peek[1], peek[2]); menuCam.lookAt(peek[3], peek[4], peek[5]); return; }
  menuT += dt * 0.05;
  const r = 30;
  menuCam.position.set(Math.sin(menuT) * r + 2, 15 + Math.sin(menuT * 0.7) * 3, Math.cos(menuT) * r * 0.6 + 6);
  menuCam.lookAt(-1, 0, -4);
}

// ---------- Eingabe ----------
const keys = new Set();
const KEYMAP = [
  { fwd: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], jump: ['Space'], action: ['KeyE', 'KeyF'], drop: ['KeyQ'], run: ['ShiftLeft'] },
  { fwd: ['ArrowUp'], back: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ShiftRight', 'Slash', 'Numpad0', 'IntlBackslash'], action: ['Enter', 'Period', 'NumpadEnter'], drop: ['Comma', 'Semicolon'], run: [] },
];
const prev = [{}, {}];
let touch = null;
if (TOUCH) {
  touch = window.__touch = new Touch({ onPause: () => togglePause() });
  const ki = (svg) => `<span class="ki">${svg}</span>`;
  for (const n of ['Linda', 'Lollo']) { KEYS[n] = { act: '✋', drop: ki(SVG.drop), jump: ki(SVG.jump) }; KEYS_TEXT[n] = ''; }
  // Intro antippen = überspringen; Ton nach Unterbrechungen (Anruf, Sperrbildschirm) wieder anwerfen
  addEventListener('pointerdown', () => { if (intro && intro.t > 0.5) endIntro(); if (audio.ctx && audio.ctx.state !== 'running') audio.ctx.resume(); });
  document.addEventListener('visibilitychange', () => { touch.reset(); if (document.hidden && mode && !paused) togglePause(); });
  document.querySelector('#cine .skip').textContent = 'Tippen zum Überspringen';
  const B = (h, c = '') => `<span class="tbi ${c}">${h}</span>`;
  document.querySelector('#help .cols').innerHTML = `
    <div><h3>🕹️ Laufen</h3>Daumen links aufs Bild legen und schieben: nach vorne laufen, zur Seite drehen, nach hinten rückwärts. Ganz weit schieben = rennen.<br>Rechts übers Bild wischen: umsehen.</div>
    <div><h3>👆 Knöpfe</h3>${B(SVG.jump)} springen (an Kanten: hochklettern) · ${B('✋', 'hot')} Aktion: nehmen, füttern, bürsten, aufsteigen … Er leuchtet, wenn etwas geht.<br>${B(SVG.drop)} ablegen / absteigen · ${B(SVG.pause)} Pause</div>
    <div><h3>🐴 Reiten</h3>Mit leeren Händen neben ein Pferd stellen und ${B('✋', 'hot')} drücken. Joystick nach vorne: Schritt → Trab → Galopp. Springen: über Zäune und Hindernisse!<br>Reitet den Parcours von 1 bis 6 auf dem Reitplatz für eine Bestzeit.</div>
    <div><h3>🪢 Führen &amp; Decken</h3>Führstrick nehmen (am Waschplatz oder Wiesentor), zum Pferd gehen und ${B('✋', 'hot')}: Das Pferd läuft mit. ${B(SVG.drop)} lässt los. Decken gibt es in der Sattelkammer und am Unterstand auf der Wiese – bei Regen und Schnee frieren Pferde ohne Decke 🥶.</div>
    <div><h3>🌄 Wiesen &amp; Spielplatz</h3>Durch das große Holztor vorne geht es hinaus auf die Weite Wiese zum freien Galoppieren. Rechts durch den großen Durchgang: Einhorn Funkel auf der Blumenwiese, das Galoppierfeld mit Strohballen und der Spielplatz mit Schaukel, Rutsche, Trampolin und Wippe. Jedes goldene Hufeisen macht den Galopp schneller!</div>
    <div><h3>🏁 Pferderennen</h3>Vorne am Hof liegt die Rennbahn. Reitet durchs Start-Tor: zwei Runden durch alle leuchtenden Ringe! Der Pfeil über dem Kopf zeigt zum nächsten Ring.</div>
    <div><h3>🌾 Pflegen</h3>Heu: Heuballen &amp; Heuraufe · Karotten &amp; Äpfel: Kisten vorm Reitstall · Wasser: Tränke, Teich, Schlauch · Bürste: Putzkorb &amp; Sattelkammer · Mistgabel: vorm Holzstall · Körner: Sack am Hühnerhof. Blasen über den Tieren zeigen, was sie brauchen.</div>
    <div><h3>👭 Zu zweit</h3>Jede bekommt eine Bildschirmhälfte mit eigenem Joystick und eigenen Knöpfen. Tageszeit, Wetter (Sonne, Regen, Schnee) und Grafik stellt ihr im Pause-Menü ein. Wie lange ein Spiel dauert, stellen die Eltern unter ⏱ Spielzeit ein.</div>`;
  document.querySelector('#help .tip').textContent = 'Tippen zum Schließen';
  // Aufgabenliste antippen = ein-/ausklappen
  const tasksEl = document.getElementById('tasks');
  tasksEl.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); tasksEl.classList.toggle('mini'); });
}
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Enter', 'Backspace', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (timer.locked) return;
  if (intro) { if (intro.t > 0.5) endIntro(); return; }
  if (menuFade) return;
  keys.add(e.code);
  if (e.code === 'Escape') togglePause();
  if (e.code === 'KeyH' && mode) toggleHelp();
  if (e.code === 'KeyG' && mode) cycleQuality();
  if (e.code === 'KeyT' && mode && game.day) { hud.toast(game.day.next()); const ts = document.getElementById('tsel'); if (ts) ts.value = game.day.phase; moodChanged(); }
  if (e.code === 'KeyX' && mode) { const w = WEATHERS[(WEATHERS.indexOf(weather) + 1) % WEATHERS.length]; setWeather(w); hud.toast(WEATHER_NAME[w]); }
  if (e.code === 'KeyN' && mode) { audio.setMusic(!audio.musicOn); hud.toast(audio.musicOn ? '🎵 Musik an' : '🔇 Musik aus'); }
  if (e.code === 'KeyF' && e.shiftKey) showFps = !showFps;
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function readInput(map, gp) {
  const any = (arr) => arr.some((k) => keys.has(k));
  const i = { fwd: any(map.fwd), back: any(map.back), left: any(map.left), right: any(map.right), jump: any(map.jump), action: any(map.action), drop: any(map.drop), run: any(map.run) };
  if (gp) {
    const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
    const b = (n) => gp.buttons[n]?.pressed;
    if (ay < -0.3 || b(12)) { i.fwd = true; i.analog = Math.min(1, Math.max(Math.abs(ay), b(12) ? 1 : 0) * 1.2); }
    if (ay > 0.3 || b(13)) i.back = true;
    if (ax < -0.25 || b(14)) { i.left = true; i.analogTurn = b(14) ? 1 : Math.min(1, Math.abs(ax) * 1.2); }
    if (ax > 0.25 || b(15)) { i.right = true; i.analogTurn = b(15) ? 1 : Math.min(1, Math.abs(ax) * 1.2); }
    i.jump ||= b(0); i.action ||= b(2) || b(1); i.drop ||= b(3); i.run ||= b(7) || b(5);
  }
  return i;
}
function gatherInputs() {
  const pads = (navigator.getGamepads?.() || []).filter(Boolean);
  const n = game.players.length;
  const raw = [];
  if (n === 1) {
    const a = readInput(KEYMAP[0], pads[0]), b = readInput(KEYMAP[1]);
    const m = {};
    for (const k of Object.keys(a)) m[k] = typeof a[k] === 'boolean' ? a[k] || b[k] : a[k];
    raw.push(m);
  } else {
    raw.push(readInput(KEYMAP[0], pads[0]));
    raw.push(readInput(KEYMAP[1], pads[1]));
  }
  if (touch) raw.forEach((i, idx) => {
    const t = touch.read(idx);
    if (!(i.fwd || i.back || i.left || i.right)) {
      i.fwd = !!t.fwd; i.back = !!t.back; i.left = !!t.left; i.right = !!t.right;
      if (t.analog !== undefined) i.analog = t.analog;
      if (t.analogTurn !== undefined) i.analogTurn = t.analogTurn;
    }
    i.run ||= !!t.run; i.jump ||= t.jump;
  });
  const out = raw.map((i, idx) => {
    const p = prev[idx], h = touch ? touch.hits(idx) : {};
    const o = { ...i, jumpPressed: (i.jump && !p.jump) || !!h.jump, actionPressed: (i.action && !p.action) || !!h.action, dropPressed: (i.drop && !p.drop) || !!h.drop };
    prev[idx] = i;
    return o;
  });
  touch?.end();
  return out;
}

// ---------- Menü ----------
const menu = document.getElementById('menu');
const help = document.getElementById('help');
const loading = document.getElementById('loading');
function toggleHelp() { help.classList.toggle('hidden'); }
function togglePause() {
  if (!mode || timer.locked) return;
  paused = !paused;
  touch?.reset();
  menu.classList.toggle('hidden', !paused); document.getElementById('mmore').classList.add('hidden');
  menu.classList.toggle('ingame', true);
}
function cycleQuality() {
  quality = quality === 'hoch' ? 'mittel' : quality === 'mittel' ? 'niedrig' : 'hoch';
  localStorage.setItem('hofQuality', quality);
  applyQuality();
  hud.toast(`Grafik: ${quality}`);
  document.getElementById('qsel').value = quality;
}
function applyQuality() {
  const sm = TOUCH || quality === 'niedrig' ? 2048 : 4096;
  sun.shadow.mapSize.set(sm, sm);
  sun.shadow.map?.dispose(); sun.shadow.map = null;
  renderer.shadowMap.needsUpdate = true;
  setupViews();
}
document.getElementById('qsel').value = quality;
document.getElementById('qsel').addEventListener('change', (e) => { quality = e.target.value; auto.step = false; prScale = TOUCH ? 0.8 : 1; auto.ceil = 1; localStorage.setItem('hofQuality', quality); applyQuality(); });
document.getElementById('musicBtn').addEventListener('click', () => { audio.init(); audio.setMusic(!audio.musicOn); document.getElementById('musicBtn').textContent = audio.musicOn ? '🎵 Musik: an' : '🔇 Musik: aus'; });
document.getElementById('helpBtn').addEventListener('click', toggleHelp);
document.getElementById('resumeBtn').addEventListener('click', () => { if (mode && paused) togglePause(); });
help.addEventListener('click', toggleHelp);
for (const btn of document.querySelectorAll('[data-mode]')) {
  btn.addEventListener('click', () => startGame(btn.dataset.mode));
}
document.getElementById('resetBtn').addEventListener('click', () => {
  if (confirm('Wirklich alle Sterne, Hufeisen und Rekorde zurücksetzen?')) { localStorage.removeItem('lindaLolloHof'); location.reload(); }
});

function startGame(m) {
  audio.init();
  if (timer.locked) { timer.showEnd(); return; }
  if (mode !== m) {
    if (intro) return;
    const fromMenu = show.on;
    for (const p of game.players) {
      if (p.play) game.playground.leave(p);
      if (p.leading) game.stopLead(p, true);
      scene.remove(p.root); if (p.mount) p.dismount();
    }
    mode = m;
    game.addPlayers(m);
    hud.setupPlayers(game.players, game.players.length > 1);
    touch?.layout(game.players.length);
    document.getElementById('tasks').classList.toggle('mini', !!touch && game.players.length > 1);
    if (game.players.length > 1 && quality === 'hoch' && !localStorage.getItem('hofQuality')) quality = 'mittel';
    // iPhone/iPad: zu zweit wird die Szene doppelt gezeichnet, also gleich mit kleinerer Aufloesung starten
    if (TOUCH) { prScale = game.players.length > 1 ? 0.6 : 0.8; auto.ceil = 1; }
    // Menübild weich in den Film (oder gleich ins Spiel) überblenden
    const film = !params.has('nointro');
    if (fromMenu) { menuFade = true; show.then(film ? 1.1 : 0.7, () => { menuFade = false; show.stop(); if (film) startIntro(); else setupViews(); }); }
    else if (film) startIntro(); else setupViews();
    if (touch) hud.hint(`${game.players.length > 1 ? 'Jede hat ihre Bildschirmhälfte: ' : ''}Daumen links aufs Bild und schieben = laufen · <kbd>${KEYS.Linda.jump}</kbd> springen · <kbd>✋</kbd> Aktion · rechts wischen = umsehen`);
    else hud.hint(game.players.length > 1 ? 'Linda: <kbd>W A S D</kbd> + <kbd>Leertaste</kbd> + <kbd>E</kbd> &nbsp;·&nbsp; Lollo: <kbd>Pfeiltasten</kbd> + <kbd>⇧</kbd> + <kbd>Enter</kbd> &nbsp;·&nbsp; <kbd>H</kbd> Hilfe' : 'Laufen <kbd>W A S D</kbd> · Springen <kbd>Leertaste</kbd> · Aktion <kbd>E</kbd> · Ablegen <kbd>Q</kbd> · <kbd>H</kbd> Hilfe');
    setTimeout(() => hud.hint(''), 12000);
    hud.toast('Willkommen auf dem Reiterhof! 🐴');
    timer.started(game.players);
  }
  paused = false;
  touch?.reset();
  menu.classList.add('hidden');
  document.body.classList.add('playing');
}

// ---------- Film zum Spielstart (Einstellungen: show.js) ----------
let intro = null, menuFade = false;
const cineEl = document.getElementById('cine'), lineEl = cineEl.querySelector('.line'), titleEl = cineEl.querySelector('.title');
function startIntro() {
  const p0 = game.players[0];
  for (let i = 0; i < 40; i++) p0.updateCamera(0.05, innerWidth / innerHeight);
  intro = { t: 0 };
  document.body.classList.add('cinema');
  cineEl.classList.add('on');
  show.onShot = (sh) => {
    lineEl.classList.remove('show');
    if (sh.line) setTimeout(() => { if (intro && show.shots[show.i] === sh) { lineEl.textContent = sh.line; lineEl.classList.add('show'); } }, 500);
    // die echten Spielerinnen erst in der letzten Einstellung zeigen
    for (const p of game.players) p.root.visible = show.i === show.shots.length - 1;
  };
  show.play(introShots(() => ({ position: p0.cam.position, look: p0.camLook, fov: p0.cam.fov }), game), { onEnd: () => endIntro(true) });
  setupViews();
  audio.fanfare?.();
}
// now: sofort (am Ende des Films), sonst weich überblenden (übersprungen)
function endIntro(now) {
  if (!intro) return;
  if (!now) { if (!intro.skip) { intro.skip = true; show.then(0.7, () => endIntro(true)); } return; }
  intro = null;
  show.stop(); show.onShot = null;
  for (const p of game.players) p.root.visible = true;
  audio.listeners = game.players;
  cineEl.classList.remove('on'); titleEl.classList.remove('show'); lineEl.classList.remove('show');
  document.body.classList.remove('cinema');
  setupViews();
}
function updateIntro() {
  const sh = show.shots[show.i];
  if (sh.title && show.t > sh.title) titleEl.classList.add('show');
  if (sh.untitle && show.t > sh.untitle) titleEl.classList.remove('show');
  if (sh.untitle && show.t > sh.dur - 0.9) cineEl.classList.remove('on');
}
// Menübild: Linda und Lollo zu Pferd vor den Bergen
function startMenuShow() {
  if (peek || timer.locked || params.has('nofilm')) return;
  show.play(menuShots(innerWidth / innerHeight < 1.1 ? 0 : 0.2), { loop: true });
  setupViews();
}

// ---------- Wetter: Sonne, Regen, Schnee ----------
const WEATHERS = ['sonne', 'regen', 'schnee'];
const WEATHER_NAME = { sonne: 'Sonne ☀️', regen: 'Regen 🌧️', schnee: 'Schnee ❄️' };
let weather = params.get('wetter') || localStorage.getItem('hofWetter') || 'sonne';
if (!WEATHERS.includes(weather)) weather = 'sonne';
// Auswahllisten als Knopfreihen: das (unsichtbare) <select> bleibt die eine Quelle der Wahrheit
const segs = [...document.querySelectorAll('.seg')].map((el) => {
  const sel = document.getElementById(el.dataset.for);
  const bs = [...sel.options].map((o) => {
    const b = document.createElement('button'), [t, ic] = o.dataset.icon ? [o.textContent, o.dataset.icon] : [o.textContent, ''];
    b.innerHTML = ic ? `<i>${ic}</i><span>${t}</span>` : `<span>${t}</span>`; b.title = t;
    b.addEventListener('click', () => { sel.value = o.value; sel.dispatchEvent(new Event('change')); syncSegs(); });
    el.appendChild(b); return [o.value, b];
  });
  return () => { for (const [v, b] of bs) b.classList.toggle('on', sel.value === v); };
});
function syncSegs() {
  for (const f of segs) f();
  const st = document.getElementById('mstat');
  if (!st || !game.save) return;
  // Fortschritt bis zur nächsten Rosette (alle 5 Sterne) und gefundene Hufeisen
  const n = game.save.stars % 5, all = game.horseshoes?.length ?? 16, key = game.save.stars + '/' + game.save.found.length + '/' + all;
  if (st.dataset.k === key) return;
  st.dataset.k = key;
  st.innerHTML = `<div class="lvl"><b>🏆 Level ${game.level()}</b><span class="dots">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span><small>${5 - n === 1 ? 'noch 1 Stern' : `noch ${5 - n} Sterne`} bis zur Rosette</small></div>
    <div class="shoe"><svg viewBox="0 0 24 24"><path d="M6 3v8a6 6 0 0 0 12 0V3" fill="none" stroke="#ffcf5a" stroke-width="4.4" stroke-linecap="round"/></svg><b>${game.save.found.length}<small> / ${all}</small></b></div>`;
}
setInterval(() => { if (!menu.classList.contains('hidden')) syncSegs(); }, 400);
// Kleine Tipps, die im Menü wechseln
const TIPS = [
  '🌄 Durch das große Holztor geht es hinaus auf die Weite Wiese: Dort könnt ihr galoppieren, so weit ihr wollt!',
  '🚪 Bringt ihr ein Pferd in die Box? Dann macht die Tür zu, sonst spaziert es wieder hinaus!',
  '🥕 Mit einer Karotte in der Hand kommen die Pferde zu euch.',
  '🐎 Jedes goldene Hufeisen macht den Galopp ein bisschen schneller.',
  '🏇 Mit genug Schwung springen die Pferde sogar über Zäune.',
  '🧣 Bei Regen und Schnee freuen sich die Pferde über eine warme Decke.',
  '🐶 Werft Tupfi den Ball: Der Hund bringt ihn zurück!',
];
const tipEl = document.getElementById('mtip'); let tipI = (Math.random() * TIPS.length) | 0;
function nextTip() { tipEl.classList.remove('show'); setTimeout(() => { tipEl.textContent = TIPS[tipI = (tipI + 1) % TIPS.length]; tipEl.classList.add('show'); }, 450); }
nextTip(); setInterval(() => { if (!menu.classList.contains('hidden')) nextTip(); }, 9000);
// Menü mit Pfeiltasten und Eingabetaste (oder Gamepad-Steuerkreuz und Knopf)
function menuMove(d) {
  const L = [...menu.querySelectorAll('.resume, .mode')].filter((b) => b.offsetParent), i = L.indexOf(document.activeElement);
  L[i < 0 ? (d > 0 ? 0 : L.length - 1) : (i + d + L.length) % L.length]?.focus();
}
const menuOpen = () => !menu.classList.contains('hidden') && help.classList.contains('hidden') && !document.getElementById('eltern')?.offsetParent && !timer.locked;
addEventListener('keydown', (e) => {
  if (!menuOpen()) return;
  if (e.code === 'ArrowDown' || e.code === 'ArrowUp') menuMove(e.code === 'ArrowDown' ? 1 : -1);
  else if (e.code === 'Enter' && !e.repeat && document.activeElement?.matches('#menu button')) document.activeElement.click();
});
let padWas = 0;
function menuPad() {
  if (!menuOpen()) return;
  const g = (navigator.getGamepads?.() || []).find(Boolean); if (!g) return;
  const y = g.axes[1] ?? 0, now = g.buttons[12]?.pressed || y < -0.6 ? -1 : g.buttons[13]?.pressed || y > 0.6 ? 1 : g.buttons[0]?.pressed ? 2 : 0;
  if (now && now !== padWas) { if (now === 2) document.activeElement?.matches('#menu button') && document.activeElement.click(); else menuMove(now); }
  padWas = now;
}
document.getElementById('moreBtn').addEventListener('click', () => document.getElementById('mmore').classList.toggle('hidden'));
function setWeather(w) {
  weather = w;
  localStorage.setItem('hofWetter', w);
  game.snow?.set(w === 'schnee');
  game.rain?.set(w === 'regen');
  const ws = document.getElementById('wsel');
  if (ws) ws.value = w;
  moodChanged();
}
// Hintergrundmusik und Umgebungsgeräusche passen sich Tageszeit und Wetter an
function moodChanged() {
  const ph = game.day?.phase ?? 'tag';
  audio.setAmbience?.(ph, weather);
  audio.setMood?.(ph);
}
// Umgebung: Landschaft draußen oder Kinderzimmer
let place = params.get('ort') || localStorage.getItem('hofOrt') || 'draussen';
function setPlace(p) {
  place = p === 'zimmer' ? 'zimmer' : 'draussen';
  localStorage.setItem('hofOrt', place);
  game.world.landscape.setOn(place !== 'zimmer');
  game.grass.indoor(place === 'zimmer');
  topU.uRoof.value = place === 'zimmer' ? 0 : 1;
  game.day.refresh();
  const os = document.getElementById('osel'); if (os) os.value = place;
}
window.__place = setPlace;
window.__weather = { set: setWeather, get: () => weather };

// ---------- Schattenausschnitt ----------
// Er wandert mit: dorthin, wo gespielt wird, ein Stück voraus in Blickrichtung
const sfA = new THREE.Vector3(), sfB = new THREE.Vector3();
function updateShadowFocus() {
  const step = LOD.mobile ? 7 : 0, ahead = (cam, k) => cam.getWorldDirection(sfB).setY(0).normalize().multiplyScalar(k);
  if (show.on || (!mode && !peek)) {
    const c = show.on ? show.cam : menuCam, d = show.on ? c.position.distanceTo(show.look) : 30;
    ahead(c, Math.min(60, d)).add(c.position);
    return game.day.setFocus(sfB.x, sfB.z, THREE.MathUtils.clamp(26 + d * 0.8, 34, 95), step);
  }
  if (peek) { sfA.set(peek[3] - peek[0], 0, peek[5] - peek[2]); const l = sfA.length(); return game.day.setFocus(peek[0] + sfA.x / l * Math.min(l, 30), peek[2] + sfA.z / l * Math.min(l, 30), 48, step); }
  const at = game.players.map((p) => ahead(p.cam, 18).add(p.mount?.pos ?? p.pos).clone());
  if (at.length < 2) return game.day.setFocus(at[0].x, at[0].z, 44, step);
  return game.day.setFocus((at[0].x + at[1].x) / 2, (at[0].z + at[1].z) / 2, Math.min(100, Math.ceil((44 + at[0].distanceTo(at[1]) / 2) / 8) * 8), step);
}

// ---------- Schleife ----------
// Wer drückt gerade das Gras zur Seite? (die vier Figuren, die der Kamera am nächsten sind)
const bodies = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0, r: 1 }));
function updateGras(t) {
  const land = game.world.landscape; if (!land?.on) return;
  const c = views[0]?.cam.position, near = [];
  if (c) {
    for (const h of game.horses) near.push([h.pos.distanceTo(c), h, 1.15 * h.scale]);
    if (!show.on) for (const p of game.players) if (!p.mount) near.push([p === game.players[0] ? 0 : p.pos.distanceTo(c), p, 0.62]);
    near.sort((a, b) => a[0] - b[0]);
  }
  land.gras.update(t, near.slice(0, 4).map(([, o, r], i) => Object.assign(bodies[i], { x: o.pos.x, y: o.pos.y, z: o.pos.z, r })));
}
window.__skipIntro = () => endIntro();
// Messhilfen (Selbsttest auf dem iPhone): Zeiten pro Bild, Auflösung, Schatten-Takt
let shadowN = 0;
const hof = window.__hof = {
  prof: { upd: 0, ren: 0, n: 0 }, shadowEvery: LOD.mobile ? 2 : 1, auto, renderer, scene, sun, game,
  setPR(sc) { prScale = sc; applyPR(); }, setQuality(q) { quality = q; applyQuality(); }, views: () => views,
  peek(...a) { peek = a.length ? a : null; }, menuCam,
};
let last = performance.now();
let showFps = params.has('fps');
let fpsAcc = 0, fpsN = 0, fpsShown = 0;
const fpsEl = document.getElementById('fps');
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  let dt = Math.min(0.05, raw);
  last = now;
  autoQuality(raw);
  menuPad();
  timer.tick(raw, !!mode && !paused && !document.hidden);
  if (!game.world) return;
  game.nav?.tick();
  const tA = performance.now();
  const filming = show.on && !peek && (intro ? !paused : true);
  if (filming) {
    // Film oder Menübild; bei Zeitlupe läuft das Spiel langsamer, die Kamera nicht
    const sdt = dt * show.slow;
    try {
      show.pre(dt, sdt);
      audio.listeners = [{ pos: show.cam.position }];
      if (intro) {
        intro.t += dt;
        game.update(sdt, game.players.map(() => ({})));
        game.players.forEach((p) => p.updateCamera(dt, innerWidth / innerHeight));
        updateIntro();
      } else { for (const a of game.animals) a.update(sdt); game.fx.update(sdt); }
      show.post(sdt);
    } catch (e) { console.error(e); }
  } else if (mode && !paused) {
    const inputs = gatherInputs();
    if (touch) game.players.forEach((p, i) => {
      const l = touch.takeLook(i);
      if (l) p.lookYaw = Math.atan2(Math.sin((p.lookYaw || 0) - l), Math.cos((p.lookYaw || 0) - l));
      p.lookHeld = touch.lookHeld(i);
      touch.state(i, !!p.best && !p.mount, !!(p.item || p.mount));
    });
    // kleine Teilschritte fuer stabile Physik (Zeitlupe im Rennziel)
    const gdt = dt * (game.timeScale ?? 1);
    const steps = gdt > 0.025 ? 2 : 1;
    try {
      for (let s = 0; s < steps; s++) game.update(gdt / steps, s === 0 ? inputs : inputs.map((i) => ({ ...i, jumpPressed: false, actionPressed: false, dropPressed: false })));
      game.race?.update(gdt, dt);
    } catch (e) {
      if (!frame.errs) frame.errs = 0;
      if (frame.errs++ < 5) console.error('Update-Fehler', e);
    }
    views.forEach((v, i) => game.players[i].updateCamera(dt, v.w / v.h));
    // Messhilfe: feste Kamera auch im Spiel (hof.peek)
    if (peek && views[0]) { const c = views[0].cam; c.position.set(peek[0], peek[1], peek[2]); c.lookAt(peek[3], peek[4], peek[5]); }
    hud.update(game);
  } else {
    updateMenuCam(dt);
    if (!mode || timer.locked) { for (const a of game.animals) a.update(dt); game.fx.update(dt); }
  }
  game.blobs?.update();
  const tB = performance.now();
  // Himmel hat sich geändert: Spiegelungen und Umgebungslicht neu aufnehmen
  if (game.day?.envDirty && game.world.landscape.on) { game.day.envDirty = false; renderer.shadowMap.needsUpdate = true; envShot(); }
  game.world.landscape?.update(now / 1000); waterU.uWT.value = now / 1000;
  game.grass?.update(now / 1000);
  updateGras(now / 1000);
  game.atmo?.update(now / 1000, renderer.getPixelRatio());
  game.day?.update(dt, now / 1000, views);
  if (!paused || show.on) game.tracks?.update(dt);
  if (!paused || show.on) game.ambient?.update(dt * (game.timeScale ?? 1), now / 1000);
  game.snow?.update(dt, now / 1000, renderer.getPixelRatio());
  game.rain?.update(dt, now / 1000);
  game.badWeather = Math.max(game.rain?.k ?? 0, game.snow?.k ?? 0);
  // Schatten dort scharf, wo gespielt wird (Hof links, Wiese/Feld/Spielplatz rechts)
  if (game.day && updateShadowFocus()) shadowN = hof.shadowEvery;
  // Rendern
  renderer.shadowMap.needsUpdate = ++shadowN >= hof.shadowEvery;
  if (renderer.shadowMap.needsUpdate) shadowN = 0;
  const W = innerWidth, H = innerHeight;
  renderer.setScissorTest(views.length > 1);
  for (let i = 0; i < views.length; i++) {
    const v = views[i];
    if (v.view) {
      const p = mode && !show.on ? game.players[i] : null;
      const focus = show.on ? show.focus : peek ? Math.hypot(peek[3] - peek[0], peek[4] - peek[1], peek[5] - peek[2]) : p ? v.cam.position.distanceTo(p.camLook) : 30;
      v.view.render(v.x, 0, dt, now / 1000, focus, LOD.mobile ? 0 : place === 'zimmer' ? 0.14 : show.on ? 0.15 : 0.05);
    } else {
      renderer.setScissorTest(views.length > 1);
      renderer.setViewport(v.x, 0, v.w, v.h);
      renderer.setScissor(v.x, 0, v.w, v.h);
      renderer.render(scene, v.cam);
    }
    renderer.shadowMap.needsUpdate = false;
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  show.grab();
  const tC = performance.now(), P = hof.prof;
  P.upd += tB - tA; P.ren += tC - tB; P.n++;
  if (showFps) {
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 0.5) { fpsShown = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsEl.textContent = `${fpsShown.toFixed(0)} fps · ${renderer.info.render.triangles} △ · ${quality}`; }
    fpsEl.style.display = 'block';
  } else fpsEl.style.display = 'none';
}

function envShot() {
  const hide = [...game.players.map((p) => p.root), ...game.animals.map((a) => a.root), game.snow?.flakes, game.rain?.drops?.mesh, game.rain?.rip?.mesh].filter((o) => o?.visible);
  for (const o of hide) o.visible = false;
  captureEnv(renderer, scene, new THREE.Vector3(-2, 6, 3), null);
  for (const o of hide) o.visible = true;
}

// ---------- Start ----------
setTimeout(async () => {
  const t0 = performance.now();
  audio.preload();
  await Promise.all([loadPhotos(), loadBake()]);
  const tLoad = performance.now() - t0;
  game.build();
  game.grass = addGrass(scene, game.world);
  // Shader im Hintergrund übersetzen lassen (parallel auf mehreren Kernen), bevor zum ersten Mal gezeichnet wird
  const tS = performance.now();
  await warmup(renderer, scene, menuCam);
  hof.tShader = Math.round(performance.now() - tS);
  // Spiegelungen aus dem echten Zimmer statt Standard-Umgebung
  renderer.shadowMap.needsUpdate = true;
  captureEnv(renderer, scene, new THREE.Vector3(-2, 7, 3), 0.75);
  game.atmo = addAtmosphere(scene, sun.target.position.clone().sub(sun.position));
  game.day = new Daylight({ scene, sun, hemi, fill, world: game.world, atmo: game.atmo, envBase: scene.environmentIntensity });
  game.race = new Race(game);
  game.world.landscape.setOn(true);
  game.topMap = buildTopMap(renderer, scene, LOD.mobile ? 1024 : 2048);
  maskFromTop(game.topMap);
  // Handy: Kontaktschatten statt Schattenwurf für Kinder und Tiere, Schattenkarte nur selten neu
  if (LOD.mobile) { game.blobs = new BlobShadows(game, scene); hof.shadowEvery = 45; }
  game.ambient = new Ambient(game);
  if (!params.has('nosnow')) { game.snow = new Snow(game, scene); game.rain = new Rain(game, scene); }
  game.tracks = new Tracks(game, scene);
  game.nav = new Nav(game);
  setPlace(place);
  const osel = document.getElementById('osel');
  if (osel) osel.addEventListener('change', (e) => setPlace(e.target.value));
  setWeather(weather);
  if (game.rain?.on) { game.rain.k = 1; game.rain.wet = 1; }
  const wsel = document.getElementById('wsel');
  if (wsel) wsel.addEventListener('change', (e) => setWeather(e.target.value));
  const tsel = document.getElementById('tsel');
  if (tsel) { tsel.value = game.day.phase; tsel.addEventListener('change', (e) => { game.day.set(e.target.value); moodChanged(); }); }
  window.__buildMs = Math.round(performance.now() - t0);
  // Kinder gleich mitbauen, dann startet das Spiel ohne Ruckler
  buildGirl(LINDA); buildGirl(LOLLO);
  if (bake.rec) window.__bake = exportBake;
  closeBake();
  window.__bakeInfo = bake;
  console.log('Aufbau ms', window.__buildMs, 'laden', Math.round(tLoad), 'fertige Netze', bake.hit, 'live', bake.miss, 'ms', Math.round(bake.ms));
  setupViews();
  window.__ladezeit = Math.round(performance.now()); window.__ready = true;
  loading.classList.add('fertig');
  setTimeout(() => loading.classList.add('hidden'), 1300);
  menu.classList.remove('hidden');
  if (timer.locked) timer.showEnd();
  if (params.get('auto')) startGame(params.get('auto')); else startMenuShow();
  requestAnimationFrame(frame);
}, 50);
