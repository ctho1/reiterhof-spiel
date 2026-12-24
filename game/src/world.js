// Die Spielwelt: das Kinderzimmer mit dem Spielzeug-Reiterhof
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PhysicsWorld } from './physics.js';
import * as T from './textures.js';
import { SDFShape, meshShape, makeToyMaterial } from './sdf.js';
import { U as snowU } from './snow.js';
import { buildAnnex, ANNEX } from './meadow.js';
import { makeTree } from './trees.js';
import { Landscape } from './landscape.js';

// ---------- Materialien ----------
function std(o) { return new THREE.MeshStandardMaterial(o); }
function phys(o) { return new THREE.MeshPhysicalMaterial(o); }
function plastic(color, o = {}) { return phys({ color, roughness: o.rough ?? 0.38, clearcoat: o.cc ?? 0.5, clearcoatRoughness: 0.25, ...o.extra }); }

export function makeMaterials() {
  const M = {};
  const P = T.photoTex;
  const wood = (rep, color, rough, fallback, img = 'pine') => P(img) ? std({ map: P(img, rep), normalMap: P('pine_n', rep), normalScale: new THREE.Vector2(0.55, 0.55), color, roughness: rough }) : fallback();
  // Kiefer der echten Truhe / des Holzstalls, Laminat aus dem Reitstall
  M.pine = wood([1, 1 / 3], 0xffffff, 0.62, () => std({ map: T.woodTex('pine', { base: 0xf0d7ae, dark: 0xc4935a, freq: 0.09, knots: 4, seed: 3 }), roughness: 0.62 }), 'pinelight');
  M.pineDark = wood([0.8, 0.8 / 3], 0xf4e2c8, 0.6, () => std({ map: T.woodTex('pineD', { base: 0xe0b57e, dark: 0xa8733d, freq: 0.1, knots: 3, seed: 9 }), roughness: 0.6 }));
  M.chest = wood([0.7, 0.7 / 3], 0xffffff, 0.5, () => std({ map: T.woodTex('chest', { base: 0xebc797, dark: 0xb5824a, freq: 0.07, sharp: 2.5, knots: 5, seed: 17, planks: 3 }), roughness: 0.55 }));
  const lam = (rep, color) => P('laminate') ? std({ map: P('laminate', rep), normalMap: P('laminate_n', rep), normalScale: new THREE.Vector2(0.35, 0.35), color, roughness: 0.48 }) : std({ map: T.woodTex('lam', { base: 0xd8c3a0, dark: 0xb39b78, freq: 0.22, sharp: 2, knots: 0, seed: 5 }), roughness: 0.5 });
  M.laminate = lam([1.1, 2.2], 0xffffff);
  M.plywood = lam([0.9, 1.8], 0xfff8ee);
  M.sawdust = P('sawdust') ? std({ map: P('sawdust', [1, 0.5]), normalMap: P('sawdust_n', [1, 0.5]), normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.95 }) : std({ map: T.sawdustTex(), roughness: 0.95 });
  M.brick = P('brick') ? std({ map: P('brick', [0.42, 7]), roughness: 0.78 }) : std({ map: T.brickTex('orange'), roughness: 0.8 });
  M.pinkBrick = std({ map: T.brickTex('pink', { color: 0xe0559c, mortar: '#3b1530' }), roughness: 0.6 });
  M.lime = plastic(0xb8db4a);
  M.white = plastic(0xf4f4f0);
  M.teal = plastic(0x2f8a92);
  M.red = plastic(0x8c1f22);
  M.yellow = plastic(0xf3b31c);
  M.lightGreen = plastic(0x9ed34a);
  M.blueRoof = plastic(0x3a4db2);
  M.lightBlue = plastic(0xa9c9ee);
  M.black = plastic(0x1d1d22, { rough: 0.5 });
  M.metal = std({ color: 0xc9ccd2, metalness: 1, roughness: 0.28 });
  M.foam = std({ color: 0xf7f7f5, roughness: 1 });
  M.hay = std({ map: T.hayTex(), roughness: 0.9 });
  M.sand = std({ map: T.sandTex(), roughness: 0.95 });
  M.cobble = std({ map: T.cobbleTex(), roughness: 0.7 });
  M.soil = std({ color: 0x5a3b22, roughness: 1 });
  M.toyGreen = plastic(0x3e9a3a);
  M.orange = plastic(0xf08a1e);
  M.purple = plastic(0x7a3fb0);
  M.blue = plastic(0x2e6fd8);
  M.pink = plastic(0xf06aa8);
  M.carpet = P('carpet') ? std({ map: P('carpet', [22, 15]), normalMap: P('carpet_n', [22, 15]), normalScale: new THREE.Vector2(1.4, 1.4), roughness: 1, color: 0xe8e8ea })
    : std({ map: T.carpetTex(), bumpMap: T.carpetBump(), bumpScale: 2.5, roughness: 1, color: 0xffffff });
  M.wall = P('plaster') ? std({ normalMap: P('plaster_n', [9.7, 18]), normalScale: new THREE.Vector2(1.6, 1.6), color: 0xf4f1ea, roughness: 0.95 })
    : std({ color: 0xf3f1ec, roughness: 0.95, bumpMap: T.plasterTex(), bumpScale: 3 });
  M.ceiling = std({ color: 0xf6f5f2, roughness: 1 });
  M.base = std({ color: 0xffffff, roughness: 0.5 });
  M.water = waterMat();
  M.waterDeep = phys({ color: 0x1d5fae, roughness: 0.3, clearcoat: 0.6 });
  M.glassWin = std({ color: 0x24343e, roughness: 0.15, metalness: 0.3 });
  M.wire = std({ map: wireTex(), color: 0xd0d3d8, metalness: 0.6, roughness: 0.4, alphaTest: 0.5, side: THREE.DoubleSide });
  M.leather = phys({ color: 0x5a2e17, roughness: 0.45, clearcoat: 0.6 });
  M.stripeRW = std({ map: stripeTex('#ffffff', '#d8282d'), roughness: 0.45 });
  M.stripeYW = std({ map: stripeTex('#ffffff', '#f3b31c'), roughness: 0.45 });
  M.stripeBW = std({ map: stripeTex('#ffffff', '#2e6fd8'), roughness: 0.45 });
  return M;
}

// Wasser: kleine laufende Wellen, spiegelt den Himmel; bei Schnee friert es zu
export const waterU = { uWT: { value: 0 } };
function waterMat() {
  const m = phys({ color: 0x1f6f96, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.86, envMapIntensity: 1.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWT = waterU.uWT; sh.uniforms.uIce = snowU.uSnow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uWT, uIce;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor = mix(diffuseColor, vec4(.62, .80, .90, .96), uIce * .85);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec2 p = vWp.xz; float t = uWT; vec2 g = vec2(0.);
  for (int i = 0; i < 5; i++) { float fi = float(i), a = fi * 2.4 + .5; vec2 d = vec2(cos(a), sin(a)); float k = 3.1 + fi * 2.3; g += d * cos(dot(p, d) * k + t * (1.1 + fi * .35) + sin(dot(p, d.yx) * 1.7 + fi)) * (.075 / (1. + fi * .35)); }
  g *= 1.0 - uIce * .93; vec3 wn = normalize(vec3(-g.x, 1., -g.y)); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'water1';
  m.userData.uniforms = waterU; // keine Schneedecke darauf
  return m;
}

function wireTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = '#ffffff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath(); g.stroke();
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 64); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function stripeTex(a, b) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(i * 32, 0, 32, 16); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// zufaelliger, aber fester Versatz der Texturkoordinaten je Bauteil
function offsetUV(geo, seed) {
  const fr = (v) => v - Math.floor(v);
  const du = fr(Math.sin(seed * 12.9898) * 43758.5453), dv = fr(Math.sin(seed * 78.233) * 12543.1234);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
}

// Texturkoordinaten aus Projektion nach dominanter Normale (Maserung laengs)
function projectUV(geo, scale = 1, grainLong = true) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const size = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z];
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    let A, B;
    if (n[0] >= n[1] && n[0] >= n[2]) { A = 2; B = 1; }
    else if (n[1] >= n[2]) { A = 0; B = 2; }
    else { A = 0; B = 1; }
    // v entlang der laengeren Achse
    if (grainLong && size[A] > size[B]) { const t = A; A = B; B = t; }
    uv[i * 2] = p[A] / scale;
    uv[i * 2 + 1] = p[B] / scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// ---------- Baukasten ----------
