// Schnee-Modus: Schneefall, Schneedecke auf allen Oberflächen, Schneemänner
import * as THREE from 'three';
import { topU, OPEN_GLSL } from './skymap.js';

export const U = { uSnow: { value: 0 }, uSnowTime: { value: 0 }, uWet: { value: 0 } };

const SNOW_VS_HEAD = `
varying vec3 vSnowW;`;
const SNOW_VS = `
{
  vec4 sw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    sw = instanceMatrix * sw;
  #endif
  #ifdef USE_BATCHING
    sw = batchingMatrix * sw;
  #endif
  vSnowW = (modelMatrix * sw).xyz;
}`;
const SNOW_FS_HEAD = `
uniform float uSnow; uniform float uSnowAll; uniform float uWet;
varying vec3 vSnowW;
${OPEN_GLSL}
float snH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float snH2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Rauschen mit Ableitung: x = Wert, yz = Steigung
vec3 snD(vec2 x){ vec2 i = floor(x), f = fract(x), u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
  float a = snH2(i), b = snH2(i + vec2(1,0)), c = snH2(i + vec2(0,1)), d = snH2(i + vec2(1,1));
  return vec3(a + (b-a)*u.x + (c-a)*u.y + (a-b-c+d)*u.x*u.y, du * (vec2(b-a, c-a) + (a-b-c+d)*u.yx)); }`;
const SNOW_FS = `
float snOpen = (uSnow > 0.001 || uWet > 0.001) ? openSky(vSnowW) : 1.0;
if (uWet > 0.001) {
  // Regen: Oberseiten dunkler und glänzend nass
  vec3 wn2 = inverseTransformDirection(normal, viewMatrix);
  float up2 = smoothstep(0.3, 0.9, wn2.y);
  float wt = uWet * (0.5 + 0.5 * up2) * snOpen;
  diffuseColor.rgb *= 1.0 - 0.2 * wt;
  roughnessFactor = mix(roughnessFactor, 0.16, wt * up2 * 0.8);
}
if (uSnow > 0.001) {
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec2 q = vSnowW.xz + vSnowW.y * 0.37;
  vec3 n1 = snD(q * 0.75), n2 = snD(q * 2.9), n3 = snD(q * 13.0);
  float n = n1.x * 0.5 + n2.x * 0.32 + n3.x * 0.18;
  float cover = smoothstep(0.40, 0.70, wn.y + (n - 0.5) * 0.42) * uSnow;
  cover = max(cover, uSnow * uSnowAll * smoothstep(0.30, 0.62, n + wn.y * 0.30));
  cover *= snOpen;
  float flatk = smoothstep(0.75, 0.97, wn.y);
  float dist = length(vViewPosition);
  // Schneewehen: sanfte Wellen und feine Körnung
  vec2 sl = (n1.yz * 0.75 * 0.17 + n2.yz * 2.9 * 0.026 + n3.yz * 13.0 * 0.0042 * (1.0 - smoothstep(6.0, 16.0, dist))) * flatk;
  vec3 sn = normalize(mix(wn, vec3(0.0, 1.0, 0.0), 0.35 * flatk) + vec3(-sl.x, 0.0, -sl.y));
  normal = normalize(mix(normal, normalize((viewMatrix * vec4(sn, 0.0)).xyz), cover));
  vec3 snowCol = mix(vec3(0.70, 0.79, 0.93), vec3(0.90, 0.935, 0.98), smoothstep(0.28, 0.66, n1.x * 0.55 + n2.x * 0.45));
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, cover);
  roughnessFactor = mix(roughnessFactor, 0.72, cover);
  metalnessFactor *= 1.0 - cover;
  // feines Glitzern, wandert mit dem Blick
  float gf = 1.0 - smoothstep(3.0, 11.0, dist);
  if (gf > 0.0) {
    vec2 gc = floor(q * 95.0); float gh = snH2(gc); vec2 gp = fract(q * 95.0) - 0.5;
    float tw = fract(gh * 57.0 + dot(normalize(vViewPosition), vec3(7.0, 9.0, 5.0)) * 1.6);
    totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * step(0.978, gh) * smoothstep(0.90, 1.0, tw) * smoothstep(0.42, 0.05, length(gp)) * cover * gf * 1.6 * (0.25 + 0.75 * smoothstep(0.0, 0.5, uSnow));
  }
}`;

