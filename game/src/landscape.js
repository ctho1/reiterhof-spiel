// Die Landschaft rund um den Reiterhof: Himmel (Wolken, Sonne, Mond, Sterne, Polarlicht), Berge, Hügel,
// Wald, Weidezaun. Tageszeit und Wetter kommen aus daylight.js.
import * as THREE from 'three';
import * as T from './textures.js';
import { treeGeo, treeMaterials, makeTree, windU } from './trees.js';
import { LOD } from './detail.js';

export const AREA = { x0: -34, x1: 88, z0: -20, z1: 26 };
const ss = THREE.MathUtils.smoothstep;
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }
const fbm = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1 + 5, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3 + 9) * 0.2;
const outside = (x, z) => Math.hypot(Math.max(AREA.x0 - x, 0, x - AREA.x1), Math.max(AREA.z0 - z, 0, z - AREA.z1));
export function landY(x, z) {
  const d = outside(x, z) - 1.2; if (d <= 0) return 0;
  return ss(d, 0, 30) * (fbm(x * 0.03 + 3, z * 0.03) * 7 - 1.2) + Math.pow(Math.max(0, d - 14) / 100, 1.35) * (3 + 15 * fbm(x * 0.012, z * 0.012 + 7));
}

const SKY_FS = `
varying vec3 vD;
uniform vec3 uZen, uHor, uGlow, uCl, uCd, uSunD, uSunC, uMt;
uniform float uT, uCov, uStar, uMoon, uAur, uSnowM, uDisc, uGain;
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n2(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ float a = .5, s = 0.; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < OCT; i++){ s += a * n2(p); p = m * p; a *= .5; } return s; }
float ridge(vec2 q, float k){ float a = 0., w = .5; for (int i = 0; i < 5; i++){ a += w * (1. - abs(2. * n2(q * k) - 1.)); k *= 2.05; w *= .5; } return a; }
void main(){
  vec3 d = normalize(vD); float e = d.y; float up = max(e, 0.);
  vec3 col = mix(uHor, uZen, pow(smoothstep(0., .75, up), .62));
  float sd = max(dot(d, uSunD), 0.);
  col += uGlow * (pow(sd, 5.) * .35 + pow(sd, 40.) * .6) * (1. - uCov * .75);
  // Sterne und Mond
  if (uStar > .01) {
    vec3 q = d * 150.; vec3 id = floor(q); float r = h3(id); vec3 c = fract(q) - .5;
    float tw = .6 + .4 * sin(uT * (1. + r * 3.) + r * 90.);
    col += vec3(.85, .92, 1.) * smoothstep(.985, 1., r) * smoothstep(.28, .02, length(c)) * tw * uStar * 2.6 * smoothstep(.02, .25, e);
    // Milchstraße
    float mw = exp(-pow(dot(d, normalize(vec3(.5, .35, -.75))) * 3.4, 2.));
    col += vec3(.16, .18, .34) * mw * (.3 + fb(d.xz * 5. + d.y * 3.)) * uStar * .55;
  }
  if (uMoon > .01) {
    float md = length(cross(d, uSunD)); float dm = step(0., dot(d, uSunD));
    float disc = smoothstep(.046, .043, md) * dm; vec2 mp = vec2(dot(d, normalize(cross(uSunD, vec3(0, 1, 0)))), d.y - uSunD.y) * 34.;
    col = mix(col, vec3(1.0, .97, .86) * (1.75 - .8 * smoothstep(.35, .75, fb(mp + 4.))), disc * uMoon);
    col += vec3(.34, .44, .8) * (exp(-md * 9.) * .5 + exp(-md * 34.) * .8) * dm * uMoon * (1. - disc);
  }
  col += uSunC * smoothstep(.9992, .99965, sd) * 14. * uDisc * (1. - uCov);
  // Polarlicht: weiche Vorhänge
  if (uAur > .01 && e > .02) {
    vec2 p = d.xz / (e + .28); float w = 0.;
    for (int i = 0; i < 3; i++) { float fi = float(i); float x = p.y + fi * .55 + 1.1 + (fb(vec2(p.x * .8 + uT * .018, fi * 4. + uT * .012)) - .5) * 1.7; float ray = .55 + .45 * n2(vec2(p.x * 16. + uT * .25, fi * 9.)); w += exp(-abs(x) * 5.5) * ray * (1. - fi * .22); }
    vec3 ac = mix(vec3(.12, .95, .55), vec3(.55, .25, .95), smoothstep(.18, .6, e));
    col += ac * w * uAur * smoothstep(.03, .2, e) * .62;
  }
  // Wolken
  if (e > .005) {
    vec2 p = d.xz / (e + .16) * 1.15 + vec2(uT * .006, uT * .002);
    float c = fb(p * 1.25); float lo = mix(.60, .22, uCov);
    float a = smoothstep(lo, lo + .22, c) * smoothstep(.0, .13, e);
    float l = fb(p * 1.25 + normalize(uSunD.xz + 1e-3) * .16);
    float lit = clamp(.62 + (c - l) * 3.4, 0., 1.);
    vec3 cc = mix(uCd, uCl, lit) + uGlow * pow(sd, 6.) * .55;
    col = mix(col, cc, a * mix(.88, .97, uCov));
  }
  // Berge in zwei Reihen
  vec2 az = normalize(d.xz + 1e-5);
  for (int i = 0; i < 2; i++) {
    float fi = float(i); vec2 q = az * (2.1 + fi * 1.3) + fi * 17. + 3.;
    float k = 1.6 + fi * .5; float r0 = ridge(q, k), r1 = ridge(q + vec2(-az.y, az.x) * .035, k);
    float rough = ridge(q * 5., k) - .5;
    float h = mix(.075, .05, fi) + r0 * r0 * mix(.30, .19, fi) + rough * .022;
    float m = smoothstep(-.0018, .0018, h - e);
    if (m > 0.) {
      // Felsgrate: Rillen laufen schräg den Hang hinab, Licht von der Sonnenseite
      vec2 tg = vec2(-az.y, az.x); float sg = dot(tg, uSunD.xz) < 0. ? -1. : 1.;
      vec2 g = q * 3.2 + tg * (n2(q * 5. + e * 9.) - .5) * .5 + az * e * 8.; float tx = fb(g * 3.);
      float f0 = ridge(g, 1.), f1 = ridge(g + tg * sg * .05 + az * .03, 1.);
      float side = clamp(.52 + (f0 - f1) * 3.2 + (r0 - r1) * 2.5 * sg + (tx - .5) * .5, 0., 1.);
      float cap = smoothstep(.0, .06, e - mix(.17, .27, fi) + (tx - .5) * .12 + (r0 - .5) * .05); cap = max(cap, uSnowM * smoothstep(.22, .5, tx + .25));
      vec3 rock = mix(uMt * .55, uMt * 1.15, side); vec3 sn = mix(uCd * .9, uCl * 1.05, side);
      vec3 mc = mix(rock, sn, cap); float haze = mix(.60, .36, fi); haze = mix(haze, 1., smoothstep(.09, -.01, e) * .8);
      col = mix(col, mix(mc, uHor + uGlow * pow(sd, 3.) * .25, haze), m);
    }
  }
  col = mix(col, uHor * .92, smoothstep(.02, -.03, e));
  gl_FragColor = vec4(col * uGain, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Landscape {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.on = true;
    this.group = new THREE.Group(); scene.add(this.group);
    this.buildSky(); this.buildGround(); this.buildForest(); this.buildEdge();
  }
  buildSky() {
    const c = () => ({ value: new THREE.Color() });
    this.u = { uZen: c(), uHor: c(), uGlow: c(), uCl: c(), uCd: c(), uSunC: c(), uMt: c(), uSunD: { value: new THREE.Vector3(0, 1, 0) }, uT: { value: 0 }, uCov: { value: 0 }, uStar: { value: 0 }, uMoon: { value: 0 }, uAur: { value: 0 }, uSnowM: { value: 0 }, uDisc: { value: 1 }, uGain: { value: 1 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true, defines: { OCT: LOD.mobile ? 3 : 5 },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }', fragmentShader: SKY_FS });
    this.sky = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), m);
    this.sky.frustumCulled = false; this.sky.renderOrder = 50; /* nach allem Festen: nur sichtbare Himmelspixel rechnen */ this.sky.userData.noTop = this.sky.userData.noSnow = true;
    this.group.add(this.sky);
  }
  buildGround() {
    const axis = (a, b, reach) => { const v = [], out = []; for (let x = a - 2; x <= b + 2.01; x += 2) v.push(x); let s = 2.4, x = 0; while (x < reach) { x += s; s *= 1.13; out.push(x); } return [...out.map((o) => a - 2 - o).reverse(), ...v, ...out.map((o) => v[v.length - 1] + o)]; };
    const X = axis(AREA.x0, AREA.x1, 175), Z = axis(AREA.z0, AREA.z1, 175), pos = [], col = [], uv = [], idx = [], c = new THREE.Color();
    for (const z of Z) for (const x of X) {
      const y = landY(x, z), n = fbm(x * 0.07, z * 0.07 + 20), n2 = fbm(x * 0.31 + 40, z * 0.31); pos.push(x, y, z); uv.push(x / 2.6, z / 2.6);
      c.setHSL(0.245 + n * 0.05, 0.46, 0.33 + n * 0.12);
      if (outside(x, z) < 1) c.lerp(new THREE.Color(0xa58a5c), ss(n2, 0.5, 0.72) * 0.55);
      col.push(c.r, c.g, c.b);
    }
    const w = X.length; for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const r = rngTex();
    const m = new THREE.MeshStandardMaterial({ map: r, vertexColors: true, roughness: 1 });
    const n = T.photoTex('matgrass_n', [1, 1]); if (n) { m.normalMap = n; m.normalScale = new THREE.Vector2(0.7, 0.7); }
    this.ground = new THREE.Mesh(g, m); this.ground.receiveShadow = true; this.group.add(this.ground);
  }
  buildForest() {
    const r = T.rng(2024), M = treeMaterials(), lots = { s1: [], s2: [], t1: [], t2: [], s1f: [], s2f: [], t1f: [], t2f: [] };   // f = fern: ohne Schattenwurf
    const N = LOD.mobile ? 260 : 760; let tries = 0, n = 0;
    while (n < N && tries++ < 9000) {
      const near = r() < 0.55, reach = near ? 26 : 105, x = AREA.x0 - reach + r() * (122 + 2 * reach), z = AREA.z0 - reach + r() * (46 + 2 * reach), d = outside(x, z);
      if (d < 3.4) continue;
      const den = fbm(x * 0.035 + 11, z * 0.035); if (den < 0.40 + (z > 26 ? 0.07 : 0) || r() > 0.9) continue;
      const spruce = r() < 0.70 + d * 0.004, k = spruce ? (r() < 0.5 ? 's1' : 's2') : (r() < 0.5 ? 't1' : 't2');
      lots[d > 8 ? k + 'f' : k].push([x, landY(x, z) - 0.1, z, spruce ? 1.15 + r() * 1.15 : 1.35 + r() * 0.8, r() * 6.28]); n++;
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (const k in lots) {
      const G = treeGeo(k[0] === 's' ? 'spruce' : 'tree', { s1: 1, s2: 2, t1: 5, t2: 7 }[k.slice(0, 2)], k[2] ? 0.36 : 0.5);
      for (const [geo, mat] of [[G.leaf, M.leaf], [G.bark, M.bark]]) {
        const im = new THREE.InstancedMesh(geo, mat, lots[k].length);
        lots[k].forEach(([x, y, z, s, a], i) => { q.setFromAxisAngle(up, a); im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.9 + (a % 1) * 0.25), s))); im.setColorAt(i, c.setHSL(0.2, 0.05, 0.78 + (a * 7 % 1) * 0.22)); });
        im.castShadow = !LOD.mobile && !k[2] && mat === M.leaf; im.receiveShadow = true; im.frustumCulled = false; im.userData.noTop = true; this.group.add(im);
      }
    }
  }
  // Grenze: Weidezaun ringsum, Hecken am Durchgang zur Wiese
  buildEdge() {
    const wood = this.world.M.pineDark, P = [], R = [], o = 0.25, a = AREA;
    const run = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.8); for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; P.push([x, z]); for (const y of [0.5, 0.95]) R.push([x + (x1 - x0) / n / 2, y, z + (z1 - z0) / n / 2, L / n + 0.1, Math.atan2(-(z1 - z0), x1 - x0)]); } };
    run(a.x0 - o, a.z0 - o, a.x1 + o, a.z0 - o); run(a.x1 + o, a.z0 - o, a.x1 + o, a.z1 + o); run(a.x1 + o, a.z1 + o, a.x0 - o, a.z1 + o); run(a.x0 - o, a.z1 + o, a.x0 - o, a.z0 - o);
    const m = new THREE.Matrix4(), pg = new THREE.CylinderGeometry(0.09, 0.11, 1.35, 9).translate(0, 0.6, 0), rg = new THREE.CylinderGeometry(0.055, 0.06, 1, 7).rotateZ(Math.PI / 2);
    const pi = new THREE.InstancedMesh(pg, wood, P.length), ri = new THREE.InstancedMesh(rg, wood, R.length), e = new THREE.Euler();
    P.forEach(([x, z], i) => pi.setMatrixAt(i, m.makeRotationY(i * 1.7).setPosition(x, 0, z)));
    R.forEach(([x, y, z, l, rot], i) => ri.setMatrixAt(i, m.compose(new THREE.Vector3(x, y + (hash(i, 3) - 0.5) * 0.04, z), new THREE.Quaternion().setFromEuler(e.set(0, rot, (hash(i, 1) - 0.5) * 0.03)), new THREE.Vector3(l, 1, 1))));
    for (const im of [pi, ri]) { im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.noTop = true; this.group.add(im); }
    for (const z of [-17, 24]) { const h = makeTree('hedge', 3); h.rotation.y = Math.PI / 2; h.position.set(34, 0, z); if (z > 0) h.scale.x = 0.68; this.group.add(h); }
    for (const z of [-14.4, 21.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 4.1, 12).translate(0, 2.05, 0), wood); p.position.set(33.95, 0, z); p.castShadow = true; p.userData.noTop = true; this.group.add(p); }
  }
  // Farbe des Bodens (für die Grashalme darauf)
  colorAt(x, z) { const c = (this._c ??= new THREE.Color()).setHSL(0.245 + fbm(x * 0.07, z * 0.07 + 20) * 0.05, 0.46, 0.33 + fbm(x * 0.07, z * 0.07 + 20) * 0.12); c.getRGB(c, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; }
  setOn(on) { this.on = on; for (const e of this.world.matEdge ?? []) e.visible = !on; this.group.visible = on; for (const o of this.world.room ?? []) o.visible = !on; }
  apply(c, sunPos, snow, rain) {
    const u = this.u, G = this._g ?? (this._g = new THREE.Color());
    const cov = Math.max(rain * 0.95, snow * (c.stars > 0.5 ? 0.25 : 0.62)), grey = Math.max(rain * 0.75, snow * 0.35);
    const lum = (x) => x.r * 0.3 + x.g * 0.59 + x.b * 0.11;
    for (const [k, v] of [['uZen', c.zen], ['uHor', c.hor], ['uCl', c.cl], ['uCd', c.cd]]) { const l = lum(v); u[k].value.copy(v).lerp(G.setRGB(l * 0.95, l, l * 1.08), grey * (k === 'uZen' ? 1 : 0.7)); }
    if (rain > 0) { u.uCl.value.multiplyScalar(1 - 0.35 * rain); u.uCd.value.multiplyScalar(1 - 0.3 * rain); }
    u.uGlow.value.copy(c.glow).multiplyScalar(1 - 0.7 * grey); u.uSunC.value.copy(c.sunCol); u.uMt.value.copy(c.mt);
    u.uSunD.value.set(sunPos[0], sunPos[1], sunPos[2] - 2).normalize();
    u.uCov.value = cov; u.uStar.value = c.stars * (1 - rain * 0.9); u.uMoon.value = c.stars * (1 - rain * 0.8); u.uDisc.value = 1 - c.stars;
    u.uAur.value = c.stars * (1 - rain) * (0.45 + 0.75 * snow); u.uSnowM.value = snow;
    this.fogCol = u.uHor.value;
  }
  update(t) { this.u.uT.value = t; windU.uTreeT.value = t; }
}
function rngTex() {
  // Grasgrund: neutrale Halmstruktur, die Farbe kommt aus den Eckpunkten
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = T.rng(99);
  g.fillStyle = '#b9bdb0'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
  for (let i = 0; i < 16000; i++) { const x = r() * S, y = r() * S, l = 6 + r() * 12, a = r() * 6.28, v = 90 + r() * 165; g.strokeStyle = `rgba(${v},${v},${v * 0.86},0.5)`; g.lineWidth = 1 + r() * 1.4; for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { if (x + ox < -20 || x + ox > S + 20 || y + oy < -20 || y + oy > S + 20) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
