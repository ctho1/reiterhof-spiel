// Tiermodelle: Pferd, Pony, Fohlen, Hund, Katze, Kaninchen, Huhn
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { meshShape, buildSkinned, makeToyMaterial, recolor, SRC } from './sdf.js';
import { horseShape } from './horse.js';
import { dogShape, catShape, rabbitShape, chickenShape } from './smallanimals.js';
import { buildHorseHair, horseHairMaterial } from './horsehair.js';
import { LOD } from './detail.js';
import { baked, hash } from './bake.js';

const geoCache = new Map();

// ===================== Aufbau =====================
const eyeGeo = new THREE.SphereGeometry(1, 24, 16);
const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x24110a, roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.04, envMapIntensity: 0.45 });
const pupilMat = new THREE.MeshPhysicalMaterial({ color: 0x060404, roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.04, envMapIntensity: 0.45 });
const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const Z = new THREE.Vector3(0, 0, 1);
// Auge mit farbiger Iris, Pupille (Pferd quer, Katze senkrecht, sonst rund) und Glanzpunkt
const irisCache = new Map();
function makeEye(r, dir, horse, iris, slit) {
  const g = new THREE.Group();
  g.quaternion.setFromUnitVectors(Z, new THREE.Vector3(...dir).normalize());
  g.scale.setScalar(r);
  let im = irisMat;
  if (!horse) { im = irisCache.get(iris); if (!im) irisCache.set(iris, im = new THREE.MeshPhysicalMaterial({ color: iris, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02 })); }
  g.add(new THREE.Mesh(eyeGeo, im));
  const pupil = new THREE.Mesh(eyeGeo, pupilMat);
  if (horse) pupil.scale.set(0.60, 0.34, 0.42); else if (slit) pupil.scale.set(0.30, 0.62, 0.42); else pupil.scale.set(0.56, 0.56, 0.42);
  pupil.position.z = 0.66; g.add(pupil);
  const glint = new THREE.Mesh(eyeGeo, glintMat);
  glint.scale.setScalar(horse ? 0.10 : 0.13); glint.position.set(0.26, horse ? 0.20 : 0.38, horse ? 0.93 : 0.86); g.add(glint);
  return g;
}
const FN = { horse: horseShape, dog: dogShape, cat: catShape, rabbit: rabbitShape, chicken: chickenShape };
export function buildCreature(kind, build, coat, matOpts = {}) {
  const fn = FN[kind], horse = kind === 'horse';
  const bkey = kind + JSON.stringify(build);
  let base = geoCache.get(bkey);
  if (!base) {
    const def0 = fn(build, coat);
    const boneParents = Object.fromEntries(def0.bones.map((b) => [b.name, b.parent]));
    const cell = build.cell ?? (horse ? 0.0150 * (build.scaleCell ?? 1) : kind === 'dog' ? 0.0095 : 0.0062);
    const mkS = (shape, c) => meshShape(shape, { cell: c, boneSoft: build.boneSoft ?? (horse ? 0.035 : 0.025), ...(horse ? { boneParents, colorSoft: 0.005 } : {}) });
    // Ohren und Augenlider der Pferde sind zu fein für das grobe Netz: eigene, feinere Netze, danach zu einem Körper vereint
    const part = (tag) => { const t = def0.shape.subset((p) => p.tag === tag); t.cuts = def0.shape.cuts.filter((p) => p.tag === tag); return t; };
    const mkAll = (c) => {
      const g = mergeGeometries([mkS(part(undefined), c), mkS(part('ear'), Math.min(0.012, c * 0.36)), mkS(part('lid'), c * 0.24), mkS(part('nos'), c * 0.24)]);
      g.computeBoundingBox(); g.computeBoundingSphere();
      return recolor(g, def0.shape, 0.005);
    };
    const mk = (c) => {
      if (!horse) return mkS(def0.shape, c);
      const key = hash('pferd' + SRC() + mkAll + mkS + part + JSON.stringify(build) + def0.shape.h + c + '|' + LOD.cell), g = baked(key, () => mkAll(c));
      g.userData.key = key;
      return g;
    };
    base = { geo: mk(cell), coats: new Map() };
    // Pferde: grobe Fassung für die Ferne (spart viele Dreiecke), Mähne und Schweif aus Strähnen
    if (horse) {
      base.lo = mk(cell * 2.3);
      base.hair = buildHorseHair(def0, build);
      base.hairLo = buildHorseHair(def0, build, true);
    }
    geoCache.set(bkey, base);
  }
  const ckey = JSON.stringify(coat);
  let entry = base.coats.get(ckey);
  if (!entry) {
    const def = fn(build, coat);
    const first = !base.used;
    entry = { def, geo: first ? base.geo : recolor(base.geo, def.shape), lo: base.lo && (first ? base.lo : recolor(base.lo, def.shape)) };
    base.used = true;
    base.coats.set(ckey, entry);
  }
  const { def, geo } = entry;
  const mat = makeToyMaterial(kind === 'chicken' ? { roughness: 0.62, clearcoat: 0, sheen: 0.4, fur: 1.1, sheenTint: coat.body, ...matOpts } : horse || kind === 'dog' || kind === 'cat' || kind === 'rabbit'
    ? { roughness: 0.6, clearcoat: horse ? 0.10 : 0, clearcoatRoughness: 0.5, sheen: 0.35, fur: horse ? 1 : 1.6, sheenTint: coat.body, ...matOpts } : matOpts);
  const { mesh, bones } = buildSkinned(geo, def.shape, def.bones, mat);
  const group = new THREE.Group();
  group.add(mesh);
  // Mähne und Schweif hängen am selben Skelett
  let hair = null;
  if (horse) {
    const hm = horseHairMaterial(coat);
    hair = new THREE.SkinnedMesh(base.hair, hm);
    hair.bind(mesh.skeleton, mesh.bindMatrix);
    hair.castShadow = !LOD.mobile; hair.receiveShadow = true;
    group.add(hair);
  }
  // Augen an den Kopf haengen
  const headBone = bones.head;
  const hp = headBone.userData.restPos;
  for (const e of def.eyes) {
    const eye = makeEye(1, e.dir, horse, def.iris, def.slit);
    const d = e.dir, sink = horse ? 0.50 : kind === 'dog' || kind === 'cat' ? 0.62 : 0.5;
    eye.position.set(e.pos[0] - hp[0] - d[0] * e.r * sink, e.pos[1] - hp[1] - d[1] * e.r * sink, e.pos[2] - hp[2] - d[2] * e.r * sink);
    eye.scale.set(e.r, e.r, e.r);
    headBone.add(eye);
  }
  // Detailstufe je nach Entfernung umschalten
  let far = false;
  const setFar = (f) => {
    if (!horse || f === far) return;
    far = f;
    mesh.geometry = f ? entry.lo : entry.geo;
    hair.geometry = f ? base.hairLo : base.hair;
    hair.castShadow = !f && !LOD.mobile;
  };
  return { group, mesh, hair, bones, mat, meta: def.meta, shape: def.shape, setFar };
}