// Material um Schneedecke erweitern (einmalig; danach nur Regler uSnow)
export function addSnowToMaterial(mat, all = 0) {
  if (!mat || mat.userData.snow || !(mat.isMeshStandardMaterial)) return;
  mat.userData.snow = true;
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey.bind(mat);
  const uAll = { value: all };
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, topU);
    sh.uniforms.uSnow = U.uSnow;
    sh.uniforms.uWet = U.uWet;
    sh.uniforms.uSnowAll = uAll;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + SNOW_VS_HEAD)
      .replace('#include <project_vertex>', '#include <project_vertex>' + SNOW_VS);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>' + SNOW_FS_HEAD)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + SNOW_FS);
  };
  mat.customProgramCacheKey = () => prevKey() + '|snow2' + (all ? 'a' : '');
  mat.needsUpdate = true;
}

function snowmanAt(x, z, s, hat) {
  const g = new THREE.Group();
  const snowM = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.75 });
  const coal = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 });
  const rs = [0.42, 0.31, 0.22];
  let y = 0;
  rs.forEach((r, i) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), snowM);
    y += i === 0 ? r * 0.85 : r * 1.65;
    b.position.y = y;
    b.scale.y = 0.94;
    b.castShadow = true; b.receiveShadow = true;
    g.add(b);
    if (i === 1) for (const k of [-0.1, 0.04, 0.17]) { const c = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), coal); c.position.set(0, y + k - 0.03, r * 0.97); g.add(c); }
  });
  const hy = y;
  for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), coal); e.position.set(sx * 0.075, hy + 0.06, 0.19); g.add(e); }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.5 }));
  nose.rotation.x = Math.PI / 2; nose.position.set(0, hy, 0.3); g.add(nose);
  for (let i = 0; i < 5; i++) { const a = Math.PI * (0.2 + i * 0.15); const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), coal); m.position.set(Math.cos(a) * 0.1, hy - 0.08 - Math.sin(a) * 0.035, 0.19); g.add(m); }
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 10, 28), new THREE.MeshStandardMaterial({ color: hat ? 0xd6334a : 0x4f86e8, roughness: 0.9 }));
  scarf.rotation.x = Math.PI / 2; scarf.position.y = hy - 0.17; g.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.03), scarf.material); tail.position.set(0.12, hy - 0.3, 0.17); tail.rotation.z = 0.2; g.add(tail);
  const twig = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.9 });
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.55, 6), twig);
    arm.position.set(sx * 0.48, rs[0] * 1.7 + 0.1, 0); arm.rotation.z = sx * -1.0; g.add(arm);
  }
  if (hat) {
    const hm = new THREE.MeshStandardMaterial({ color: 0x1b1b22, roughness: 0.6 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 24), hm); brim.position.y = hy + 0.17; g.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.25, 24), hm); top.position.y = hy + 0.3; g.add(top);
  } else {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe85a9a, roughness: 0.9 }));
    cap.position.y = hy + 0.06; g.add(cap);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 })); pom.position.y = hy + 0.27; g.add(pom);
  }
  g.position.set(x, 0, z); g.rotation.y = (Math.random() - 0.5) * 0.8; g.scale.setScalar(s);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.noSnow = o.userData.noTop = true; } });
  return g;
}

