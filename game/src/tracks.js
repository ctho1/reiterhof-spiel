// Spuren im Schnee: Schuhe, Hufe, Pfoten, Hasensprünge und Hühnerfüße. Jeder Abdruck ist eine kleine Karte
// mit Relief (Mulde + aufgeworfener Rand), die auf dem Schnee liegt und langsam wieder zuschneit.
import * as THREE from 'three';
import { LOD } from './detail.js';
import { U } from './snow.js';
import { landN } from './terrain.js';

const C = 128, KINDS = ['shoe', 'hoof', 'paw', 'cat', 'rabbit', 'chicken', 'body'];
// Zeichnung je Art (weiß = eingedrückt), Blickrichtung oben
const DRAW = {
  shoe(g) { g.beginPath(); g.ellipse(64, 44, 17, 26, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(64, 90, 13.5, 17, 0, 0, 7); g.fill(); g.fillRect(53, 58, 22, 26); g.fillStyle = '#9a9a9a'; for (let i = 0; i < 8; i++) if (i !== 4) g.fillRect(50, 25 + i * 10, 28, 3.4); },
  hoof(g) { g.beginPath(); g.ellipse(64, 62, 33, 36, 0, 0, 7); g.fill(); g.fillStyle = '#7d7d7d'; g.beginPath(); g.ellipse(64, 68, 20, 24, 0, 0, 7); g.fill(); g.fillStyle = '#d8d8d8'; g.beginPath(); g.moveTo(64, 54); g.lineTo(78, 98); g.lineTo(50, 98); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.moveTo(64, 82); g.lineTo(71, 104); g.lineTo(57, 104); g.fill(); },
  paw(g) { g.beginPath(); g.ellipse(64, 80, 22, 18, 0, 0, 7); g.fill(); for (const [x, y, a] of [[34, 56, -0.4], [52, 38, -0.12], [76, 38, 0.12], [94, 56, 0.4]]) { g.beginPath(); g.ellipse(x, y, 9.5, 13.5, a, 0, 7); g.fill(); g.beginPath(); g.ellipse(x + a * 14, y - 19, 2.6, 5, a, 0, 7); g.fill(); } },
  cat(g) { g.beginPath(); g.ellipse(64, 78, 20, 16, 0, 0, 7); g.fill(); for (const [x, y, a] of [[36, 58, -0.4], [53, 42, -0.12], [75, 42, 0.12], [92, 58, 0.4]]) { g.beginPath(); g.ellipse(x, y, 9.5, 11.5, a, 0, 7); g.fill(); } },
  rabbit(g) { for (const s of [-1, 1]) { g.beginPath(); g.ellipse(64 + s * 25, 40, 9.5, 23, s * 0.1, 0, 7); g.fill(); } g.beginPath(); g.ellipse(58, 84, 7, 9, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(68, 106, 7, 9, 0, 0, 7); g.fill(); },
  chicken(g) { g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = '#fff'; for (const a of [-0.62, 0, 0.62, Math.PI]) { const l = a === Math.PI ? 22 : 50; g.beginPath(); g.moveTo(64, 78); g.lineTo(64 + Math.sin(a) * l, 78 - Math.cos(a) * l); g.stroke(); } },
  body(g) { g.beginPath(); g.ellipse(64, 64, 42, 42, 0, 0, 7); g.fill(); },
};
function blur(src, r) {
  const n = C, tmp = new Float32Array(n * n), out = new Float32Array(n * n), w = [];
  let s = 0; for (let i = -r * 2; i <= r * 2; i++) { const v = Math.exp(-i * i / (2 * r * r * 0.6)); w.push(v); s += v; }
  const pass = (a, b, dx, dy) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let i = -r * 2; i <= r * 2; i++) { const X = x + dx * i, Y = y + dy * i; if (X >= 0 && Y >= 0 && X < n && Y < n) v += a[Y * n + X] * w[i + r * 2]; } b[y * n + x] = v / s; } };
  pass(src, tmp, 1, 0); pass(tmp, out, 0, 1); return out;
}
function atlas() {
  const W = C * KINDS.length, data = new Uint8Array(W * C * 4);
  KINDS.forEach((k, ki) => {
    const c = document.createElement('canvas'); c.width = c.height = C; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, C, C); g.fillStyle = '#fff'; DRAW[k](g);
    const px = g.getImageData(0, 0, C, C).data, m = new Float32Array(C * C); for (let i = 0; i < C * C; i++) m[i] = px[i * 4] / 255;
    const d = blur(m, k === 'body' ? 5 : 2), wide = blur(m, 6), H = new Float32Array(C * C);
    for (let i = 0; i < C * C; i++) { const n = 0.92 + 0.16 * Math.random(); H[i] = -d[i] + Math.max(0, wide[i] - d[i] * 0.9) * 0.75 * n; }
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      const at = (X, Y) => H[Math.min(C - 1, Math.max(0, Y)) * C + Math.min(C - 1, Math.max(0, X))], i = y * C + x, o = (y * W + ki * C + x) * 4;
      const e = Math.min(x, y, C - 1 - x, C - 1 - y) / 8;
      data[o] = 127.5 + THREE.MathUtils.clamp((at(x + 1, y) - at(x - 1, y)) * 3.2, -1, 1) * 127; data[o + 1] = 127.5 + THREE.MathUtils.clamp((at(x, y + 1) - at(x, y - 1)) * 3.2, -1, 1) * 127;
      data[o + 2] = Math.min(1, d[i]) * 255; data[o + 3] = Math.min(1, Math.max(d[i] * 1.6, wide[i] * 2.6)) * Math.min(1, e) * 255;
    }
  });
  const t = new THREE.DataTexture(data, W, C, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Tracks {
  constructor(game, scene) {
    this.game = game; this.N = LOD.mobile ? 700 : 2600; this.i = 0; this.used = 0; this.t = 0; this.count = {};
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3).setUsage(THREE.DynamicDrawUsage); // Art, Zeit, Tiefe
    g.setAttribute('aInfo', this.info);
    this.u = { uTrk: { value: atlas() }, uNow: { value: 0 }, uFall: { value: 0 }, uSnow: U.uSnow };
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aInfo; varying vec3 vI; varying vec2 vQ; varying vec3 vTx, vTz;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = aInfo; vQ = uv; mat3 im3 = mat3(instanceMatrix); vTx = normalize(mat3(modelViewMatrix) * (im3 * vec3(1., 0., 0.))); vTz = normalize(mat3(modelViewMatrix) * (im3 * vec3(0., 0., 1.)));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uTrk; uniform float uNow, uFall, uSnow; varying vec3 vI; varying vec2 vQ; varying vec3 vTx, vTz; vec4 trk; float trF;')
        .replace('#include <color_fragment>', `#include <color_fragment>
{ trk = texture2D(uTrk, vec2((clamp(vQ.x, .01, .99) + vI.x) / ${KINDS.length.toFixed(1)}, 1.0 - vQ.y));
  float age = (uNow - vI.y); trF = (1.0 - smoothstep(0.35, 1.0, age)) * smoothstep(0.35, 0.8, uSnow);
  float deep = trk.b * vI.z * trF;
  diffuseColor.rgb = mix(vec3(.80, .86, .95), vec3(.40, .52, .74), clamp(deep * 1.05, 0., 1.));
  diffuseColor.a = trk.a * trF; if (diffuseColor.a < .01) discard; }`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 s = (trk.xy * 2. - 1.) * vI.z * trF * 1.35; normal = normalize(normal - normalize(vTx) * s.x - normalize(vTz) * s.y); }');
    };
    m.customProgramCacheKey = () => 'tracks1';
    this.mesh = new THREE.InstancedMesh(g, m, this.N); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 1;
    this.mesh.userData.noTop = this.mesh.userData.noSnow = true; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0); this.q2 = new THREE.Quaternion(); this.n = new THREE.Vector3(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  floor(x, z) { return this.game.physics.terrain?.(x, z) ?? 0; }
  // liegt hier gerade Schnee? (genug gefallen, freier Himmel, kein Wasser)
  snowAt(x, y, z) {
    if (U.uSnow.value < 0.35 || y - this.floor(x, z) > 0.4) return false;
    if (this.game.world.landscape && !this.game.world.landscape.on) return true;
    const top = this.game.topMap?.at(x, z) ?? 0;
    return top - y < 1.0 && !this.game.physics.waterAt(x, z);
  }
  // Abdruck setzen; w = Kartenbreite in Metern, l = Länge
  add(kind, x, y, z, yaw, w, l = w, side = 1, depth = 1) {
    if (!this.snowAt(x, y, z)) return false;
    const top = this.game.topMap?.at(x, z) ?? 0, h = top - y > -0.02 && top - y < 0.3 ? top : y + 0.03;
    const i = this.i; this.i = (i + 1) % this.N; this.used = Math.min(this.N, this.used + 1);
    this.q.setFromAxisAngle(this.up, yaw + Math.PI + (Math.random() - 0.5) * 0.12);
    if (z > 29 && this.game.physics.terrain) this.q.premultiply(this.q2.setFromUnitVectors(this.up, landN(x, z, this.n)));   // am Hang
    this.mesh.setMatrixAt(i, this.m4.compose(this.p.set(x, h + 0.008 + (i % 7) * 0.0006, z), this.q, this.s.set(w, 1, l)));
    this.info.setXYZ(i, KINDS.indexOf(kind), this.t, depth * (0.88 + Math.random() * 0.2)); this.info.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.count = this.used; this.count[kind] = (this.count[kind] ?? 0) + 1;
    return true;
  }
  // Zeit läuft nur, solange es schneit: nach gut vier Minuten ist ein Abdruck zugeschneit
  update(dt) {
    this.t += dt * U.uSnow.value / 260; this.u.uNow.value = this.t;
    this.mesh.visible = U.uSnow.value > 0.3 && this.used > 0;
    if (U.uSnow.value < 0.05 && this.used) { this.used = this.i = this.mesh.count = 0; }
  }
}
