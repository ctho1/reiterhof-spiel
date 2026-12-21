// Sattelzeug: Schabracke, Sattel, Sattelblätter, Gurt, Steigbügel, Trense mit Zügeln.
// Alles wird auf die echte Oberfläche des Pferdes gelegt (Abstandsfeld des Modells).
import * as THREE from 'three';
import { blanketMat, blanketTrim } from './blankets.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function grad(shape, p, e = 0.004) {
  const g = V(
    shape.dist(p.x + e, p.y, p.z) - shape.dist(p.x - e, p.y, p.z),
    shape.dist(p.x, p.y + e, p.z) - shape.dist(p.x, p.y - e, p.z),
    shape.dist(p.x, p.y, p.z + e) - shape.dist(p.x, p.y, p.z - e),
  );
  return g.lengthSq() > 1e-12 ? g.normalize() : V(0, 1, 0);
}
// Flächenstück über (u,v) ∈ [-1,1]² mit abgerundetem Umriss (Superellipse)
function roundMap(u, v, n = 5) {
  const m = Math.max(Math.abs(u), Math.abs(v));
  if (m < 1e-6) return [0, 0];
  const k = m / Math.pow(Math.pow(Math.abs(u), n) + Math.pow(Math.abs(v), n), 1 / n);
  return [u * k, v * k];
}
// Punkt genau auf dem Umriss, Winkel a
function rimMap(a) { const c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)); return roundMap(c / m, s / m); }
// surf(u,v) -> {p, n}; baut Oberseite + Rand (Dicke)
function patchGeo(surf, nu, nv, thick, uvScale = [1, 1]) {
  const pos = [], nor = [], uv = [], idx = [];
  const top = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = -1 + 2 * i / nu, v = -1 + 2 * j / nv;
    const [a, b] = roundMap(u, v);
    const s = surf(a, b);
    top.push(s);
    pos.push(s.p.x + s.n.x * thick, s.p.y + s.n.y * thick, s.p.z + s.n.z * thick);
    nor.push(s.n.x, s.n.y, s.n.z);
    uv.push((a + 1) / 2 * uvScale[0], (b + 1) / 2 * uvScale[1]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // Rand: Umlauf entlang der Kante, von Oberseite zur Unterseite
  const ring = [];
  for (let i = 0; i < nu; i++) ring.push([i, 0]);
  for (let j = 0; j < nv; j++) ring.push([nu, j]);
  for (let i = nu; i > 0; i--) ring.push([i, nv]);
  for (let j = nv; j > 0; j--) ring.push([0, j]);
  const base = pos.length / 3;
  ring.forEach(([i, j], k) => {
    const s = top[j * (nu + 1) + i];
    const [i2, j2] = ring[(k + 1) % ring.length];
    const s2 = top[j2 * (nu + 1) + i2];
    const out = s2.p.clone().sub(s.p).cross(s.n).normalize().negate();
    const bp = s.base ?? s.p.clone().addScaledVector(s.n, -0.002);
    pos.push(s.p.x + s.n.x * thick, s.p.y + s.n.y * thick, s.p.z + s.n.z * thick, bp.x, bp.y, bp.z);
    nor.push(out.x, out.y, out.z, out.x, out.y, out.z);
    uv.push(0, 0, 0, 0);
  });
  for (let k = 0; k < ring.length; k++) {
    const a = base + k * 2, b = base + ((k + 1) % ring.length) * 2;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geo: g, top, nu, nv };
}

// Riemen entlang einer Punktfolge (mit Oberflächennormalen)
function strapGeo(pts, ns, w, t, closed = false) {
  const pos = [], nor = [], idx = [];
  const n = pts.length;
  const frames = pts.map((p, i) => {
    const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const T = b.clone().sub(a).normalize();
    const N = ns[i].clone().addScaledVector(T, -ns[i].dot(T)).normalize();
    const B = T.clone().cross(N).normalize();
    return { p, N, B };
  });
  const faces = [[1, 1, 'N'], [1, -1, 'B'], [-1, -1, 'B-']];
  // Oberseite
  const push = (p, nrm) => { pos.push(p.x, p.y, p.z); nor.push(nrm.x, nrm.y, nrm.z); return pos.length / 3 - 1; };
  const seg = closed ? n : n - 1;
  const rows = [];
  for (const f of frames) {
    const l = f.p.clone().addScaledVector(f.B, -w / 2), r = f.p.clone().addScaledVector(f.B, w / 2);
    const lt = l.clone().addScaledVector(f.N, t), rt = r.clone().addScaledVector(f.N, t);
    rows.push({
      top: [push(lt, f.N), push(rt, f.N)],
      left: [push(l, f.B.clone().negate()), push(lt, f.B.clone().negate())],
      right: [push(rt, f.B), push(r, f.B)],
    });
  }
  for (let i = 0; i < seg; i++) {
    const A = rows[i], Bn = rows[(i + 1) % n];
    for (const k of ['top', 'left', 'right']) {
      const [a0, a1] = A[k], [b0, b1] = Bn[k];
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function quiltTex(col) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#' + new THREE.Color(col).getHexString(); g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 3;
  for (let i = -512; i < 1024; i += 46) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 512, 512); g.stroke(); g.beginPath(); g.moveTo(i, 512); g.lineTo(i + 512, 0); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
  for (let i = -512; i < 1024; i += 46) { g.beginPath(); g.moveTo(i + 2, 0); g.lineTo(i + 514, 512); g.stroke(); }
  // Einfassung
  g.strokeStyle = '#ffffff'; g.lineWidth = 26; g.strokeRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(26, 26, 460, 460);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const LEATHER = new THREE.MeshPhysicalMaterial({ color: 0x5a2f17, side: THREE.DoubleSide, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.2, sheenColor: new THREE.Color(0x8a5a3a) });
const LEATHER_D = new THREE.MeshPhysicalMaterial({ color: 0x3a1f10, side: THREE.DoubleSide, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.4 });
const BRIDLE = new THREE.MeshPhysicalMaterial({ color: 0x2f1b10, side: THREE.DoubleSide, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 });
const METAL = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.22 });
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
const ironArc = new THREE.TorusGeometry(0.055, 0.008, 6, 18, Math.PI);
const ironTread = new THREE.BoxGeometry(0.12, 0.012, 0.045);
const ringGeo = new THREE.TorusGeometry(0.03, 0.006, 6, 18);
const ROPE = new THREE.MeshStandardMaterial({ color: 0x3a7bd5, roughness: 0.75 });
const ROPE_SEG = 12, REIN = 6;
const STRAP_D = new THREE.MeshPhysicalMaterial({ color: 0x2a2a34, roughness: 0.6, side: THREE.DoubleSide });

function setRod(m, a, b, r) {
  const d = b.clone().sub(a);
  const len = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  if (len > 1e-6) m.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(len));
  m.scale.set(r, Math.max(len, 1e-4), r);
}

