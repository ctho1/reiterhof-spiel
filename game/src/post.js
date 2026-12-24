// Bildnachbearbeitung je Ansicht: N8AO (Umgebungsverdeckung) -> Bloom -> Miniatur-Tiefenunschaerfe,
// AgX-Farbabstimmung, Vignette, Koernung -> FXAA.  Nach dem Vorbild des Kuechen-Spiels.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

const FINAL = `
uniform sampler2D tDiffuse, tDepth; uniform vec2 res; uniform float near, far, focus, aperture, time, vig, expo, sat, warm;
varying vec2 vUv;
float lin(float d){ return near*far/(far-d*(far-near)); }
float coc(float z){ float c = aperture*(z-focus)/z; return clamp(c, -0.45, 1.0); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
vec3 agxC(vec3 x){ vec3 a=x*x, b=a*a; return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232; }
vec3 agx(vec3 v){
  mat3 m = mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v = m*v; v = clamp(log2(max(v,1e-10)), -12.47393, 4.026069); v = (v+12.47393)/16.499999; v = agxC(v);
  // "Punchy"-Look: etwas mehr Saettigung und Kontrast, passend zu buntem Spielzeug
  float l = dot(v, vec3(.2126,.7152,.0722)); v = pow(max(v,0.), vec3(1.12)); v = l + sat*(v-l);
  mat3 n = mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  return clamp(n*v, 0., 1.);
}
void main(){
  float z = lin(texture2D(tDepth, vUv).x);
  float c = coc(z);
  vec3 col = texture2D(tDiffuse, vUv).rgb;
  if (aperture > 0.) {
    float R = res.y*.012; vec3 acc = col; float w = 1.; float a = ign(gl_FragCoord.xy)*6.2832;
    for (int i = 0; i < 24; i++) {
      float r = sqrt((float(i)+.5)/24.); float t = float(i)*2.39996+a;
      vec2 u = vUv + vec2(cos(t), sin(t))*r*R/res;
      float zs = lin(texture2D(tDepth, u).x); float cs = abs(coc(zs));
      if (zs > z) cs = min(cs, abs(c)*1.4);
      float m = smoothstep(r-.12, r+.12, cs);
      vec3 s = min(texture2D(tDiffuse, u).rgb, vec3(6.));
      acc += s*m; w += m;
    }
    col = acc/w;
  }
  col *= expo*mix(vec3(1.), vec3(1.035, 1.0, 0.955), warm);
  vec2 q = vUv-.5; col *= 1.-vig*dot(q,q)*1.4;
  col = agx(col);
  col = mix(col, col*col*(3.-2.*col), .34);
  col += (ign(gl_FragCoord.xy + fract(time)*61.) - .5)/255.*1.5;
  gl_FragColor = vec4(col, 1.);
}`;

const FXAA = `uniform sampler2D tDiffuse; uniform vec2 res; varying vec2 vUv; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){ vec2 p=1./res; vec3 m=texture2D(tDiffuse,vUv).rgb; float M=L(m),NW=L(texture2D(tDiffuse,vUv+vec2(-1.,1.)*p).rgb),NE=L(texture2D(tDiffuse,vUv+p).rgb),SW=L(texture2D(tDiffuse,vUv-p).rgb),SE=L(texture2D(tDiffuse,vUv+vec2(1.,-1.)*p).rgb);
 float mn=min(M,min(min(NW,NE),min(SW,SE))),mx=max(M,max(max(NW,NE),max(SW,SE))); if(mx-mn<max(.03,mx*.08)){ gl_FragColor=vec4(m,1.); return; }
 vec2 d=vec2((NW+NE)-(SW+SE),(NW+SW)-(NE+SE)); d.x=-d.x; float r=max((NW+NE+SW+SE)*.03125,.0078125); float k=1./(min(abs(d.x),abs(d.y))+r); d=clamp(d*k,-8.,8.)*p;
 vec3 A=.5*(texture2D(tDiffuse,vUv+d*(1./3.-.5)).rgb+texture2D(tDiffuse,vUv+d*(2./3.-.5)).rgb); vec3 B=A*.5+.25*(texture2D(tDiffuse,vUv-d*.5).rgb+texture2D(tDiffuse,vUv+d*.5).rgb); float l=L(B); gl_FragColor=vec4((l<mn||l>mx)?A:B,1.); }`;

class QuadPass extends Pass {
  constructor(fs, u) {
    super();
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.q = new FullScreenQuad(this.mat); this.u = u;
  }
  setSize(w, h) { this.u.res.value.set(w, h); }
  render(r, wb, rb) {
    if (this.pre) this.pre();
    this.u.tDiffuse.value = rb.texture;
    r.setRenderTarget(this.renderToScreen ? null : wb);
    this.q.render(r);
  }
  dispose() { this.mat.dispose(); this.q.dispose(); }
}

