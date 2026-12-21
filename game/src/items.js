// Gegenstaende: Heu, Karotte, Apfel, Buerste, Mistgabel, Eimer, Koerner, Ball, Hufeisen, Mist
import * as THREE from 'three';
import { hayTex } from './textures.js';
import { SDFShape, meshShape, makeToyMaterial } from './sdf.js';
import { BLANKETS, blanketMat, blanketTrim } from './blankets.js';

export const ITEM_INFO = {
  hay: { name: 'Heu', icon: '🌾' },
  carrot: { name: 'Karotte', icon: '🥕' },
  apple: { name: 'Apfel', icon: '🍎' },
  brush: { name: 'Bürste', icon: '🪮' },
  fork: { name: 'Mistgabel', icon: '🔱' },
  bucket: { name: 'Eimer', icon: '🪣' },
  water: { name: 'Wassereimer', icon: '💧' },
  grain: { name: 'Körner', icon: '🌽' },
  ball: { name: 'Ball', icon: '⚽' },
  lead: { name: 'Führstrick', icon: '🪢' },
  blanket: { name: 'Decke', icon: '🧣' },
};
export function itemName(type, variant) {
  if (type === 'blanket' && variant != null) return `Decke (${BLANKETS[variant % BLANKETS.length].name})`;
  return ITEM_INFO[type]?.name ?? type;
}

const mats = {};
function m(key, o) { return mats[key] || (mats[key] = new THREE.MeshPhysicalMaterial(o)); }

export function makeItemMesh(type, variant = 0) {
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  switch (type) {
    case 'hay': {
      const hm = mats.hay || (mats.hay = new THREE.MeshStandardMaterial({ map: hayTex(), roughness: 0.9 }));
      add(new THREE.BoxGeometry(0.42, 0.2, 0.28), hm);
      for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.008, 0.008, 0.25), m('straw', { color: 0xf2cc66 }), (Math.random() - 0.5) * 0.4, 0.1 + Math.random() * 0.04, (Math.random() - 0.5) * 0.2, 0, 0, Math.random() * 3);
      add(new THREE.BoxGeometry(0.03, 0.21, 0.29), m('twine', { color: 0xc23b2a, roughness: 0.7 }), 0.1);
      add(new THREE.BoxGeometry(0.03, 0.21, 0.29), m('twine', { color: 0xc23b2a, roughness: 0.7 }), -0.1);
      break;
    }
    case 'carrot': {
      add(new THREE.ConeGeometry(0.055, 0.32, 10), m('carrot', { color: 0xf07a12, roughness: 0.45, clearcoat: 0.4 }), 0, 0, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(0.025, 0.14, 5), m('leaf', { color: 0x3f9a2e, roughness: 0.6 }), (i - 1) * 0.02, 0.02, -0.2, -Math.PI / 2 + (i - 1) * 0.3, 0, 0);
      break;
    }
    case 'apple': {
      const a = add(new THREE.SphereGeometry(0.1, 18, 14), m('apple', { color: 0xd5262a, roughness: 0.22, clearcoat: 0.9 }));
      a.scale.set(1, 0.92, 1);
      add(new THREE.CylinderGeometry(0.008, 0.01, 0.06), m('stem', { color: 0x5a3214 }), 0, 0.1, 0);
      add(new THREE.SphereGeometry(0.03, 8, 6), m('leaf', { color: 0x3f9a2e, roughness: 0.6 }), 0.03, 0.12, 0).scale.set(1.4, 0.3, 0.7);
      break;
    }
    case 'brush': {
      add(new THREE.BoxGeometry(0.22, 0.07, 0.1), m('brushB', { color: 0x2e6fd8, roughness: 0.35, clearcoat: 0.5 }), 0, 0.03, 0);
      add(new THREE.BoxGeometry(0.2, 0.05, 0.085), m('bristle', { color: 0x3a2a1e, roughness: 0.9 }), 0, -0.025, 0);
      add(new THREE.TorusGeometry(0.035, 0.012, 6, 12, Math.PI), m('brushB', {}), 0, 0.07, 0);
      break;
    }
    case 'fork': {
      add(new THREE.CylinderGeometry(0.02, 0.02, 1.0), m('wood', { color: 0xc89a5c, roughness: 0.6 }), 0, 0.3, 0);
      add(new THREE.BoxGeometry(0.22, 0.04, 0.03), m('metalF', { color: 0xd0d4da, metalness: 1, roughness: 0.3 }), 0, -0.2, 0);
      for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.01, 0.006, 0.2), m('metalF', {}), -0.09 + i * 0.06, -0.3, 0);
      break;
    }
    case 'bucket':
    case 'water': {
      const b = add(new THREE.CylinderGeometry(0.15, 0.12, 0.24, 18, 1, true), m('bucket', { color: 0x3a8fd8, roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide }));
      add(new THREE.CircleGeometry(0.12, 18), m('bucket', {}), 0, -0.12, 0, -Math.PI / 2);
      add(new THREE.TorusGeometry(0.15, 0.008, 6, 20, Math.PI), m('metalF', { color: 0xd0d4da, metalness: 1, roughness: 0.3 }), 0, 0.12, 0);
      if (type === 'water') add(new THREE.CircleGeometry(0.14, 18), m('waterI', { color: 0x4aa0ff, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 }), 0, 0.08, 0, -Math.PI / 2);
      break;
    }
    case 'grain': {
      add(new THREE.CylinderGeometry(0.16, 0.1, 0.12, 16, 1, true), m('scoop', { color: 0xf3b31c, roughness: 0.4, side: THREE.DoubleSide }));
      add(new THREE.SphereGeometry(0.15, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), m('grainM', { color: 0xe8c25a, roughness: 0.9 }), 0, 0.0, 0).scale.set(1, 0.4, 1);
      break;
    }
    case 'ball': {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      const cols = ['#ff4d6d', '#ffffff', '#ffd84a', '#ffffff', '#4fc3ff', '#ffffff'];
      cols.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(i * 256 / 6, 0, 256 / 6 + 1, 128); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      add(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.25, clearcoat: 1 }));
      break;
    }
    case 'lead': {
      // aufgerollter Führstrick mit Karabiner
      const rope = m('rope', { color: 0x3a7bd5, roughness: 0.75 });
      for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.1 - i * 0.008, 0.016, 8, 22), rope, 0, -0.06 - i * 0.012, 0.02 * i, 0, Math.PI / 2 + i * 0.25, 0);
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8), m('snap', { color: 0xdfe3e8, metalness: 1, roughness: 0.25 }), 0, -0.2, 0.05);
      break;
    }
    case 'blanket': {
      // zusammengefaltete Decke
      const geo = new THREE.BoxGeometry(0.42, 0.13, 0.3, 1, 1, 1);
      add(geo, blanketMat(variant), 0, -0.1, 0.06);
      add(new THREE.BoxGeometry(0.43, 0.025, 0.31), blanketTrim(variant), 0, -0.04, 0.06);
      add(new THREE.BoxGeometry(0.43, 0.025, 0.31), blanketTrim(variant), 0, -0.16, 0.06);
      break;
    }
  }
  return g;
}

