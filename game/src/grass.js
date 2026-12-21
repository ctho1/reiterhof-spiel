// Instanzierte Grasbüschel auf der Spielmatte, mit Windbewegung.
// Halme sind gebogen (3 Segmente), verjüngen sich und übernehmen die Farbe des Teppichs darunter.
import * as THREE from 'three';
import { LOD } from './detail.js';
import { U } from './snow.js';

function tuftGeometry() {
  const pos = [], col = [], idx = [], nor = [];
  const blades = 9;
  const SEG = 3;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + Math.random() * 0.6;
    const r = 0.012 + Math.random() * 0.04;
    const h = 0.07 + Math.random() * 0.08;
    const w = 0.011 + Math.random() * 0.006;
    const lean = 0.03 + Math.random() * 0.07;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = -dz * w, pz = dx * w;
    const base = pos.length / 3;
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG;
      const bend = lean * t * t; // nach aussen gebogen
      const y = h * t;
      const ww = 1 - t * 0.85;
      const x = cx + dx * bend, z = cz + dz * bend;
      if (k < SEG) pos.push(x - px * ww, y, z - pz * ww, x + px * ww, y, z + pz * ww);
      else pos.push(x, y, z);
      const shade = 0.42 + 0.58 * t; // dunkel am Grund, hell an der Spitze
      const c = [shade * 0.92, shade, shade * 0.85];
      if (k < SEG) col.push(...c, ...c); else col.push(...c);
      // Normalen: nach oben und etwas nach aussen -> weiches, rundes Licht
      const n = new THREE.Vector3(dx * 0.35, 1, dz * 0.35).normalize();
      if (k < SEG) nor.push(n.x, n.y, n.z, n.x, n.y, n.z); else nor.push(n.x, n.y, n.z);
    }
    for (let k = 0; k < SEG - 1; k++) {
      const i0 = base + k * 2;
      idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
    const last = base + (SEG - 1) * 2;
    idx.push(last, last + 1, last + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export function addGrass(scene, world) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  const uniforms = { uTime: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime; sh.uniforms.uSnowG = U.uSnow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uSnowG;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 ip = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
        float wind = sin(uTime*1.7 + ip.x*0.35 + ip.z*0.22) * 0.5 + sin(uTime*3.1 + ip.x*1.3) * 0.25;
        float hh = position.y * position.y * 7.0;
        // Schnee drückt das Gras nieder: nur einzelne Büschel schauen noch heraus
        float gr = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
        transformed.y *= 1.0 - uSnowG * mix(1.0, 0.45, step(0.90, gr)); transformed.y -= uSnowG * 0.05 * step(gr, 0.90);
        transformed.x += wind * hh * 0.35;
        transformed.z += wind * hh * 0.15;`);
    // etwas Durchscheinen: Gegenlicht hellt die Halme auf
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight += diffuseColor.rgb * 0.08;
      #include <opaque_fragment>`);
  };
  const geo = tuftGeometry();
  const M = world.mat;
  // Spielmatte + weitere Flächen (Wiese, Stoppelfeld) aus world.grassAreas
  const areas = [{ x0: M.x0, x1: M.x1, z0: M.z0, z1: M.z1, isGrass: M.isGrass, colorAt: M.colorAt, density: 1, height: 1, y: 0.02, cull: false }, ...(world.grassAreas || [])];
  const meshes = [];
  const plant = (A, parent = scene) => {
    const pts = [];
    const step = 0.15 / Math.sqrt(LOD.grass * (A.density ?? 1));
    for (let x = A.x0 + 0.3; x < A.x1 - 0.3; x += step) {
      for (let z = A.z0 + 0.3; z < A.z1 - 0.3; z += step) {
        const px = x + (Math.random() - 0.5) * step, pz = z + (Math.random() - 0.5) * step;
        if (!A.isGrass(px, pz)) continue;
        // nicht unter Gebaeuden/Zaeunen
        const g = world.physics.groundAt(px, pz, 5, 0.15, 10).h;
        if (g > 0.02) continue;
        if (Math.random() < 0.6) pts.push([px, pz]);
      }
    }
    const mesh = new THREE.InstancedMesh(geo, mat, pts.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const H = A.height ?? 1;
    pts.forEach(([x, z], i) => {
      q.setFromAxisAngle(up, Math.random() * 6.28);
      const k = 0.65 + Math.random() * 0.6;
      s.set(k * (A.stubble ? 0.7 : 1), k * (0.75 + Math.random() * 0.6) * H, k * (A.stubble ? 0.7 : 1));
      p.set(x, A.y ?? 0.02, z);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
      // Farbe des Teppichs an dieser Stelle, leicht aufgehellt und variiert
      const c = A.colorAt ? A.colorAt(x, z) : [0.35, 0.6, 0.3];
      col.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
      col.offsetHSL((Math.random() - 0.5) * 0.03, A.stubble ? 0 : 0.05, (A.stubble ? 0.1 : 0.06) + Math.random() * 0.08);
      mesh.setColorAt(i, col);
    });
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    // die Spielmatte ist fast immer im Bild; Wiese und Feld nur zeichnen, wenn man hinschaut
    if (A.cull === false) mesh.frustumCulled = false;
    else { mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 0.5; }
    parent.add(mesh); meshes.push(mesh);
    return mesh;
  };
  for (const A of areas) plant(A);
  const mesh = meshes[0];
  // Hofrasen rund um die Spielmatte: in Kacheln, die nur in der Nähe der Kinder gezeichnet werden
  const tiles = [];
  const addYard = (land, top, area) => {
    const T = 10;
    for (let x = area.x0; x < area.x1; x += T) for (let z = area.z0; z < area.z1; z += T) {
      const A = { x0: x - 0.3, x1: Math.min(area.x1, x + T) + 0.3, z0: z - 0.3, z1: Math.min(area.z1, z + T) + 0.3, y: 0, density: 0.42, height: 1.1, colorAt: (a, b) => land.colorAt(a, b),
        isGrass: (a, b) => { for (const [i, j] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) if (top.raw(a + i, b + j) > 0.004) return false; return true; } };
      const m = plant(A, land.group);
      if (!m.count) { land.group.remove(m); meshes.pop(); continue; }
      tiles.push({ m, x: x + T / 2, z: z + T / 2 });
    }
  };
  const update = (t, ps) => {
    uniforms.uTime.value = t;
    if (tiles.length) for (const k of tiles) k.m.visible = !ps.length || ps.some((p) => Math.hypot(p.x - k.x, p.z - k.z) < (LOD.mobile ? 20 : 38));
  };
  return { mesh, meshes, addYard, tiles, update };
}
