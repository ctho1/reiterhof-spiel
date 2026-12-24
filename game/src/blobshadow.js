// Sparsame Schatten fürs Handy (nur bei LOD.mobile): Möbel und Gebäude behalten den echten Schatten,
// der aber nur noch selten neu berechnet wird. Kinder und Tiere werfen keinen Schattenwurf mehr,
// sondern bekommen weiche, runde Kontaktschatten am Boden – das kostet fast nichts.
import * as THREE from 'three';
import { landN } from './terrain.js';
const UP = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), q1 = new THREE.Quaternion();

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(40,28,20,0.62)'); g.addColorStop(0.45, 'rgba(40,28,20,0.4)'); g.addColorStop(1, 'rgba(40,28,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class BlobShadows {
  constructor(game, scene) {
    this.game = game; this.scene = scene; this.frame = 0;
    this.geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
    this.list = new Map();
  }
  noCast(root) { root?.traverse((o) => { if (o.isMesh) o.castShadow = false; }); }
  add(e, w, l) {
    const m = new THREE.Mesh(this.geo, this.mat);
    m.renderOrder = 1; m.castShadow = m.receiveShadow = false;
    this.scene.add(m);
    this.noCast(e.root);
    this.list.set(e, { m, w, l, gy: e.pos.y });
  }
  update() {
    const g = this.game;
    for (const p of g.players) if (!this.list.has(p)) this.add(p, 0.75 * (p.height ?? 1.2) * 0.55, 0.6 * (p.height ?? 1.2) * 0.55);
    for (const a of g.animals) if (!this.list.has(a)) {
      if (a.len) this.add(a, a.r * 2.9, a.len * 1.3); // Pferde: laenglich
      else this.add(a, (a.r ?? 0.2) * 3, (a.r ?? 0.2) * 3.4);
    }
    // was spaeter dazukommt (Gegenstaende in der Hand, Sattel, Ball) wirft auch keinen Schatten
    if (this.frame++ % 60 === 0) { for (const e of this.list.keys()) this.noCast(e.root); this.noCast(g.ball?.mesh); }
    for (const [e, b] of this.list) {
      const vis = !!e.root.parent && e.root.visible && !e.mount && !e.mounting;
      b.m.visible = vis;
      if (!vis) continue;
      if (e.onGround) b.gy = e.pos.y;
      const k = 1 / (1 + Math.max(0, e.pos.y - b.gy) * 0.9); // in der Luft: kleiner
      b.m.position.set(e.pos.x, b.gy + 0.012, e.pos.z);
      b.m.quaternion.setFromAxisAngle(UP, e.yaw ?? 0);
      if (e.pos.z > 29 && g.physics.terrain) b.m.quaternion.premultiply(q1.setFromUnitVectors(UP, landN(e.pos.x, e.pos.z, nrm)));
      b.m.scale.set(b.w * k, 1, b.l * k);
    }
  }
}