export class Builder {
  constructor(scene, physics, M) {
    this.scene = scene; this.phys = physics; this.M = M;
    this.batches = new Map();
  }
  // Teile, die nur zum Kinderzimmer gehören (tag 'room'), lassen sich später gemeinsam ausblenden
  tagged(t) { return (this.tags ??= {})[t] ??= []; }
  addGeo(geo, mat, matrix, o = {}) {
    const g = geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) projectUV(g, 1);
    const ng = g.index ? g.toNonIndexed() : g;
    const key = mat.uuid + (o.shadow === false ? 'n' : 's') + (this.tag ?? '');
    let b = this.batches.get(key);
    if (!b) { b = { mat, geos: [], shadow: o.shadow !== false, tag: this.tag }; this.batches.set(key, b); }
    b.geos.push(ng);
  }
  mtx(x, y, z, rot = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, rot, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    return m;
  }
  // Quader: Mittelpunkt unten (y = Unterkante)
  box(w, h, d, x, y, z, mat, o = {}) {
    const r = Math.min(o.round ?? 0.03, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const geo = r > 0.004 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
    projectUV(geo, o.uv ?? 1.6, o.grain ?? true);
    offsetUV(geo, x * 1.7 + z * 0.9 + y * 2.3);
    geo.translate(0, h / 2, 0);
    this.addGeo(geo, mat, this.mtx(x, y, z, o.rot ?? 0), o);
    let col = null;
    if (o.collide !== false) {
      col = this.phys.box(x, z, w / 2, d / 2, y, y + h, o.rot ?? 0);
      if (o.walkable === false) col.walkable = false;
      if (o.noCam) col.noCam = true;
    }
    return col;
  }
  cyl(rt, rb, h, x, y, z, mat, o = {}) {
    const geo = new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 16, 1, o.open ?? false);
    projectUV(geo, o.uv ?? 1);
    geo.translate(0, h / 2, 0);
    this.addGeo(geo, mat, this.mtx(x, y, z, o.rot ?? 0, o.rx ?? 0, o.rz ?? 0), o);
    if (o.collide) this.phys.box(x, z, Math.max(rt, rb), Math.max(rt, rb), y, y + h, 0);
  }
  // Stange zwischen zwei Punkten
  rod(a, b, r, mat, o = {}) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    const geo = new THREE.CylinderGeometry(r, r, len, o.seg ?? 10);
    if (o.uvLen) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len / o.uvLen);
      // Streifen laufen entlang der Stange
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u); }
    }
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    const m = new THREE.Matrix4().compose(va.clone().add(vb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    if (!o.uvLen) projectUV(geo, 1);
    this.addGeo(geo, mat, m, o);
  }
  mesh(geo, mat, x, y, z, rot = 0, o = {}) {
    this.addGeo(geo, mat, this.mtx(x, y, z, rot, o.rx ?? 0, o.rz ?? 0), o);
  }
  flush() {
    for (const b of this.batches.values()) {
      const geo = mergeGeometries(b.geos, false);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, b.mat);
      mesh.castShadow = b.shadow;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      if (b.tag) this.tagged(b.tag).push(mesh);
    }
    this.batches.clear();
  }
}

