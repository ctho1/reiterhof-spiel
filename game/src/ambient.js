// Lebendige Kleinigkeiten: Schmetterlinge über der Wiese, Staubwolken unter galoppierenden Hufen
import * as THREE from 'three';
import { grassAt } from './terrain.js';

function wingTex(c1, c2) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(10, 64, 4, 30, 64, 110);
  grad.addColorStop(0, c2); grad.addColorStop(0.55, c1); grad.addColorStop(1, c2);
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(4, 60); g.bezierCurveTo(30, -10, 128, -6, 118, 40); g.bezierCurveTo(112, 62, 60, 66, 4, 64); g.fill();
  g.beginPath(); g.moveTo(4, 66); g.bezierCurveTo(50, 70, 100, 86, 92, 112); g.bezierCurveTo(80, 128, 30, 110, 4, 70); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [x, y, r] of [[80, 30, 7], [96, 44, 4], [62, 96, 5]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(40,20,30,0.6)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(4, 60); g.bezierCurveTo(30, -10, 128, -6, 118, 40); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Ambient {
  constructor(game) {
    this.game = game;
    const cols = [['#ffb3d1', '#d1427e'], ['#ffe27a', '#e08a00'], ['#a8d8ff', '#2f6fd6'], ['#c9a8ff', '#6b3ab0'], ['#ffffff', '#f0a030']];
    const mats = cols.map(([a, b]) => new THREE.MeshStandardMaterial({ map: wingTex(a, b), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.6 }));
    const wingGeo = new THREE.PlaneGeometry(0.34, 0.34);
    wingGeo.translate(0.17, 0, 0);
    wingGeo.rotateX(-Math.PI / 2);
    const bodyGeo = new THREE.CapsuleGeometry(0.018, 0.12, 4, 8); bodyGeo.rotateX(Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a1a22, roughness: 0.7 });
    const zones = [[-11, 17, -8.5, 11.5], [20, 30, -18, -11], [-11, 3, -8, 11], [38.5, 62, -17.5, 6.5], [39, 62, -12, 4]];
    this.flies = [];
    for (let i = 0; i < 22; i++) {
      const g = new THREE.Group();
      const m = mats[i % mats.length];
      const L = new THREE.Mesh(wingGeo, m), R = new THREE.Mesh(wingGeo, m);
      R.scale.x = -1;
      g.add(L, R, new THREE.Mesh(bodyGeo, bodyMat));
      g.scale.setScalar(0.42 + Math.random() * 0.22);
      const z = zones[i % zones.length];
      const home = new THREE.Vector3(z[0] + Math.random() * (z[1] - z[0]), 0.8, z[2] + Math.random() * (z[3] - z[2]));
      g.position.copy(home);
      game.scene.add(g);
      this.flies.push({ g, L, R, home, zone: z, seed: Math.random() * 100, target: home.clone(), rest: 0, vel: new THREE.Vector3() });
    }
    this.dustT = new Map();
  }

  update(dt, t) {
    const night = this.game.day?.cur?.fire ?? 0;
    const tmp = new THREE.Vector3();
    for (const f of this.flies) {
      f.g.visible = night < 0.6 && !(this.game.snow?.on);
      if (!f.g.visible) continue;
      // Ziel wechseln oder kurz auf einer Blume ausruhen
      if (f.rest > 0) {
        f.rest -= dt;
        const flap = 0.25 + Math.sin(t * 3 + f.seed) * 0.25;
        f.L.rotation.z = flap; f.R.rotation.z = -flap;
        continue;
      }
      if (f.g.position.distanceTo(f.target) < 0.4) {
        const z = f.zone;
        const land = Math.random() < 0.3;
        f.target.set(z[0] + Math.random() * (z[1] - z[0]), land ? 0.08 : 0.5 + Math.random() * 1.8, z[2] + Math.random() * (z[3] - z[2]));
        if (land && f.g.position.y < 0.2) f.rest = 2 + Math.random() * 4;
        // Spieler in der Nähe? Dann neugierig vorbeifliegen
        const p = this.game.players[(Math.random() * this.game.players.length) | 0];
        if (p && Math.random() < 0.25) f.target.copy(p.pos).add(tmp.set(Math.random() - 0.5, 1.5, Math.random() - 0.5));
      }
      // nicht direkt vor einer Kamera herumflattern
      for (const p of this.game.players) {
        if (p.cam.position.distanceTo(f.g.position) < 1.8) { f.target.copy(f.g.position).sub(p.cam.position).setY(0).normalize().multiplyScalar(4).add(f.g.position); f.target.y = 1.2; }
      }
      tmp.copy(f.target).sub(f.g.position).normalize().multiplyScalar(1.6);
      tmp.x += Math.sin(t * 2.3 + f.seed) * 1.2; tmp.y += Math.sin(t * 4.1 + f.seed * 2) * 0.9; tmp.z += Math.cos(t * 1.9 + f.seed) * 1.2;
      f.vel.lerp(tmp, 1 - Math.exp(-dt * 2.5));
      f.g.position.addScaledVector(f.vel, dt);
      f.g.position.y = Math.max(0.06, f.g.position.y);
      f.g.rotation.y = Math.atan2(f.vel.x, f.vel.z);
      const flap = Math.sin(t * 22 + f.seed) * 1.1;
      f.L.rotation.z = flap; f.R.rotation.z = -flap;
    }
    // Hufstaub
    for (const h of this.game.horses) {
      const sp = Math.abs(h.speed ?? 0);
      if (sp < 3.2 || h.pos.y - (this.game.physics.terrain?.(h.pos.x, h.pos.z) ?? 0) > 0.4 || this.game.tracks?.snowAt(h.pos.x, h.pos.y, h.pos.z)) continue;
      let k = (this.dustT.get(h) ?? 0) + dt * sp;
      if (k > 1.6 + 5 * grassAt(h.pos.x, h.pos.z)) {   // im Gras staubt es kaum
        k = 0;
        const f = h.fwd ? h.fwd(tmp) : tmp.set(0, 0, 1);
        const back = (h.len ?? 1.5) * 0.35;
        this.game.fx.dust(new THREE.Vector3(h.pos.x - f.x * back + (Math.random() - 0.5) * 0.5, h.pos.y + 0.12, h.pos.z - f.z * back + (Math.random() - 0.5) * 0.5), sp > 6 ? 2 : 1);
      }
      this.dustT.set(h, k);
    }
  }
}
