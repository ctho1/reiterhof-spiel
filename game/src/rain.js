// Regen-Modus: Regenstriche rund um jede Kamera, Tropfenringe am Boden, Pfützen, nasse glänzende
// Oberflächen (uWet in snow.js) und danach ein Regenbogen.
import * as THREE from 'three';
import { U } from './snow.js';
import { LOD } from './detail.js';
import { terrU, TERR_GLSL } from './terrain.js';

const B = 12; // halbe Kantenlänge des Regenwürfels um die Kamera

function dropsMesh(n) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const off = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    off[i * 3] = (Math.random() * 2 - 1) * B; off[i * 3 + 1] = Math.random() * 16; off[i * 3 + 2] = (Math.random() * 2 - 1) * B;
    seed[i] = Math.random();
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  g.instanceCount = n;
  const u = { uT: { value: 0 }, uA: { value: 0 }, uCol: { value: new THREE.Color(0xdfe9ff) } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aOff; attribute float aSeed; uniform float uT; varying float vA; varying float vY;
void main(){
  vec3 c = aOff;
  c.y = mod(c.y - uT * (10.0 + aSeed * 4.0), 16.0) - 0.5;
  c.xz = cameraPosition.xz + mod(c.xz - cameraPosition.xz + ${B.toFixed(1)}, ${(2 * B).toFixed(1)}) - ${B.toFixed(1)};
  vec3 d = normalize(vec3(0.12, -1.0, 0.05));
  vec3 view = normalize(c - cameraPosition);
  vec3 side = normalize(cross(d, view));
  float len = 0.38 + aSeed * 0.3;
  vec3 p = c + side * position.x * 0.014 - d * position.y * len;
  float dist = length(c.xz - cameraPosition.xz);
  vA = (1.0 - smoothstep(${(B * 0.65).toFixed(1)}, ${B.toFixed(1)}, dist)) * (0.55 + aSeed * 0.45);
  vY = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `uniform float uA; uniform vec3 uCol; varying float vA; varying float vY;
void main(){ gl_FragColor = vec4(uCol, uA * vA * 0.42 * (1.0 - vY * 0.8)); }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.layers.set(1);
  return { mesh, u };
}

function ripplesMesh(n) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const off = new Float32Array(n * 2), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { off[i * 2] = (Math.random() * 2 - 1) * B; off[i * 2 + 1] = (Math.random() * 2 - 1) * B; seed[i] = Math.random(); }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  g.instanceCount = n;
  const u = { ...terrU, uT: { value: 0 }, uA: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute vec2 aOff; attribute float aSeed; uniform float uT; ${TERR_GLSL} varying vec2 vUv; varying float vPh; varying float vF;
void main(){
  float cyc = uT * (0.9 + aSeed * 0.5) + aSeed * 7.0;
  float k = floor(cyc);
  vPh = fract(cyc);
  // jeder Ring springt nach dem Verblassen an eine neue Stelle
  vec2 j = vec2(fract(sin(k * 12.9898 + aSeed * 78.233) * 43758.5), fract(sin(k * 39.346 + aSeed * 11.135) * 24634.6)) - 0.5;
  vec2 c = aOff + j * 3.0;
  c = cameraPosition.xz + mod(c - cameraPosition.xz + ${B.toFixed(1)}, ${(2 * B).toFixed(1)}) - ${B.toFixed(1)};
  vUv = position.xz;
  vF = 1.0 - smoothstep(${(B * 0.55).toFixed(1)}, ${(B * 0.95).toFixed(1)}, length(c - cameraPosition.xz));
  vec3 p = vec3(c.x + position.x * 0.2, 0.075 + (c.y > 28.0 ? terrY(c) : 0.0), c.y + position.z * 0.2);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `uniform float uA; varying vec2 vUv; varying float vPh; varying float vF;
void main(){
  float r = length(vUv);
  float rad = vPh * 0.95;
  float ring = smoothstep(rad - 0.12, rad, r) - smoothstep(rad, rad + 0.1, r);
  float a = ring * (1.0 - vPh) * uA * vF * 0.55;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vec3(0.92, 0.95, 1.0), a);
}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.layers.set(1);
  return { mesh, u };
}