const templates = new Map();
function buildTemplate(horse, shape, build) {
    const tpl = {};
    const meta = horse.meta;
    const { cy, R } = meta;
    const zc = meta.saddle[2];
    const S = shape;
    // Rumpf ohne Beine (Gurt), Rumpf mit Schulter, Hals und Schenkel (Decke, Sattelblätter), Kopf ohne Ohren (Trense)
    const trunk = S.subset((p, b) => b === 'body');
    const cover = S.subset((p, b) => b === 'body' || b === 'neck' || (/^[fh][LR]1$/.test(b) && p.t === 'ell'));
    const skull = S.subset((p, b) => (b === 'head' || b === 'neck2') && p.tag !== 'ear');
    const cast = (F, c, dir, r, off) => {
      const p = V(...F.castIn(c, [dir.x, dir.y, dir.z], r)), n = grad(F, p, 0.012);
      return { p: p.addScaledVector(n, off), n };
    };
    const at = (phi, z, off, F = trunk) => cast(F, [0, cy, z], V(Math.sin(phi), Math.cos(phi), 0), R * 1.9, off);
    // ---------- Sattel (am Körperknochen) ----------
    const saddle = new THREE.Group();
    const pad = patchGeo((u, v) => at(u * 1.12, zc + 0.03 + v * 0.29, 0.004, cover), 26, 20, 0.014);
    const padMesh = new THREE.Mesh(pad.geo, LEATHER); padMesh.name = 'pad';
    saddle.add(padMesh);
    // Sattelblätter
    for (const sx of [-1, 1]) {
      const flap = patchGeo((u, v) => {
        const k = (u + 1) / 2; // 0 oben .. 1 unten
        return at(sx * (0.36 + k * 0.82), zc + 0.07 + v * 0.13 + k * 0.05, 0.022, cover);
      }, 10, 10, 0.006);
      saddle.add(new THREE.Mesh(flap.geo, LEATHER));
      // Pausche (Kniewulst) an der Vorderkante
      const kr = [], kn = [];
      for (let i = 0; i <= 8; i++) { const k = i / 8; const s = at(sx * (0.42 + k * 0.7), zc + 0.19 + k * 0.05, 0.03, cover); kr.push(s.p); kn.push(s.n); }
      saddle.add(new THREE.Mesh(strapGeo(kr, kn, 0.035, 0.012), LEATHER_D));
    }
    // Sitz mit Vorder- und Hinterzwiesel
    const seatOff = (u, v) => 0.03 + 0.012 * (1 - u * u)
      + 0.06 * THREE.MathUtils.smoothstep(v, 0.5, 1) * (1 - u * u * 0.8)
      + 0.085 * THREE.MathUtils.smoothstep(-v, 0.45, 1) * (1 - u * u * 0.5);
    const seat = patchGeo((u, v) => {
      const w = THREE.MathUtils.lerp(0.5, 0.3, (v + 1) / 2);
      const s0 = at(u * w, zc - 0.01 + v * 0.25, 0);
      return { p: s0.p.clone().addScaledVector(s0.n, seatOff(u, v)), n: s0.n, base: s0.p.clone().addScaledVector(s0.n, 0.016) };
    }, 18, 18, 0.004);
    saddle.add(new THREE.Mesh(seat.geo, LEATHER));
    // Wulstnaht um den Sitz
    {
      const ring = [], rn = [];
      const N = 48;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const [u, v] = rimMap(a);
        const w = THREE.MathUtils.lerp(0.5, 0.3, (v + 1) / 2);
        const s = at(u * w, zc - 0.01 + v * 0.25, seatOff(u, v) - 0.002);
        ring.push(s.p); rn.push(s.n);
      }
      saddle.add(new THREE.Mesh(strapGeo(ring, rn, 0.014, 0.008, true), LEATHER_D));
    }
    // Sattelgurt unter dem Bauch
    {
      const pts = [], ns = [];
      for (let i = 0; i <= 40; i++) {
        const phi = 1.0 + (i / 40) * (Math.PI * 2 - 2.0);
        const s = at(phi, zc + 0.16, 0.006);
        pts.push(s.p); ns.push(s.n);
      }
      const girth = new THREE.Mesh(strapGeo(pts, ns, 0.06, 0.008), LEATHER_D); girth.name = 'girth';
      saddle.add(girth);
      for (const sx of [-1, 1]) {
        const b = at(sx * 1.05, zc + 0.16, 0.016);
        const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 6, 4), METAL);
        buckle.position.copy(b.p); buckle.lookAt(b.p.clone().add(b.n)); buckle.rotation.z += Math.PI / 4; buckle.name = 'buckle';
        saddle.add(buckle);
      }
    }
    // Steigbügel (beweglich)
    tpl.stirrups = [-1, 1].map((sx, i) => {
      const top = at(sx * 0.46, zc + 0.12, 0.034);
      const leather = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), LEATHER_D); leather.name = 'leather' + i;
      const iron = new THREE.Group(); iron.name = 'iron' + i;
      const arc = new THREE.Mesh(ironArc, METAL);
      const tread = new THREE.Mesh(ironTread, METAL);
      iron.add(arc, tread);
      saddle.add(leather, iron);
      return { sx, top: top.p, rest: top.p.clone().add(V(sx * 0.03, -0.44, 0.0)) };
    });
    saddle.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    tpl.saddle = saddle;

    // ---------- Trense (am Kopfknochen) ----------
    const bridle = new THREE.Group();
    const X = V(1, 0, 0), hUp = V(...meta.hUp);
    // Punkt am Kopf: u = Länge (0 Genick … 1 Maul), a = Winkel in Grad (0 Stirn, 90 Seite, 180 Kehle)
    const headAt = (u, a, off) => {
      const w = a * Math.PI / 180;
      return cast(skull, meta.brow(u, -0.02, 0), hUp.clone().multiplyScalar(Math.cos(w)).addScaledVector(X, Math.sin(w)), 0.34 * meta.kh, off);
    };
    // Riemen entlang von Stützpunkten [u, a]
    const headStrap = (keys, n, off, w, t, closed = false) => {
      const cu = new THREE.CatmullRomCurve3(keys.map(([u, a]) => V(u, a / 200, 0)), false, 'centripetal');
      const pts = [], ns = [];
      const m = closed ? n - 1 : n;
      for (let i = 0; i <= m; i++) { const q = cu.getPoint(i / n); const s = headAt(q.x, q.y * 200, off); pts.push(s.p); ns.push(s.n); }
      return strapGeo(pts, ns, w, t, closed);
    };
    const both = (half) => [...half.map(([u, a]) => [u, -a]), ...half.slice(0, -1).reverse()];   // links -> Genick -> rechts
    const kw = 0.6 + 0.4 * meta.kh;
    tpl.bits = [-1, 1].map((sx) => headAt(0.825, sx * 102, 0.006).p);
    // Backenstück – Genickstück – Backenstück (hinter dem Auge vorbei)
    bridle.add(new THREE.Mesh(headStrap(both([[0.81, 100], [0.60, 103], [0.42, 112], [0.27, 116], [0.14, 92], [0.03, 66], [-0.05, 34], [-0.075, 0]]), 72, 0.003, 0.021 * kw, 0.005), BRIDLE));
    // Kehlriemen
    bridle.add(new THREE.Mesh(headStrap([[0.03, 66], [0.06, 110], [0.12, 150], [0.15, 180], [0.12, 210], [0.06, 250], [0.03, 294]], 40, 0.004, 0.013 * kw, 0.004), BRIDLE));
    // Stirnriemen (glitzernd in Schabrackenfarbe)
    {
      const brow = new THREE.Mesh(headStrap([[0.12, -88], [0.135, -40], [0.14, 0], [0.135, 40], [0.12, 88]], 28, 0.005, 0.021 * kw, 0.006), BRIDLE); brow.name = 'brow';
      bridle.add(brow);
    }
    // Nasenriemen
    bridle.add(new THREE.Mesh(headStrap([[0.55, 0], [0.55, 90], [0.55, 180], [0.55, 270], [0.55, 360]], 40, 0.003, 0.024 * kw, 0.006, true), BRIDLE));
    // Gebiss mit Ringen
    for (const p of tpl.bits) {
      const r = new THREE.Mesh(ringGeo, METAL);
      r.position.copy(p); r.rotation.y = Math.PI / 2;
      bridle.add(r);
    }
    const mouth = new THREE.Mesh(cylGeo, METAL);
    setRod(mouth, tpl.bits[0], tpl.bits[1], 0.006);
    bridle.add(mouth);
    bridle.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    tpl.bridle = bridle;
    { const s = at(0, zc + 0.23, seatOff(0, 0.9) + 0.01); tpl.pommel = s.p.clone(); }

    // ---------- Halfter (am Kopfknochen, zum Führen) ----------
    {
      const halter = new THREE.Group();
      const nu = 0.50;
      halter.add(Object.assign(new THREE.Mesh(headStrap([[nu, 0], [nu, 90], [nu, 180], [nu, 270], [nu, 360]], 40, 0.005, 0.032 * kw, 0.008, true), STRAP_D), { name: 'h0' }));
      halter.add(Object.assign(new THREE.Mesh(headStrap(both([[nu, 100], [0.40, 110], [0.27, 116], [0.14, 92], [0.03, 66], [-0.05, 34], [-0.075, 0]]), 64, 0.005, 0.029 * kw, 0.008), STRAP_D), { name: 'h1' }));
      halter.add(new THREE.Mesh(headStrap([[0.03, 66], [0.06, 110], [0.12, 150], [0.15, 180], [0.12, 210], [0.06, 250], [0.03, 294]], 40, 0.005, 0.016 * kw, 0.005), STRAP_D));
      // Ring unter dem Kinn
      const r = headAt(nu, 180, 0.022);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 20), METAL);
      ring.position.copy(r.p); ring.lookAt(r.p.clone().add(X)); ring.name = 'ring';
      halter.add(ring);
      tpl.ring = r.p.clone().addScaledVector(r.n, 0.02);
      for (const sx of [-1, 1]) {
        const sq = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.005, 6, 4), METAL);
        sq.position.copy(headAt(nu, sx * 98, 0.012).p); sq.lookAt(sq.position.clone().add(X)); sq.rotation.z += Math.PI / 4;
        halter.add(sq);
      }
      halter.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      tpl.halter = halter;
    }

    // ---------- Pferdedecke (ganz oder nur hinter dem Sattel) ----------
    const L = meta.L ?? 0.46;
    const zBack = -0.66 * meta.kz, zFront = 0.56 * meta.kz;
    tpl.makeBlanket = (rear) => {
      const z0 = zBack, z1 = rear ? zc - 0.3 : zFront;
      const zm = (z0 + z1) / 2, zh = (z1 - z0) / 2;
      const ph = rear ? 1.75 : 2.0;
      // vorn am Widerrist zurückgeschnitten, damit der Hals frei bleibt
      const zAt = (u, v) => zm - v * zh - (rear ? 0 : Math.max(0, -v) * 0.17 * meta.kz * (1 - THREE.MathUtils.smoothstep(Math.abs(u), 0.1, 0.75)));
      const patch = patchGeo((u, v) => at(u * ph, zAt(u, v), 0.012, cover), 34, 28, 0.016, [1.6, 1.6 * zh / 0.6]);
      const trimPts = [], trimN = [];
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2;
        const [u, v] = rimMap(a);
        const s = at(u * ph * 1.002, zAt(u, v), 0.027, cover);
        trimPts.push(s.p); trimN.push(s.n);
      }
      const trim = strapGeo(trimPts, trimN, 0.034, 0.008, true);
      const straps = [];
      // Bauchgurte (über Kreuz)
      for (const [za, zb] of rear ? [[z1 - 0.06, z1 - 0.06]] : [[zm + 0.12, zm - 0.12], [zm - 0.12, zm + 0.12]]) {
        const pts = [], ns = [];
        for (let i = 0; i <= 30; i++) {
          const t = i / 30;
          const s = at(ph * 0.97 + t * (Math.PI * 2 - ph * 1.94), za + (zb - za) * t, 0.01);
          pts.push(s.p); ns.push(s.n);
        }
        straps.push(strapGeo(pts, ns, 0.04, 0.008));
      }
      // Brustgurt vorn
      if (!rear) {
        const pts = [], ns = [];
        for (let i = 0; i <= 24; i++) {
          const a = -1.45 + 2.9 * i / 24;
          const s = cast(cover, [0, cy - R * 0.1, z1 - 0.10 * meta.kz], V(Math.sin(a), 0, Math.cos(a)), R * 2, 0.012);
          pts.push(s.p); ns.push(s.n);
        }
        straps.push(strapGeo(pts, ns, 0.045, 0.009));
      }
      return { patch: patch.geo, trim, straps };
    };
    return tpl;
}