// ---------- Sonnenblumen aus SDF (Bäume und Büsche: trees.js) ----------
const treeCache = {};
function toyTree(kind, seed) {
  const key = kind + seed;
  if (treeCache[key]) return treeCache[key];
  const s = new SDFShape();
  const r = T.rng(seed);
  if (kind === 'sunflower') {
    s.add({ t: 'cap', a: [0, 0, 0], b: [0, 1.4, 0.05], r: 0.04, k: 0, color: 0x4c9a2e });
    s.add({ t: 'ell', c: [0.12, 0.7, 0], r: [0.15, 0.03, 0.08], rot: [0, 0, 0.4], k: 0.03, color: 0x4c9a2e });
    s.add({ t: 'cyl', c: [0, 1.5, 0.1], r: 0.15, h: 0.03, rb: 0.02, k: 0.02, color: 0x5a3214 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s.add({ t: 'ell', c: [Math.cos(a) * 0.24, 1.5 + Math.sin(a) * 0.24, 0.08], r: [0.07, 0.07, 0.02], rot: [0, 0, a], k: 0.02, color: 0xffc81f });
    }
  }
  const geo = meshShape(s, { cell: 0.025, skin: false });
  treeCache[key] = geo;
  return geo;
}
const toyMatStatic = () => makeToyMaterial({ roughness: 0.5, clearcoat: 0.3, hairStreak: 0 });

// ============================================================
export function buildWorld(scene) {
  const M = makeMaterials();
  const physics = new PhysicsWorld({ minX: -33.6, maxX: ANNEX.x1 - 0.4, minZ: -19.6, maxZ: 25.6 });
  const B = new Builder(scene, physics, M);
  const W = {
    M, physics, builder: B,
    stations: [], doors: [], zones: {}, horseshoes: [], jumps: [], waterSurfaces: [], manureSpots: [],
    spawn: [new THREE.Vector3(-1, 0, 7), new THREE.Vector3(1, 0, 7)],
    signs: [], animated: [], climbSpots: [],
  };
  const station = (type, x, y, z, r = 1.3, label) => W.stations.push({ type, pos: new THREE.Vector3(x, y, z), r, label });

  // ---------- Zimmer (nur in der Umgebung „Kinderzimmer“ sichtbar) ----------
  B.tag = 'room';
  const room = (o) => { scene.add(o); B.tagged('room').push(o); };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(68, 46), M.carpet);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 3);
  floor.receiveShadow = true; room(floor);
  const wallMat = M.wall;
  const wallBack = new THREE.Mesh(new THREE.PlaneGeometry(68, 32), wallMat);
  wallBack.position.set(0, 16, -20); wallBack.receiveShadow = true; room(wallBack);
  const wallSide = wallMat.normalMap ? wallMat.clone() : wallMat;
  if (wallMat.normalMap) { wallSide.normalMap = wallMat.normalMap.clone(); wallSide.normalMap.repeat.set(6.6, 18); }
  const wallLeft = new THREE.Mesh(new THREE.PlaneGeometry(46, 32), wallSide);
  wallLeft.rotation.y = Math.PI / 2; wallLeft.position.set(-34, 16, 3); wallLeft.receiveShadow = true; room(wallLeft);
  // rechts geht das Zimmer weiter (meadow.js)
  const wallFront = new THREE.Mesh(new THREE.PlaneGeometry(68, 32), wallMat);
  wallFront.rotation.y = Math.PI; wallFront.position.set(0, 16, 26); wallFront.receiveShadow = true; room(wallFront);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(68, 46), M.ceiling);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 32, 3); room(ceil);
  // Fussleisten
  B.box(68, 0.7, 0.15, 0, 0, -19.93, M.base, { collide: false, round: 0.02 });
  B.box(0.15, 0.7, 46, -33.93, 0, 3, M.base, { collide: false, round: 0.02 });
  B.box(68, 0.7, 0.15, 0, 0, 25.93, M.base, { collide: false, round: 0.02 });
  // Fenster links (Tageslicht)
  const winGlow = new THREE.Mesh(new THREE.PlaneGeometry(16, 12), new THREE.MeshBasicMaterial({ color: 0xeaf4ff }));
  winGlow.rotation.y = Math.PI / 2; winGlow.position.set(-33.95, 15, 4); room(winGlow);
  W.winGlow = winGlow;
  B.box(0.4, 0.5, 17, -33.8, 8.75, 4, M.white, { collide: false });
  B.box(0.4, 0.5, 17, -33.8, 21, 4, M.white, { collide: false });
  B.box(0.4, 12, 0.5, -33.8, 9, -4.25, M.white, { collide: false });
  B.box(0.4, 12, 0.5, -33.8, 9, 12.25, M.white, { collide: false });
  B.box(0.4, 12, 0.3, -33.8, 9, 4, M.white, { collide: false });
  B.box(1.2, 0.3, 17.5, -33.4, 8.5, 4, M.white, { collide: false });
  // Vorhaenge
  const curtainMat = std({ color: 0xf3ead2, roughness: 0.95, side: THREE.DoubleSide });
  for (const cz of [-6.5, 14.5]) {
    const geo = new THREE.PlaneGeometry(4, 22, 24, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 4) * 0.25);
    geo.computeVertexNormals();
    const cm = new THREE.Mesh(geo, curtainMat);
    cm.rotation.y = Math.PI / 2; cm.position.set(-33.4, 17, cz); cm.castShadow = true; room(cm);
  }
  // Steckdose + Kabel (wie auf dem Foto)
  B.box(1.1, 1.1, 0.25, 12.2, 1.4, -19.85, M.white, { collide: false, round: 0.12 });
  for (const sx of [-0.18, 0.18]) B.cyl(0.07, 0.07, 0.1, 12.2 + sx, 1.95, -19.72, M.black, { rx: Math.PI / 2 });
  const cable = new THREE.CatmullRomCurve3([new THREE.Vector3(12.2, 1.95, -19.6), new THREE.Vector3(12.8, 1.2, -19.3), new THREE.Vector3(13.2, 0.1, -18.9), new THREE.Vector3(14.5, 0.06, -12), new THREE.Vector3(19, 0.06, -10.5)]);
  B.addGeo(new THREE.TubeGeometry(cable, 60, 0.07, 8), plastic(0xbdbdbd), null);
  // Whiteboard
  B.box(11, 5.5, 0.2, -4, 6, -19.85, M.metal, { collide: false, round: 0.08 });
  const wb = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 5.1), std({ map: T.textTex('Linda  &  Lollo\n♥ Reiterhof ♥', { w: 1024, h: 512, bg: '#fbfbfb', color: '#c2185b', size: 120, weight: 'normal' }), roughness: 0.25 }));
  wb.position.set(-4, 8.75, -19.73); room(wb);

  B.tag = null;

  // ---------- Grosse Holztruhe + Bausteine ----------
  B.box(6.6, 3.6, 7.3, -30.5, 0, -16.15, M.chest, { round: 0.08, uv: 3 });
  B.box(6.8, 0.25, 7.5, -30.5, 3.6, -16.15, M.pineDark, { round: 0.06, uv: 3 });
  B.box(1.5, 0.5, 0.15, -30.5, 2.6, -12.45, M.metal, { collide: false });
  const blocks = [[-26.2, -8.7, 0.9, M.red], [-27.6, -10.0, 1.8, M.blue], [-28.9, -11.3, 2.7, M.yellow]];
  for (const [x, z, h, m] of blocks) B.box(1.3, h, 1.3, x, 0, z, m, { round: 0.08 });
  W.horseshoes.push([-30.5, 3.85, -16.5]);
  // Spielzeugkiste
  B.box(3, 1.8, 2, -31.5, 0, 20, M.blue, { round: 0.1 });
  B.box(3.1, 0.2, 2.1, -31.5, 1.8, 20, M.yellow, { round: 0.08 });

  // ---------- Spielmatte ----------
  const MAT = { x0: -12, x1: 18, z0: -9.4, z1: 12 };
  const mw = MAT.x1 - MAT.x0, md = MAT.z1 - MAT.z0;
  const toUV = (x, z) => [(x - MAT.x0) / mw, (z - MAT.z0) / md];
  const paths = [
    { w: 0.06, pts: [[0.45, 1.02], [0.44, 0.8], [0.36, 0.6], [0.32, 0.4], [0.36, 0.2], [0.36, -0.02]] },
    { w: 0.055, pts: [[0.6, 1.02], [0.57, 0.8], [0.48, 0.6], [0.43, 0.4], [0.46, 0.2], [0.5, -0.02]] },
    { w: 0.045, pts: [[0.32, 0.4], [0.2, 0.42], [0.08, 0.5], [-0.02, 0.55]] },
  ];
  const matData = T.playMatTex(paths, (g, w, h, r) => {
    // (Platz fuer Druck-Details)
  });
  const matN = T.photoTex('matgrass_n', [mw / 2.4, md / 2.4]);
  const matMesh = new THREE.Mesh(new THREE.PlaneGeometry(mw, md), std({ map: matData.texture, roughness: 0.92, ...(matN ? { normalMap: matN, normalScale: new THREE.Vector2(0.9, 0.9) } : {}) }));
  matMesh.rotation.x = -Math.PI / 2; matMesh.position.set((MAT.x0 + MAT.x1) / 2, 0.025, (MAT.z0 + MAT.z1) / 2);
  matMesh.receiveShadow = true; scene.add(matMesh); (W.indoor ??= []).push(matMesh);
  // lila Einfassung des Spielteppichs: nur im Kinderzimmer
  for (const [w, d, x, z] of [[mw, 0.28, 0, -md / 2 + 0.14], [mw, 0.28, 0, md / 2 - 0.14], [0.28, md, -mw / 2 + 0.14, 0], [0.28, md, mw / 2 - 0.14, 0]]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std({ color: 0x5b2a86, roughness: 0.95 }));
    e.rotation.x = -Math.PI / 2; e.position.set((MAT.x0 + MAT.x1) / 2 + x, 0.03, (MAT.z0 + MAT.z1) / 2 + z); e.receiveShadow = true; scene.add(e); (W.matEdge ??= []).push(e);
  }
  W.mat = { ...MAT, colorAt: (x, z) => { const [u, v] = toUV(x, z); return matData.colorAt(u, v); }, isGrass: (x, z) => { const [u, v] = toUV(x, z); return u > 0.003 && u < 0.997 && v > 0.003 && v < 0.997 && matData.isGrass(u, v); } };

  // Waschplatz (Pflaster)
  B.box(6.5, 0.06, 5.5, -7.8, 0, 8.2, M.cobble, { collide: false, round: 0.02, uv: 2.2 });
  B.box(0.25, 1.4, 0.25, -10.6, 0, 6, M.pineDark, {});
  B.cyl(0.07, 0.07, 1.6, -10.4, 0.2, 6, M.lightGreen, { rx: 0 });
  station('water', -10.2, 0, 6.2, 1.6, 'Wasserschlauch');
  station('brush', -5, 0, 10.6, 1.5, 'Putzkorb');
  // Führstricke am Pfosten neben dem Waschplatz
  B.box(0.22, 1.5, 0.22, -10.75, 0, 9.9, M.pineDark, { round: 0.04 });
  W.leadHooks = (W.leadHooks || []).concat([{ x: -10.62, y: 1.25, z: 9.9, rot: Math.PI / 2 }, { x: -10.62, y: 0.95, z: 9.9, rot: Math.PI / 2 }]);
  station('lead', -10.1, 0, 9.9, 1.2, 'Führstricke');
  // Putzkorb
  B.cyl(0.55, 0.45, 0.45, -5, 0, 10.6, plastic(0xd9a35a, { rough: 0.8 }), { seg: 20, collide: true });
  for (let i = 0; i < 4; i++) B.box(0.35, 0.14, 0.18, -5.2 + i * 0.13, 0.45, 10.5 + (i % 2) * 0.15, [M.blue, M.pink, M.yellow, M.purple][i], { collide: false, rot: i, round: 0.05 });

  // Rosenbogen
  for (const sx of [-1, 1]) B.box(0.22, 2.4, 0.22, -5.5 + sx * 1.1, 0, -1.5, M.pineDark, {});
  const arch = new THREE.TorusGeometry(1.1, 0.12, 10, 24, Math.PI);
  B.mesh(arch, M.pineDark, -5.5, 2.4, -1.5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 11) * Math.PI;
    B.mesh(new THREE.SphereGeometry(0.16, 10, 8), i % 3 ? M.toyGreen : M.pink, -5.5 + Math.cos(a) * 1.1, 2.4 + Math.sin(a) * 1.1, -1.5 + (i % 2 - 0.5) * 0.15);
  }
  // Wegweiser
  B.box(0.18, 2.6, 0.18, 1.5, 0, -1.2, M.pineDark, {});
  const signs = [['Reitstall ▲', 0.3, 0x5b3a1f], ['Koppel ▶', -0.9, 0x2e6b2e], ['◀ Reitplatz', 2.3, 0x7a3fb0], ['Weite Wiese ▼', -0.4, 0x3f7a2c]];
  signs.forEach(([txt, rot, col], i) => {
    const m = std({ map: T.textTex(txt, { w: 512, h: 128, bg: '#fff8e8', color: '#' + new THREE.Color(col).getHexString(), size: 64, border: '#' + new THREE.Color(col).getHexString() }), roughness: 0.6 });
    const sign = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.4, 0.06, 2, 0.02), [M.pine, M.pine, M.pine, M.pine, m, m]);
    sign.position.set(1.5, 2.3 - i * 0.45, -1.2); sign.rotation.y = rot;
    sign.translateX(0.7);
    sign.castShadow = true; scene.add(sign);
  });
  // Bank
  B.box(2.2, 0.12, 0.7, -1.5, 0.55, 10.8, M.pine, { collide: false });
  for (const sx of [-0.9, 0.9]) B.box(0.15, 0.55, 0.6, -1.5 + sx, 0, 10.8, M.pineDark, { collide: false });
  physics.box(-1.5, 10.8, 1.1, 0.35, 0, 0.67);

  // ---------- Holzstall (Kiefer) ----------
  buildHolzstall(W, B, M, station);
  // ---------- Reitstall ----------
  buildReitstall(W, B, M, station, scene);
  // ---------- Clubhaus ----------
  buildClubhaus(W, B, M, station, scene);
  // ---------- Rosa Fohlenstall ----------
  {
    const x0 = 14, x1 = 18.6, z0 = -19.6, z1 = -16.2, h = 1.5;
    B.box(x1 - x0, h, 0.18, (x0 + x1) / 2, 0, z0 + 0.09, M.pinkBrick, { uv: 1.5 });
    B.box(0.18, h, z1 - z0, x0 + 0.09, 0, (z0 + z1) / 2, M.pinkBrick, { uv: 1.5 });
    B.box(0.18, h, z1 - z0, x1 - 0.09, 0, (z0 + z1) / 2, M.pinkBrick, { uv: 1.5 });
    B.box(2.4, h, 0.18, x0 + 1.2, 0, z1 - 0.09, M.pinkBrick, { uv: 1.5 });
    B.box(x1 - x0 - 0.3, 0.02, z1 - z0 - 0.3, (x0 + x1) / 2, 0, (z0 + z1) / 2, M.sawdust, { collide: false, round: 0, uv: 2 });
    B.box(0.6, 0.35, 0.5, x1 - 0.6, 0, z0 + 0.5, M.white, { collide: true, round: 0.08 });
    W.zones.pink = { x0: x0 + 0.5, x1: x1 - 0.5, z0: z0 + 0.5, z1: z1 - 0.5 };
    W.manureSpots.push([16.8, -18.3]);
  }
  // ---------- Teichgarten ----------
  buildPond(W, B, M, station, scene);
  // ---------- Koppel ----------
  buildPaddock(W, B, M, station, scene);
  // ---------- Reitplatz mit Parcours ----------
  buildArena(W, B, M, scene);
  // ---------- Fohlenweide (Balken) ----------
  {
    const x0 = 21, x1 = 32.6, z0 = -7.5, z1 = 8.5;
    const beam = (x, z, len, rot) => B.box(len, 0.5, 0.45, x, 0, z, M.pine, { rot, uv: 2 });
    beam((x0 + x1) / 2, z0, x1 - x0, 0);
    beam((x0 + x1) / 2, z1, x1 - x0, 0);
    beam(x0, (z0 + z1) / 2, z1 - z0 + 0.45, Math.PI / 2);
    beam(x1, (z0 + z1) / 2, z1 - z0 + 0.45, Math.PI / 2);
    W.zones.foals = { x0: x0 + 1, x1: x1 - 1, z0: z0 + 1, z1: z1 - 1 };
    B.box(1.6, 0.5, 0.6, 30, 0, 6.5, M.white, { round: 0.1 });
    const tw = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.4), M.water); tw.position.set(30, 0.45, 6.5); scene.add(tw);
    station('water', 30, 0, 6.5, 1.5, 'Tränke');
    // Heu
    hayBale(B, M, 23, -5.8, 0.3);
    station('hay', 23, 0, -5.8, 1.5, 'Heu');
  }
  // ---------- Huehnerhof ----------
  {
    const x0 = 20, x1 = 28, z0 = 12, z1 = 19;
    const fh = 0.6;
    const wireSide = (x, z, len, rot) => {
      B.box(len, fh, 0.05, x, 0, z, M.wire, { rot, collide: true, round: 0, shadow: false, uv: 0.22 });
    };
    wireSide((x0 + x1) / 2, z1, x1 - x0, 0);
    wireSide(x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2);
    wireSide(x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2);
    wireSide(x0 + 2, z0, 4, 0);
    wireSide(x1 - 1.5, z0, 3, 0);
    for (let x = x0; x <= x1; x += 2) for (const z of [z0, z1]) B.box(0.12, 0.75, 0.12, x, 0, z, M.pineDark, { collide: false });
    // Huehnerhaus
    B.box(2.6, 1.3, 2, 26, 0, 17.5, M.pine, { uv: 1.2 });
    for (const sx of [-1, 1]) {
      const rg = new RoundedBoxGeometry(3.0, 0.12, 1.45, 2, 0.04);
      rg.rotateX(sx * 0.62);
      B.mesh(rg, M.red, 26, 1.3 + 0.42, 17.5 + sx * 0.55);
    }
    const gable = new THREE.Shape([new THREE.Vector2(-1.0, 0), new THREE.Vector2(1.0, 0), new THREE.Vector2(0, 0.75)]);
    const gg = new THREE.ExtrudeGeometry(gable, { depth: 2.5, bevelEnabled: false });
    gg.rotateY(Math.PI / 2); gg.translate(-1.25, 0, 0);
    projectUV(gg, 1.2);
    B.mesh(gg, M.pine, 26, 1.3, 17.5);
    physics.box(26, 17.5, 1.4, 1.1, 1.3, 1.75);
    // Stroh im Auslauf & Futtertrog
    B.box(x1 - x0 - 0.4, 0.03, z1 - z0 - 0.4, (x0 + x1) / 2, 0, (z0 + z1) / 2, M.sand, { collide: false, round: 0, uv: 2 });
    B.box(1.4, 0.25, 0.4, 22.5, 0, 18.3, M.pineDark, { collide: false });
    B.box(0.6, 0.6, 0.6, 21, 0, 17.8, M.hay, { round: 0.08 });
    B.box(0.6, 0.7, 0.05, 26, 0, 16.48, M.black, { collide: false, round: 0 });
    W.zones.chickens = { x0: x0 + 0.8, x1: x1 - 0.8, z0: z0 + 0.8, z1: z1 - 0.8 };
    station('grain', 19, 0, 13.5, 1.5, 'Körnersack');
    B.cyl(0.45, 0.4, 0.9, 19, 0, 13.5, std({ color: 0xd8c59a, roughness: 0.95 }), { collide: true });
    B.cyl(0.42, 0.42, 0.06, 19, 0.88, 13.5, std({ color: 0xe8b54a, roughness: 0.9 }));
    W.horseshoes.push([26, 2.05, 17.5]);
  }
  // ---------- Kaninchengehege ----------
  // (steht neben dem Hühnerhof: Dort ist Platz, und der Weg an der Koppel vorbei bleibt frei)
  {
    const x0 = 28.0, x1 = 32.4, z0 = 14.2, z1 = 17.6;
    const fh = 0.5, side = (w, d, x, z) => B.box(w, fh, d, x, 0, z, M.wire, { round: 0, shadow: false, uv: 0.22 });
    side(x1 - x0, 0.05, (x0 + x1) / 2, z0); side(x1 - x0, 0.05, (x0 + x1) / 2, z1); side(0.05, z1 - z0, x1, (z0 + z1) / 2);
    for (const [px, pz] of [[x0 + 0.1, z0], [x0 + 0.1, z1], [(x0 + x1) / 2, z0], [(x0 + x1) / 2, z1], [x1, z0], [x1, z1], [x1, (z0 + z1) / 2]]) { B.box(0.1, 0.62, 0.1, px, 0, pz, M.pineDark, { collide: false }); B.box(0.14, 0.05, 0.14, px, 0.62, pz, M.red, { collide: false }); }
    B.box(1.4, 0.8, 1, x1 - 0.95, 0, z1 - 0.75, M.pine, { uv: 1 });
    B.box(1.6, 0.1, 1.2, x1 - 0.95, 0.8, z1 - 0.75, M.red, {});
    B.box(0.34, 0.36, 0.03, x1 - 1.2, 0, z1 - 1.26, M.black, { collide: false, round: 0 });
    B.box(0.5, 0.12, 0.3, x0 + 0.7, 0, z0 + 0.6, M.pineDark, { collide: false });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), std({ map: T.textTex('🥕 Kaninchen', { w: 512, h: 144, size: 70, bg: '#fff8e8', color: '#b0561a', border: '#b0561a' }), roughness: 0.6, side: THREE.DoubleSide }));
    sign.position.set((x0 + x1) / 2, 0.95, z0 - 0.02); sign.rotation.y = Math.PI; scene.add(sign);
    for (const s of [-0.6, 0.6]) B.box(0.06, 1.0, 0.06, (x0 + x1) / 2 + s, 0, z0, M.pineDark, { collide: false });
    W.zones.rabbits = { x0: x0 + 0.4, x1: x1 - 0.4, z0: z0 + 0.4, z1: z1 - 0.4 };
  }
  // ---------- Futterstation am Reitstall ----------
  const crates = [[-6.5, 'carrot', 0xf08a1e], [-5.2, 'apple', 0xd8282d], [-3.9, 'carrot', 0xf3b31c]];
  for (const [x, type, col] of crates) {
    crate(B, M, plastic(col), x, -9.1);
    station(type, x, 0, -9.1, 1.1, type === 'carrot' ? 'Karotten' : 'Äpfel');
    fillCrate(scene, type, x, -9.1);
  }
  // Hundenapf & Transportbox
  B.cyl(0.35, 0.28, 0.18, -8.5, 0, -8.9, plastic(0xf06aa8), {});
  B.cyl(0.26, 0.26, 0.04, -8.5, 0.14, -8.9, std({ color: 0xe8b54a, roughness: 0.9 }));
  B.box(1.4, 1.0, 1.0, -10.2, 0, -8.8, plastic(0x4fb8d8), { round: 0.15 });
  B.box(0.7, 0.6, 0.05, -10.2, 0.2, -8.28, M.wire, { collide: false, round: 0, uv: 0.15 });
  // Mistgabeln + Schubkarre vor dem Holzstall
  station('fork', -13.2, 0, -5.2, 1.4, 'Mistgabel');
  B.box(0.15, 2.2, 1.6, -13.6, 0, -5.2, M.pineDark, { round: 0.03 });
  for (let i = 0; i < 2; i++) {
    B.rod([-13.45, 0.3, -5.6 + i * 0.7], [-13.45, 1.9, -5.6 + i * 0.7], 0.03, M.pine);
    B.box(0.06, 0.4, 0.35, -13.45, 0.05, -5.6 + i * 0.7, M.metal, { collide: false, round: 0 });
  }
  // Schubkarre
  B.box(1.2, 0.5, 0.9, -12.2, 0.35, -2.8, plastic(0x2f9a4a), { round: 0.12 });
  B.cyl(0.22, 0.22, 0.12, -11.4, 0.0, -2.8, M.black, { rz: Math.PI / 2 });
  // Heu-Lager
  hayBale(B, M, -13.6, -1.2, 0);
  hayBale(B, M, -13.6, 0.3, 0);
  hayBale(B, M, -13.6, -0.45, 0, 0.6);
  station('hay', -13.4, 0, -0.5, 1.6, 'Heu');

  // Bausteine/Deko auf dem Teppich
  B.box(1, 1, 1, 30, 0, 20, M.red, { round: 0.1 });
  B.box(1, 1, 1, 31.2, 0, 20.2, M.yellow, { round: 0.1 });
  B.box(1, 1, 1, 30.6, 1, 20.1, M.blue, { round: 0.1 });

  // ---------- Nebenraum: Wiese, Galoppierfeld, Spielplatz ----------
  buildAnnex({ W, B, M, scene, station, toyTree, toyMat: toyMatStatic(), hayBale, ladder, plastic, std });

  B.flush();
  W.room = B.tagged('room');
  W.landscape = new Landscape(scene, W);
  W.MAT = MAT;
  return W;
}