export class Snow {
  constructor(game, scene) {
    this.game = game;
    this.on = (new URLSearchParams(location.search).get('wetter') || localStorage.getItem('hofWetter') || 'sonne') === 'schnee';
    this.k = this.on ? 1 : 0;
    // Schneedecke für alle Welt-Materialien (Tiere und Figuren ausgenommen)
    const skip = new Set();
    for (const a of game.animals) a.root?.traverse((o) => skip.add(o));
    for (const m of game.grass?.meshes ?? []) skip.add(m);
    for (const f of game.ambient?.flies ?? []) f.g.traverse((o) => skip.add(o));
    scene.traverse((o) => {
      if (!o.isMesh || skip.has(o) || o.userData.noSnow) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) if (!m.userData?.uniforms) addSnowToMaterial(m, o.userData.leaf || m.alphaTest === 0.38 ? 0.6 : 0);
    });
    if (game.grass?.mat) addSnowToMaterial(game.grass.mat, 0.55);
    // Schneeflocken
    const N = 7000;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = Math.random() * 60; pos[i * 3 + 1] = Math.random() * 30; pos[i * 3 + 2] = Math.random() * 60;
      seed[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.flakeU = { ...topU, uT: U.uSnowTime, uA: { value: 0 }, uScale: { value: 60 } };
    this.flakes = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.flakeU, transparent: true, depthWrite: false,
      vertexShader: `attribute float aSeed; uniform float uT, uScale; varying float vS;${OPEN_GLSL}
void main(){ vec3 p = position;
  float sp = 0.7 + aSeed * 0.9;
  p.y = mod(p.y - uT * sp, 30.0);
  p.xz = cameraPosition.xz + mod(p.xz - cameraPosition.xz + 30.0, 60.0) - 30.0;   // die Flocken wandern mit der Kamera mit
  p.x += sin(uT * 0.6 + aSeed * 40.0) * 0.6 + sin(uT * 1.7 + aSeed * 13.0) * 0.15;
  p.z += cos(uT * 0.5 + aSeed * 30.0) * 0.6;
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  vS = 0.5 + aSeed; if (openSky(p) < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(uScale * (0.05 + aSeed * 0.05) * 10.0 / -mv.z, 1.0, 24.0); }`,
      fragmentShader: `uniform float uA; varying float vS;
void main(){ vec2 q = gl_PointCoord - 0.5; float r = dot(q, q); if (r > 0.25) discard;
  float a = smoothstep(0.25, 0.02, r); gl_FragColor = vec4(vec3(1.0), a * uA * 0.9); }`,
    }));
    this.flakes.frustumCulled = false;
    this.flakes.renderOrder = 7;
    this.flakes.layers.set(1);
    scene.add(this.flakes);
    // Schneemänner
    this.snowmen = [snowmanAt(-8.5, 2.5, 1.05, true), snowmanAt(-2.8, -6.2, 0.8, false), snowmanAt(-22, 16.5, 1.2, false), snowmanAt(8, 14.2, 0.95, true), snowmanAt(49.2, -11.4, 1.15, true), snowmanAt(60.5, 16.5, 0.9, false), snowmanAt(76, 6, 1.0, true), snowmanAt(18.2, 34, 1.25, true), snowmanAt(33.5, 36, 0.9, false)];
    for (const s of this.snowmen) { s.visible = false; scene.add(s); }
    this.cols = []; for (const s of this.snowmen) { const sx = s.position.x, sz = s.position.z; this.cols.push(game.physics.box(sx, sz, 0.35 * s.scale.x, 0.35 * s.scale.x, 0, 1.4 * s.scale.x)); }
    this.apply();
  }
  set(on) { this.on = on; }
  apply() {
    const k = this.k;
    U.uSnow.value = THREE.MathUtils.smoothstep(k, 0, 1) * 0.92;
    this.flakeU.uA.value = Math.min(1, k * 1.5);
    this.flakes.visible = k > 0.01;
    for (const c of this.cols) c.enabled = k > 0.3;   // ohne Schnee steht dort auch nichts Unsichtbares im Weg
    for (const s of this.snowmen) {
      s.visible = k > 0.3;
      const sc = s.userData.base ?? (s.userData.base = s.scale.x);
      s.scale.setScalar(sc * THREE.MathUtils.smoothstep(k, 0.3, 1));
    }
    this.game.day?.setSnow(THREE.MathUtils.smoothstep(k, 0, 1));
    if (this.game.day && this.game.day.snow !== (k > 0.5)) { this.game.day.snow = k > 0.5; this.game.day.refreshSky(); }
  }
  update(dt, t, pr = 1) {
    U.uSnowTime.value = t;
    this.flakeU.uScale.value = 60 * pr;
    const target = this.on ? 1 : 0;
    if (this.k !== target) {
      this.k += Math.sign(target - this.k) * dt / 4;
      this.k = THREE.MathUtils.clamp(this.k, 0, 1);
      this.apply();
    }
  }
}