export const QUALITY = {
  hoch: { ao: 'Medium', halfAO: false, dof: 0.14 },
  mittel: { ao: 'Low', halfAO: true, dof: 0.14 },
};

export class View {
  constructor(renderer, scene, camera, q) {
    this.r = renderer; this.camera = camera;
    this.c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    this.c.renderToScreen = false;
    this.ao = new N8AOPass(scene, camera, 4, 4);
    Object.assign(this.ao.configuration, { aoRadius: 1.1, distanceFalloff: 1.0, intensity: 1.9, gammaCorrection: false, transparencyAware: false, halfRes: q.halfAO, colorMultiply: true });
    this.ao.configuration.color = new THREE.Color(0x120a06);
    this.ao.setQualityMode(q.ao);
    this.ao.configuration.halfRes = q.halfAO;
    this.c.addPass(this.ao);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.18, 0.55, 1.6);
    this.c.addPass(this.bloom);
    this.fin = new QuadPass(FINAL, {
      tDiffuse: { value: null }, tDepth: { value: null }, res: { value: new THREE.Vector2() },
      near: { value: 0.1 }, far: { value: 100 }, focus: { value: 6 }, aperture: { value: q.dof },
      time: { value: 0 }, vig: { value: 0.32 }, expo: { value: 1.25 }, sat: { value: 1.22 }, warm: { value: 1 },
    });
    this.fin.pre = () => {
      this.fin.u.tDepth.value = this.ao.beautyRenderTarget.depthTexture;
      this.fin.u.near.value = camera.near; this.fin.u.far.value = camera.far;
    };
    this.c.addPass(this.fin);
    this.fx = new QuadPass(FXAA, { tDiffuse: { value: null }, res: { value: new THREE.Vector2() } });
    this.w = this.h = 0;
  }
  setSize(w, h, pr) {
    if (w === this.w && h === this.h && pr === this.pr) return;
    this.w = w; this.h = h; this.pr = pr;
    this.c.setPixelRatio(pr); this.c.setSize(w, h);
    this.fx.setSize(w * pr, h * pr);
  }
  setGrade(bloom, expo, sat) {
    this.bloom.strength = bloom; this.fin.u.expo.value = expo; this.fin.u.sat.value = sat;
  }
  render(x, y, dt, time, focus, dof) {
    const u = this.fin.u;
    // Tiefenunschärfe: im Film kräftig, beim Spielen nur ein Hauch, damit die weite Landschaft klar bleibt
    if (dof !== undefined) u.aperture.value = dof;
    u.time.value = time;
    if (focus) u.focus.value += (focus - u.focus.value) * Math.min(1, dt * 6);
    this.c.render(dt);
    const r = this.r;
    r.setRenderTarget(null);
    r.setViewport(x, y, this.w, this.h); r.setScissor(x, y, this.w, this.h); r.setScissorTest(true);
    this.fx.u.tDiffuse.value = this.c.readBuffer.texture;
    this.fx.q.render(r);
    r.setScissorTest(false);
  }
  dispose() {
    this.c.dispose?.(); this.ao.dispose?.(); this.bloom.dispose?.(); this.fin.dispose(); this.fx.dispose();
  }
}

// Spiegelungen/Umgebungslicht aus dem echten Zimmer (einmal nach dem Aufbau)
export function captureEnv(renderer, scene, pos, intensity = 1) {
  const keepI = scene.environmentIntensity;
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.5, 400, rt);
  cam.position.copy(pos);
  const prevEnv = scene.environment;
  scene.add(cam);
  cam.update(renderer, scene);
  scene.remove(cam);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromCubemap(rt.texture).texture;
  rt.dispose(); pm.dispose();
  scene.environment = env;
  scene.environmentIntensity = intensity ?? keepI;
  prevEnv?.dispose?.();
  return env;
}

// Shader aller sichtbaren Materialien parallel übersetzen (Zielpuffer wie beim echten Zeichnen, sonst entstehen andere Programme)
export async function warmup(renderer, scene, cam) {
  if (!renderer.compileAsync || new URLSearchParams(location.search).has('nowarm')) return;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  renderer.setRenderTarget(rt);
  const p = renderer.compileAsync(scene, cam);
  renderer.setRenderTarget(null);
  await Promise.race([p, new Promise((r) => setTimeout(r, 4000))]);
  rt.dispose();
}