function hayBale(B, M, x, z, rot = 0, y = 0) {
  B.box(1.4, 0.6, 0.8, x, y, z, M.hay, { rot, round: 0.08, uv: 1 });
  for (const o of [-0.35, 0.35]) B.box(0.04, 0.62, 0.82, x + Math.cos(rot) * o, y, z - Math.sin(rot) * o, std({ color: 0xc23b2a, roughness: 0.7 }), { rot, collide: false, round: 0 });
}

function crate(B, M, mat, x, z) {
  B.box(1.1, 0.12, 0.8, x, 0, z, mat, { round: 0.04, collide: false });
  for (const sx of [-1, 1]) B.box(0.08, 0.55, 0.8, x + sx * 0.51, 0, z, mat, { round: 0.03, collide: false });
  for (const sz of [-1, 1]) B.box(1.1, 0.55, 0.08, x, 0, z + sz * 0.36, mat, { round: 0.03, collide: false });
  B.phys.box(x, z, 0.55, 0.4, 0, 0.55);
}

function fillCrate(scene, type, x, z) {
  const g = new THREE.Group();
  if (type === 'carrot') {
    const geo = new THREE.ConeGeometry(0.06, 0.38, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0xf07a12, roughness: 0.5 });
    const leaf = new THREE.MeshStandardMaterial({ color: 0x3f9a2e });
    for (let i = 0; i < 10; i++) {
      const c = new THREE.Mesh(geo, mat);
      c.position.set((i % 5) * 0.18 - 0.36, 0.45, Math.floor(i / 5) * 0.26 - 0.13);
      c.rotation.set(Math.PI / 2, 0, (i * 1.3) % 3);
      c.castShadow = true;
      g.add(c);
      const l = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), leaf);
      l.position.copy(c.position).add(new THREE.Vector3(0, 0.0, -0.22).applyEuler(new THREE.Euler(0, (i * 1.3) % 3, 0)));
      g.add(l);
    }
  } else {
    const geo = new THREE.SphereGeometry(0.11, 14, 10);
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xd5262a, roughness: 0.25, clearcoat: 0.8 });
    for (let i = 0; i < 12; i++) {
      const a = new THREE.Mesh(geo, mat);
      a.position.set((i % 4) * 0.22 - 0.33, 0.45 + (i > 7 ? 0.1 : 0), Math.floor(i / 4) % 2 * 0.22 - 0.11);
      a.castShadow = true;
      g.add(a);
    }
  }
  g.position.set(x, 0, z);
  scene.add(g);
}

