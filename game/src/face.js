// Gesicht der Mädchen: Lider und Lippen sind eigene, feine Netze, die nahtlos auf der Kopfform liegen.
// Beide kennen zwei Zustände (Auge offen/zu, Mund zu/lachend) und werden im Shader dazwischen überblendet.
// Wangenrot, Brauen und Nasenlöcher stehen in einer kleinen gemalten Textur, die von vorne aufs Gesicht fällt.
import * as THREE from 'three';
import { makeToyMaterial } from './sdf.js';
import { baked } from './bake.js';
import { LOD } from './detail.js';

const { smoothstep, lerp, clamp } = THREE.MathUtils;
const lin = (c) => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

// ---------- Netz aus Ringen ----------
// ring(r, i, m) -> { x, y, z, c, o } für Ring r, Segment i, Zustand m (0/1); edge(p) -> Normale der Kopfform
function ringMesh(rings, N, ring, edge, extra) {
  const pos = [[], []], nor = [[], []], col = [], occ = [], idx = [];
  for (let r = 0; r < rings; r++) for (let i = 0; i < N; i++) {
    for (const m of [0, 1]) { const p = ring(r, i, m); pos[m].push(p.x, p.y, p.z); if (!m) { col.push(...p.c); occ.push(p.o ?? 0); } }
  }
  for (let r = 0; r < rings - 1; r++) for (let i = 0; i < N; i++) {
    const a = r * N + i, b = r * N + (i + 1) % N, c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  for (const m of [0, 1]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos[m], 3)); g.setIndex(idx); g.computeVertexNormals();
    const n = nor[m] = Array.from(g.attributes.normal.array);
    // außen in die Normalen der Kopfform übergehen, dann sieht man keinen Rand
    for (let r = rings - 4; r < rings; r++) for (let i = 0; i < N; i++) {
      const k = (r * N + i) * 3, t = (r - (rings - 5)) / 4, e = edge(pos[m][k], pos[m][k + 1], pos[m][k + 2]);
      const v = new THREE.Vector3(lerp(n[k], e[0], t), lerp(n[k + 1], e[1], t), lerp(n[k + 2], e[2], t)).normalize();
      n[k] = v.x; n[k + 1] = v.y; n[k + 2] = v.z;
    }
  }
  extra?.({ pos, nor, col, occ, idx });
  const g = new THREE.BufferGeometry(), F = (a, s) => new THREE.Float32BufferAttribute(a, s), n = pos[0].length / 3;
  g.setAttribute('position', F(pos[0], 3)); g.setAttribute('normal', F(nor[0], 3));
  g.setAttribute('aPos2', F(pos[1], 3)); g.setAttribute('aNor2', F(nor[1], 3));
  g.setAttribute('color', F(col, 3)); g.setAttribute('aOcc', F(occ, 1)); g.setAttribute('aPat', F(new Array(n * 3).fill(0), 3));
  g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius *= 1.3;
  return g;
}
function surface(head, hc, u) {
  const z = (x, y) => {
    let lo = hc[2] - 0.1 * u, hi = hc[2] + 0.75 * u;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (head.dist(x, y, m) < 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  const e = 0.004 * u;
  const n = (x, y, zz) => {
    const g = [head.dist(x + e, y, zz) - head.dist(x - e, y, zz), head.dist(x, y + e, zz) - head.dist(x, y - e, zz), head.dist(x, y, zz + e) - head.dist(x, y, zz - e)];
    const l = Math.hypot(...g) || 1; return g.map((v) => v / l);
  };
  return { z, n };
}

// ---------- Augenlider ----------
const EYE_OUT = [0.132, 0.108];
function lidGeo(head, hc, u, F, eye, skin) {
  const N = LOD.mobile ? 40 : 72, S = surface(head, hc, u), { c: E, re, sx } = eye;
  const rl = re * 1.075, sk = lin(skin), pink = mix3(sk, lin(0xd98878), 0.5), dark = lin(0x160c08);
  const T = [0, 0.05, 0.12, 0.2, 0.3, 0.42, 0.56, 0.7, 0.84, 0.94, 1];
  // Lidspalte: Mandelform; m = 1: das Oberlid liegt auf dem Unterlid
  const rim = (i, m) => {
    const a = (i / N) * Math.PI * 2, cx = Math.cos(a), up = Math.sin(a) >= 0;
    const sh = Math.pow(1 - Math.pow(Math.abs(cx), 2.3), 0.92);
    const lowY = -F.openL * sh;
    let y = up ? lerp(F.openU * sh, lowY * 0.72, m) : lerp(lowY, lowY * 0.74, m);
    y += cx * sx * F.tilt * F.openW;               // äußerer Winkel etwas höher
    return [cx * F.openW * u, y * u, up];
  };
  const ball = (dx, dy, r) => Math.sqrt(Math.max(1e-9, r * r - dx * dx - dy * dy));
  const at = (dx, dy) => {
    const f = S.z(E[0] + dx, E[1] + dy), d2 = dx * dx + dy * dy, l = d2 < rl * rl * 0.98 ? E[2] + ball(dx, dy, rl) : -1;
    return l > 0 ? smax(f, l, 0.05 * u) : f;
  };
  const ring = (r, i, m) => {
    const [rx, ry, up] = rim(i, m), a = (i / N) * Math.PI * 2;
    if (r === 0) return { x: E[0] + rx * 0.985, y: E[1] + ry * 0.97, z: E[2] + ball(rx, ry, re * 0.99), c: pink, o: 0.25 };
    if (r === 1) return { x: E[0] + rx, y: E[1] + ry, z: E[2] + ball(rx, ry, rl), c: pink, o: 0.1 };
    const t = T[r - 1], ox = Math.cos(a) * EYE_OUT[0] * u, oy = Math.sin(a) * EYE_OUT[1] * u;
    const dx = lerp(rx, ox, t), dy = lerp(ry, oy, t);
    let z = at(dx, dy);
    // Lidfalte über dem Auge
    const fold = up ? Math.exp(-(((t - 0.3) / 0.09) ** 2)) * Math.pow(Math.abs(Math.sin(a)), 0.7) : 0;
    z -= fold * 0.008 * u * (1 - m * 0.7);
    return { x: E[0] + dx, y: E[1] + dy, z, c: mix3(mix3(pink, sk, smoothstep(t, 0, 0.16)), lin(0xb9745f), fold * 0.4), o: up ? fold * 0.25 : 0 };
  };
  return ringMesh(T.length + 1, N, ring, S.n, ({ pos, nor, col, occ, idx }) => {
    // Wimpern: dunkler Saum am Oberlid, nach außen länger, mit feinen Spitzen
    const M = LOD.mobile ? 26 : 52, first = pos[0].length / 3;
    for (let j = 0; j <= M; j++) {
      const f = 0.03 + (j / M) * 0.94, i = (sx > 0 ? 1 - f : f) * N / 2, outer = f;
      const len = (0.005 + 0.009 * Math.pow(outer, 3) * (F.lash ?? 1)) * Math.min(1, Math.sin(f * Math.PI) * 3) * u;
      for (const m of [0, 1]) {
        const [rx, ry] = rim(i, m), z = ball(rx, ry, rl), d = new THREE.Vector3(rx * 0.75 + sx * outer * 0.02 * u, ry * 0.2 + (m ? -0.35 : 0.55) * re, z).normalize();
        const p = [E[0] + rx, E[1] + ry, E[2] + z];
        pos[m].push(p[0], p[1] - 0.0035 * u, p[2] + 0.001 * u, p[0], p[1] + 0.0065 * u, p[2] + 0.003 * u, p[0] + d.x * len, p[1] + d.y * len + 0.004 * u, p[2] + d.z * len);
        for (let q = 0; q < 3; q++) nor[m].push(d.x, d.y, d.z);
      }
      for (let q = 0; q < 3; q++) { col.push(...dark); occ.push(0); }
      if (j < M) { const v = first + j * 3; for (const q of [0, 1]) idx.push(v + q, v + q + 3, v + q + 1, v + q + 1, v + q + 3, v + q + 4); }
    }
  });
}

// ---------- Mund ----------
const MOUTH_OUT = { x: 0.185, up: 0.058, dn: 0.14 };
function mouthGeo(head, hc, u, F, skin, lip) {
  const N = LOD.mobile ? 48 : 88, S = surface(head, hc, u), M = F.mouth, sk = lin(skin), lc = lin(lip), line = mix3(lc, lin(0x6a2a2c), 0.55);
  const L = [0, 0.3, 0.62, 0.88, 1], T = [0.07, 0.17, 0.3, 0.45, 0.6, 0.76, 0.9, 1];
  const mid = (x, m) => { const q = Math.abs(x) / (m ? M.w2 : M.w); return (m ? M.smile2 : M.smile) * Math.pow(q, 1.7); };
  const rim = (i, m) => {
    const a = (i / N) * Math.PI * 2, cx = Math.cos(a), up = Math.sin(a) >= 0, w = m ? M.w2 : M.w, x = cx * w;
    const drop = m && !up ? M.open * Math.pow(1 - Math.pow(Math.abs(cx), 2.6), 0.8) : 0;
    return { x, y: M.y + mid(x, m) - drop + (m ? 0.008 : 0) + (up ? 0.0006 : -0.0006), up, cx, sa: Math.sin(a), a };
  };
  const ring = (r, i, m) => {
    const p = rim(i, m), q = 1 - p.cx * p.cx, th = (p.up ? M.upper * (1 - 0.22 * Math.exp(-((p.x / 0.014) ** 2))) : M.lower) * Math.pow(q, 0.62) * (m ? 0.82 : 1);
    const out = (x, y, dz, c, o = 0) => ({ x: hc[0] + x * u, y: hc[1] + y * u, z: S.z(hc[0] + x * u, hc[1] + y * u) + dz * u, c, o });
    if (r === 0) return out(p.x * 0.96, p.y + (p.up ? 1 : -1) * 0.012 * q, -0.045, line, 0.8);
    if (r <= L.length) {
      const v = L[r - 1], y = p.y + (p.up ? 1 : -1) * th * v, x = p.x + p.cx * 0.006 * v;
      const dz = (p.up ? M.puffU : M.puffL) * Math.sin(Math.PI * (0.12 + 0.8 * v)) * Math.pow(q, 0.5) - 0.006 * (1 - v) * Math.pow(q, 0.4);
      const c = v === 0 ? mix3(line, sk, 0.6 * Math.pow(Math.abs(p.cx), 14)) : v === 1 ? mix3(lc, sk, 0.55) : mix3(lc, p.up ? lin(0x9c4a48) : lin(0xf0a8a0), p.up ? 0.14 : 0.16);
      return out(x, y, dz, c, v === 0 ? 0.5 : 0);
    }
    const t = T[r - 1 - L.length], y0 = p.y + (p.up ? 1 : -1) * th, x0 = p.x + p.cx * 0.006;
    const ox = p.cx * MOUTH_OUT.x, oy = M.y + p.sa * (p.up ? MOUTH_OUT.up : MOUTH_OUT.dn);
    // Schatten unter der Unterlippe, Grübchen am Mundwinkel
    const under = !p.up ? Math.exp(-(((t - 0.17) / 0.12) ** 2)) * Math.pow(q, 1.2) : 0, dim = Math.exp(-((t / 0.22) ** 2)) * Math.pow(Math.abs(p.cx), 14);
    const dz = (p.up ? M.puffU : M.puffL) * 0.37 * Math.pow(q, 0.5) * Math.max(0, 1 - t * 4) - under * 0.007 - dim * (m ? 0.012 : 0.004);
    return out(lerp(x0, ox, t), lerp(y0, oy, t), dz, mix3(sk, lin(0xc87a66), under * 0.25 + dim * 0.2 + 0.25 * q * Math.max(0, 1 - t * 9)), under * 0.12 + dim * 0.1);
  };
  return ringMesh(1 + L.length + T.length, N, ring, S.n);
}

// Zähne: kleine gerundete Schaufeln auf einem Bogen, dazu Zunge und dunkler Mundraum
function teethGeo(u, F) {
  const G = F.teeth, pos = [], nor = [], idx = [];
  const tooth = (x, w, h, y, r) => {
    const g = new THREE.SphereGeometry(1, 12, 10), p = g.attributes.position, base = pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      const sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.5);
      const X = sq(p.getX(i)) * w / 2, Y = sq(p.getY(i)) * h / 2, Z = p.getZ(i) * 0.011;
      const px = x + X;
      pos.push(px * u, (y + Y + F.mouth.smile2 * Math.pow(Math.abs(px) / F.mouth.w2, 1.7)) * u, (Z - px * px * r) * u); nor.push(p.getX(i) * 0.35 - px * r * 1.2, p.getY(i) * 0.25, 1);
    }
    for (const i of g.index.array) idx.push(base + i);
  };
  const W = [G.w, G.w * 0.8, G.w * 0.76, G.w * 0.8, G.w * 0.85];
  for (const s of [-1, 1]) { let x = G.gap / 2; W.forEach((w, i) => { tooth(s * (x + w / 2), w * 0.97, G.h * (i === 0 ? 1 : i === 1 ? 0.84 : i === 2 ? 0.92 : 0.8), -G.h * (i === 0 ? 0.5 : i === 1 ? 0.42 : i === 2 ? 0.46 : 0.4), 2.6); x += w * 1.01; }); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.normalizeNormals();
  return g;
}

// ---------- gemalte Textur ----------
const SPAN = 1.1;
function paintFace(c) {
  const Z = LOD.mobile ? 512 : 1024, cv = document.createElement('canvas'); cv.width = cv.height = Z;
  const g = cv.getContext('2d'), F = c.face, hex = (v) => '#' + v.toString(16).padStart(6, '0');
  const X = (x) => (x / SPAN + 0.5) * Z, Y = (y) => (0.5 - y / SPAN) * Z, R = (r) => r / SPAN * Z;
  const rgba = (v, a) => `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`;
  g.fillStyle = hex(c.skin); g.fillRect(0, 0, Z, Z);
  const blob = (x, y, rx, ry, col, a, hard = 0) => {
    g.save(); g.translate(X(x), Y(y)); g.scale(1, ry / rx);
    const q = g.createRadialGradient(0, 0, R(rx) * hard, 0, 0, R(rx));
    q.addColorStop(0, rgba(col, a)); q.addColorStop(0.5, rgba(col, a * 0.55)); q.addColorStop(1, rgba(col, 0));
    g.fillStyle = q; g.beginPath(); g.arc(0, 0, R(rx), 0, 7); g.fill(); g.restore();
  };
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const sx of [-1, 1]) {
    blob(sx * (F.cheekX + 0.045), F.cheekY + 0.012, 0.135, 0.105, c.blush, c.blushAmt);
    blob(sx * F.eyeX, F.eyeY - 0.01, 0.13, 0.1, 0xc98672, 0.16);
    blob(sx * (F.eyeX - 0.075), F.eyeY + 0.02, 0.045, 0.07, 0xb97a66, 0.14);
    // Nasenloch und Nasenflügel
    const N = F.nose;
    blob(sx * N.alaX * 0.72, N.tipY - 0.037, 0.017, 0.009, 0x5e2620, 0.8, 0.2);
    blob(sx * (N.alaX + 0.024), N.tipY - 0.012, 0.012, 0.028, 0xb06a58, 0.3);
    // Braue aus einzelnen Härchen
    const B = F.brow;
    g.lineCap = 'round';
    for (let i = 0; i < 150; i++) {
      const t = Math.pow(rnd(), 0.9), th = B.th * (1 - Math.pow(t, 2.4) * 0.75) * Math.min(1, 0.45 + t * 5);
      const bx = F.eyeX + lerp(-B.in, B.out, t), by = F.eyeY + B.y + B.arch * Math.sin(Math.pow(t, 1.25) * Math.PI * 0.85) - B.drop * t * t + (rnd() - 0.5) * th;
      const a = lerp(1.05, -0.35, Math.min(1, t * 1.25)) + (rnd() - 0.5) * 0.3, l = 0.02 + rnd() * 0.014;
      g.strokeStyle = rgba(c.brows, 0.3 + rnd() * 0.25); g.lineWidth = R(0.0042);
      g.beginPath(); g.moveTo(X(sx * bx), Y(by)); g.quadraticCurveTo(X(sx * (bx + Math.cos(a) * l * 0.5)), Y(by + Math.sin(a) * l * 0.6), X(sx * (bx + Math.cos(a) * l)), Y(by + Math.sin(a) * l * 0.8)); g.stroke();
    }
  }
  blob(0, F.nose.tipY + 0.004, 0.062, 0.05, c.blush, c.blushAmt * 0.62);
  blob(0, F.nose.tipY - 0.052, 0.05, 0.016, 0xa8604e, 0.32);
  blob(0, F.nose.tipY + 0.012, 0.016, 0.013, 0xffffff, 0.22);
  blob(0, -0.43, 0.09, 0.05, c.blush, 0.16);
  blob(0, 0.2, 0.26, 0.12, 0xffe6d2, 0.16);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Hautmaterial mit gemaltem Gesicht und Überblendung zwischen zwei Formen
function faceMaterial(tex, hc, u, double) {
  const m = makeToyMaterial({ roughness: 0.52, clearcoat: 0.1, clearcoatRoughness: 0.5, hairStreak: 0.25, occColor: [0.78, 0.46, 0.4], occAmt: 0.6, sss: true });
  const base = m.onBeforeCompile, U = { uMorph: { value: 0 }, uFace: { value: tex }, uFaceAt: { value: new THREE.Vector4(hc[0], hc[1], hc[2], u) } };
  Object.assign(m.userData.uniforms, U);
  if (double) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aPos2; attribute vec3 aNor2; uniform float uMorph;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (uMorph > 0.0) objectNormal = normalize(mix(objectNormal, aNor2, uMorph));')
      .replace('vObjPos = position;', 'vObjPos = position;\nif (uMorph > 0.0) transformed = mix(transformed, aPos2, uMorph);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uFace; uniform vec4 uFaceAt;')
      .replace('diffuseColor.rgb *= uTint;', `{
    vec3 fq = (P - uFaceAt.xyz) / uFaceAt.w;
    vec3 fc = texture2D(uFace, fq.xy / ${SPAN.toFixed(2)} + 0.5).rgb, f0 = texture2D(uFace, vec2(0.02)).rgb;
    diffuseColor.rgb *= mix(vec3(1.0), fc / max(f0, vec3(0.02)), smoothstep(0.02, 0.2, fq.z) * (1.0 - vPat.y));
  }
  diffuseColor.rgb *= uTint;`);
  };
  m.customProgramCacheKey = () => 'gesicht1';
  return m;
}

