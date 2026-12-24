// Gras und Blumen draußen, ganz auf der Grafikkarte: Drei Teppiche aus Büscheln wandern mit jeder Kamera mit
// (jedes Büschel springt unsichtbar an die nächste Stelle vor der Kamera). So ist überall dichtes Gras,
// egal wie groß die Welt ist, und der Aufbau kostet fast keine Zeit.
import * as THREE from 'three';
import { LOD } from './detail.js';
import { rng } from './textures.js';
import { TERR_GLSL, terrU, landY } from './terrain.js';
import { U, addSnowToMaterial } from './snow.js';

// Büschel aus gebogenen Halmen: position, aB = (Höhenanteil, Zufall des Halms, Art)
function tuft(r, blades, seg, wid, spread) {
  const pos = [], ab = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = (b + r()) / blades * 6.283, rad = spread * Math.sqrt(r()), h = 0.6 + 0.4 * r(), w = wid * (0.75 + 0.5 * r()), lean = 0.16 + r() * 0.42, rnd = r();
    const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad, dx = Math.cos(a + 0.5), dz = Math.sin(a + 0.5), base = pos.length / 3;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, bend = lean * t * t * h, ww = w * (1 - t * t * 0.9), y = h * (t - 0.10 * lean * t * t);
      if (k < seg) { pos.push(cx + dx * bend + dz * ww, y, cz + dz * bend - dx * ww, cx + dx * bend - dz * ww, y, cz + dz * bend + dx * ww); ab.push(t, rnd, 0, t, rnd, 0); }
      else { pos.push(cx + dx * bend, y, cz + dz * bend); ab.push(1, rnd, 0); }
    }
    for (let k = 0; k < seg - 1; k++) { const i = base + k * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    const l = base + (seg - 1) * 2; idx.push(l, l + 1, l + 2);
  }
  return { pos, ab, idx };
}
// Blume: Stiel, sechs gewölbte Blütenblätter, gelbe Mitte (Art 1 = Blatt außen, 1.4 = Blatt innen, 2 = Mitte).
// y bis 1 ist der Stiel (wächst mit der Grashöhe), was darüber liegt, ist der Kopf in fester Größe, leicht zur Seite geneigt
function flower() {
  const pos = [], ab = [], idx = [], ct = Math.cos(0.62), st = Math.sin(0.62);
  const v = (x, y, z, k) => { pos.push(x * ct + y * st, 1.06 + y * ct - x * st, z); ab.push(0.75, 0.5, k); return pos.length / 3 - 1; };
  const s = (x, y, z, t) => { pos.push(x, y, z); ab.push(t, 0.5, 0); return pos.length / 3 - 1; };
  for (const [x, z] of [[0.024, 0], [0, 0.024]]) { const a = s(-x, 0, -z, 0), b = s(x, 0, z, 0), c = s(-x * 0.7, 1.04, -z * 0.7, 0.6), d = s(x * 0.7, 1.04, z * 0.7, 0.6); idx.push(a, b, c, b, d, c); }
  for (let i = 0; i < 6; i++) {
    const t = i / 6 * 6.283, o = [Math.cos(t), Math.sin(t)], n = [-o[1], o[0]], P = (r, w, y, k) => v(o[0] * r + n[0] * w, y, o[1] * r + n[1] * w, k);
    const p0 = P(0.02, 0, 0, 1.4), l1 = P(0.09, 0.052, 0.045, 1.2), r1 = P(0.09, -0.052, 0.045, 1.2), m1 = P(0.10, 0, 0.025, 1.3), l2 = P(0.155, 0.040, 0.062, 1), r2 = P(0.155, -0.040, 0.062, 1), e = P(0.182, 0, 0.055, 1);
    idx.push(p0, l1, m1, p0, m1, r1, l1, l2, m1, m1, r2, r1, l2, e, m1, m1, e, r2);
  }
  const m = v(0, 0.06, 0, 2), ring = []; for (let i = 0; i < 6; i++) { const t = i / 6 * 6.283; ring.push(v(Math.cos(t) * 0.048, 0.028, Math.sin(t) * 0.048, 1.8)); }
  for (let i = 0; i < 6; i++) idx.push(m, ring[(i + 1) % 6], ring[i]);
  return { pos, ab, idx };
}