// Leuchtendes Einhorn-Horn (am Kopfknochen)
export function makeHorn(horse) {
  const meta = horse.meta, S = horse.shape, build = horse.build ?? {};
  const hR = meta.headR ?? 0.09;
  const poll = V(...meta.poll), muz = V(...meta.muz);
  const ax = muz.clone().sub(poll).normalize();
  const D = ax.clone().cross(V(1, 0, 0)).normalize();
  const base = V(...S.surfacePoint(meta.brow(0.20, 0, 0), meta.hUp, 0.3)).addScaledVector(V(...meta.hUp), -0.014);
  const dir = D.clone().addScaledVector(ax, -0.35).normalize();
  const len = 0.36 * (0.5 + 0.5 * meta.kh), r0 = hR * 0.25;
  const geo = new THREE.CylinderGeometry(0.004, r0, len, 24, 30, false);
  geo.translate(0, len / 2, 0);
  const pos = geo.attributes.position, cols = [];
  const c = new THREE.Color(), stops = [new THREE.Color(1, 0.84, 0.48), new THREE.Color(1, 0.62, 0.9), new THREE.Color(0.72, 0.7, 1), new THREE.Color(0.75, 1, 1)];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = THREE.MathUtils.clamp(y / len, 0, 1), th = Math.atan2(z, x);
    const groove = Math.sin(th * 2 + t * 26);
    const k = 1 + 0.16 * groove * (1 - t);
    pos.setX(i, x * k); pos.setZ(i, z * k);
    const f = Math.min(2.999, Math.max(0, t * 3)), j = Math.floor(f);
    c.copy(stops[j]).lerp(stops[j + 1], f - j).multiplyScalar(0.8 + 0.2 * groove);
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xfff8ee, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.25, metalness: 0.1 });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif'); };
  const horn = new THREE.Mesh(geo, mat);
  horn.position.copy(base);
  horn.quaternion.setFromUnitVectors(V(0, 1, 0), dir);
  horn.castShadow = true;
  const g = new THREE.Group();
  g.add(horn);
  // weicher Schein um die Spitze
  const glowTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const gg = cv.getContext('2d'), gr = gg.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,255,1)'); gr.addColorStop(0.3, 'rgba(255,190,240,0.55)'); gr.addColorStop(1, 'rgba(180,170,255,0)');
    gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.3 }));
  glow.position.copy(base).addScaledVector(dir, len * 0.55);
  glow.scale.setScalar(0.3);
  g.add(glow);
  const head = horse.bones.head, rp = head.userData.restPos;
  g.position.set(-rp[0], -rp[1], -rp[2]);
  head.add(g);
  return { group: g, mat, glow, tip: base.clone().addScaledVector(dir, len) };
}