// ============================================================
function slidingDoor(W, B, M, scene, o) {
  // o: {x,z, len, h, axis:'x'|'z', openDir, mat, y0}
  const geo = new RoundedBoxGeometry(o.axis === 'x' ? o.len : 0.1, o.h, o.axis === 'x' ? 0.1 : o.len, 2, 0.03);
  projectUV(geo, 1.4);
  const mesh = new THREE.Mesh(geo, o.mat);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const y0 = o.y0 ?? 0.12;
  mesh.position.set(o.x, y0 + o.h / 2, o.z);
  scene.add(mesh);
  // Aufkleber
  if (o.sticker) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshStandardMaterial({ color: o.sticker, roughness: 0.4 }));
    if (o.axis === 'x') { st.position.set(0, o.h * 0.25, (o.face ?? 1) * 0.056); if ((o.face ?? 1) < 0) st.rotation.y = Math.PI; }
    else { st.rotation.y = (o.face ?? 1) * Math.PI / 2; st.position.set((o.face ?? 1) * 0.056, o.h * 0.25, 0); }
    mesh.add(st);
  }
  const col = W.physics.box(o.x, o.z, o.axis === 'x' ? o.len / 2 : 0.06, o.axis === 'x' ? 0.06 : o.len / 2, 0, y0 + o.h, 0);
  col.walkable = false;
  const door = {
    mesh, col, open: false, t: 0,
    closed: new THREE.Vector3(o.x, y0 + o.h / 2, o.z),
    opened: new THREE.Vector3(o.x + (o.axis === 'x' ? o.openDir * o.len * 0.95 : 0), y0 + o.h / 2, o.z + (o.axis === 'z' ? o.openDir * o.len * 0.95 : 0)),
    pos: new THREE.Vector3(o.x, 0, o.z),
    label: 'Tür',
  };
  W.doors.push(door);
  return door;
}

function buildHolzstall(W, B, M, station) {
  const scene = B.scene;
  const xL = -25.2, xR = -14.8, zB = -19.6, zF = -4.6;
  const aL = -21.6, aR = -18.4;
  const H = 2.3, t = 0.22, ph = 1.75;
  // Aussenwaende
  B.box(xR - xL, H, t, (xL + xR) / 2, 0, zB + t / 2, M.pine, { uv: 2.5 });
  B.box(t, H, zF - zB, xL + t / 2, 0, (zB + zF) / 2, M.pine, { uv: 2.5 });
  B.box(t, H, zF - zB, xR - t / 2, 0, (zB + zF) / 2, M.pine, { uv: 2.5 });
  B.box(aL - xL, H, t, (xL + aL) / 2, 0, zF - t / 2, M.pine, { uv: 2.5 });
  B.box(xR - aR, H, t, (aR + xR) / 2, 0, zF - t / 2, M.pine, { uv: 2.5 });
  // Boden
  B.box(xR - xL, 0.06, zF - zB, (xL + xR) / 2, 0, (zB + zF) / 2, M.plywood, { collide: false, round: 0.01, uv: 3 });
  // Aufkleber hinten (rund, wie Foto)
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.35, 32), new THREE.MeshStandardMaterial({ map: T.textTex('★', { w: 128, h: 128, bg: '#3a2a6a', color: '#ffffff', size: 90 }) }));
  badge.position.set(-20, 1.6, zB + t + 0.01); scene.add(badge);
  const boxLen = (zF - zB) / 5;
  const names = ['Blitz', 'Luna', '', 'Domino', '', 'Rabe', '', 'Tupfen', 'Sternchen', ''];
  W.zones.holz = [];
  const stickers = [0x7a3fb0, 0x7a3fb0, 0x2e6fd8, 0xf06aa8, 0x7a3fb0];
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? xL + t : aR, x1 = side < 0 ? aL : xR - t;
    const front = side < 0 ? aL : aR;
    for (let i = 0; i < 5; i++) {
      const z0 = zB + i * boxLen, z1 = z0 + boxLen;
      // Trennwand
      if (i > 0) B.box(x1 - x0, ph, 0.14, (x0 + x1) / 2, 0, z0, M.pine, { uv: 2 });
      // Saegespaene
      B.box(x1 - x0 - 0.1, 0.03, boxLen - 0.2, (x0 + x1) / 2, 0.06, (z0 + z1) / 2, M.sawdust, { collide: false, round: 0, uv: 2.2 });
      // Front: fester Teil + Schiebetuer
      const fixedLen = boxLen * 0.45;
      const fz = side < 0 ? z0 + fixedLen / 2 : z1 - fixedLen / 2;
      B.box(0.14, ph, fixedLen, front, 0, fz, M.pine, { uv: 2 });
      // Gitterstaebe oben auf festem Teil
      const doorLen = boxLen - fixedLen;
      const dz = side < 0 ? z1 - doorLen / 2 : z0 + doorLen / 2;
      const isTack = side < 0 && i === 4;
      let door = null;
      if (!isTack) {
        door = slidingDoor(W, B, M, scene, { x: front + side * -0.14, z: dz, len: doorLen, h: 1.4, axis: 'z', openDir: side < 0 ? -1 : 1, mat: M.plywood, sticker: stickers[i], face: side < 0 ? 1 : -1 });
        door.label = 'Boxentür';
      } else {
        // Sattelkammer: offen
      }
      const name = names[(side < 0 ? 0 : 5) + i];
      const zone = { x0: x0 + 0.5, x1: x1 - 0.5, z0: z0 + 0.45, z1: z1 - 0.45, name, tack: isTack, door };
      W.zones.holz.push(zone);
      if (!isTack) W.manureSpots.push([(x0 + x1) / 2 + side * 0.6, (z0 + z1) / 2 + 0.4]);
      // Namensschild
      if (name) {
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), new THREE.MeshStandardMaterial({ map: T.textTex(name, { w: 256, h: 86, size: 50, bg: '#fdfaf0', border: '#7a3fb0' }) }));
        plate.position.set(front + side * -0.075, 1.5, fz);
        plate.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        scene.add(plate);
      }
      // Futtertrog
      B.box(0.7, 0.35, 0.45, side < 0 ? x0 + 0.45 : x1 - 0.45, 0.3, z0 + 0.5, M.pineDark, { collide: false, rot: Math.PI / 2 });
      B.box(0.55, 0.05, 0.3, side < 0 ? x0 + 0.45 : x1 - 0.45, 0.6, z0 + 0.5, M.hay, { collide: false, rot: Math.PI / 2, round: 0 });
    }
    // Metallschiene ueber den Tueren
    B.rod([front + side * -0.16, 1.85, zB + 0.2], [front + side * -0.16, 1.85, zF - 0.2], 0.04, M.metal);
    for (let i = 0; i <= 5; i++) B.box(0.08, 0.3, 0.08, front + side * -0.1, 1.6, zB + 0.25 + i * (boxLen - 0.1), M.metal, { collide: false, round: 0 });
  }
  // Sattelkammer: Sättel & Decken
  const tz = zB + 4 * boxLen + boxLen / 2, tx = (xL + aL) / 2;
  W.saddleRacks = [];
  for (let i = 0; i < 2; i++) {
    // Sattelhalter (echte Sättel kommen nach dem Aufbau der Pferde dazu)
    B.box(0.62, 0.1, 0.16, xL + 0.5, 1.02, tz - 0.6 + i * 1.2, M.pineDark, { collide: false });
    W.saddleRacks.push(new THREE.Vector3(xL + 0.55, 1.12, tz - 0.6 + i * 1.2));
    B.box(0.06, 0.7, 0.8, xL + 0.27, 0.5, tz - 0.6 + i * 1.2, [M.blue, M.pink][i], { collide: false, round: 0.02 });
  }
  B.box(0.8, 0.8, 0.8, tx + 0.6, 0, zF - 0.8, plastic(0x2f9a4a), { round: 0.1 });
  station('brush', tx, 0, tz, 1.8, 'Putzzeug');
  station('saddle', xL + 0.8, 0, tz, 1.6, 'Sättel');
  station('blanket', xL + 0.8, 0, tz, 1.6, 'Decken');
  W.horseshoes.push([-23.4, 1.98, zB + boxLen * 2]);
  W.holzstall = { xL, xR, zB, zF, aL, aR };
}

