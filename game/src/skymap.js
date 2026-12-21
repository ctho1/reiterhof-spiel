// Dächer-Karte: einmal von oben auf den Hof geschaut und gemerkt, wie hoch das jeweils oberste Bauteil ist.
// Damit bleibt es in Ställen und unter Dächern trocken und schneefrei, und Spuren liegen auf der richtigen Höhe.
import * as THREE from 'three';

export const R = { x0: -36, z0: -22, w: 126, d: 50 };
const MAXY = 12.75;
export const topU = { uTop: { value: null }, uTopR: { value: new THREE.Vector4(R.x0, R.z0, 1 / R.w, 1 / R.d) }, uRoof: { value: 1 } };

export function buildTopMap(renderer, scene, W = 2048) {
  const H = Math.round(W * R.d / R.w);
  const rt = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const cam = new THREE.OrthographicCamera(-R.w / 2, R.w / 2, R.d / 2, -R.d / 2, 0.1, 40);
  cam.position.set(R.x0 + R.w / 2, 20, R.z0 + R.d / 2); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, 0, cam.position.z);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'varying float vY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying float vY; void main(){ float y = clamp(vY / 12.75, 0., 1.); float f = y * 255.; gl_FragColor = vec4(y, floor(f) / 255., fract(f), 1.); }',
  });
  // nur feste Bauteile, die auch Schatten/Boden sind
  const hid = [];
  scene.traverse((o) => {
    if (!o.visible) return;
    const m = o.material;
    if (o.userData.noTop || o.isSprite || o.isPoints || o.isInstancedMesh || o.isSkinnedMesh || (o.isMesh && (Array.isArray(m) ? m[0] : m).transparent)) { hid.push(o); }
  });
  for (const o of hid) o.visible = false;
  const bg = scene.background, au = renderer.shadowMap.needsUpdate, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  scene.background = null; scene.overrideMaterial = mat; renderer.setClearColor(0x000000, 1);
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
  const buf = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
  renderer.setRenderTarget(null); scene.overrideMaterial = null; scene.background = bg; renderer.setClearColor(cc, ca); renderer.shadowMap.needsUpdate = au;
  for (const o of hid) o.visible = true;
  mat.dispose(); rt.dispose();
  // Dünne Bauteile (Bögen, Balken, Schilder, Zäune) sind kein Dach: erst schrumpfen, dann wieder wachsen lassen
  const rad = Math.max(1, Math.round(0.24 * W / R.w)), y0 = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) y0[i] = (buf[i * 4 + 1] + buf[i * 4 + 2] / 255) / 255;
  const line = (src, dst, min, dx) => {
    const n = dx ? W : H, m = dx ? H : W, st = dx ? 1 : W, ot = dx ? W : 1;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      let v = src[j * ot + i * st];
      for (let k = Math.max(0, i - rad); k <= Math.min(n - 1, i + rad); k++) { const u = src[j * ot + k * st]; if (min ? u < v : u > v) v = u; }
      dst[j * ot + i * st] = v;
    }
  };
  const a = new Float32Array(W * H), open = new Float32Array(W * H);
  line(y0, a, true, true); line(a, open, true, false); line(open, a, false, true); line(a, open, false, false);
  const px = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) px[i] = open[i] * 255;
  const tx = new THREE.DataTexture(px, W, H, THREE.RedFormat); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.unpackAlignment = 1; tx.needsUpdate = true;
  topU.uTop.value = tx;
  const index = (x, z) => { const i = Math.floor((x - R.x0) / R.w * W), j = Math.floor((1 - (z - R.z0) / R.d) * H); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  return {
    // Höhe der obersten Fläche an einer Stelle
    at(x, z) { const k = index(x, z); return k < 0 ? 0 : open[k] * MAXY; },
    // dasselbe mit allen dünnen Teilen
    raw(x, z) { const k = index(x, z); return k < 0 ? 0 : y0[k] * MAXY; },
  };
}
// GLSL: 1 = freier Himmel, 0 = unter einem Dach
export const OPEN_GLSL = `
uniform sampler2D uTop; uniform vec4 uTopR; uniform float uRoof;
float openSky(vec3 p){
  vec2 t = vec2((p.x - uTopR.x) * uTopR.z, 1.0 - (p.z - uTopR.y) * uTopR.w);
  if (t.x < 0.0 || t.y < 0.0 || t.x > 1.0 || t.y > 1.0) return 1.0;
  float h = texture2D(uTop, t).r * 12.75 - p.y;
  return 1.0 - smoothstep(0.9, 1.5, h) * uRoof;
}`;