export class Tack {
  constructor(horse, shape, build) {
    this.h = horse;
    const key = JSON.stringify(build);
    let tpl = templates.get(key);
    if (!tpl) { tpl = buildTemplate(horse, shape, build); templates.set(key, tpl); }
    const saddle = tpl.saddle.clone();
    const padMat = new THREE.MeshPhysicalMaterial({ map: quiltTex(horse.padColor), roughness: 0.85, sheen: 0.8, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide });
    saddle.getObjectByName('pad').material = padMat;
    this.stirrups = tpl.stirrups.map((st, i) => ({ ...st, leather: saddle.getObjectByName('leather' + i), iron: saddle.getObjectByName('iron' + i) }));
    const body = horse.bones.body, rpB = body.userData.restPos;
    saddle.position.set(-rpB[0], -rpB[1], -rpB[2]);
    body.add(saddle);
    this.saddle = saddle;
    const bridle = tpl.bridle.clone();
    bridle.getObjectByName('brow').material = new THREE.MeshPhysicalMaterial({ color: horse.padColor, roughness: 0.2, metalness: 0.3, clearcoat: 1, iridescence: 0.6, side: THREE.DoubleSide });
    const head = horse.bones.head, rpH = head.userData.restPos;
    bridle.position.set(-rpH[0], -rpH[1], -rpH[2]);
    head.add(bridle);
    this.bridle = bridle;
    this.bits = tpl.bits;
    this.pommel = tpl.pommel;
    // ---------- Zügel (Weltkoordinaten) ----------
    this.reins = [];
    for (let i = 0; i < 2 * REIN; i++) { const m = new THREE.Mesh(cylGeo, BRIDLE); m.castShadow = true; horse.game.scene.add(m); this.reins.push(m); }
    // ---------- Halfter mit Führstrick ----------
    this.tpl = tpl;
    const halter = tpl.halter.clone();
    const hm = new THREE.MeshPhysicalMaterial({ color: horse.padColor, roughness: 0.45, sheen: 0.5, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide });
    for (const n of ['h0', 'h1']) halter.getObjectByName(n).material = hm;
    halter.position.copy(bridle.position);
    head.add(halter);
    this.halter = halter;
    this.ring = tpl.ring;
    this.rope = [];
    for (let i = 0; i < ROPE_SEG; i++) { const m = new THREE.Mesh(cylGeo, ROPE); m.castShadow = true; horse.game.scene.add(m); this.rope.push(m); }
    this.blankets = {};
    this.parts = { saddle: true, bridle: true, halter: true, rope: true, blanket: -1, rear: true };
    this.set({ saddle: false, bridle: false, halter: false, rope: false, blanket: null, rear: false });
  }