// ---------- Augapfel ----------
const eyeballGeo = new THREE.SphereGeometry(1, 36, 26);
function eyeMaterial(iris) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.38 });
  const u = { uIris: { value: new THREE.Color(iris) }, uGaze: { value: new THREE.Vector2() } };
  m.userData.uniforms = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vEP; uniform vec3 uIris; uniform vec2 uGaze;
float eh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float en(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(eh(i), eh(i+vec2(1,0)), f.x), mix(eh(i+vec2(0,1)), eh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  // der Augapfel steht still, nur die Iris wandert (Blickrichtung)
  vec3 e = normalize(vEP), g = normalize(vec3(uGaze, 1.0));
  vec3 gx = normalize(cross(vec3(0.0, 1.0, 0.0), g)), gy = cross(g, gx);
  vec3 n = vec3(dot(e, gx), dot(e, gy), dot(e, g));
  float a = acos(clamp(n.z, -1.0, 1.0)), ang = atan(n.y, n.x);
  const float IR = 0.62, PR = 0.29;
  vec3 col = mix(vec3(0.93, 0.92, 0.9), vec3(0.86, 0.68, 0.64), smoothstep(0.85, 1.5, a));
  float fib = en(vec2(ang * 9.0, a * 14.0)) * 0.6 + en(vec2(ang * 23.0, a * 30.0)) * 0.4;
  vec3 iris = uIris * (0.6 + 0.8 * fib);
  iris = mix(iris, uIris * 2.4 + vec3(0.05, 0.03, 0.0), smoothstep(-0.1, -0.85, n.y / max(sin(a), 0.01)) * smoothstep(PR, IR * 0.8, a) * 0.75);
  iris *= mix(1.0, 0.22, smoothstep(IR * 0.74, IR, a));
  col = mix(iris, col, smoothstep(IR - 0.03, IR + 0.03, a));
  col = mix(vec3(0.008), col, smoothstep(PR - 0.02, PR + 0.02, a));
  // Schatten des Oberlids
  col *= mix(1.0, 0.42, smoothstep(0.12, 0.6, e.y));
  // Lichtpunkte
  col = mix(col, vec3(1.6), 1.0 - smoothstep(0.10, 0.135, distance(e, normalize(vec3(-0.2, 0.24, 0.95)))));
  col = mix(col, vec3(0.9), 0.6 * (1.0 - smoothstep(0.04, 0.07, distance(e, normalize(vec3(0.2, -0.2, 0.95))))));
  diffuseColor.rgb = col;
}`);
  };
  m.customProgramCacheKey = () => 'auge2';
  return m;
}

let src;
// Baut das Gesicht an den Kopfknochen. def: aus characters.js (head, hc, u, eyes), hp: Ruhelage des Knochens
export function buildFace(c, def, headBone) {
  const { head, hc, u } = def, F = c.face, hp = headBone.userData.restPos;
  src ??= [ringMesh, surface, lidGeo, mouthGeo, smax].join('') + JSON.stringify([EYE_OUT, MOUTH_OUT]);
  const key = src + head.h + JSON.stringify([F, c.skin, c.lip, u, LOD.mobile]);
  const lids = def.eyes.map((e, i) => baked('lid' + i + key, () => lidGeo(head, hc, u, F, e, c.skin)));
  const mouth = baked('mund' + key, () => mouthGeo(head, hc, u, F, c.skin, c.lip));
  const tex = paintFace(c), skinMat = faceMaterial(tex, hc, u), lidMat = faceMaterial(tex, hc, u, true), mouthMat = faceMaterial(tex, hc, u, true);
  const add = (geo, mat, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(...(p ?? [-hp[0], -hp[1], -hp[2]])); m.receiveShadow = true; headBone.add(m); return m; };
  for (const g of lids) add(g, lidMat);
  add(mouth, mouthMat);
  const rel = (p) => [p[0] - hp[0], p[1] - hp[1], p[2] - hp[2]];
  const eyeMat = eyeMaterial(c.iris);
  for (const e of def.eyes) add(eyeballGeo, eyeMat, rel(e.c)).scale.setScalar(e.re);
  // Mundraum
  const M = F.mouth, zf = surface(head, hc, u).z(hc[0], hc[1] + (M.y - 0.02) * u), at = (x, y, z) => rel([hc[0] + x * u, hc[1] + y * u, zf + z * u]);
  const bag = add(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: 0x4a1518, roughness: 0.9, side: THREE.BackSide }), at(0, M.y - M.open * 0.4, -0.085));
  bag.scale.set(M.w2 * 1.15 * u, M.open * 1.15 * u, 0.075 * u);
  const teeth = add(teethGeo(u, F), new THREE.MeshPhysicalMaterial({ color: 0xf7f2e8, roughness: 0.25, clearcoat: 0.6 }), at(0, M.y + 0.016, -0.034));
  const tongue = add(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xcf6a6c, roughness: 0.45, clearcoat: 0.3 }), at(0, M.y - M.open * 0.98, -0.07));
  tongue.scale.set(M.w2 * 0.62 * u, M.open * 0.42 * u, 0.055 * u);
  const inner = [bag, teeth, tongue];
  return { skinMat, set(blink, laugh, gx, gy) {
    lidMat.userData.uniforms.uMorph.value = clamp(blink, 0, 1);
    mouthMat.userData.uniforms.uMorph.value = clamp(laugh, 0, 1);
    for (const m of inner) m.visible = laugh > 0.02;
    eyeMat.userData.uniforms.uGaze.value.set(gx, gy);
  } };
}
// Dreiecke der Kopfform unter Lidern und Lippen entfernen (dort liegen die feinen Netze)
export function openFace(geo, def, F) {
  const p = geo.attributes.position, ix = geo.index.array, { hc, u } = def, out = [], k = 0.93, hole = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = (p.getX(i) - hc[0]) / u, y = (p.getY(i) - hc[1]) / u, z = (p.getZ(i) - hc[2]) / u;
    if (z < 0.1) continue;
    const ex = (Math.abs(x) - F.eyeX) / EYE_OUT[0], ey = (y - F.eyeY) / EYE_OUT[1], my = y - F.mouth.y;
    const mx = x / MOUTH_OUT.x, mv = my / (my > 0 ? MOUTH_OUT.up : MOUTH_OUT.dn);
    if (ex * ex + ey * ey < k * k || mx * mx + mv * mv < k * k) hole[i] = 1;
  }
  for (let i = 0; i < ix.length; i += 3) if (!(hole[ix[i]] && hole[ix[i + 1]] && hole[ix[i + 2]])) out.push(ix[i], ix[i + 1], ix[i + 2]);
  const g = new THREE.BufferGeometry();
  for (const a in geo.attributes) g.setAttribute(a, geo.attributes[a]);
  g.setIndex(out); g.boundingBox = geo.boundingBox; g.boundingSphere = geo.boundingSphere;
  return g;
}

// ---------- Brille: dünnes Metall, gerundete Panto-Form ----------
export function buildGlasses(c, def, headBone) {
  const { u, hc, eyes } = def, hp = headBone.userData.restPos, G = c.glasses, gl = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: G.color, metalness: 0.9, roughness: 0.3 });
  const lens = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.07, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false });
  const r = G.wire * u, z = Math.max(...eyes.map((e) => e.c[2] + e.re)) + 0.034 * u - hp[2], V = (x, y, zz) => new THREE.Vector3(x, y, zz);
  const tube = (pts, closed, seg = 48) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, 7, closed), metal); gl.add(m); return m; };
  const cy = eyes[0].c[1] - hp[1] - 0.006 * u;
  for (const e of eyes) {
    const cx = e.c[0] - hp[0] + e.sx * 0.004 * u, pts = [], fl = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), q = 2 / 2.45, sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), q);
      const x = sq(ca) * G.w * (1 + 0.07 * sa) * u, y = sq(sa) * G.h * u;
      pts.push(V(cx + x, cy + y, z - Math.max(0, x * e.sx) * 0.2)); fl.push(new THREE.Vector2(x, y));
    }
    tube(pts, true, 64);
    const l = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(fl)), lens); l.position.set(cx, cy, z - 0.002 * u); l.rotation.y = e.sx * 0.1; gl.add(l);
    // Bügel übers Ohr
    const x1 = cx + e.sx * G.w * u, ex = e.sx * (c.face.earX + 0.012) * u;
    tube([V(x1, cy + 0.03 * u, z - 0.025 * u), V(x1 + e.sx * 0.02 * u, cy + 0.032 * u, z - 0.05 * u), V(ex, cy + 0.03 * u, hc[2] - hp[2] + 0.1 * u), V(ex, cy + 0.005 * u, hc[2] - hp[2] - 0.05 * u), V(ex * 0.98, cy - 0.07 * u, hc[2] - hp[2] - 0.1 * u)], false, 24);
    // Nasenpads
    const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), lens); pad.scale.set(0.006 * u, 0.014 * u, 0.008 * u); pad.position.set(e.sx * 0.036 * u, cy - 0.03 * u, z - 0.03 * u); gl.add(pad);
  }
  const ix = (c.face.eyeX - G.w + 0.004) * u;
  tube([V(-ix, cy + 0.018 * u, z), V(-ix * 0.5, cy + 0.036 * u, z + 0.008 * u), V(ix * 0.5, cy + 0.036 * u, z + 0.008 * u), V(ix, cy + 0.018 * u, z)], false, 14);
  headBone.add(gl);
  return gl;
}
