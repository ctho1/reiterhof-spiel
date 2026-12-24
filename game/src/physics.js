// Einfache Kollisionswelt aus gedrehten Quadern (um Y) + Leitern + Wasser
export class Collider {
  constructor(cx, cz, hx, hz, y0, y1, rot = 0, type = 'solid') {
    this.cx = cx; this.cz = cz; this.hx = hx; this.hz = hz;
    this.y0 = y0; this.y1 = y1;
    this.rot = rot; this.c = Math.cos(rot); this.s = Math.sin(rot);
    this.type = type;
    this.enabled = true;
    this.tag = null;
    this.walkable = true; // Oberseite begehbar
  }
  setPos(cx, cz) { this.cx = cx; this.cz = cz; }
  setRot(rot) { this.rot = rot; this.c = Math.cos(rot); this.s = Math.sin(rot); }
  // Weltpunkt -> lokal
  local(x, z) {
    const dx = x - this.cx, dz = z - this.cz;
    return [dx * this.c - dz * this.s, dx * this.s + dz * this.c];
  }
  world(lx, lz) {
    return [this.cx + lx * this.c + lz * this.s, this.cz - lx * this.s + lz * this.c];
  }
  radius() { return Math.hypot(this.hx, this.hz); }
}

export class PhysicsWorld {
  constructor(bounds) {
    this.colliders = [];
    this.cell = 4;
    this.grid = new Map();
    this.bounds = bounds; // {minX,maxX,minZ,maxZ}
    this.dynamic = [];
  }
  add(col) {
    this.colliders.push(col);
    if (col.dynamic) { this.dynamic.push(col); return col; }
    const r = col.radius();
    const x0 = Math.floor((col.cx - r) / this.cell), x1 = Math.floor((col.cx + r) / this.cell);
    const z0 = Math.floor((col.cz - r) / this.cell), z1 = Math.floor((col.cz + r) / this.cell);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const k = x * 10007 + z;
      let arr = this.grid.get(k);
      if (!arr) { arr = []; this.grid.set(k, arr); }
      arr.push(col);
    }
    return col;
  }
  box(cx, cz, hx, hz, y0, y1, rot = 0, type = 'solid') {
    return this.add(new Collider(cx, cz, hx, hz, y0, y1, rot, type));
  }
  query(x, z, r) {
    const out = this._q || (this._q = []);
    out.length = 0;
    const seen = this._seen || (this._seen = new Set());
    seen.clear();
    const x0 = Math.floor((x - r) / this.cell), x1 = Math.floor((x + r) / this.cell);
    const z0 = Math.floor((z - r) / this.cell), z1 = Math.floor((z + r) / this.cell);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const arr = this.grid.get(gx * 10007 + gz);
      if (!arr) continue;
      for (const c of arr) if (c.enabled && !seen.has(c)) { seen.add(c); out.push(c); }
    }
    for (const c of this.dynamic) if (c.enabled) out.push(c);
    return out;
  }
  // Abstand Kreis zu Quader in XZ: liefert Eindringvektor oder null
  circleBox(col, x, z, r) {
    const [lx, lz] = col.local(x, z);
    const qx = Math.max(-col.hx, Math.min(col.hx, lx));
    const qz = Math.max(-col.hz, Math.min(col.hz, lz));
    let dx = lx - qx, dz = lz - qz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r * r) return null;
    let nx, nz, pen;
    if (d2 > 1e-10) {
      const d = Math.sqrt(d2);
      nx = dx / d; nz = dz / d; pen = r - d;
    } else {
      // Mittelpunkt im Quader: kuerzester Ausweg
      const px = col.hx - Math.abs(lx), pz = col.hz - Math.abs(lz);
      if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; pen = px + r; }
      else { nx = 0; nz = Math.sign(lz) || 1; pen = pz + r; }
    }
    // zurueck in Welt
    const wx = nx * col.c + nz * col.s, wz = -nx * col.s + nz * col.c;
    return [wx * pen, wz * pen];
  }
  inside(col, x, z, margin = 0) {
    const [lx, lz] = col.local(x, z);
    return Math.abs(lx) <= col.hx + margin && Math.abs(lz) <= col.hz + margin;
  }
  // Boden unter Punkt: hoechste Oberseite <= y + step
  groundAt(x, z, y, r = 0.15, step = 0.35) {
    let g = this.terrain ? this.terrain(x, z) : 0;   // Gelände draußen: Hügel der Weiten Wiese
    let gc = null;
    for (const c of this.query(x, z, r + 0.5)) {
      if (c.type !== 'solid' || !c.walkable) continue;
      if (c.y1 > y + step) continue;
      if (c.y1 <= g) continue;
      if (this.inside(c, x, z, r * 0.6)) { g = c.y1; gc = c; }
    }
    return { h: g, col: gc };
  }
  // Seitliche Kollision: verschiebt pos (Objekt mit x,z), Hoehenbereich [y0,y1]
  resolve(pos, r, y0, y1, ignore) {
    let hit = null;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const c of this.query(pos.x, pos.z, r + 0.5)) {
        if (c.type !== 'solid' || c === ignore) continue;
        if (c.y1 <= y0 || c.y0 >= y1) continue;
        const p = this.circleBox(c, pos.x, pos.z, r);
        if (p) { pos.x += p[0]; pos.z += p[1]; moved = true; hit = c; }
      }
      if (!moved) break;
    }
    this.edge = null;
    if (this.limit) { this.edge = this.limit(pos, r); return hit; }
    const b = this.bounds;
    if (pos.x < b.minX + r) pos.x = b.minX + r;
    if (pos.x > b.maxX - r) pos.x = b.maxX - r;
    if (pos.z < b.minZ + r) pos.z = b.minZ + r;
    if (pos.z > b.maxZ - r) pos.z = b.maxZ - r;
    return hit;
  }
  ladderAt(x, z, y, r) {
    for (const c of this.query(x, z, r + 0.5)) {
      if (c.type !== 'ladder') continue;
      if (y < c.y0 - 0.2 || y > c.y1) continue;
      if (this.circleBox(c, x, z, r + 0.15)) return c;
    }
    return null;
  }
  waterAt(x, z) {
    for (const c of this.query(x, z, 0.5)) if (c.type === 'water' && this.inside(c, x, z)) return c;
    return null;
  }
  // Strahl gegen Quader (fuer Kamera); liefert t in [0,1]
  raycast(ax, ay, az, bx, by, bz, ignoreBelow = 0) {
    let best = 1;
    const len = Math.hypot(bx - ax, bz - az);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    for (const c of this.query(mx, mz, len / 2 + 1)) {
      if (c.type !== 'solid' || c.y1 < ignoreBelow || c.noCam) continue;
      const [lax, laz] = c.local(ax, az);
      const [lbx, lbz] = c.local(bx, bz);
      const d = [lbx - lax, by - ay, lbz - laz];
      const o = [lax, ay, laz];
      const mn = [-c.hx, c.y0, -c.hz], mxv = [c.hx, c.y1, c.hz];
      let t0 = 0, t1 = best;
      let ok = true;
      for (let a = 0; a < 3; a++) {
        if (Math.abs(d[a]) < 1e-9) {
          if (o[a] < mn[a] || o[a] > mxv[a]) { ok = false; break; }
        } else {
          let ta = (mn[a] - o[a]) / d[a], tb = (mxv[a] - o[a]) / d[a];
          if (ta > tb) [ta, tb] = [tb, ta];
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          if (t0 > t1) { ok = false; break; }
        }
      }
      if (ok && t0 > 0.02 && t0 < best) best = t0;
    }
    return best;
  }
}