  get visible() { return this.parts.saddle || this.parts.halter || this.parts.blanket != null; }
  setVisible(v) { this.set({ saddle: v, bridle: v }); }
  // Teile einzeln zeigen: { saddle, bridle, halter, rope, blanket: Farbnummer|null, rear: nur hinter dem Sattel }
  set(o) {
    const P = this.parts, before = { ...P };
    Object.assign(P, o);
    if (P.saddle !== before.saddle) this.saddle.visible = P.saddle;
    if (P.bridle !== before.bridle) { this.bridle.visible = P.bridle; for (const r of this.reins) r.visible = P.bridle; }
    if (P.halter !== before.halter) this.halter.visible = P.halter;
    if (P.rope !== before.rope) for (const r of this.rope) r.visible = P.rope;
    if (P.blanket !== before.blanket || P.rear !== before.rear) this.showBlanket(P.blanket, P.rear);
  }
  showBlanket(i, rear) {
    for (const k in this.blankets) this.blankets[k].visible = false;
    if (i == null) return;
    const key = (rear ? 'r' : 'f') + i;
    if (!this.blankets[key]) {
      const tk = rear ? 'blanketRear' : 'blanketFull';
      const geo = this.tpl[tk] || (this.tpl[tk] = this.tpl.makeBlanket(rear));
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo.patch, blanketMat(i)));
      g.add(new THREE.Mesh(geo.trim, blanketTrim(i)));
      for (const sg of geo.straps) g.add(new THREE.Mesh(sg, STRAP_D));
      g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      g.position.copy(this.saddle.position);
      this.h.bones.body.add(g);
      this.blankets[key] = g;
    }
    this.blankets[key].visible = true;
  }
  ringWorld(out = V()) {
    const head = this.h.bones.head, rp = head.userData.restPos;
    return out.set(this.ring.x - rp[0], this.ring.y - rp[1], this.ring.z - rp[2]).applyMatrix4(head.matrixWorld);
  }

  // Steigbügel zu den Füßen, Zügel zu den Händen
  update(rider) {
    const h = this.h;
    if (this.parts.rope) this.updateRope();
    if (!this.parts.saddle && !this.parts.bridle) return;
    const body = h.bones.body, head = h.bones.head;
    h.root.updateMatrixWorld(true);
    const rpB = body.userData.restPos, rpH = head.userData.restPos;
    const toWorldB = (p) => V(p.x - rpB[0], p.y - rpB[1], p.z - rpB[2]).applyMatrix4(body.matrixWorld);
    const toWorldH = (p) => V(p.x - rpH[0], p.y - rpH[1], p.z - rpH[2]).applyMatrix4(head.matrixWorld);
    const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
    const toLocalB = (w) => w.clone().applyMatrix4(inv).add(V(rpB[0], rpB[1], rpB[2]));
    let feet = null, hands = null;
    if (rider) {
      rider.root.updateMatrixWorld(true);
      const m = rider.c.meta, b = rider.bones;
      feet = ['L', 'R'].map((s) => V(...m.footLocal[s]).applyMatrix4(b['leg' + s + '2'].matrixWorld));
      hands = ['L', 'R'].map((s) => V(...m.handLocal[s]).applyMatrix4(b['arm' + s + '2'].matrixWorld));
    }
    const sc = h.scale ?? 1;
    if (this.parts.saddle) for (const st of this.stirrups) {
      let ironPos;
      if (feet) {
        const f = toLocalB(feet[st.sx < 0 ? 0 : 1]);
        ironPos = f.add(V(0, -0.045 / sc, 0.03 / sc));
      } else ironPos = st.rest.clone();
      const arcTop = ironPos.clone().add(V(0, 0.062, 0));
      setRod(st.leather, st.top, arcTop, 1);
      st.leather.scale.set(0.024, st.top.distanceTo(arcTop), 0.005);
      st.iron.position.copy(ironPos);
      st.iron.rotation.set(0, 0, 0);
    }
    // Zügel: Gebiss -> durchhängende Mitte -> Hand (oder Sattelknopf)
    if (!this.parts.bridle) return;
    const bitsW = this.bits.map(toWorldH);
    const handsW = hands ?? [0, 1].map((i) => toWorldB(this.pommel.clone().add(V((i ? 1 : -1) * 0.05, 0, 0))));
    for (let i = 0; i < 2; i++) {
      const a = bitsW[i], c = handsW[i];
      // leicht durchhängend und außen am Hals vorbei
      const out = V(i ? 1 : -1, 0, 0).transformDirection(body.matrixWorld).multiplyScalar((hands ? 0.07 : 0.11) * (h.meta.kh ?? 1));
      let prev = a;
      for (let j = 1; j <= REIN; j++) {
        const t = j / REIN, b4 = 4 * t * (1 - t);
        const q = a.clone().lerp(c, t).addScaledVector(out, b4); q.y -= (hands ? 0.05 : 0.10) * b4;
        setRod(this.reins[i * REIN + j - 1], prev, q, 0.0062 * sc);
        prev = q;
      }
    }
  }

  // Führstrick: vom Ring unterm Kinn in die rechte Hand der Führenden, leicht durchhängend
  updateRope() {
    const h = this.h, p = h.leader;
    if (!p) return;
    h.root.updateMatrixWorld(true);
    p.root.updateMatrixWorld(true);
    const a = this.ringWorld();
    const m = p.c.meta;
    const c = V(...m.handLocal.R).applyMatrix4(p.bones.armR2.matrixWorld);
    const d = a.distanceTo(c);
    const sag = THREE.MathUtils.clamp(2.2 - d, 0.06, 0.7) * 0.45;
    let prev = a;
    for (let i = 1; i <= ROPE_SEG; i++) {
      const t = i / ROPE_SEG;
      const q = a.clone().lerp(c, t);
      q.y -= sag * 4 * t * (1 - t);
      q.y = Math.max(q.y, 0.03);
      setRod(this.rope[i - 1], prev, q, 0.011 * (h.scale ?? 1));
      prev = q;
    }
  }

  dispose() { for (const r of [...this.reins, ...this.rope]) r.parent?.remove(r); }
}