function rainbowMesh(radius, tube) {
  const geo = new THREE.TorusGeometry(radius, tube, 6, 80, Math.PI);
  const u = { uA: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uA; varying vec2 vUv; varying vec3 vP;
vec3 hue(float h){ return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
void main(){
  // Ring von außen (rot) nach innen (violett) über den Rohrquerschnitt
  float r = length(vP.xy);
  float t = clamp((r - ${(radius - tube).toFixed(2)}) / ${(2 * tube).toFixed(2)}, 0.0, 1.0);
  vec3 c = hue((1.0 - t) * 0.78);
  float edge = smoothstep(0.0, 0.18, t) * smoothstep(1.0, 0.82, t);
  float foot = smoothstep(0.0, 2.5, vP.y);
  gl_FragColor = vec4(mix(c, vec3(1.0), 0.18), edge * foot * uA * 0.5);
}`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, u };
}

export class Rain {
  constructor(game, scene) {
    this.game = game;
    this.on = false;
    this.k = 0;       // Regen sichtbar 0..1
    this.wet = 0;     // wie nass alles ist (trocknet langsam)
    this.drops = dropsMesh(LOD.mobile ? 1600 : 3800);
    this.rip = ripplesMesh(LOD.mobile ? 160 : 420);
    scene.add(this.drops.mesh, this.rip.mesh);
    // Pfützen auf Wegen und Wiesen
    this.puddles = [];
    // weicher Rand über eine Alpha-Maske
    const am = document.createElement('canvas'); am.width = am.height = 128;
    { const g2 = am.getContext('2d'), gr = g2.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.75, '#fff'); gr.addColorStop(1, '#000'); g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128); }
    const pm = new THREE.MeshPhysicalMaterial({ color: 0x2f4a68, roughness: 0.03, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0, depthWrite: false, envMapIntensity: 2.4, alphaMap: new THREE.CanvasTexture(am) });
    this.puddleMat = pm;
    const ray = new THREE.Raycaster();
    const floorish = [];
    scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && o.receiveShadow) floorish.push(o); });
    const spots = [[2.2, 1.8, 1.2], [-6, 9.5, 1.0], [-20, 4.5, 1.4], [9.5, 13.6, 1.1], [-14, 18.5, 1.0], [42.2, -3.2, 1.0], [47.5, -5.6, 1.3], [57, -5.3, 1.1], [48.6, 3.5, 0.9], [67.2, 2, 1.1], [80, 23.2, 1.2], [76, -16.9, 1.0], [24.5, 10.5, 0.9]];
    for (const [x, z, s] of spots) {
      ray.set(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0, -1, 0));
      ray.far = 1.4;
      const hit = ray.intersectObjects(floorish, false).find((h) => h.point.y < 0.3);
      const y = (hit ? hit.point.y : 0) + 0.006;
      const geo = new THREE.CircleGeometry(1, 28);
      const pos = geo.attributes.position, uvs = geo.attributes.uv;
      for (let i = 1; i < pos.count; i++) { const a = Math.atan2(pos.getY(i), pos.getX(i)); const r = 1 + 0.18 * Math.sin(a * 3 + x) + 0.1 * Math.sin(a * 5 + z); pos.setXY(i, pos.getX(i) * r, pos.getY(i) * r); uvs.setXY(i, 0.5 + pos.getX(i) / r * 0.5, 0.5 + pos.getY(i) / r * 0.5); }
      const m = new THREE.Mesh(geo, pm);
      m.rotation.x = -Math.PI / 2; m.rotation.z = x * 0.7;
      m.position.set(x, y, z); m.scale.set(s, s * 0.7, 1);
      m.receiveShadow = true; m.renderOrder = 2; m.visible = false;
      scene.add(m);
      this.puddles.push(m);
    }
    // Regenbogen über der Koppel und über der großen Wiese
    this.bows = [rainbowMesh(10, 0.9), rainbowMesh(11, 1.0), rainbowMesh(62, 4.5)];
    this.bows[2].mesh.position.set(27, -6, 172);
    this.bows[0].mesh.position.set(11, -1.2, -3); this.bows[0].mesh.rotation.y = 0.15;
    this.bows[1].mesh.position.set(50, -1.4, -14); this.bows[1].mesh.rotation.y = -0.1;
    for (const b of this.bows) { b.mesh.visible = false; scene.add(b.mesh); }
    this.bowT = 0;
  }
  set(on) {
    if (this.on && !on && this.k > 0.5 && this.game.day?.phase !== 'nacht') this.bowT = 40;
    this.on = on;
    if (on) this.bowT = 0;
  }
  update(dt, t) {
    const target = this.on ? 1 : 0;
    if (this.k !== target) this.k = THREE.MathUtils.clamp(this.k + Math.sign(target - this.k) * dt / 3, 0, 1);
    this.wet = THREE.MathUtils.clamp(this.wet + (this.on ? dt / 12 : -dt / 50), 0, 1);
    const k = this.k * this.k * (3 - 2 * this.k);
    this.drops.u.uT.value = t; this.drops.u.uA.value = k;
    this.rip.u.uT.value = t; this.rip.u.uA.value = k;
    this.drops.mesh.visible = this.rip.mesh.visible = k > 0.01;
    U.uWet.value = this.wet * 0.9;
    this.puddleMat.opacity = THREE.MathUtils.smoothstep(this.wet, 0.15, 0.8) * 0.8;
    for (const p of this.puddles) p.visible = this.puddleMat.opacity > 0.01;
    this.game.day?.setRain(k);
    // Regenbogen erscheint nach dem Regen und verblasst langsam
    if (this.bowT > 0) this.bowT = Math.max(0, this.bowT - dt);
    const ba = this.bowT > 0 ? Math.min(1, (40 - this.bowT) / 4) * Math.min(1, this.bowT / 8) * (1 - k) : 0;
    for (const b of this.bows) { b.u.uA.value = ba; b.mesh.visible = ba > 0.01; }
  }
}