function buildReitstall(W, B, M, station, scene) {
  const x0 = -11.2, x1 = 3.2, zB = -19.6, zF = -9.8;
  const t = 0.18, H = 2.5, ph = 1.7;
  const backD = 3.5, aisle = 2.8;
  const zA0 = zB + backD, zA1 = zA0 + aisle; // Gang
  // Rueckwand mit Fenstern
  B.box(x1 - x0, H, t, (x0 + x1) / 2, 0, zB + t / 2, M.laminate, { uv: 2.5 });
  // Front (Backstein aussen / Laminat innen)
  const nBox = 4;
  const bw = (x1 - x0) / nBox;
  for (let i = 0; i < nBox; i++) {
    const cx = x0 + bw * i + bw / 2;
    // Wand mit Fensteroeffnung
    B.box(bw, 1.0, t, cx, 0, zF - t / 2, M.brick, { uv: 2 });
    B.box(bw, 0.45, t, cx, 1.75, zF - t / 2, M.brick, { uv: 2 });
    B.box(0.65, 0.75, t, cx - bw / 2 + 0.325, 1.0, zF - t / 2, M.brick, { uv: 2 });
    B.box(0.65, 0.75, t, cx + bw / 2 - 0.325, 1.0, zF - t / 2, M.brick, { uv: 2 });
    // tuerkise Fensterlaeden
    for (let k = 0; k < 5; k++) B.box(0.06, 0.78, 0.06, cx - 0.62 + 0.12 * k, 1.0, zF + 0.12, M.teal, { collide: false, round: 0 });
    B.box(0.65, 0.08, 0.08, cx - 0.37, 1.74, zF + 0.12, M.teal, { collide: false, round: 0 });
    B.box(0.65, 0.08, 0.08, cx - 0.37, 1.0, zF + 0.12, M.teal, { collide: false, round: 0 });
    B.box(1.9, 0.1, 0.3, cx, 1.75, zF + 0.05, M.pine, { collide: false });
    B.box(1.9, 0.1, 0.3, cx, 0.92, zF + 0.05, M.pine, { collide: false });
    // weisse Fenster hinten
    B.box(0.75, 0.6, 0.05, cx, 1.5, zB + t + 0.02, M.white, { collide: false, round: 0.02 });
    B.box(0.6, 0.45, 0.06, cx, 1.57, zB + t + 0.02, std({ color: 0xe8f3ff, roughness: 0.2, emissive: 0x9fb6c8, emissiveIntensity: 0.4 }), { collide: false, round: 0 });
  }
  // Giebelwaende mit Tuer zum Gang
  for (const gx of [x0 + t / 2, x1 - t / 2]) {
    B.box(t, H, zA0 - zB, gx, 0, (zB + zA0) / 2, M.laminate, { uv: 2.5 });
    B.box(t, H, zF - zA1, gx, 0, (zA1 + zF) / 2, M.laminate, { uv: 2.5 });
    B.box(t, H - 2.0, aisle, gx, 2.0, (zA0 + zA1) / 2, M.laminate, { uv: 2.5 });
    // Giebeldreieck
    const tri = new THREE.Shape([new THREE.Vector2(-(zF - zB) / 2, 0), new THREE.Vector2((zF - zB) / 2, 0), new THREE.Vector2(0, 1.6)]);
    const tg = new THREE.ExtrudeGeometry(tri, { depth: t, bevelEnabled: false });
    tg.rotateY(Math.PI / 2); tg.translate(-t / 2, 0, 0);
    projectUV(tg, 2.5);
    B.mesh(tg, M.laminate, gx, H, (zB + zF) / 2);
    // tuerkiser Tuerrahmen
    for (const dz of [zA0 + 0.1, zA1 - 0.1]) B.box(0.3, 2.0, 0.12, gx, 0, dz, M.teal, { collide: false, round: 0.02 });
    B.box(0.3, 0.15, aisle, gx, 1.95, (zA0 + zA1) / 2, M.teal, { collide: false, round: 0.02 });
  }
  // Boden
  B.box(x1 - x0, 0.05, zF - zB, (x0 + x1) / 2, 0, (zB + zF) / 2, M.laminate, { collide: false, round: 0, uv: 3 });
  W.zones.reit = [];
  const names = ['Whity', 'Twin', '', 'Sunny', '', 'Schoko', 'Flocke', ''];
  for (const row of [0, 1]) {
    const rz0 = row === 0 ? zB + t : zA1, rz1 = row === 0 ? zA0 : zF - t;
    const frontZ = row === 0 ? zA0 : zA1;
    for (let i = 0; i < nBox; i++) {
      const bx0 = x0 + i * bw, bx1 = bx0 + bw;
      if (i > 0) B.box(0.14, ph, rz1 - rz0, bx0, 0, (rz0 + rz1) / 2, M.laminate, { uv: 2 });
      B.box(bw - 0.2, 0.03, rz1 - rz0 - 0.1, (bx0 + bx1) / 2, 0.05, (rz0 + rz1) / 2, M.sawdust, { collide: false, round: 0, uv: 2.2 });
      // Boxenfront mit Schlitzen
      const fixedLen = bw * 0.45;
      const fx = bx0 + fixedLen / 2 + 0.07;
      B.box(fixedLen, 1.0, 0.12, fx, 0, frontZ, M.laminate, { uv: 2 });
      B.box(fixedLen, 0.18, 0.12, fx, ph - 0.18, frontZ, M.laminate, { uv: 2 });
      for (let k = 0; k < 4; k++) B.box(0.08, ph - 1.18, 0.1, bx0 + 0.25 + k * fixedLen / 4, 1.0, frontZ, M.laminate, { collide: false, round: 0 });
      W.physics.box(fx, frontZ, fixedLen / 2, 0.06, 0, ph).walkable = false;
      const doorLen = bw - fixedLen - 0.1;
      const door = slidingDoor(W, B, M, scene, { x: bx1 - doorLen / 2 - 0.05, z: frontZ + (row === 0 ? 0.14 : -0.14), len: doorLen, h: 1.45, axis: 'x', openDir: -1, mat: M.laminate, sticker: [0xf06aa8, 0x2e6fd8, 0xf3b31c, 0x2f9a4a][i], face: row === 0 ? 1 : -1 });
      door.label = 'Boxentür';
      const name = names[row * 4 + i];
      W.zones.reit.push({ x0: bx0 + 0.55, x1: bx1 - 0.55, z0: rz0 + 0.5, z1: rz1 - 0.5, name, door });
      W.manureSpots.push([(bx0 + bx1) / 2 + 0.4, (rz0 + rz1) / 2 + (row ? 0.5 : -0.5)]);
      if (name) {
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.32), new THREE.MeshStandardMaterial({ map: T.textTex(name, { w: 256, h: 96, size: 52, bg: '#ffffff', border: '#e86aa0' }) }));
        plate.position.set(fx, 1.25, frontZ + (row === 0 ? 0.065 : -0.065));
        if (row === 1) plate.rotation.y = Math.PI;
        scene.add(plate);
      }
      // Futternapf
      B.cyl(0.2, 0.16, 0.22, bx0 + 0.45, 0.05, row === 0 ? rz0 + 0.4 : rz1 - 0.4, [M.red, M.yellow, M.blue, M.pink][(i + row) % 4], {});
    }
  }
  W.horseshoes.push([1.6, 0.3, -18.2]);
  W.horseshoes.push([4.1, 0.3, -19.0]);
  W.reitstall = { x0, x1, zB, zF, zA0, zA1 };
}