// Sattel zum Ausstellen (z. B. auf dem Sattelhalter in der Sattelkammer)
export function displaySaddle(horse, shape, build, padColor) {
  const key = JSON.stringify(build);
  let tpl = templates.get(key);
  if (!tpl) { tpl = buildTemplate(horse, shape, build); templates.set(key, tpl); }
  const s = tpl.saddle.clone();
  s.getObjectByName('pad').material = new THREE.MeshPhysicalMaterial({ map: quiltTex(padColor), roughness: 0.85, sheen: 0.8, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide });
  tpl.stirrups.forEach((st, i) => {
    const iron = s.getObjectByName('iron' + i), leather = s.getObjectByName('leather' + i);
    const ip = st.top.clone().add(V(st.sx * 0.02, -0.3, 0.02));
    const top = ip.clone().add(V(0, 0.062, 0));
    setRod(leather, st.top, top, 1);
    leather.scale.set(0.024, st.top.distanceTo(top), 0.005);
    iron.position.copy(ip);
  });
  s.traverse((o) => { if (o.name === 'girth' || o.name === 'buckle') o.visible = false; });
  const m = horse.meta;
  s.position.set(0, -m.saddle[1], -m.saddle[2]);
  const g = new THREE.Group();
  g.add(s);
  return g;
}
