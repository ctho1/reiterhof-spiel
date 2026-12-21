// Sonnenstrahlen durchs Fenster und schwebender Staub im Licht
import * as THREE from 'three';

const BEAM_VS = `
varying vec3 vW;
void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const BEAM_FS = `
uniform vec3 uOrigin, uDir, uU, uV; uniform vec2 uHalf; uniform float uLen, uTime, uStrength; uniform vec3 uColor;
varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec3 d = vW - uOrigin;
  float t = dot(d, uDir) / uLen;               // 0 am Fenster, 1 am Ende
  vec3 q = d - uDir*dot(d, uDir);
  vec2 c = vec2(dot(q, uU)/uHalf.x, dot(q, uV)/uHalf.y);  // Querschnitt, -1..1
  float edge = (1.-smoothstep(.55, 1., abs(c.x))) * (1.-smoothstep(.55, 1., abs(c.y)));
  float along = smoothstep(0., .06, t) * (1.-smoothstep(.45, 1., t));
  // feine Streifen (Gardine/Staub) laufen langsam
  float stripes = .65 + .35*n(vec2(c.x*5. + uTime*.05, t*3.)) * n(vec2(c.y*4., t*2. - uTime*.03));
  float a = edge*along*stripes*uStrength;
  gl_FragColor = vec4(uColor*a, 1.);
}`;

const DUST_VS = `
attribute float aSeed; uniform float uTime, uScale; varying float vA;
uniform vec3 uOrigin, uDir, uU, uV; uniform vec2 uHalf; uniform float uLen;
void main(){
  vec3 p = position;
  p.x += sin(uTime*.13 + aSeed*31.) * .6; p.y += sin(uTime*.09 + aSeed*17.) * .5 + mod(uTime*.05 + aSeed, 1.)*.4; p.z += cos(uTime*.11 + aSeed*23.) * .6;
  vec3 d = p - uOrigin; float t = dot(d, uDir)/uLen; vec3 q = d - uDir*dot(d, uDir);
  vec2 c = vec2(dot(q, uU)/uHalf.x, dot(q, uV)/uHalf.y);
  vA = (1.-smoothstep(.6, 1., abs(c.x))) * (1.-smoothstep(.6, 1., abs(c.y))) * smoothstep(0., .05, t) * (1.-smoothstep(.5, 1., t));
  vA *= .55 + .45*sin(uTime*1.3 + aSeed*40.);
  vec4 mv = viewMatrix*vec4(p, 1.);
  gl_PointSize = min(uScale * (.6 + fract(aSeed*7.3)) / -mv.z, uScale * 0.09);
  vA *= smoothstep(1.5, 4.0, -mv.z);
  gl_Position = projectionMatrix*mv;
}`;
const DUST_FS = `
varying float vA; uniform vec3 uColor;
void main(){ vec2 q = gl_PointCoord-.5; float r = dot(q,q); if (r > .25) discard; float a = (1.-r*4.); a *= a; gl_FragColor = vec4(uColor*a*vA, 1.); }`;

export function addAtmosphere(scene, sunDir) {
  // Fenster links: x = -33.9, y 9..21, z -4.25..12.25 (Mittelsprosse bei z = 4)
  const dir = sunDir.clone().normalize();               // Lichtrichtung (vom Fenster in den Raum)
  const len = 46;
  const group = new THREE.Group();
  const panes = [[-4.0, 3.8], [4.2, 12.0]];
  const beams = [];
  const uTime = { value: 0 };
  const dust = [];
  for (const [z0, z1] of panes) {
    const origin = new THREE.Vector3(-33.8, 15, (z0 + z1) / 2);
    const U = new THREE.Vector3(0, 0, 1);                // Breite des Fensters
    const V = new THREE.Vector3().crossVectors(dir, U).normalize(); // Hoehe quer zum Strahl
    const half = new THREE.Vector2((z1 - z0) / 2, 6 * Math.abs(V.y) + 0.2);
    const uniforms = {
      uOrigin: { value: origin }, uDir: { value: dir }, uU: { value: U }, uV: { value: V }, uHalf: { value: half },
      uLen: { value: len }, uTime, uStrength: { value: 0.11 }, uColor: { value: new THREE.Color(1.0, 0.9, 0.72) },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VS, fragmentShader: BEAM_FS, uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    });
    // Quader entlang des Lichts
    const geo = new THREE.BoxGeometry(half.x * 2, half.y * 2, len);
    geo.translate(0, 0, len / 2);
    const m = new THREE.Mesh(geo, mat);
    const basis = new THREE.Matrix4().makeBasis(U, V, dir);
    m.quaternion.setFromRotationMatrix(basis);
    m.position.copy(origin);
    m.renderOrder = 5;
    m.frustumCulled = false;
    group.add(m);
    beams.push(m);
    // Staubkoernchen im Strahl
    const N = 260;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const t = Math.random() * len * 0.75;
      const p = origin.clone().addScaledVector(dir, t)
        .addScaledVector(U, (Math.random() - 0.5) * half.x * 2)
        .addScaledVector(V, (Math.random() - 0.5) * half.y * 2);
      pos.set([p.x, p.y, p.z], i * 3); seed[i] = Math.random();
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const du = { ...uniforms, uScale: { value: 55 }, uColor: { value: new THREE.Color(0.9, 0.8, 0.65) } };
    const dm = new THREE.ShaderMaterial({ vertexShader: DUST_VS, fragmentShader: DUST_FS, uniforms: du, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(dg, dm);
    pts.frustumCulled = false;
    pts.renderOrder = 6;
    group.add(pts);
    dust.push(pts);
  }
  scene.add(group);
  return {
    group,
    update(t, pixelRatio = 1) { uTime.value = t; for (const d of dust) d.material.uniforms.uScale.value = 55 * pixelRatio; },
    setColor(beam, strength, dustCol) {
      for (const b of beams) { b.material.uniforms.uColor.value.copy(beam); b.material.uniforms.uStrength.value = strength; }
      for (const d of dust) d.material.uniforms.uColor.value.copy(dustCol).multiplyScalar(0.9);
    },
  };
}