function buildClubhaus(W, B, M, station, scene) {
  const x0 = 4.6, x1 = 12, z0 = -19.6, z1 = -13.6;
  const H1 = 2.5, H2 = 2.3, t = 0.2;
  // Erdgeschoss
  B.box(x1 - x0, H1 + H2, t, (x0 + x1) / 2, 0, z0 + t / 2, M.lime, {});
  B.box(t, H1, z1 - z0, x0 + t / 2, 0, (z0 + z1) / 2, M.lime, {});
  B.box(t, H1, z1 - z0, x1 - t / 2, 0, (z0 + z1) / 2, M.lime, {});
  B.box(x1 - x0, 0.06, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, plastic(0xc9a777, { rough: 0.7 }), { collide: false, round: 0 });
  // Fenster in Rueckwand (Rahmen weiss, Lamellen grau)
  for (const wx of [6.6, 8.3, 10]) {
    B.box(1.3, 1.6, 0.1, wx, 0.5, z0 + t + 0.03, M.white, { collide: false, round: 0.03 });
    for (let k = 0; k < 6; k++) B.box(1.0, 0.08, 0.06, wx, 0.65 + k * 0.22, z0 + t + 0.1, plastic(0x8a8f99), { collide: false, round: 0 });
  }
  // Uhr 08:45
  const clock = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.55), new THREE.MeshBasicMaterial({ map: T.textTex('08:45', { w: 256, h: 140, bg: '#10162a', color: '#e8f0ff', size: 80, font: 'Menlo, monospace' }) }));
  clock.position.set(8.3, 2.25, z0 + t + 0.06); scene.add(clock);
  // Decke / Obergeschoss-Boden
  B.box(x1 - x0, 0.18, z1 - z0 + 1.9, (x0 + x1) / 2, H1, (z0 + z1) / 2 + 0.95, M.white, {});
  // Obergeschoss Seitenwaende
  B.box(t, H2, z1 - z0, x0 + t / 2, H1 + 0.18, (z0 + z1) / 2, M.lime, {});
  B.box(t, H2, 2.2, x1 - t / 2, H1 + 0.18, z0 + 1.1, M.lime, {});
  B.box(t, H2, 1.6, x1 - t / 2, H1 + 0.18, z1 - 0.8, M.lime, {});
  // Dach mit rotem Rand
  B.box(x1 - x0 + 0.6, 0.2, z1 - z0 + 0.6, (x0 + x1) / 2, H1 + 0.18 + H2, (z0 + z1) / 2, M.white, {});
  B.box(x1 - x0 + 0.8, 0.35, 0.3, (x0 + x1) / 2, H1 + 0.18 + H2, z1 + 0.3, M.red, {});
  B.box(x1 - x0 + 0.8, 0.35, 0.3, (x0 + x1) / 2, H1 + 0.18 + H2, z0 - 0.0, M.red, {});
  B.box(0.3, 0.35, z1 - z0 + 0.6, x0 - 0.3, H1 + 0.18 + H2, (z0 + z1) / 2, M.red, {});
  B.box(0.3, 0.35, z1 - z0 + 0.6, x1 + 0.3, H1 + 0.18 + H2, (z0 + z1) / 2, M.red, {});
  W.horseshoes.push([8.3, H1 + 0.18 + H2 + 0.45, -16.6]);
  // Balkon-Gelaender
  const by = H1 + 0.18;
  const bz = z1 + 1.85;
  B.box(x1 - x0 - 1.4, 0.8, 0.08, (x0 + x1) / 2 - 0.7, by, bz, M.white, { round: 0.02 });
  B.box(0.08, 0.8, 1.9, x0 + 0.05, by, z1 + 0.95, M.white, { round: 0.02 });
  // Blumenkasten
  B.box(1.2, 0.3, 0.3, 6.2, by + 0.8, bz, M.blue, { collide: false });
  for (let i = 0; i < 4; i++) B.mesh(new THREE.SphereGeometry(0.12, 8, 6), [M.pink, M.yellow, M.purple, M.pink][i], 5.8 + i * 0.27, by + 1.15, bz);
  // Treppe aussen rechts
  const sx0 = 12.2, sx1 = 13.8;
  const steps = 9;
  const stepH = by / steps;
  for (let i = 0; i < steps; i++) {
    const zz = -7.5 - i * 0.6;
    B.box(sx1 - sx0, stepH * (i + 1), 0.6, (sx0 + sx1) / 2, 0, zz, i % 2 ? M.white : M.lime, { round: 0.02 });
  }
  // Podest
  // Podest bis zur Seitentuer im Obergeschoss
  B.box(sx1 - sx0 + 0.2, by, 4.8, (sx0 + sx1) / 2 + 0.1, 0, -15.0, M.lime, { round: 0.02 });
  B.box(0.08, 0.8, 9.6, sx1 + 0.12, by, -12.6, M.white, { round: 0.02 });
  B.box(sx1 - sx0 + 0.2, 0.8, 0.08, (sx0 + sx1) / 2 + 0.1, by, -17.4, M.white, { round: 0.02 });
  // Leiter aufs Dach
  const lx = x0 + 0.6, lz = z1 + 0.55;
  ladder(B, M, W, lx, by, lz, H2 + 0.2 + 0.18, 0, M.yellow);
  // Einrichtung unten: Tierarzt
  B.box(1.6, 0.9, 0.9, 6.0, 0, -18.6, M.white, { round: 0.06 });
  B.box(0.6, 0.12, 0.45, 6.4, 0.9, -18.6, M.white, { collide: false, round: 0.05 });
  station('water', 6.2, 0, -17.8, 1.4, 'Waschbecken');
  B.cyl(0.04, 0.04, 0.3, 6.4, 0.95, -18.85, M.metal, {});
  B.box(1.2, 2.0, 0.6, 11.2, 0, -18.9, M.white, { round: 0.05 });
  for (let i = 0; i < 3; i++) B.box(1.1, 0.06, 0.5, 11.2, 0.5 + i * 0.5, -18.6, M.white, { collide: false, round: 0 });
  for (let i = 0; i < 6; i++) B.cyl(0.08, 0.08, 0.2, 10.8 + (i % 3) * 0.3, 0.56 + Math.floor(i / 3) * 0.5, -18.6, [M.blue, M.pink, M.yellow][i % 3], {});
  B.box(1.6, 0.08, 1.0, 9.0, 0.75, -16.5, M.white, { round: 0.03 });
  B.box(1.6, 0.75, 1.0, 9.0, 0, -16.5, M.white, { collide: true, round: 0.03 });
  // Obergeschoss: Pokal-Regal + Sofa
  B.box(2.4, 0.1, 0.4, 8.3, by + 1.2, z0 + 0.45, M.white, { collide: false });
  W.trophyShelf = new THREE.Vector3(8.3, by + 1.3, z0 + 0.45);
  B.box(2.2, 0.45, 0.9, 6.4, by, -18.6, M.pink, { round: 0.15 });
  B.box(2.2, 0.6, 0.3, 6.4, by + 0.45, -19.0, M.pink, { round: 0.12 });
  // Teppich, Tischchen, Pferdeposter
  B.mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.025, 40), plastic(0xb98ad8, { rough: 0.95 }), 8.6, by + 0.035, -16.4, 0);
  B.cyl(0.45, 0.45, 0.06, 9.4, by + 0.5, -16.2, M.white, {});
  B.cyl(0.06, 0.06, 0.5, 9.4, by, -16.2, M.white, {});
  {
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: T.emojiTex('🏇', 256, false), transparent: true, roughness: 0.8 }));
    poster.position.set(x0 + t + 0.02, by + 1.3, -15.6); poster.rotation.y = Math.PI / 2; scene.add(poster);
    B.box(0.04, 1.0, 1.0, x0 + t + 0.0, by + 0.8, -15.6, M.pink, { collide: false, round: 0.01 });
  }
  W.clubhaus = { x0, x1, z0, z1, by };
}

function ladder(B, M, W, x, y, z, h, rot, mat, lean = 0) {
  const w = 0.7;
  const c = Math.cos(rot), s = Math.sin(rot);
  for (const o of [-w / 2, w / 2]) B.box(0.08, h, 0.08, x + c * o, y, z - s * o, mat, { collide: false, rot, round: 0.02 });
  const n = Math.floor(h / 0.35);
  for (let i = 1; i <= n; i++) B.box(w, 0.06, 0.06, x, y + i * 0.35 - 0.05, z, mat, { collide: false, rot, round: 0.02 });
  const col = W.physics.box(x, z, w / 2, 0.15, y, y + h, rot, 'ladder');
  return col;
}

function buildPond(W, B, M, station, scene) {
  const cx = 24.5, cz = -14.8;
  // Insel-Platte (gruener Kunststoff)
  const shape = new THREE.Shape();
  const pts = 28;
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = 5.2 + Math.sin(a * 3) * 0.6 + Math.cos(a * 5) * 0.3;
    const x = Math.cos(a) * r * 1.15, y = Math.sin(a) * r * 0.85;
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  const base = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.08, bevelSegments: 3, curveSegments: 4 });
  base.rotateX(-Math.PI / 2);
  B.mesh(base, M.lightGreen, cx, 0, cz);
  // Teich
  const pond = new THREE.Shape();
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 2.4 + Math.sin(a * 2 + 1) * 0.4;
    const x = Math.cos(a) * r * 1.25 + 0.5, y = Math.sin(a) * r * 0.85 - 0.3;
    if (i === 0) pond.moveTo(x, y); else pond.lineTo(x, y);
  }
  const pg = new THREE.ShapeGeometry(pond);
  pg.rotateX(-Math.PI / 2);
  const deep = new THREE.Mesh(pg, M.waterDeep); deep.position.set(cx, 0.1, cz); deep.receiveShadow = true; scene.add(deep);
  const water = new THREE.Mesh(pg, M.water); water.position.set(cx, 0.2, cz); water.receiveShadow = true; scene.add(water);
  W.waterSurfaces.push(water);
  W.physics.box(cx + 0.5, cz + 0.3, 2.6, 1.7, 0, 0.2, 0, 'water');
  // kleine Insel im Teich mit Hufeisen
  B.cyl(0.6, 0.7, 0.25, cx + 0.8, 0, cz + 0.3, M.lightGreen, { collide: false });
  W.horseshoes.push([cx + 0.8, 0.5, cz + 0.3]);
  station('water', cx - 2.4, 0, cz + 1.4, 1.8, 'Teich');
  // Baeume
  const treeMat = toyMatStatic();
  const addTree = (kind, seed, x, z, s = 1) => {
    const t = kind === 'sunflower' ? new THREE.Mesh(toyTree(kind, seed), treeMat) : makeTree(kind, seed);
    t.position.set(x, 0, z); t.scale.setScalar(s); t.rotation.y = seed;
    t.castShadow = true; t.receiveShadow = true; scene.add(t);
    if (kind === 'tree') W.physics.box(x, z, 0.22 * s, 0.22 * s, 0, 2.0 * s);
    return t;
  };
  addTree('tree', 3, 20.5, -12.2, 1.1);
  addTree('tree', 5, 30.6, -12.5, 1.0);
  addTree('bush', 7, 22, -18.6);
  addTree('bush', 8, 27.5, -11.3, 0.8);
  addTree('bush', 9, 13.2, -10.6, 0.9);
  addTree('tree', 11, -9.8, 3.3, 1.0);
  addTree('tree', 13, 16.8, 10.6, 0.9);
  addTree('tree', 15, -12.8, 10.5, 1.1);
  addTree('bush', 17, -11.4, -6.6, 1.0);
  for (let i = 0; i < 5; i++) addTree('sunflower', 20 + i, 19.6 + i * 0.6, -19.0 + (i % 2) * 0.4, 1.1);
  B.box(3.4, 0.15, 1.1, 20.8, 0.1, -18.8, M.soil, { collide: false, round: 0.05 });
  // Baumhaus
  const tx = 28.8, tz = -17.6;
  const big = makeTree('big', 21);
  big.position.set(tx, 0, tz); big.scale.set(1.6, 1.6, 1.6); big.castShadow = true; scene.add(big);
  W.physics.box(tx, tz, 0.35, 0.35, 0, 4);
  B.box(2.6, 0.15, 2.6, tx, 2.6, tz, M.pine, { round: 0.04 });
  for (const [ox, oz, l, r] of [[0, -1.25, 2.6, 0], [1.25, 0, 2.6, Math.PI / 2], [-1.25, 0.4, 1.8, Math.PI / 2]]) B.box(l, 0.6, 0.08, tx + ox, 2.75, tz + oz, M.pineDark, { rot: r, round: 0.02 });
  ladder(B, M, W, tx - 0.4, 0, tz + 1.45, 2.75, 0, M.pineDark);
  W.horseshoes.push([tx + 0.5, 3.05, tz - 0.5]);
  // oranger Zaun vorne
  const fz = -9.9;
  for (let x = 19.2; x < 31.5; x += 2.0) {
    if (Math.abs(x - 25.2) < 1) continue;
    B.box(1.95, 0.7, 0.06, x + 1, 0, fz, M.yellow, { round: 0.01 });
    for (let k = 0; k < 9; k++) B.box(0.05, 0.6, 0.08, x + 0.15 + k * 0.21, 0.05, fz, M.orange, { collide: false, round: 0 });
    B.box(0.14, 0.85, 0.14, x, 0, fz, M.white, { collide: false });
  }
  W.zones.pond = { x0: 20, x1: 30, z0: -19, z1: -11 };
}

