// Die Landschaft rund um den Reiterhof: Himmel (Wolken, Sonne, Mond, Sterne, Polarlicht), Berge, Hügel,
// Wald, Weidezaun. Tageszeit und Wetter kommen aus daylight.js.
import * as THREE from 'three';
import * as T from './textures.js';
import { treeGeo, treeMaterials, makeTree, windU } from './trees.js';
import { LOD } from './detail.js';

import { AREA, GATE, landY, outside, bigDist, fbm, hash, groundMesh, limit } from './terrain.js';
import { Weidegras } from './weidegras.js';
import { terrU } from './terrain.js';
export { AREA, landY };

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
    // Haufenwolken: große Ballen, feine Ränder, unten grau und auf der Sonnenseite hell
    vec2 ps = normalize(uSunD.xz + 1e-3); float big = n2(p * .55 + 3.);
    float c = fb(p * 1.25) * .86 + big * .17; float lo = mix(.535, .20, uCov);
    float a = smoothstep(lo, lo + mix(.10, .22, uCov), c) * smoothstep(.0, .10, e);
    float l = fb(p * 1.25 + ps * .13) * .86 + n2((p + ps * .13) * .55 + 3.) * .17;
    float lit = clamp(.74 + (c - l) * 4.6 - smoothstep(lo + .08, lo + .34, c) * .42, 0., 1.);
    vec3 cc = mix(uCd, uCl, lit) * mix(1., 1.12, lit) + uGlow * pow(sd, 6.) * .55;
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
    this.ground = groundMesh(); this.group.add(this.ground);
    this.gras = new Weidegras(this.group);
  }
  buildForest() {
    const r = T.rng(2024), M = treeMaterials(), lots = { s1: [], s2: [], t1: [], t2: [], s1f: [], s2f: [], t1f: [], t2f: [] };   // f = fern: ohne Schattenwurf
    const N = LOD.mobile ? 520 : 1750, plant = (x, z, d, spruce) => {
      const k = spruce ? (r() < 0.5 ? 's1' : 's2') : (r() < 0.5 ? 't1' : 't2');
      lots[d > 9 ? k + 'f' : k].push([x, landY(x, z) - 0.1, z, spruce ? 1.15 + r() * 1.25 : 1.35 + r() * 0.85, r() * 6.28]);
    };
    let tries = 0, n = 0;
    // Waldrand rund um die Weite Wiese: Baum an Baum, mal Tannen, mal Laubbäume
    for (let i = 0, a = 0; i < 1400 && a < 6.283; i++) {
      a += 0.0125 + r() * 0.014; let l = 40; while (bigDist(27 + Math.sin(a) * l, 104 + Math.cos(a) * l) < 2.4) l += 1; l += r() * r() * 6;
      const x = 27 + Math.sin(a) * l, z = 104 + Math.cos(a) * l, d = outside(x, z); if (d < 2.3) continue;
      plant(x, z, d, fbm(x * 0.05, z * 0.05 + 4) > 0.45); n++;
    }
    while (n < N && tries++ < 16000) {
      const near = r() < 0.5, reach = near ? 30 : 110, x = -70 - reach + r() * (194 + 2 * reach), z = AREA.z0 - reach + r() * (204 + 2 * reach), d = outside(x, z);
      if (d < 3.4 || (near && d > 32)) continue;
      const den = fbm(x * 0.035 + 11, z * 0.035); if (den < 0.38 || r() > 0.92) continue;
      plant(x, z, d, r() < 0.62 + d * 0.004); n++;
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
    run(a.x0 - o, a.z0 - o, a.x1 + o, a.z0 - o); run(a.x1 + o, a.z0 - o, a.x1 + o, a.z1 + o); run(a.x1 + o, a.z1 + o, GATE.x + GATE.half, a.z1 + o); run(GATE.x - GATE.half, a.z1 + o, a.x0 - o, a.z1 + o); run(a.x0 - o, a.z1 + o, a.x0 - o, a.z0 - o);
    const m = new THREE.Matrix4(), pg = new THREE.CylinderGeometry(0.09, 0.11, 1.35, 9).translate(0, 0.6, 0), rg = new THREE.CylinderGeometry(0.055, 0.06, 1, 7).rotateZ(Math.PI / 2);
    const pi = new THREE.InstancedMesh(pg, wood, P.length), ri = new THREE.InstancedMesh(rg, wood, R.length), e = new THREE.Euler();
    P.forEach(([x, z], i) => pi.setMatrixAt(i, m.makeRotationY(i * 1.7).setPosition(x, 0, z)));
    R.forEach(([x, y, z, l, rot], i) => ri.setMatrixAt(i, m.compose(new THREE.Vector3(x, y + (hash(i, 3) - 0.5) * 0.04, z), new THREE.Quaternion().setFromEuler(e.set(0, rot, (hash(i, 1) - 0.5) * 0.03)), new THREE.Vector3(l, 1, 1))));
    for (const im of [pi, ri]) { im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.noTop = true; this.group.add(im); }
    // der Südzaun steht jetzt mitten in der Welt: fest, aber mit dem Pferd zu überspringen
    const ph = this.world.physics, xl = GATE.x - GATE.half, xr = GATE.x + GATE.half;
    for (const [x0, x1] of [[a.x0 - 1, xl], [xr, a.x1 + 1]]) ph.box((x0 + x1) / 2, GATE.z, (x1 - x0) / 2, 0.1, 0, 1.0).walkable = false;
    this.buildGate(wood);
    for (const z of [-17, 24]) { const h = makeTree('hedge', 3); h.rotation.y = Math.PI / 2; h.position.set(34, 0, z); if (z > 0) h.scale.x = 0.68; this.group.add(h); }
    for (const z of [-14.4, 21.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 4.1, 12).translate(0, 2.05, 0), wood); p.position.set(33.95, 0, z); p.castShadow = true; p.userData.noTop = true; this.group.add(p); }
  }
  // Hohes Holztor zur Weiten Wiese: zwei Stämme, Querbalken, Schild an Ketten, Blumenkübel
  buildGate(wood) {
    const g = new THREE.Group(), add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.noTop = true; g.add(m); return m; };
    const h = 4.5, ph = this.world.physics, std = (o) => new THREE.MeshStandardMaterial(o);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.17, 0.22, h, 14).translate(0, h / 2, 0), wood, s * GATE.half, 0, 0); ph.box(GATE.x + s * GATE.half, GATE.z, 0.2, 0.2, 0, h);
      add(new THREE.CylinderGeometry(0.075, 0.085, 1.5, 9), wood, s * (GATE.half - 0.5), h - 0.72, 0).rotation.z = -s * 0.8;
      add(new THREE.CylinderGeometry(0.42, 0.33, 0.5, 18), this.world.M.pine, s * (GATE.half + 0.85), 0.25, -0.75); ph.box(GATE.x + s * (GATE.half + 0.85), GATE.z - 0.75, 0.4, 0.4, 0, 0.5).walkable = false;
      const b = makeTree('bush', 8); b.scale.setScalar(0.62); b.position.set(s * (GATE.half + 0.85), 0.42, -0.75); g.add(b);
      for (let i = 0; i < 11; i++) { const a = i * 2.4, q = 0.16 + (i % 4) * 0.08; add(new THREE.SphereGeometry(0.055, 8, 6), std({ color: [0xff7fb0, 0xffd34d, 0xffffff][i % 3], roughness: 0.6 }), s * (GATE.half + 0.85) + Math.cos(a) * q, 1.02 - q * 0.55, -0.75 + Math.sin(a) * q); }
      add(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), std({ color: 0x3a3a40, metalness: 0.8, roughness: 0.4 }), s * 1.35, h - 0.42, 0);
    }
    const beam = add(new THREE.CylinderGeometry(0.14, 0.15, GATE.half * 2 + 1.3, 12).rotateZ(Math.PI / 2), wood, 0, h - 0.15, 0);
    const tx = std({ map: T.textTex('✿  Weite Wiese  ✿', { w: 1024, h: 200, size: 104, bg: '#fff3d9', color: '#3f7a2c', border: '#8a5a2c' }), roughness: 0.6 });
    // Dicht vor der Kamera (sie folgt den Reiterinnen durchs Tor) werden Balken und Schild durchsichtig
    const clear = (m) => { m = m.clone(); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ float gd = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (smoothstep(2.6, 5.0, length(vViewPosition)) < gd + .001) discard; }'); }; m.customProgramCacheKey = () => 'tor'; return m; };
    const w2 = clear(wood), t2 = clear(tx); beam.material = w2;
    add(new THREE.BoxGeometry(3.5, 0.68, 0.09), [w2, w2, w2, w2, t2, t2], 0, h - 0.92, 0);
    g.position.set(GATE.x, 0, GATE.z); this.group.add(g);
  }
  // draußen: Hügel, Weite Wiese und durchgehender Boden · Kinderzimmer: ebener Boden bis zur Wand
  setOn(on) {
    const P = this.world.physics; P.terrain = on ? landY : null; P.limit = on ? limit : null;
    for (const o of this.world.indoor ?? []) o.visible = !on;
    this.on = on; for (const e of this.world.matEdge ?? []) e.visible = !on; this.group.visible = on; for (const o of this.world.room ?? []) o.visible = !on;
  }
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
    terrU.uCloud.value = (1 - c.stars) * (1 - rain) * (1 - snow * 0.7);
  }
  update(t) { this.u.uT.value = t; windU.uTreeT.value = t; }
}
