// Wegsuche für die Tiere: Ein Raster (0,4 m) merkt sich, wo Zäune, Wände und Möbel stehen. Damit laufen Tiere um
// Hindernisse herum und durch Tore, statt dagegen. Türen zählen nur, wenn sie offen sind.
// Zwei Klassen: 'gross' (Pferde) und 'klein' (Hunde, Katzen, Kaninchen, Hühner).
import { AREA, GATE, bigDist } from './terrain.js';

const S = 0.4, Z1 = 31, NX = Math.round((AREA.x1 - AREA.x0) / S), NZ = Math.round((Z1 - AREA.z0) / S), N = NX * NZ;
const EDGE = Math.floor((25.2 - AREA.z0) / S) * NX;   // ab hier beginnt draußen vor dem Südzaun
const OUT = { x: GATE.x, z: 29.6 };   // Übergang vom Raster auf die freie Weite Wiese
const KL = { gross: { r: 0.46, y0: 0.32, y1: 1.6 }, klein: { r: 0.2, y0: 0.14, y1: 0.45 } };

export class Nav {
  constructor(game) {
    this.game = game; this.budget = 3; this.count = 0; this.key = '';
    this.maps = {}; for (const k in KL) this.maps[k] = this.build(KL[k]);
    this.g = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Uint32Array(N); this.shut = new Uint32Array(N); this.stamp = 0;
    this.heap = new Int32Array(N * 4); this.cost = new Float32Array(N * 4);
    this.tick();
  }
  build(c) {
    const block = new Uint8Array(N), door = new Int8Array(N).fill(-1), P = this.game.physics;
    for (const col of P.colliders) {
      if (col.dynamic || (col.type !== 'solid' && col.type !== 'water') || (col.type === 'solid' && (col.y1 <= c.y0 || col.y0 >= c.y1))) continue;
      const di = this.game.doors.findIndex((d) => d.col === col), R = col.radius() + c.r;
      const i0 = Math.max(0, Math.floor((col.cx - R - AREA.x0) / S)), i1 = Math.min(NX - 1, Math.ceil((col.cx + R - AREA.x0) / S)), j0 = Math.max(0, Math.floor((col.cz - R - AREA.z0) / S)), j1 = Math.min(NZ - 1, Math.ceil((col.cz + R - AREA.z0) / S));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!P.circleBox(col, AREA.x0 + (i + 0.5) * S, AREA.z0 + (j + 0.5) * S, c.r)) continue;
        if (di >= 0) door[j * NX + i] = di; else block[j * NX + i] = 1;
      }
    }
    // Außenrand des Hofs
    const m = Math.ceil((0.4 + c.r) / S);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (i < m || i >= NX - m || j < m) block[j * NX + i] = 1;
    // Abstand zum nächsten Hindernis (in Zellen, bis 6)
    const clear = new Uint8Array(N).fill(6);
    for (let k = 0; k < N; k++) if (block[k]) clear[k] = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (i) clear[k] = Math.min(clear[k], clear[k - 1] + 1); if (j) clear[k] = Math.min(clear[k], clear[k - NX] + 1); }
    for (let j = NZ - 1; j >= 0; j--) for (let i = NX - 1; i >= 0; i--) { const k = j * NX + i; if (i < NX - 1) clear[k] = Math.min(clear[k], clear[k + 1] + 1); if (j < NZ - 1) clear[k] = Math.min(clear[k], clear[k + NX] + 1); }
    return { block, door, clear, comp: new Int16Array(N), key: null };
  }
  // jedes Bild einmal: höchstens drei Wege pro Bild rechnen, damit nichts ruckelt
  tick() { this.budget = 3; this.key = this.game.doors.map((d) => (d.open ? 1 : 0)).join('') + this.big; }
  // Weite Wiese nur draußen, nicht im Kinderzimmer
  get big() { return !!this.game.physics.terrain; }
  inBig(x, z) { return z > 28.5 && this.big && bigDist(x, z) < -2.6; }
  cell(x, z) { const i = Math.floor((x - AREA.x0) / S), j = Math.floor((z - AREA.z0) / S); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; }
  px(k) { return AREA.x0 + (k % NX + 0.5) * S; }
  pz(k) { return AREA.z0 + (Math.floor(k / NX) + 0.5) * S; }
  open(M, k) { return !M.block[k] && (k < EDGE || this.big) && (M.door[k] < 0 || this.game.doors[M.door[k]].open); }
  // zusammenhängende Bereiche; nach jeder Tür neu
  comps(M) {
    if (M.key === this.key) return M.comp;
    M.key = this.key; const c = M.comp.fill(-1), q = this.from; let n = 0;
    for (let s = 0; s < N; s++) {
      if (c[s] >= 0 || !this.open(M, s)) continue;
      let a = 0, b = 0; q[b++] = s; c[s] = n;
      while (a < b) { const k = q[a++], i = k % NX; for (const o of [i ? k - 1 : -1, i < NX - 1 ? k + 1 : -1, k - NX, k + NX]) if (o >= 0 && o < N && c[o] < 0 && this.open(M, o)) { c[o] = n; q[b++] = o; } }
      n++;
    }
    return c;
  }
  // nächste freie Zelle im Umkreis (optional in einem bestimmten Bereich)
  near(M, x, z, rad = 4, comp = -1) {
    const k = this.cell(x, z), c = this.comps(M);
    if (k >= 0 && c[k] >= 0 && (comp < 0 || c[k] === comp)) return k;
    let best = -1, bd = 1e9; const ci = Math.floor((x - AREA.x0) / S), cj = Math.floor((z - AREA.z0) / S);
    for (let j = cj - rad; j <= cj + rad; j++) for (let i = ci - rad; i <= ci + rad; i++) {
      if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
      const o = j * NX + i; if (c[o] < 0 || (comp >= 0 && c[o] !== comp)) continue;
      const d = Math.hypot(this.px(o) - x, this.pz(o) - z); if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  compAt(kl, x, z) {
    const M = this.maps[kl]; if (this.inBig(x, z)) { x = OUT.x; z = OUT.z; }
    const k = this.near(M, x, z); return k < 0 ? -1 : this.comps(M)[k];
  }
  // Ist das ein guter Platz zum Hingehen? (frei, erreichbar, etwas Luft drumherum)
  good(kl, x, z, comp, air = 1) {
    if (this.inBig(x, z)) return comp === this.compAt(kl, OUT.x, OUT.z);
    const M = this.maps[kl], k = this.cell(x, z);
    return k >= 0 && this.open(M, k) && this.comps(M)[k] === comp && M.clear[k] > air;
  }
  // freie Sicht auf dem Raster?
  sees(M, x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / (S * 0.6));
    for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, k = this.cell(x, z); if (k < 0 ? !this.inBig(x, z) : !this.open(M, k)) return false; }
    return true;
  }
  // Weg als Liste von Punkten; null = kommt man nicht hin, undefined = in diesem Bild keine Zeit mehr
  route(kl, a, b) {
    const M = this.maps[kl], A = this.inBig(a.x, a.z), B = this.inBig(b.x, b.z);
    if (A && B) return [{ x: b.x, z: b.z }];
    if (this.budget <= 0) return undefined;
    const s = A ? this.near(M, OUT.x, OUT.z) : this.near(M, a.x, a.z, 5);
    if (s < 0) return null;
    const c = this.comps(M)[s], e = B ? this.near(M, OUT.x, OUT.z, 4, c) : this.near(M, b.x, b.z, 5, c);
    if (e < 0) return null;
    const ex = this.px(e), ez = this.pz(e), exact = this.cell(b.x, b.z) === e, end = B ? { x: b.x, z: b.z } : exact ? { x: b.x, z: b.z } : { x: ex, z: ez };
    if (!A && !B && this.sees(M, a.x, a.z, end.x, end.z)) return [end];
    this.budget--; this.count++;
    const w = this.astar(M, s, e); if (!w) return null;
    // Weg glattziehen: so weit wie möglich geradeaus
    const pts = w.map((k) => ({ x: this.px(k), z: this.pz(k) })), out = []; let i = 0;
    while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 40); while (j > i + 1 && !this.wide(M, pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
    if (B) out.push(end); else if (exact && out.length) out[out.length - 1] = end;
    return out.length ? out : [end];
  }
  // wie sees, hält beim Abkürzen aber etwas Abstand zu Ecken
  wide(M, a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / (S * 0.6));
    for (let i = 1; i < n; i++) { const k = this.cell(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n); if (k < 0 || !this.open(M, k) || M.clear[k] < 2) return false; }
    return true;
  }
  astar(M, s, e) {
    const { g, from, mark, shut, heap, cost: key } = this, st = ++this.stamp, ei = e % NX, ej = Math.floor(e / NX); let n = 0;
    const est = (k) => { const dx = Math.abs(k % NX - ei), dz = Math.abs(Math.floor(k / NX) - ej); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const push = (k, f) => { let i = n++; while (i) { const p = (i - 1) >> 1; if (key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p; } heap[i] = k; key[i] = f; };
    const pop = () => { const r = heap[0], k = heap[--n], f = key[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && key[c + 1] < key[c]) c++; if (key[c] >= f) break; heap[i] = heap[c]; key[i] = key[c]; i = c; } heap[i] = k; key[i] = f; return r; };
    g[s] = 0; mark[s] = st; from[s] = -1; push(s, est(s));
    while (n) {
      const k = pop(); if (k === e) { const w = []; for (let o = e; o >= 0; o = from[o]) w.push(o); return w.reverse(); }
      if (shut[k] === st) continue; shut[k] = st;
      const i = k % NX;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || i + dx < 0 || i + dx >= NX) continue;
        const o = k + dx + dz * NX; if (o < 0 || o >= N || shut[o] === st || !this.open(M, o)) continue;
        if (dx && dz && (!this.open(M, k + dx) || !this.open(M, k + dz * NX))) continue;   // nicht um Ecken schneiden
        const c = g[k] + (dx && dz ? 1.414 : 1) + (M.clear[o] < 2 ? 0.8 : M.clear[o] < 3 ? 0.25 : 0);
        if (mark[o] !== st || c < g[o]) { g[o] = c; mark[o] = st; from[o] = k; if (n < heap.length - 1) push(o, c + est(o)); }
      }
    }
    return null;
  }
}