function buildPaddock(W, B, M, station, scene) {
  const x0 = 4.2, x1 = 17.2, z0 = -6.0, z1 = 10.6;
  const fence = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const rot = -Math.atan2(bz - az, bx - ax);
    const n = Math.ceil(len / 2.0);
    for (let i = 0; i <= n; i++) {
      const px = ax + (bx - ax) * i / n, pz = az + (bz - az) * i / n;
      B.box(0.22, 1.0, 0.22, px, 0, pz, M.pine, { collide: false, round: 0.03 });
      B.box(0.28, 0.1, 0.28, px, 1.0, pz, M.pineDark, { collide: false, round: 0.03 });
    }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    B.box(len, 0.1, 0.07, mx, 0.42, mz, M.pine, { rot, collide: false, round: 0.02 });
    B.box(len, 0.1, 0.07, mx, 0.8, mz, M.pine, { rot, collide: false, round: 0.02 });
    const c = W.physics.box(mx, mz, len / 2, 0.12, 0, 0.92, rot);
    c.walkable = false;
  };
  const gz0 = 0.6, gz1 = 3.2;
  fence(x0, z0, x1, z0);
  fence(x1, z0, x1, z1);
  fence(x1, z1, x0, z1);
  fence(x0, z1, x0, gz1);
  fence(x0, gz0, x0, z0);
  // Gatter (hellgruen wie auf dem Foto)
  B.box(0.2, 1.05, 0.2, x0, 0, gz0, M.lightGreen, { collide: false });
  B.box(0.2, 1.05, 0.2, x0, 0, gz1, M.lightGreen, { collide: false });
  W.zones.paddock = { x0: x0 + 1.2, x1: x1 - 1.2, z0: z0 + 1.2, z1: z1 - 1.2 };
  // Unterstand mit blauem Dach
  const px = 7.6, pz = -3.4;
  for (const [ox, oz] of [[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]]) B.box(0.18, 1.9, 0.18, px + ox, 0, pz + oz, M.lightBlue, {});
  B.box(2.9, 0.08, 2.5, px, 1.9, pz, M.lightBlue, { collide: false });
  const roof = new THREE.ConeGeometry(2.3, 0.75, 4, 1);
  roof.rotateY(Math.PI / 4);
  B.mesh(roof, M.blueRoof, px, 1.98 + 0.37, pz);
  W.physics.box(px, pz, 1.55, 1.35, 1.9, 2.35);
  B.box(1.1, 0.4, 1.1, px, 2.42, pz, M.foam, { round: 0.1 });
  W.horseshoes.push([px, 3.05, pz]);
  hayBale(B, M, px + 2.2, pz - 0.2, Math.PI / 2);
  hayBale(B, M, px + 2.2, pz - 0.2, Math.PI / 2, 0.6);
  hayBale(B, M, px + 3.4, pz - 0.2, Math.PI / 2);
  // Heuraufe (schwarzer Korb)
  const hx = 14.5, hz = -3.6;
  B.box(2.1, 1.05, 1.5, hx, 0, hz, M.black, { round: 0.12 });
  for (let i = 0; i < 7; i++) B.box(0.06, 0.6, 1.52, hx - 0.9 + i * 0.3, 0.3, hz, std({ color: 0x050507, roughness: 0.6 }), { collide: false, round: 0 });
  B.box(1.85, 0.22, 1.3, hx, 1.0, hz, M.hay, { collide: false, round: 0.08 });
  station('hay', hx, 0, hz, 1.8, 'Heuraufe');
  W.horseshoes.push([hx + 0.4, 1.55, hz]);
  // Shetty-Stall
  const sx = 14.6, sz = 7.8;
  B.box(2.6, 1.5, 0.15, sx, 0, sz + 1.0, M.pine, { uv: 1.5 });
  B.box(0.15, 1.5, 2.1, sx - 1.25, 0, sz, M.pine, { uv: 1.5 });
  B.box(0.15, 1.5, 2.1, sx + 1.25, 0, sz, M.pine, { uv: 1.5 });
  B.box(2.9, 0.15, 2.4, sx, 1.5, sz, M.pineDark, { uv: 1.5 });
  B.box(2.5, 0.03, 1.9, sx, 0.02, sz, M.sawdust, { collide: false, round: 0 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ map: T.textTex('Shetty\nStall', { w: 256, h: 128, size: 44, bg: '#ffffff', border: '#2e6b2e' }) }));
  sign.position.set(sx, 1.25, sz - 1.1); sign.rotation.y = Math.PI; scene.add(sign);
  W.horseshoes.push([sx + 0.3, 1.95, sz]);
  W.zones.shetty = { x0: x0 + 1.2, x1: x1 - 1.2, z0: z0 + 1.2, z1: z1 - 1.2 };
  // Traenke
  B.box(2.0, 0.55, 0.7, 10.4, 0, 9.4, plastic(0x8d9aa8), { round: 0.08 });
  const tw = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.5), M.water); tw.position.set(10.4, 0.5, 9.4); scene.add(tw);
  station('water', 10.4, 0, 9.4, 1.7, 'Tränke');
}

function buildArena(W, B, M, scene) {
  const x0 = -27.4, x1 = -13.4, z0 = -2.6, z1 = 13.4;
  B.box(x1 - x0, 0.05, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, M.sand, { collide: false, round: 0, uv: 3.5 });
  const rail = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const rot = -Math.atan2(bz - az, bx - ax);
    const n = Math.ceil(len / 2.2);
    for (let i = 0; i <= n; i++) {
      const px = ax + (bx - ax) * i / n, pz = az + (bz - az) * i / n;
      B.cyl(0.1, 0.1, 1.0, px, 0, pz, M.white, { seg: 10 });
    }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    B.box(len, 0.12, 0.08, mx, 0.45, mz, M.white, { rot, collide: false, round: 0.03 });
    B.box(len, 0.12, 0.08, mx, 0.85, mz, M.white, { rot, collide: false, round: 0.03 });
    W.physics.box(mx, mz, len / 2, 0.1, 0, 0.95, rot).walkable = false;
  };
  rail(x0, z0, x1, z0);
  rail(x0, z0, x0, z1);
  rail(x0, z1, x1, z1);
  rail(x1, z0, x1, 1.6);
  rail(x1, 4.6, x1, z1);
  W.zones.arena = { x0, x1, z0, z1 };
  W.horseshoes.push([x0 + 0.8, 0.3, z1 - 0.8]);
  // Hindernisse: gelbe Leiter-Staender wie auf dem Foto
  const jumps = [
    { x: -15.6, z: 8.5, rot: 0, h: 0.8, mat: M.stripeYW },
    { x: -15.6, z: 2.5, rot: 0, h: 0.95, mat: M.stripeRW },
    { x: -20.4, z: -0.6, rot: Math.PI / 2, h: 0.85, mat: M.stripeBW },
    { x: -25.2, z: 3.0, rot: 0, h: 1.0, mat: M.stripeRW },
    { x: -25.2, z: 9.0, rot: 0, h: 0.85, mat: M.stripeYW },
    { x: -20.4, z: 11.6, rot: Math.PI / 2, h: 1.05, mat: M.stripeBW },
  ];
  jumps.forEach((j, idx) => {
    const half = 1.5;
    const c = Math.cos(j.rot), s = Math.sin(j.rot);
    for (const o of [-half - 0.15, half + 0.15]) {
      const wx = j.x + c * o, wz = j.z - s * o;
      // Leiter-Staender
      B.box(0.08, 1.4, 0.08, wx - s * 0.25, 0, wz - c * 0.25, M.yellow, { collide: false, round: 0.02 });
      B.box(0.08, 1.4, 0.08, wx + s * 0.25, 0, wz + c * 0.25, M.yellow, { collide: false, round: 0.02 });
      for (let k = 1; k < 5; k++) B.box(0.06, 0.05, 0.5, wx, k * 0.28, wz, M.yellow, { collide: false, rot: j.rot, round: 0.01 });
      B.box(0.5, 0.06, 0.5, wx, 0, wz, M.yellow, { collide: false, rot: j.rot, round: 0.02 });
      W.physics.box(wx, wz, 0.15, 0.3, 0, 1.4, j.rot).walkable = false;
    }
    B.rod([j.x - c * half, j.h, j.z + s * half], [j.x + c * half, j.h, j.z - s * half], 0.055, j.mat, { uvLen: 0.6 });
    B.rod([j.x - c * half, j.h * 0.5, j.z + s * half], [j.x + c * half, j.h * 0.5, j.z - s * half], 0.05, j.mat, { uvLen: 0.6 });
    const col = W.physics.box(j.x, j.z, half, 0.08, 0, j.h + 0.05, j.rot);
    col.walkable = false; col.noCam = true;
    // Nummer
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: T.textTex(String(idx + 1), { w: 128, h: 128, size: 90, bg: '#ffffff', color: '#d8282d', border: '#d8282d' }), side: THREE.DoubleSide }));
    num.position.set(j.x + c * (half + 0.15), 1.6, j.z - s * (half + 0.15));
    num.rotation.y = j.rot;
    scene.add(num);
    W.jumps.push({ ...j, half, idx, col, num });
  });
}