function layer(shape, o) {
  const r = rng(o.seed), n = Math.round(Math.sqrt(o.n)), N = n * n, inst = new Float32Array(N * 4), S = o.tile / n;
  for (let i = 0; i < N; i++) { inst[i * 4] = ((i % n) + r()) * S; inst[i * 4 + 1] = (Math.floor(i / n) + r()) * S; inst[i * 4 + 2] = 0.65 + 0.6 * r(); inst[i * 4 + 3] = r() * 6.283; }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape.pos, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(shape.ab, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(shape.pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('aO', new THREE.InstancedBufferAttribute(inst, 4)); g.setIndex(shape.idx); g.instanceCount = N;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.DoubleSide });
  const f = (v) => v.toFixed(3);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, terrU); sh.uniforms.uSnowG = U.uSnow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aO; attribute vec3 aB; uniform float uSnowG; uniform vec4 uPush[4]; varying vec3 vGC; varying float vTip; vec3 gPos;
${TERR_GLSL}`)
      .replace('#include <beginnormal_vertex>', `
vec3 objectNormal;
{ vec3 fw = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); vec2 f2 = fw.xz / max(length(fw.xz), .35);
  vec2 c = cameraPosition.xz + f2 * ${f(o.ahead)}, p = aO.xy + ${f(o.tile)} * floor((c - aO.xy) / ${f(o.tile)} + .5);
  vec2 e = abs(p - c) / ${f(o.tile / 2)}; float cd = distance(vec3(p.x, 0., p.y), vec3(cameraPosition.x, max(0., cameraPosition.y - 6.), cameraPosition.z));
  float k = 1. - smoothstep(.82, 1., max(e.x, e.y)); k *= ${o.near ? `1. - smoothstep(${f(o.near[0])}, ${f(o.near[1])}, cd)` : '1.'}; k *= ${o.far ? `smoothstep(${f(o.far[0])}, ${f(o.far[1])}, cd)` : '1.'};
  // außer Reichweite oder hinter der Kamera: gar nicht erst ausrechnen
  if (k < .02 || (cd > 5. && abs(fw.y) < .6 && dot(p - cameraPosition.xz, f2) < .3 * distance(p, cameraPosition.xz))) { gPos = vec3(p.x, -50., p.y); objectNormal = vec3(0., 1., 0.); vGC = vec3(0.); vTip = 0.; }
  else {
  vec3 mk = terrMask(p); float rnd = tH(floor(p * 7.3)), clump = tN(p * .55 + 11.);
  k *= smoothstep(.35, .8, mk.r + (rnd - .5) * .3);
  ${o.flower ? `float fz = tN(p * .13 + 60.), pat = smoothstep(.46, .74, fz) * .95 + .10; k *= step(rnd, pat * mix(.35, 1., smoothstep(.2, .6, mk.b)));` : ''}
  float hh = ${f(o.h)} * aO.z * mix(.62, 2.1, mk.b) * (.7 + .6 * clump);
  float cs = cos(aO.w), sn = sin(aO.w); vec3 q = position; q.xz = mat2(cs, -sn, sn, cs) * q.xz;
  ${o.flower ? `float t = min(q.y, 1.), hs = ${f(o.wide)} * mix(.85, 1.3, rnd * 7. - floor(rnd * 7.)); q.xz *= hs; q.y = t * hh * 1.12 + max(q.y - 1., 0.) * hs;` : `float t = q.y; q.xz *= ${f(o.wide)} * mix(1., 1.35, mk.b); q.y *= hh;`}
  // Schnee drückt das Gras nieder: nur einzelne Büschel schauen noch heraus
  q.y *= 1. - uSnowG * mix(1., .45, step(.88, rnd));
  // Wind: große Böen laufen über die Wiese, dazu feines Zittern
  float gust = tN(p * .06 - vec2(uGT * .42, uGT * .16)), wind = (gust * 1.5 - .25) * .55 + sin(uGT * 2.6 + p.x * 1.1 + p.y * .7 + rnd * 5.) * .10;
  q.xz += vec2(.93, .36) * wind * t * t * hh * .85 * (1. - uSnowG * .8);
  // Kinder und Pferde drücken das Gras zur Seite
  for (int i = 0; i < 4; i++) { vec2 d = p - uPush[i].xy; float dl = length(d) + 1e-3, a = uPush[i].z * (1. - smoothstep(.15, uPush[i].w, dl)); q.xz += d / dl * a * t * hh * .9; q.y *= 1. - a * .62; }
  gPos = vec3(p.x, terrY(p) - .02, p.y) + q * k; if (k < .02) gPos = vec3(p.x, -50., p.y);
  objectNormal = normalize(vec3(q.x * .5, 1., q.z * .5));
  vec3 base = grassCol(p); vTip = aB.x;
  float far = smoothstep(14., 60., cd);
  vec3 tip = mix(base * 1.9 + vec3(.030, .036, .004), vec3(.42, .40, .13), smoothstep(.62, .95, aB.y) * .45 * mk.b);
  vec3 col = mix(base * .50, tip, mix(aB.x * (.45 + .55 * aB.x), .52, far * .8)); col *= .84 + .32 * aB.y; col *= 1. + (gust - .5) * .5 * aB.x * mix(.4, 1., mk.b);
  ${o.flower ? `if (aB.z > .5) { float s = tH(floor(p * 3.1) + 3.), z = tN(p * .09 + 5.); s = fract(s * .55 + z * 1.6);
    vec3 fc = s < .24 ? vec3(.92, .92, .88) : s < .42 ? vec3(.95, .62, .03) : s < .58 ? vec3(.86, .16, .34) : s < .74 ? vec3(.22, .20, .80) : s < .87 ? vec3(.80, .03, .02) : vec3(.58, .22, .80);
    col = aB.z > 1.5 ? vec3(.80, .46, .03) * (aB.z - 1.) : fc * (1. - (aB.z - 1.) * 1.1); }` : ''}
  vGC = col * cloudSh(p); } }`)
      .replace('#include <begin_vertex>', 'vec3 transformed = gPos;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGC; varying float vTip;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vGC;')
      // Normalen zeigen nach oben (weiches Licht wie der Boden), Rückseiten nicht umdrehen; Gegenlicht lässt die Spitzen leuchten
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * (reflectedLight.directDiffuse * .30 * vTip + .05);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'weide2' + o.seed;
  addSnowToMaterial(m, 0.55);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.noTop = mesh.userData.noSnow = true;
  return mesh;
}

export class Weidegras {
  constructor(parent) {
    const q = LOD.mobile ? 0.36 : 1, r = rng(31);
    this.group = new THREE.Group(); parent.add(this.group);
    this.layers = [
      layer(tuft(r, 7, 3, 0.05, 0.30), { seed: 1, n: 21000 * q, tile: 30, ahead: 10.5, near: [16, 21], h: 0.20, wide: 0.24 }),
      layer(tuft(r, 4, 2, 0.13, 0.55), { seed: 2, n: 60000 * q, tile: 118, ahead: 44, far: [13, 19], h: 0.21, wide: 0.44 }),
      layer(flower(), { seed: 3, n: 5200 * q, tile: 56, ahead: 20, h: 0.25, wide: 0.34, flower: true }),
    ];
    for (const l of this.layers) this.group.add(l);
  }
  // Wer steht gerade im Gras?
  update(t, bodies) {
    terrU.uGT.value = t;
    for (let i = 0; i < 4; i++) {
      const b = bodies[i], v = terrU.uPush.value[i];
      if (!b) { v.z = 0; continue; }
      v.set(b.x, b.z, Math.max(0, 1 - Math.max(0, b.y - landY(b.x, b.z)) * 1.5), b.r);
    }
  }
}