// ---------- Hufeisen ----------
let shoeGeo;
export function makeHorseshoe() {
  if (!shoeGeo) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.22, -0.35 * Math.PI, 1.35 * Math.PI, false);
    shape.absarc(0, 0, 0.13, 1.35 * Math.PI, -0.35 * Math.PI, true);
    shoeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 24 });
    shoeGeo.center();
  }
  const mat = m('gold', { color: 0xffc83a, metalness: 1, roughness: 0.18, emissive: 0x6a4a00, emissiveIntensity: 0.35 });
  const mesh = new THREE.Mesh(shoeGeo, mat);
  mesh.castShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  mesh.rotation.z = Math.PI;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffe28a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
  glow.material.map = new THREE.CanvasTexture(c);
  glow.scale.setScalar(1.2);
  g.add(glow);
  return g;
}

// ---------- Mist-Haufen ----------
let manureGeo;
export function makeManure() {
  if (!manureGeo) {
    const s = new SDFShape();
    const pts = [[0, 0.06, 0, 0.13], [0.12, 0.05, 0.05, 0.1], [-0.1, 0.05, 0.06, 0.1], [0.03, 0.15, 0.0, 0.09], [-0.04, 0.05, -0.1, 0.1], [0.08, 0.04, -0.09, 0.08]];
    for (const [x, y, z, r] of pts) s.add({ t: 'sph', c: [x, y, z], r, k: 0.05, color: 0x5a3a1c });
    for (let i = 0; i < 6; i++) s.paint({ t: 'sph', c: [(Math.random() - 0.5) * 0.3, 0.12, (Math.random() - 0.5) * 0.3], r: 0.04, color: 0xd9b04a, soft: 0.01 });
    manureGeo = meshShape(s, { cell: 0.015, skin: false });
  }
  const mesh = new THREE.Mesh(manureGeo, mats.manure || (mats.manure = makeToyMaterial({ roughness: 0.7, clearcoat: 0.5, hairStreak: 0 })));
  mesh.castShadow = true;
  mesh.scale.setScalar(1.6);
  return mesh;
}

// ---------- Sattel ----------
export function makeSaddle(padColor) {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 24, 1), new THREE.MeshPhysicalMaterial({ color: padColor, roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(0xffffff) }));
  pad.scale.set(1.05, 1, 1.15);
  g.add(pad);
  const seat = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m('leather', { color: 0x5a2e17, roughness: 0.4, clearcoat: 0.7 }));
  seat.scale.set(0.95, 0.42, 1.3);
  seat.position.y = 0.01;
  g.add(seat);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), m('leather', {}));
  pommel.position.set(0, 0.1, 0.3); pommel.scale.set(1.4, 1, 1);
  g.add(pommel);
  const cantle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 16, Math.PI), m('leather', {}));
  cantle.position.set(0, 0.06, -0.32); cantle.rotation.x = -0.6;
  g.add(cantle);
  for (const sx of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.45, 0.05), m('leather', {}));
    strap.position.set(sx * 0.36, -0.22, 0.12); strap.rotation.z = sx * 0.15;
    g.add(strap);
    const stir = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 12), m('metalF', { color: 0xd0d4da, metalness: 1, roughness: 0.3 }));
    stir.position.set(sx * 0.4, -0.47, 0.12); stir.rotation.y = Math.PI / 2;
    g.add(stir);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
