// Klänge & Musik (WebAudio). Tierstimmen und Vögel sind echte Aufnahmen aus assets/ton (CC0, siehe QUELLEN.txt),
// alles andere wird synthetisiert.
//
// Aufbau
//  • Instrumente und fast alle Geräusche werden nach dem ersten Start einmal als kurze AudioBuffer
//    vorberechnet – in kleinen Häppchen (setTimeout), damit das Spiel dabei nicht ruckelt.
//    Danach wird nur noch abgespielt: billig fürs iPhone und viel natürlicher als rohe Oszillatoren.
//  • Signalwege:  sfx (Effekte) ───┐
//                 ambGain (Natur) ─┼─> master ─> Kompressor ─> Lautsprecher
//                 musicGain ───────┘
//    Die Musik hat einen eigenen Hall VOR musicGain – so macht "Musik aus" (oder das Ausblenden
//    durch den Spielzeit-Timer) wirklich alles still, Effekte und Natur laufen weiter.
//  • Musik: "Winterzauber" – ruhige, leise Klangflächen in e-Moll/G-Dur mit weit auseinander liegenden
//    Harfen- und Celesta-Tönen, Glasklang und ab und zu einer fernen Flöte. Kein Schlagzeug, viel Hall.
//    Stimmungen für Tag, Abend und Nacht (immer langsamer, dunkler und sparsamer).
//  • Geräusche: warm und gedämpft. Alle Effekte laufen durch einen Höhen-Dämpfer (kein Blechklang).

const TAU = Math.PI * 2;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// kleiner, reproduzierbarer Zufallsgenerator (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Notenname -> MIDI ('F#5' -> 78)
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function nm(s) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(s);
  return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

// Biquad-Filter fürs Vorab-Rendern (RBJ-Kochbuch); 'bp' hat 0 dB Spitze
class BQ {
  constructor(sr, type, f, q = 0.707) { this.sr = sr; this.type = type; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f, q); }
  set(f, q = this.q) {
    this.q = q;
    const w = TAU * clamp(f, 10, this.sr * 0.45) / this.sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    let b0, b1, b2;
    if (this.type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    else if (this.type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else { b0 = al; b1 = 0; b2 = -al; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * cs / a0; this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

// fn(t, i) über [t0, t0+dur) auf d addieren
function add(d, sr, t0, dur, fn) {
  const i0 = Math.max(0, Math.round(t0 * sr)), n = Math.min(d.length - i0, Math.round(dur * sr));
  for (let i = 0; i < n; i++) d[i0 + i] += fn(i / sr, i);
}

// gedämpfte Sinus-Schwingung (Klopfen, Holz, Glocken, Tropfen); gleitet in ft Sekunden von fs nach f
function mode(d, sr, t0, f, tau, amp, fs = f, ft = 0.03) {
  const i0 = Math.max(0, Math.round(t0 * sr));
  const n = Math.min(d.length - i0, Math.ceil(tau * 7 * sr));
  const kd = Math.exp(-1 / (tau * sr)), glide = fs !== f, kg = Math.exp(-1 / (ft * sr));
  let ph = 0, a = amp, df = fs - f;
  for (let i = 0; i < n; i++) {
    ph += TAU * (f + df) / sr;
    if (glide) df *= kg;
    d[i0 + i] += a * Math.sin(ph);
    a *= kd;
  }
}

// stückweise lineare Kurve [[t, v], ...]
function pw(t, pts) {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i][0]) { const [ta, va] = pts[i - 1], [tb, vb] = pts[i]; return va + (vb - va) * (t - ta) / (tb - ta); }
  }
  return pts[pts.length - 1][1];
}

// Gleichanteil weg (Hochpass 20 Hz), sanft sättigen, normalisieren, Ränder ausblenden
function dcBlock(d, sr) {
  let x1 = 0, y1 = 0;
  const c = 1 - TAU * 20 / sr;
  for (let i = 0; i < d.length; i++) { const y = d[i] - x1 + c * y1; x1 = d[i]; y1 = y; d[i] = y; }
}
function peakOf(d) { let m = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > m) m = a; } return m; }
function finish(d, sr, peak = 0.8, o = {}) {
  dcBlock(d, sr);
  let m = peakOf(d);
  if (!(m > 0)) return d;
  if (o.sat) {
    const k = o.sat, n = Math.tanh(k);
    for (let i = 0; i < d.length; i++) d[i] = Math.tanh(k * d[i] / m) / n;
    dcBlock(d, sr);   // Sättigung kann einen Gleichanteil erzeugen
    m = peakOf(d);
  }
  const s = peak / m;
  const fi = Math.round((o.fadeIn ?? 0.0005) * sr), fo = Math.min(d.length, Math.round((o.fadeOut ?? 0.02) * sr));
  for (let i = 0; i < d.length; i++) d[i] *= s;
  for (let i = 0; i < fi; i++) d[i] *= i / fi;
  for (let i = 0; i < fo; i++) d[d.length - 1 - i] *= i / fo;
  return d;
}

// nahtlose Schleife: das Ende (Länge x) wird in den Anfang überblendet; Ergebnis hat Länge src.length - x
function loopify(src, x) {
  const L = src.length - x, out = new Float32Array(L);
  out.set(src.subarray(0, L));
  for (let i = 0; i < x; i++) {
    const k = i / x;
    out[i] = src[i] * Math.sin(k * Math.PI / 2) + src[L + i] * Math.cos(k * Math.PI / 2);
  }
  return out;
}

// Lautheit (RMS) auf einen Zielwert bringen
function setRms(d, target) {
  let s = 0;
  for (let i = 0; i < d.length; i++) s += d[i] * d[i];
  const r = Math.sqrt(s / d.length);
  if (r > 0) for (let i = 0; i < d.length; i++) d[i] *= target / r;
}

// ======================================================================
// Geräusche (werden einmal vorberechnet, dann mit kleinen Zufallsabweichungen abgespielt)
// ======================================================================

// Huf auf Gras/Erde: kind 0 = Schritt, 1 = Trab, 2 = Galopp. Dumpfer, weicher Tritt ohne helle Obertöne
function rHoof(d, sr, r, kind) {
  const f = [92, 82, 70][kind] * (0.92 + r() * 0.16);
  mode(d, sr, 0, f, [0.030, 0.036, 0.050][kind], 0.8, f * 1.9, 0.014);
  mode(d, sr, 0.001, f * 2.6, [0.016, 0.015, 0.014][kind], 0.24, f * 3.2, 0.01);
  const lp = new BQ(sr, 'lp', [520, 560, 620][kind], 0.6), lp2 = new BQ(sr, 'lp', 1500, 0.6);
  const tau = [0.018, 0.022, 0.032][kind];
  add(d, sr, 0, 0.15, (t) => lp.run(r() * 2 - 1) * 1.5 * (t < 0.004 ? t / 0.004 : Math.exp(-(t - 0.004) / tau)));
  add(d, sr, 0.006, 0.12, (t) => lp2.run(r() < 0.2 ? r() * 2 - 1 : 0) * [0.25, 0.35, 0.5][kind] * Math.exp(-t / 0.03));
  finish(d, sr, 0.9, { fadeIn: 0.0015, fadeOut: 0.04 });
}

// Schritt im Schnee: Beim Zusammendrücken brechen viele winzige Eiskristalle – unregelmäßige, weiche Körnchen,
// dichter in der Mitte des Tritts – dazu das leise Knarzen des gepressten Schnees und ein dumpfer Tritt darunter.
// o: { presses: [[Start, Dauer, Stärke]], lo, hi (Tonlage der Körnchen), body, creak, n }
function rSnow(d, sr, r, o) {
  const g = new Float32Array(d.length);
  for (const [t0, len, amp] of o.presses) {
    for (let i = 0; i < o.n * len; i++) {
      const u = (r() + r() + r()) / 3, t = t0 + len * Math.pow(u, 0.9), q = (t - t0) / len;
      const a = amp * Math.pow(r(), 2.6) * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, q * 1.15))), f = o.lo * Math.pow(o.hi / o.lo, r());
      const bp = new BQ(sr, 'bp', f, 1.1 + r() * 1.2), tau = 0.0012 + r() * 0.0032;
      add(g, sr, t, tau * 6, (x) => bp.run((r() * 2 - 1) * Math.exp(-x / tau)) * a * 2.2);
    }
    // Knarzen: ruckweises Nachgeben, Tempo fällt langsam ab
    let t = t0 + len * 0.12, f = o.creak * (0.9 + r() * 0.3);
    while (t < t0 + len * 0.85) { const q = (t - t0) / len; mode(g, sr, t, 420 + r() * 380, 0.0035, 0.10 * amp * Math.sin(Math.PI * q) * (0.5 + r()), 900, 0.003); f *= 0.992; t += (1 / f) * (0.8 + r() * 0.45); }
    // dumpfer Tritt
    const lp = new BQ(sr, 'lp', o.body, 0.6);
    add(g, sr, t0, len, (x) => lp.run(r() * 2 - 1) * 1.1 * amp * Math.pow(Math.sin(Math.PI * Math.min(1, x / len)), 1.5));
  }
  const l1 = new BQ(sr, 'lp', 3600, 0.6), h1 = new BQ(sr, 'hp', 110, 0.7);
  for (let i = 0; i < d.length; i++) d[i] += h1.run(l1.run(g[i]));
  finish(d, sr, 0.9, { sat: 1.3, fadeIn: 0.004, fadeOut: 0.05 });
}
const rSnowStep = (d, sr, r) => rSnow(d, sr, r, { presses: [[0.004, 0.13 + r() * 0.03, 1], [0.145 + r() * 0.03, 0.12, 0.6 + r() * 0.15]], lo: 700, hi: 3000, body: 260, creak: 175, n: 1500 });
const rSnowHoof = (d, sr, r) => { rSnow(d, sr, r, { presses: [[0.004, 0.16 + r() * 0.04, 1], [0.17, 0.10, 0.35]], lo: 480, hi: 2200, body: 210, creak: 120, n: 1500 }); mode(d, sr, 0.012, 64, 0.045, 0.45, 95, 0.02); finish(d, sr, 0.9, { fadeOut: 0.04 }); };
const rSnowLand = (d, sr, r) => { rSnow(d, sr, r, { presses: [[0.003, 0.24, 1.1], [0.2, 0.14, 0.3]], lo: 450, hi: 2300, body: 240, creak: 95, n: 1700 }); mode(d, sr, 0.004, 55, 0.07, 0.55, 90, 0.02); finish(d, sr, 0.9, { fadeOut: 0.06 }); };

// Kinder-Schritt auf Gras/Erde: weich, jedes Mal etwas anders
function rStep(d, sr, r) {
  const lp = new BQ(sr, 'lp', 420 + r() * 380, 0.6), hp = new BQ(sr, 'bp', 1500 + r() * 700, 0.6);
  const tau = 0.016 + r() * 0.016, off2 = 0.022 + r() * 0.025, a2 = 0.4 + r() * 0.5;
  add(d, sr, 0, 0.14, (t) => {
    const e = (t < 0.004 ? t / 0.004 : Math.exp(-(t - 0.004) / tau)) + (t > off2 ? a2 * Math.exp(-(t - off2) / (tau * 1.3)) : 0);
    return lp.run(r() * 2 - 1) * e;
  });
  mode(d, sr, 0, 80 + r() * 35, 0.022, 0.3, 130, 0.01);
  add(d, sr, 0.008, 0.1, (t) => hp.run(r() * 2 - 1) * 0.10 * Math.sin(Math.PI * t / 0.1));
  finish(d, sr, 0.9);
}

// Schritt im Wasser: Platschen + Tropfen
function rWaterStep(d, sr, r) {
  const bp = new BQ(sr, 'bp', 2500, 1.2);
  add(d, sr, 0, 0.26, (t, i) => {
    if ((i & 31) === 0) bp.set(2300 * Math.exp(-t / 0.08) + 500, 1.2);
    return bp.run(r() * 2 - 1) * (t < 0.006 ? t / 0.006 : Math.exp(-(t - 0.006) / 0.06));
  });
  mode(d, sr, 0, 210 + r() * 60, 0.03, 0.3, 320, 0.02);
  const n = 3 + ((r() * 4) | 0);
  for (let k = 0; k < n; k++) { const f = 900 + r() * 1400; mode(d, sr, 0.02 + r() * 0.2, f * 1.5, 0.01 + r() * 0.01, 0.12 + r() * 0.15, f, 0.01); }
  finish(d, sr, 0.9);
}

// "Hupp"-Luftzug beim Springen (atmig, kein Pfeifton)
function rWhoosh(d, sr, r) {
  const b1 = new BQ(sr, 'bp', 600, 1.3), b2 = new BQ(sr, 'bp', 1200, 2.5);
  const T = 0.26;
  add(d, sr, 0, T, (t, i) => {
    if ((i & 31) === 0) { const k = t / T; b1.set(480 + 1000 * k, 1.3); b2.set(1100 + 900 * k, 2.5); }
    const n = r() * 2 - 1;
    const e = Math.pow(Math.sin(Math.PI * t / T), 1.4) * (t < 0.06 ? 1 + (0.06 - t) * 6 : 1);
    return (b1.run(n) + 0.5 * b2.run(n)) * e;
  });
  finish(d, sr, 0.9);
}

// Landen: dumpfer Plumps + ein paar Erdkrümel
function rLand(d, sr, r) {
  mode(d, sr, 0, 62, 0.07, 0.6, 120, 0.015);
  mode(d, sr, 0, 240, 0.03, 0.3, 320, 0.01);
  const lp = new BQ(sr, 'lp', 480, 0.6), hp = new BQ(sr, 'bp', 1200, 0.6);
  add(d, sr, 0, 0.25, (t) => lp.run(r() * 2 - 1) * 1.4 * (t < 0.003 ? t / 0.003 : Math.exp(-t / 0.05)));
  add(d, sr, 0.005, 0.15, (t) => hp.run(r() < 0.25 ? r() * 2 - 1 : 0) * 0.5 * Math.exp(-t / 0.04));
  finish(d, sr, 0.9);
}

// Wiehern: stimmhafte Quelle mit Formanten. Erst ein hohes Quieken, dann fällt der Ton
// "hi-hi-hi-hi" mit kräftigem Vibrato/Tremolo (8–11 Hz), am Ende ein Schnauben durch die Nüstern.
function rWhinny(d, sr, r, v) {
  const N = d.length;
  const peak = 840 + v * 80 + r() * 40, tB = 0.24 + v * 0.05, tC = 1.0 + v * 0.06, fEnd = 320 + v * 30;
  const F1 = new BQ(sr, 'bp', 1100, 3), F2 = new BQ(sr, 'bp', 2100, 4), F3 = new BQ(sr, 'bp', 3300, 5);
  const body = new BQ(sr, 'lp', 900, 0.7), asp = new BQ(sr, 'hp', 1500, 0.7);
  const n1 = new BQ(sr, 'bp', 430, 2), n2 = new BQ(sr, 'bp', 1150, 3);
  const W = []; for (let k = 1; k <= 16; k++) W.push(1 / Math.pow(k, 1.15));
  let ph = 0, ph2 = 0, vp = 0, jit = 0, fp = 0, f0 = 560, depth = 0, am = 0, amp = 0, rate = 11;
  for (let i = 0; i < N; i++) {
    const t = i / sr;
    if ((i & 31) === 0) {   // Tonhöhen- und Lautstärkeverlauf (alle 32 Proben)
      if (t < tB) {
        f0 = 560 + (peak - 560) * (1 - Math.exp(-t / 0.045)) + 60 * t / tB;
        depth = 0.02; am = 0.1; rate = 11; amp = Math.min(1, t / 0.04) * 0.8;
      } else {
        const k = Math.min(1, (t - tB) / (tC - tB));
        f0 = (peak + 60) * Math.pow(fEnd / (peak + 60), Math.pow(k, 0.8));
        depth = 0.03 + 0.11 * k; am = 0.25 + 0.55 * k; rate = 11 - 3 * k;
        amp = 0.9 * (1 - 0.55 * k) * (t > tC - 0.08 ? Math.max(0, (tC - t) / 0.08) : 1);
      }
    }
    vp += TAU * rate / sr;
    const vib = Math.sin(vp);
    jit += (r() * 2 - 1) * 0.002; jit *= 0.995;
    const f = f0 * (1 + depth * vib + jit);
    ph += TAU * f / sr; ph2 += TAU * f * 0.5 / sr;
    let src = 0;
    if (amp > 0) {
      // Obertonreihe per Tschebyschow-Rekursion (nur unterhalb ~9 kHz)
      const K = Math.min(16, Math.floor(9000 / f)), c2 = 2 * Math.cos(ph);
      let s0 = 0, s1 = Math.sin(ph);
      for (let k = 0; k < K; k++) { src += W[k] * s1; const s2 = c2 * s1 - s0; s0 = s1; s1 = s2; }
      if (t < tB + 0.1) src += 0.22 * Math.sin(ph2) * Math.max(0, 1 - t / (tB + 0.1)); // Rauigkeit im Quieken
    }
    const pulse = 1 - am * 0.5 * (1 - vib);
    const noise = r() * 2 - 1;
    const x = amp * pulse * (src + asp.run(noise) * (0.15 + 0.3 * am));
    if ((i & 63) === 0) F1.set(t < tB ? 1150 : 1150 - 350 * Math.min(1, (t - tB) / (tC - tB)), 3);
    let y = F1.run(x) + F2.run(x) * 0.7 + F3.run(x) * 0.35 + body.run(x) * 0.3;
    // Ausatmen/Schnauben (Nüstern flattern)
    if (t > tC - 0.06) {
      const tt = t - (tC - 0.06);
      fp += TAU * (26 + 6 * Math.sin(tt * 9)) / sr;
      const e = (tt < 0.03 ? tt / 0.03 : Math.exp(-(tt - 0.03) / 0.12)) * 0.45 * (0.55 + 0.45 * Math.sin(fp));
      y += (n1.run(noise) * 1.2 + n2.run(noise) * 0.6) * e;
    }
    d[i] = y;
  }
  finish(d, sr, 0.85, { sat: 1.4, fadeOut: 0.05 });
}

// Schnauben: Luftstoß durch die Nüstern mit Flattern
function rSnort(d, sr, r) {
  const b1 = new BQ(sr, 'bp', 360 + r() * 80, 1.6), b2 = new BQ(sr, 'bp', 1050 + r() * 200, 2.5), lp = new BQ(sr, 'lp', 2600, 0.7);
  const fl = 22 + r() * 10, hold = 0.08 + r() * 0.06;
  let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    ph += TAU * fl * (1 + 0.25 * (r() - 0.5)) / sr;
    const e = t < 0.02 ? t / 0.02 : t < hold ? 1 : Math.exp(-(t - hold) / 0.11);
    const n = lp.run(r() * 2 - 1);
    d[i] = (b1.run(n) * 1.2 + b2.run(n) * 0.6 + n * 0.12) * e * (0.5 + 0.5 * Math.sin(ph));
  }
  mode(d, sr, 0.01, 105, 0.08, 0.06);
  finish(d, sr, 0.85, { fadeOut: 0.05 });
}

// Hund: kurzes "Wuff" (Stimme + Luftstoß, tiefe Formanten)
function rWoof(d, sr, r, v) {
  const fa = v ? 400 : 460, fb = v ? 250 : 290;
  const F1 = new BQ(sr, 'bp', v ? 520 : 620, 2.5), F2 = new BQ(sr, 'bp', 1350, 3), nb = new BQ(sr, 'bp', 1100, 0.9);
  let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    ph += TAU * (fb + (fa - fb) * Math.exp(-t / 0.05)) / sr;
    let s = 0;
    for (let k = 1; k <= 10; k++) s += Math.sin(k * ph) / k;
    const e = t < 0.008 ? t / 0.008 : Math.exp(-(t - 0.008) / 0.055);
    const n = r() * 2 - 1;
    const x = (s * 0.6 + n * 0.25) * e;
    d[i] = F1.run(x) * 1.2 + F2.run(x) * 0.6 + nb.run(n) * Math.exp(-t / 0.02) * 0.6;
  }
  finish(d, sr, 0.85, { sat: 1.6 });
}

// Katze: "mi-auu" mit gleitenden Formanten
function rMeow(d, sr) {
  const T = d.length / sr;
  const F1 = new BQ(sr, 'bp', 400, 4), F2 = new BQ(sr, 'bp', 2300, 5), nas = new BQ(sr, 'lp', 600, 0.7);
  const W = []; for (let k = 1; k <= 12; k++) W.push(1 / Math.pow(k, 1.2));
  const P0 = [[0, 470], [0.18, 720], [0.42, 650], [T, 430]], P1 = [[0, 350], [0.1, 450], [0.3, 950], [0.55, 800], [T, 450]], P2 = [[0, 1800], [0.1, 2300], [0.3, 1500], [0.55, 1100], [T, 850]];
  let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const f0 = pw(t, P0) * (1 + 0.015 * Math.sin(TAU * 6 * t));
    ph += TAU * f0 / sr;
    const K = Math.min(12, Math.floor(10000 / f0)), c2 = 2 * Math.cos(ph);
    let s0 = 0, s1 = Math.sin(ph), src = 0;
    for (let k = 0; k < K; k++) { src += W[k] * s1; const s2 = c2 * s1 - s0; s0 = s1; s1 = s2; }
    if ((i & 31) === 0) {
      F1.set(pw(t, P1), 4);
      F2.set(pw(t, P2), 5);
    }
    const e = t < 0.07 ? t / 0.07 : t > T - 0.18 ? Math.max(0, (T - t) / 0.18) : 1;
    const mix = t < 0.08 ? 1 - t / 0.08 : 0;
    d[i] = ((F1.run(src) + 0.6 * F2.run(src)) * (1 - mix) + nas.run(src) * mix * 0.8) * e;
  }
  finish(d, sr, 0.85);
}

// Huhn: ein einzelnes "Bok"
function rBok(d, sr, r) {
  const F1 = new BQ(sr, 'bp', 780, 3), F2 = new BQ(sr, 'bp', 1700, 4);
  let ph = 0, ph2 = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const f = 270 + 110 * Math.exp(-t / 0.03);
    ph += TAU * f * (1 + (r() - 0.5) * 0.04) / sr; ph2 += TAU * f * 0.5 / sr;
    let s = 0;
    for (let k = 1; k <= 12; k++) s += Math.sin(k * ph) / k;
    s += 0.3 * Math.sin(ph2);
    const e = t < 0.004 ? t / 0.004 : Math.exp(-(t - 0.004) / 0.032);
    const x = s * e;
    d[i] = F1.run(x) + F2.run(x) * 0.6 + (t < 0.003 ? (r() * 2 - 1) * 0.3 : 0);
  }
  finish(d, sr, 0.85, { sat: 1.3 });
}

// Fressen: unregelmäßige, knusprige Bissen + Kauen
function rMunch(d, sr, r) {
  const T = d.length / sr;
  const bp = new BQ(sr, 'bp', 2600, 0.6), lp = new BQ(sr, 'lp', 450, 0.7);
  const crack = new Float32Array(d.length), squish = new Float32Array(d.length);
  let t = 0.04;
  while (t < T - 0.2) {
    mode(d, sr, t, 120 + r() * 40, 0.025, 0.3, 180, 0.01);
    const n = 12 + ((r() * 25) | 0), len = 0.05 + r() * 0.07;
    for (let k = 0; k < n; k++) {
      const tk = t + Math.pow(r(), 1.6) * len, a = (0.3 + r() * 0.7) * (r() < 0.2 ? 1.8 : 1);
      const i0 = (tk * sr) | 0, gl = (0.0008 + r() * 0.002) * sr;
      for (let j = 0; j < gl && i0 + j < crack.length; j++) crack[i0 + j] += (r() * 2 - 1) * a * (1 - j / gl);
    }
    add(squish, sr, t, 0.15, (tt) => (r() * 2 - 1) * 0.5 * Math.sin(Math.PI * tt / 0.15));
    t += 0.16 + r() * 0.12;
  }
  for (let i = 0; i < d.length; i++) d[i] += bp.run(crack[i]) * 1.1 + lp.run(squish[i]) * 0.5;
  finish(d, sr, 0.85);
}

// Trinken: Schlürfen, Schlucken ("Gluck") und kleine Bläschen
function rSlurp(d, sr, r) {
  const bp = new BQ(sr, 'bp', 1200, 1.2);
  const sip = new Float32Array(d.length);
  let t = 0.05;
  for (let g = 0; g < 3; g++) {
    add(sip, sr, t, 0.12, (tt) => (r() * 2 - 1) * Math.sin(Math.PI * tt / 0.12) * (0.6 + 0.4 * Math.sin(TAU * 35 * tt)));
    mode(d, sr, t + 0.13, 105, 0.045, 0.55, 230, 0.03);
    const nb = 2 + ((r() * 3) | 0);
    for (let k = 0; k < nb; k++) { const f = 420 + r() * 500; mode(d, sr, t + 0.17 + r() * 0.15, f * 1.7, 0.01 + r() * 0.01, 0.15 + r() * 0.12, f, 0.012); }
    t += 0.42 + r() * 0.08;
  }
  for (let i = 0; i < d.length; i++) d[i] += bp.run(sip[i]) * 0.5;
  finish(d, sr, 0.85);
}

// Stalltür: Rollen rumpeln auf der Schiene, am Ende ein hölzerner Anschlag
function rDoor(d, sr, r) {
  const lp = new BQ(sr, 'lp', 380, 0.9), wood = new BQ(sr, 'bp', 190, 3), hi = new BQ(sr, 'bp', 900, 2);
  let rough = 0;
  const end = Math.round(0.92 * sr);
  for (let i = 0; i < end; i++) {
    const t = i / sr;
    if (r() < 70 / sr) rough = 1;
    rough *= 0.996;
    const e = Math.min(1, t / 0.12) * (t > 0.8 ? Math.max(0, (0.92 - t) / 0.12) : 1);
    const n = r() * 2 - 1;
    d[i] += (lp.run(n) * (0.6 + 0.8 * rough) + wood.run(n) * 0.8 + hi.run(n) * 0.08 * rough) * e;
  }
  add(d, sr, 0.9, 0.005, () => (r() * 2 - 1) * 0.5);
  mode(d, sr, 0.9, 105, 0.09, 0.9, 140, 0.01);
  mode(d, sr, 0.9, 260, 0.05, 0.45);
  mode(d, sr, 0.9, 610, 0.02, 0.2);
  finish(d, sr, 0.85, { fadeOut: 0.05 });
}

// Mistgabel: Stroh raschelt, Zinken kratzen und klingen leise
function rFork(d, sr, r) {
  const bp = new BQ(sr, 'bp', 3500, 0.7), sc = new BQ(sr, 'bp', 900, 2);
  const g = new Float32Array(d.length);
  for (let k = 0; k < 140; k++) {
    const i0 = ((0.02 + Math.pow(r(), 0.8) * 0.33) * sr) | 0, gl = (0.0005 + r() * 0.003) * sr, a = r();
    for (let j = 0; j < gl && i0 + j < g.length; j++) g[i0 + j] += (r() * 2 - 1) * a * (1 - j / gl);
  }
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const e = t < 0.03 ? t / 0.03 : Math.exp(-(t - 0.03) / 0.08);
    if ((i & 63) === 0) sc.set(900 - 300 * Math.min(1, t / 0.2), 2);
    d[i] = bp.run(g[i]) * 0.9 + sc.run(r() * 2 - 1) * e * 0.3;
  }
  for (const [f, a] of [[1870, 0.05], [3150, 0.035], [4720, 0.02]]) mode(d, sr, 0.02 + r() * 0.01, f * (0.97 + r() * 0.06), 0.09, a);
  finish(d, sr, 0.85, { fadeOut: 0.05 });
}

// Platschen ins Wasser
function rSplash(d, sr, r) {
  const bp = new BQ(sr, 'bp', 1800, 0.9), hp = new BQ(sr, 'hp', 3000, 0.7);
  add(d, sr, 0, 0.7, (t, i) => {
    if ((i & 31) === 0) bp.set(400 + 1500 * Math.exp(-t / 0.09), 0.9);
    const n = r() * 2 - 1;
    return bp.run(n) * (t < 0.01 ? t / 0.01 : Math.exp(-(t - 0.01) / 0.13)) + hp.run(n) * 0.12 * Math.exp(-t / 0.25);
  });
  mode(d, sr, 0.005, 95, 0.06, 0.5, 200, 0.03);
  const nd = 14 + ((r() * 8) | 0);
  for (let k = 0; k < nd; k++) {
    const tk = 0.04 + Math.pow(r(), 1.5) * 0.55, f = 900 + r() * 2200;
    mode(d, sr, tk, f * 1.45, 0.008 + r() * 0.014, (0.08 + r() * 0.22) * (1 - tk), f, 0.008);
  }
  finish(d, sr, 0.85, { fadeOut: 0.08 });
}

// Ball: gummiartiges "Bonk"
function rBall(d, sr, r) {
  mode(d, sr, 0, 150, 0.05, 1, 200, 0.01);
  mode(d, sr, 0, 410, 0.02, 0.35, 470, 0.01);
  add(d, sr, 0, 0.003, () => (r() * 2 - 1) * 0.3);
  finish(d, sr, 0.85);
}

// Schaukel: leises Quietschen der Kettenhaken (Haft-Gleit-Reibung) + Kettenklirren
function rCreak(d, sr, r, up) {
  const T = 0.5;
  const R1 = new BQ(sr, 'bp', 1500, 6), R2 = new BQ(sr, 'bp', 2700, 8), lp = new BQ(sr, 'lp', 3500, 0.7);
  let ph = 0;
  for (let i = 0; i < T * sr; i++) {
    const t = i / sr, k = t / T;
    ph += (up ? 380 + 260 * k : 640 - 240 * k) * (1 + (r() - 0.5) * 0.3) / sr;
    let x = 0;
    if (ph >= 1) { ph -= 1; x = Math.pow(Math.sin(Math.PI * k), 1.2); }
    d[i] = lp.run(R1.run(x) + R2.run(x) * 0.5);
  }
  for (let k = 0; k < 3; k++) mode(d, sr, 0.05 + r() * 0.35, 4200 + r() * 1800, 0.012, 0.06);
  finish(d, sr, 0.8, { fadeOut: 0.05 });
}

// Rutsche: Rutschen auf Plastik (anschwellendes Rauschen) und Landung im Sand
function rSlide(d, sr, r) {
  const bp = new BQ(sr, 'bp', 700, 1.1), lp = new BQ(sr, 'lp', 260, 0.8), sq = new BQ(sr, 'bp', 1400, 9);
  let ph = 0, bump = 0;
  const end = Math.round(0.98 * sr);
  for (let i = 0; i < end; i++) {
    const t = i / sr, k = Math.min(1, t / 0.95);
    if ((i & 31) === 0) bp.set(600 + 900 * Math.sin(Math.PI * 0.5 * k), 1.1);
    const e = Math.pow(Math.min(1, t / 0.5), 1.5) * (t > 0.85 ? Math.max(0, (0.98 - t) / 0.13) : 1);
    if (r() < 9 / sr) bump = 1;
    bump *= 0.997;
    const n = r() * 2 - 1;
    ph += (500 + 400 * k) / sr;
    let p = 0;
    if (ph >= 1) { ph -= 1; p = 1; }
    d[i] = (bp.run(n) * 0.9 + lp.run(n) * (0.6 + 0.8 * bump) + sq.run(p) * 0.25) * e;
  }
  mode(d, sr, 1.0, 70, 0.06, 0.7, 120, 0.01);
  const l2 = new BQ(sr, 'lp', 600, 0.7);
  add(d, sr, 1.0, 0.15, (t) => l2.run(r() * 2 - 1) * 0.6 * Math.exp(-t / 0.04));
  finish(d, sr, 0.85, { fadeOut: 0.05 });
}

// Trampolin: dumpfer Schlag ins Sprungtuch + gedehntes Federn "boiing"
function rBoing(d, sr, r) {
  mode(d, sr, 0, 88, 0.12, 0.55, 150, 0.03);
  let ph = 0;
  add(d, sr, 0.01, 0.55, (t) => {
    const f = 260 + 120 * (1 - Math.exp(-t / 0.08));
    ph += TAU * f * (1 + 0.05 * Math.sin(TAU * 13 * t) * Math.exp(-t / 0.25)) / sr;
    return (Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph)) * 0.6 * Math.exp(-t / 0.16) * Math.min(1, t / 0.005);
  });
  for (let k = 0; k < 4; k++) mode(d, sr, 0.005 + r() * 0.05, 3000 + r() * 2500, 0.02, 0.04);
  finish(d, sr, 0.85, { fadeOut: 0.05 });
}

// Wippe: hölzernes "Tock" + leises Knarzen am Drehpunkt
function rThunk(d, sr, r) {
  add(d, sr, 0, 0.004, () => (r() * 2 - 1) * 0.4);
  mode(d, sr, 0, 135, 0.09, 0.8, 170, 0.01);
  mode(d, sr, 0, 330, 0.05, 0.6);
  mode(d, sr, 0, 640, 0.025, 0.4);
  mode(d, sr, 0, 58, 0.07, 0.3, 90, 0.02);
  const cr = new BQ(sr, 'bp', 700, 5);
  let ph = 0;
  add(d, sr, 0.06, 0.16, (t) => {
    ph += 160 * (1 + (r() - 0.5) * 0.4) / sr;
    let x = 0;
    if (ph >= 1) { ph -= 1; x = Math.sin(Math.PI * t / 0.16); }
    return cr.run(x) * 0.6;
  });
  finish(d, sr, 0.85, { fadeOut: 0.05 });
}

// Pferdedecke: Stoff raschelt, dann legt sie sich weich auf den Rücken ("Flupp")
function rRustle(d, sr, r) {
  const bp = new BQ(sr, 'bp', 2200, 0.55), hp = new BQ(sr, 'hp', 5000, 0.7), lp = new BQ(sr, 'lp', 320, 0.7);
  const env = new Float32Array(d.length);
  const ng = 10 + ((r() * 6) | 0);
  for (let k = 0; k < ng; k++) {
    const c = 0.03 + r() * 0.52, w = 0.04 + r() * 0.12, a = 0.3 + r() * 0.7;
    add(env, sr, c, w, (t) => a * Math.pow(Math.sin(Math.PI * t / w), 2));
  }
  for (let i = 0; i < d.length; i++) {
    const n = r() * 2 - 1, cr = r() < 0.02 ? (r() * 2 - 1) * 2 : 0;
    d[i] = (bp.run(n) + hp.run(n + cr) * 0.35) * env[i];
  }
  add(d, sr, 0.62, 0.18, (t) => lp.run(r() * 2 - 1) * 1.6 * Math.sin(Math.PI * t / 0.18) * Math.exp(-t / 0.06));
  finish(d, sr, 0.85, { fadeOut: 0.05 });
}

// Karabiner am Führstrick: Haken öffnet, Feder schnappt zu
function rClip(d, sr, r) {
  const click = (t0, a) => {
    add(d, sr, t0, 0.0015, () => (r() * 2 - 1) * a);
    mode(d, sr, t0, 3900 + r() * 300, 0.008, a * 0.6);
    mode(d, sr, t0, 6300 + r() * 400, 0.006, a * 0.4);
    mode(d, sr, t0, 2650, 0.05, a * 0.15);
    mode(d, sr, t0, 4450, 0.035, a * 0.1);
  };
  click(0, 0.5);
  const t2 = 0.05 + r() * 0.015;
  click(t2, 1);
  mode(d, sr, t2, 420, 0.015, 0.25);
  finish(d, sr, 0.85);
}

// Striegeln: Borsten über das Fell
function rBrush(d, sr, r) {
  const hp = new BQ(sr, 'hp', 2200 + r() * 600, 0.7), bp = new BQ(sr, 'bp', 4200 + r() * 1200, 0.6), lo = new BQ(sr, 'bp', 1300, 0.8);
  const a = 0.05 + r() * 0.04;
  let g = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    const e = t < a ? Math.pow(t / a, 1.5) : Math.exp(-(t - a) / 0.08);
    g = g * 0.97 + r() * 0.03;
    const n = r() * 2 - 1;
    d[i] = (hp.run(n) * 0.45 + bp.run(n) * 0.75 + lo.run(n) * 0.6) * e * (0.4 + 1.2 * g);
  }
  finish(d, sr, 0.85, { fadeOut: 0.04 });
}

// Glöckchen: kind 0 = Celesta (fast reiner Grundton, Spieluhr-artig), 1 = Glockenspiel (heller, für Belohnungen)
function rBell(d, sr, f, kind) {
  const dec = clamp(1.5 - (f - 500) / 2600, 0.45, 1.5);
  // nur harmonische Teiltöne und weicher Anschlag: klingt nach Filzschlägel statt nach Blech
  const parts = kind
    ? [[1, 1, dec], [2, 0.16, dec * 0.35], [3, 0.03, dec * 0.15]]
    : [[1, 1, dec], [2, 0.12, dec * 0.4], [3, 0.025, dec * 0.2]];
  for (const [m, a, tau] of parts) if (f * m < sr * 0.45) mode(d, sr, 0, f * m, tau, a);
  const n = Math.round(0.006 * sr);
  for (let i = 0; i < n; i++) d[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n);
  finish(d, sr, 0.85, { fadeOut: 0.1 });
}

// Funkeln fürs Einhorn: hohe, leicht verstimmte Töne mit sanftem Flimmern und feinem Glitzer-Rauschen
function rShimmer(d, sr, r) {
  const T = d.length / sr;
  for (const m of [83, 86, 91, 95, 98]) {
    const f = mtof(m) * (1 + (r() - 0.5) * 0.004), tr = 5 + r() * 4, p0 = r() * TAU;
    let ph = 0;
    add(d, sr, 0, T, (t) => {
      ph += TAU * f / sr;
      const e = Math.min(1, t / 0.15) * Math.exp(-t / 0.45);
      return Math.sin(ph) * e * (0.6 + 0.4 * Math.sin(TAU * tr * t + p0)) * 0.2;
    });
  }
  const hp = new BQ(sr, 'bp', 3800, 0.7);
  add(d, sr, 0, T, (t) => hp.run(r() < 0.1 ? r() * 2 - 1 : 0) * 0.2 * Math.min(1, t / 0.1) * Math.exp(-t / 0.35));
  finish(d, sr, 0.8, { fadeOut: 0.2 });
}

// ======================================================================
// Instrumente (Notenproben, werden beim Abspielen per playbackRate umgestimmt)
// ======================================================================

// Harfe: weich gezupft, warme Teiltöne, langes Ausklingen
function rHarp(d, sr, f, r) {
  const dec = clamp(2.6 - f / 420, 0.7, 2.4);
  [[1, 1, 1], [2, 0.34, 0.6], [3, 0.13, 0.38], [4, 0.055, 0.25], [5, 0.02, 0.16]].forEach(([m, a, k]) => mode(d, sr, 0, f * m * (1 + 0.0002 * m * m), dec * k * 0.55, a));
  const lp = new BQ(sr, 'lp', 900, 0.6);
  add(d, sr, 0, 0.03, (t) => lp.run(r() * 2 - 1) * 0.16 * Math.exp(-t / 0.008));
  const n = Math.round(0.004 * sr); for (let i = 0; i < n; i++) d[i] *= i / n;
  finish(d, sr, 0.8, { fadeOut: 0.35 });
}
// Glasklang: gläserner, langsam an- und abschwellender Ton (wie ein geriebenes Weinglas)
function rGlass(d, sr, f, r) {
  const T = d.length / sr, p = r() * TAU; let a = 0, b = 0;
  add(d, sr, 0, T, (t) => {
    const e = Math.pow(Math.sin(Math.PI * Math.pow(t / T, 0.75)), 1.6), v = 1 + 0.0016 * Math.sin(TAU * 4.2 * t + p);
    a += TAU * f * v / sr; b += TAU * f * 1.0035 * v / sr;
    return e * (Math.sin(a) + 0.7 * Math.sin(b) + 0.05 * Math.sin(2 * a)) * (0.88 + 0.12 * Math.sin(TAU * 0.9 * t));
  });
  finish(d, sr, 0.8, { fadeOut: 0.3 });
}

// Flöte: Wellenform-Tabelle + verzögertes Vibrato + Atemgeräusch + "Chiff" beim Anblasen
const FLUTE_H = [1, 0.32, 0.16, 0.07, 0.045, 0.02, 0.012, 0.006];
let fluteTab = null;
function rFlute(d, sr, f, r) {
  if (!fluteTab) {
    fluteTab = new Float32Array(2049);
    let mx = 0;
    for (let i = 0; i <= 2048; i++) {
      let s = 0;
      for (let k = 0; k < FLUTE_H.length; k++) s += FLUTE_H[k] * Math.sin(TAU * (k + 1) * i / 2048 + k * 0.7);
      fluteTab[i] = s; mx = Math.max(mx, Math.abs(s));
    }
    for (let i = 0; i <= 2048; i++) fluteTab[i] /= mx;
  }
  const N = d.length, T = N / sr;
  const bn = new BQ(sr, 'bp', f * 2.2, 1.0), hpn = new BQ(sr, 'hp', 1800, 0.7), ch = new BQ(sr, 'bp', f * 3, 2.5);
  const vr = 4.8 + r() * 0.6;
  let ph = 0, vp = r() * TAU;
  for (let i = 0; i < N; i++) {
    const t = i / sr;
    const vd = 0.0055 * clamp((t - 0.25) / 0.5, 0, 1);
    vp += TAU * vr / sr;
    const vib = Math.sin(vp);
    const fr = f * (1 + vd * vib - 0.012 * Math.exp(-t / 0.035));
    ph += fr / sr; if (ph >= 1) ph -= 1;
    const x = ph * 2048, j = x | 0, fr2 = x - j;
    const tone = fluteTab[j] + (fluteTab[j + 1] - fluteTab[j]) * fr2;
    const att = t < 0.07 ? Math.pow(t / 0.07, 1.6) : 1;
    const amp = att * (1 - 0.14 * t / T) * (1 + 8 * vd * vib);
    const n = r() * 2 - 1;
    const breath = (bn.run(n) * 0.1 + hpn.run(n) * 0.025) * (0.5 + 0.5 * amp);
    const chiff = ch.run(n) * 0.45 * Math.exp(-t / 0.03) * Math.min(1, t / 0.005);
    d[i] = (tone * 0.9 + breath) * amp + chiff;
  }
  finish(d, sr, 0.8, { fadeOut: 0.12 });
  return f;
}

// ======================================================================
// Natur-Klänge
// ======================================================================

// Regen (Stereo-Schleife): weiches Rauschen + viele feine Tropfen + ein paar dickere in Pfützen
function rRain(d, sr, r) {
  const T = d.length / sr;
  let b0 = 0, b1 = 0, b2 = 0;
  const hp = new BQ(sr, 'hp', 350, 0.7), lp = new BQ(sr, 'lp', 4200, 0.6);
  const sp = r() * TAU;
  let m = 1;
  for (let i = 0; i < d.length; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
    if ((i & 63) === 0) { const t = i / sr; m = 1 + 0.12 * Math.sin(TAU * 0.13 * t + sp) + 0.06 * Math.sin(TAU * 0.37 * t); }
    d[i] = lp.run(hp.run((b0 + b1 + b2 + w * 0.1848) * 0.12)) * m;
  }
  for (let k = 0; k < T * 55; k++) {
    const f = 1800 + r() * 4200;
    mode(d, sr, r() * T, f * 1.2, 0.002 + r() * 0.004, 0.02 + Math.pow(r(), 3) * 0.12, f, 0.003);
  }
  for (let k = 0; k < T * 3; k++) {
    const f = 700 + r() * 900;
    mode(d, sr, r() * T, f * 1.5, 0.012, 0.04 + r() * 0.05, f, 0.01);
  }
}

// Grillen (Stereo-Schleife): zwei Grillen mit Zirp-Gruppen, eine leise trillernde im Hintergrund
function rCrickets(L, R, sr, r) {
  const T = L.length / sr;
  const cr = [
    { f: 4400, per: 0.62, n: 3, rate: 28, l: 0.9, rr: 0.35, a: 0.5 },
    { f: 5050, per: 0.83, n: 4, rate: 30, l: 0.3, rr: 0.9, a: 0.4 },
    { f: 3900, per: 1.7, n: 22, rate: 26, l: 0.55, rr: 0.6, a: 0.16 },
  ];
  for (const c of cr) {
    let t = r() * c.per;
    while (t < T) {
      for (let p = 0; p < c.n; p++) {
        const f = c.f * (1 + (r() - 0.5) * 0.01), len = 0.016, a = c.a * (0.8 + r() * 0.4);
        const t0 = t + p / c.rate;
        add(L, sr, t0, len, (tt) => Math.sin(TAU * f * tt) * Math.pow(Math.sin(Math.PI * tt / len), 2) * a * c.l);
        add(R, sr, t0, len, (tt) => Math.sin(TAU * f * tt) * Math.pow(Math.sin(Math.PI * tt / len), 2) * a * c.rr);
      }
      t += c.per * (0.92 + r() * 0.16);
    }
  }
}

// Wind (für Schnee): sanftes, böiges Rauschen mit wanderndem Filter
function rWind(d, sr, r) {
  const bp = new BQ(sr, 'bp', 500, 0.8), lp = new BQ(sr, 'lp', 1200, 0.7), wh = new BQ(sr, 'bp', 1300, 7);
  const p1 = r() * TAU, p2 = r() * TAU, p3 = r() * TAU;
  let gust = 0;
  for (let i = 0; i < d.length; i++) {
    if ((i & 63) === 0) {
      const t = i / sr;
      gust = 0.55 + 0.25 * Math.sin(TAU * 0.11 * t + p1) + 0.15 * Math.sin(TAU * 0.23 * t + p2) + 0.08 * Math.sin(TAU * 0.53 * t + p3);
      bp.set(380 + 420 * gust, 0.8); wh.set(1100 + 500 * gust, 7);
    }
    const n = r() * 2 - 1;
    d[i] = bp.run(lp.run(n)) * gust + wh.run(n) * 0.05 * Math.max(0, gust - 0.6);
  }
}

// Vogelstimmen: kurze Phrasen verschiedener Art
function birdNotes(r, kind) {
  const N = [], base = 2600 + r() * 1800;
  if (kind === 0) { const n = 2 + ((r() * 3) | 0); for (let k = 0; k < n; k++) N.push([k * 0.13, 0.07, base * 1.35, base * 0.95, 1]); }
  else if (kind === 1) { const n = 8 + ((r() * 8) | 0); for (let k = 0; k < n; k++) N.push([k * 0.032, 0.022, base * (k % 2 ? 1.08 : 1), base * (k % 2 ? 1.02 : 1.12), 0.6 + 0.4 * Math.sin(Math.PI * k / n)]); }
  else if (kind === 2) N.push([0, 0.16, base * 1.25, base * 1.22, 1], [0.2, 0.22, base, base * 0.82, 0.9]);
  else if (kind === 3) {
    let t = 0;
    const n = 5 + ((r() * 4) | 0);
    for (let k = 0; k < n; k++) { const f = 1700 + r() * 1600, du = 0.06 + r() * 0.12; N.push([t, du, f, f * (0.85 + r() * 0.35), 0.6 + r() * 0.4]); t += du + 0.02 + r() * 0.05; }
  } else if (kind === 4) { const n = 2 + ((r() * 2) | 0); for (let k = 0; k < n; k++) N.push([k * 0.09, 0.018, base * 1.8, base * 1.5, 0.7]); }
  else N.push([0, 0.12, base * 0.8, base * 1.15, 1], [0.18, 0.12, base * 0.8, base * 1.2, 0.9]);
  return N;
}
function rBird(d, sr, notes) {
  for (const [t0, du, fa, fb, a] of notes) {
    let ph = 0;
    add(d, sr, t0, du, (t) => {
      const k = t / du;
      ph += TAU * (fa + (fb - fa) * k) / sr;
      return (Math.sin(ph) + 0.12 * Math.sin(2 * ph)) * Math.pow(Math.sin(Math.PI * k), 1.5) * a;
    });
  }
  finish(d, sr, 0.8);
}

// Eule (nachts, ganz selten): "Huuu – hu-hu-huuuu"
function rOwl(d, sr, r) {
  const lp = new BQ(sr, 'lp', 700, 0.7);
  for (const [t0, du, a] of [[0, 0.5, 1], [0.95, 0.12, 0.6], [1.15, 0.12, 0.6], [1.36, 0.7, 0.9]]) {
    let ph = 0;
    add(d, sr, t0, du, (t) => {
      const k = t / du;
      ph += TAU * 390 * (1 + 0.04 * Math.sin(Math.PI * k) - 0.03 * k) * (1 + 0.006 * Math.sin(TAU * 5 * t)) / sr;
      const e = Math.min(1, t / 0.05) * Math.min(1, (du - t) / 0.12);
      return ((Math.sin(ph) + 0.12 * Math.sin(2 * ph) + 0.04 * Math.sin(3 * ph)) + lp.run(r() * 2 - 1) * 0.08) * e * a;
    });
  }
  finish(d, sr, 0.8);
}

// fernes, sanftes Donnergrollen (nur bei Regen, sehr selten und leise)
function rRumble(d, sr, r) {
  const lp1 = new BQ(sr, 'lp', 110, 0.7), lp2 = new BQ(sr, 'lp', 140, 0.7), hp = new BQ(sr, 'hp', 28, 0.7);
  const T = d.length / sr;
  const sw = [[0.4, 0.8, 0.7], [1.2, 1.2, 1], [2.3, 1.5, 0.6]];
  let e = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr;
    if ((i & 63) === 0) {
      e = 0;
      for (const [c, w, a] of sw) e += a * Math.exp(-2 * ((t - c) / w) ** 2);
      e *= Math.min(1, t / 0.4) * Math.min(1, (T - t) / 0.8);
    }
    d[i] = hp.run(lp2.run(lp1.run(r() * 2 - 1))) * e * (0.7 + 0.3 * Math.sin(TAU * 3.1 * t));
  }
  finish(d, sr, 0.8, { fadeOut: 0.3 });
}

// ======================================================================
// "Winterzauber" (eigene Komposition): jeder Akkord steht 8–11 Sekunden als Klangfläche im Raum.
// Darüber fallen einzelne Harfen- und Celesta-Töne; das Thema (Flöte oder Glas) taucht nur manchmal auf.
// ======================================================================
// Akkorde: b = tiefer Grundton, p = Fläche, h = Töne für Harfe und Celesta
const CH = {
  Em9: { b: 40, p: [52, 59, 62, 66], h: [52, 59, 64, 66, 67, 71, 74, 78] },
  Cmaj7: { b: 36, p: [52, 55, 59, 64], h: [48, 55, 59, 64, 67, 71, 76, 79] },
  Clyd: { b: 36, p: [54, 55, 59, 64], h: [48, 55, 59, 64, 66, 71, 74, 78] },
  Gadd9: { b: 43, p: [50, 55, 57, 62], h: [55, 59, 62, 67, 69, 71, 74, 79] },
  'D/F#': { b: 42, p: [50, 57, 62, 64], h: [54, 57, 62, 64, 69, 74, 76, 78] },
  Am9: { b: 45, p: [52, 55, 59, 60], h: [57, 60, 64, 67, 71, 72, 76, 79] },
  Bm7: { b: 47, p: [54, 57, 62, 66], h: [59, 62, 66, 69, 71, 74, 78, 81] },
  Asus: { b: 45, p: [52, 57, 59, 64], h: [57, 59, 64, 69, 71, 74, 76, 81] },
};
// Thema je Akkord: [Stelle 0..1 im Akkord, Ton, Länge 0..1]
const N = (str) => str.split(' ').filter(Boolean).map((x) => { const [n, a, b] = x.split('/'); return [+a, nm(n), +b]; });
const SONG = {
  Nebel: { ch: ['Em9', 'Cmaj7', 'Gadd9', 'D/F#'], mel: ['B4/.2/.25 E5/.45/.45', 'D5/.1/.2 B4/.32/.5', 'A4/.2/.2 D5/.42/.45', 'F#5/.15/.22 E5/.4/.5'] },
  Mond: { ch: ['Am9', 'Em9', 'Clyd', 'Bm7'], mel: ['E5/.15/.3 G5/.5/.4', 'F#5/.1/.2 D5/.32/.2 B4/.55/.4', 'G5/.2/.25 F#5/.48/.42', 'D5/.2/.6'] },
  Sterne: { ch: ['Clyd', 'Gadd9', 'Asus', 'Em9'], mel: ['F#5/.2/.5', 'A5/.1/.22 G5/.34/.2 D5/.56/.4', 'E5/.2/.6', 'G5/.1/.2 F#5/.32/.2 E5/.55/.42'] },
  Stille: { ch: ['Em9', 'Clyd'], mel: ['', ''] },
};
for (const k in SONG) SONG[k].mel = SONG[k].mel.map(N);
const FORM = ['Nebel', 'Mond', 'Stille', 'Sterne', 'Nebel', 'Stille', 'Mond', 'Sterne', 'Stille'];
// Sekunden je Akkord, Helligkeit der Fläche, Dichte der Harfe, Celesta, Thema
const MOOD = {
  tag: { sec: 8.4, lp: 1000, harp: 0.85, cel: 0.6, lead: 'flute', theme: 0.55 },
  abend: { sec: 9.4, lp: 760, harp: 0.7, cel: 0.5, lead: 'flute', theme: 0.5 },
  nacht: { sec: 11, lp: 560, harp: 0.5, cel: 0.65, lead: 'glass', theme: 0.5 },
};
const MUSIC_GAIN = 0.15;   // Lautstärke der Musik: bewusst leise im Hintergrund

// ======================================================================
// Audio-Klasse
// ======================================================================
// ======================================================================
// Echte Aufnahmen: Name -> [Dateien]. Fehlt eine Datei, springt der synthetische Ersatz ein.
// ======================================================================
const REAL = {
  whinny: ['wiehern1', 'wiehern2', 'wiehern3'], nicker: ['brummeln1', 'brummeln2', 'brummeln3'], snort: ['schnauben1', 'schnauben2', 'schnauben3'],
  woof: ['hund1', 'hund2', 'hund3', 'hund4'], meow: ['katze1', 'katze2', 'katze3'], purr: ['schnurren'], bok: ['huhn1', 'huhn2', 'huhn3', 'huhn4'],
  munch: ['kauen1', 'kauen2', 'kauen3'], bird: ['amsel1', 'amsel2', 'amsel3', 'amsel4', 'amsel5', 'amsel6'], robin: ['rotkehlchen1', 'rotkehlchen2', 'rotkehlchen3'],
  nightbird: ['nachtigall1', 'nachtigall2'], owl: ['kauz1', 'kauz2'], crickets: ['grillen'],
};

export class Audio {
  constructor() {
    this.real = {};  // true, sobald die echten Aufnahmen eines Namens bereitstehen
    this.ctx = null;
    this.musicOn = true;
    this.listeners = [];
    this.mood = 'tag';
    this.ambState = { phase: 'tag', weather: 'sonne' };
    this.buf = {};   // vorberechnete Geräusche: Name -> [Varianten]
    this.ins = {};   // Instrumente: Name -> [{ m, f, b }]
    this.stats = { initMs: 0, ctxMs: 0, renderMs: 0, chunks: 0, longestChunkMs: 0, longestJobMs: 0, sfxReadyMs: 0, ambReadyMs: 0, musicReadyMs: 0, errors: [] };
    this.realReady = new Promise((res) => { this._realRes = res; });
    this.ready = new Promise((res) => { this._readyRes = res; });
  }
  get t() { return this.ctx.currentTime; }

  // Beim ersten Tippen/Klicken aufrufen (iOS verlangt das). Erneuter Aufruf weckt einen pausierten Kontext.
  // opts.ctx: eigener (z. B. Offline-)Kontext – dann wird alles sofort am Stück vorberechnet (für Tests).
  init(opts = {}) {
    if (this.ctx) { if (!this.offline && this.ctx.state !== 'running' && this.ctx.resume) this.ctx.resume(); return; }
    const T0 = performance.now();
    this._T0 = T0;
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = this.ctx = opts.ctx || new C();
    this.stats.ctxMs = performance.now() - T0;
    this.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext;
    this.sr = ctx.sampleRate;
    this.SRH = Math.min(32000, ctx.sampleRate);
    this.SRL = Math.min(22050, ctx.sampleRate);
    // Summe und sanfter Begrenzer
    this.master = ctx.createGain(); this.master.gain.value = 0.8;
    const comp = this.comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master.connect(comp); comp.connect(ctx.destination);
    // Effekte: insgesamt leiser und mit weichem Höhen-Dämpfer (nimmt Schärfe und Blechklang)
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.46;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.5;
    const hs = ctx.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 2400; hs.gain.value = -5;
    this.sfx.connect(lp); lp.connect(hs); hs.connect(this.master);
    this.ambGain = ctx.createGain(); this.ambGain.gain.value = 1; this.ambGain.connect(this.master);
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = this.musicOn ? MUSIC_GAIN : 0; this.musicGain.connect(this.master);
    // Hall für Effekte und Natur (Hof, Stall)
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this._ir(1.4, 1.3, 0.012, 11);
    this.revIn = ctx.createGain(); this.revIn.connect(this.reverb);
    const rg = ctx.createGain(); rg.gain.value = 0.16; const rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 2600; this.reverb.connect(rg); rg.connect(rl); rl.connect(this.master);
    // Musik: trocken + eigener weicher Hall, beides VOR musicGain
    this.mDry = ctx.createGain(); this.mDry.connect(this.musicGain);
    this.mVerb = ctx.createConvolver(); this.mVerb.buffer = this._ir(4.2, 4.6, 0.035, 23);
    const mv = ctx.createGain(); mv.gain.value = 0.85; this.mVerb.connect(mv); mv.connect(this.musicGain);
    // weißes Rauschen für noise()
    this.noiseBuf = ctx.createBuffer(1, this.SRH, this.SRH);
    const nr = rng(5), nd = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = nr() * 2 - 1;
    this._queueJobs();
    this._loadReal();
    if (this.offline || opts.sync) { while (this._jobs.length) this._jobs.shift()(); }
    else {
      this._work();
      this._timer = setInterval(() => this._tick(), 250);
    }
    this.stats.initMs = performance.now() - T0;
  }

  // Aufnahmen holen (geht schon vor init(), damit beim ersten Klick alles da ist)
  preload() {
    if (this._files) return this._files;
    const base = new URL('../assets/ton/', import.meta.url);
    return (this._files = Object.fromEntries(Object.values(REAL).flat().map((f) => [f, fetch(new URL(f + '.m4a', base)).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); }).catch((e) => { this.stats.errors.push(String(e)); return null; })])));
  }
  async _loadReal() {
    const files = this.preload();
    this._files = null;
    await Promise.all(Object.entries(REAL).map(async ([name, list]) => {
      const bufs = (await Promise.all(list.map(async (f) => {
        try { const a = await files[f]; return a && await new Promise((ok, no) => { const p = this.ctx.decodeAudioData(a, ok, no); p?.catch?.(no); }); }
        catch (e) { this.stats.errors.push(f + ': ' + e); return null; }
      }))).filter(Boolean);
      if (!bufs.length) { this._fallback[name]?.(); return; }
      if (name === 'crickets') {   // nahtlose Schleife
        const b = bufs[0], x = Math.round(0.5 * b.sampleRate), d = loopify(b.getChannelData(0), x), l = this.ctx.createBuffer(1, d.length, b.sampleRate);
        l.getChannelData(0).set(d); bufs[0] = l;
      }
      this.buf[name] = bufs; this.real[name] = true;
    }));
    if (this.offline) while (this._jobs.length) this._jobs.shift()(); else if (this._jobs.length && !this._busy) this._work();
    this._realRes();
    if (this._ambReady) { this._ambDone = false; this._ambApply(); }
  }

  // künstlicher Nachhall: Rauschen, das exponentiell abklingt und dabei dunkler wird
  _ir(sec, t60, pre, seed) {
    const sr = this.sr, len = Math.round(sec * sr), b = this.ctx.createBuffer(2, len, sr), r = rng(seed);
    const p0 = Math.round(pre * sr), k = 32000 / sr;
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = p0; i < len; i++) {
        const t = (i - p0) / sr;
        lp += clamp(k * (0.9 - t * 0.55), 0.03, 0.95) * ((r() * 2 - 1) - lp);
        d[i] = lp * Math.exp(-6.9 * t / t60) * Math.min(1, t / 0.012);
      }
      for (let j = 0; j < 8; j++) {
        const i = p0 + Math.round((0.004 + r() * 0.06) * sr);
        if (i < len) d[i] += (r() < 0.5 ? -1 : 1) * (0.2 + r() * 0.3) * Math.exp(-j * 0.2);
      }
    }
    return b;
  }

  // ---------- Vorberechnung ----------
  _mk(sec, sr) { return this.ctx.createBuffer(1, Math.max(16, Math.round(sec * sr)), sr); }
  _one(name, sec, sr, fn) {
    const b = this._mk(sec, sr);
    fn(b.getChannelData(0), sr);
    (this.buf[name] = this.buf[name] || []).push(b);
    return b;
  }
  _ins(name, m, sec, sr, fn) {
    const b = this._mk(sec, sr);
    const f = fn(b.getChannelData(0), sr, mtof(m), rng(500 + m * 7 + name.length * 131));
    (this.ins[name] = this.ins[name] || []).push({ m, f: f || mtof(m), b });
  }
  _queueJobs() {
    const H = this.SRH, Lo = this.SRL, T0 = this._T0;
    const jobs = this._jobs = [];
    const J = (fn) => jobs.push(fn);
    // sofort (klein, ständig gebraucht): Hufe und Schritte
    for (let k = 0; k < 3; k++) for (let v = 0; v < 3; v++) this._one('hoof' + k, 0.18, H, (d, sr) => rHoof(d, sr, rng(100 + k * 10 + v), k));
    for (let v = 0; v < 6; v++) this._one('step', 0.15, H, (d, sr) => rStep(d, sr, rng(200 + v)));
    for (let v = 0; v < 8; v++) J(() => this._one('snowStep', 0.34, H, (d, sr) => rSnowStep(d, sr, rng(220 + v))));
    for (let v = 0; v < 7; v++) J(() => this._one('snowHoof', 0.34, H, (d, sr) => rSnowHoof(d, sr, rng(240 + v))));
    for (let v = 0; v < 2; v++) J(() => this._one('snowLand', 0.42, H, (d, sr) => rSnowLand(d, sr, rng(260 + v))));
    // Glöckchen für Belohnungen
    for (const m of [72, 79, 86, 93, 100]) J(() => this._ins('glock', m, 1.3, H, (d, sr, f) => { rBell(d, sr, f, 1); return f; }));
    // übrige Geräusche
    // F: nur Ersatz, falls die echte Aufnahme fehlt
    this._fallback = {};
    const F = (name, sec, fn, n = 1, sr = H) => { this._fallback[name] = () => { S(name, sec, fn, n, sr); }; };
    const S = (name, sec, fn, n = 1, sr = H) => { for (let v = 0; v < n; v++) J(() => this._one(name, sec, sr, (d, s) => fn(d, s, rng(300 + name.length * 17 + v * 101 + name.charCodeAt(0)), v))); };
    F('whinny', 1.5, rWhinny, 2);
    F('snort', 0.5, rSnort, 2);
    S('wstep', 0.32, rWaterStep, 3);
    S('whoosh', 0.28, rWhoosh);
    S('land', 0.3, rLand);
    F('woof', 0.22, rWoof, 2);
    F('meow', 0.75, (d, sr) => rMeow(d, sr));
    F('bok', 0.12, rBok, 2);
    F('munch', 1.3, rMunch, 2);
    S('slurp', 1.6, rSlurp);
    S('door', 1.1, rDoor);
    S('fork', 0.45, rFork, 2);
    S('splash', 0.8, rSplash, 2);
    S('ball', 0.25, rBall);
    S('creak', 0.55, (d, sr, r, v) => rCreak(d, sr, r, v === 0), 2);
    S('slide', 1.2, rSlide);
    S('boing', 0.65, rBoing);
    S('thunk', 0.4, rThunk);
    S('rustle', 0.85, rRustle, 2);
    S('clip', 0.16, rClip);
    S('brush', 0.32, rBrush, 3);
    S('shimmer', 1.4, rShimmer);
    J(() => { this._sfxReady = true; this.stats.sfxReadyMs = performance.now() - T0; });
    // Natur: Schleifen (nahtlos überblendet) und einzelne Rufe
    const loop2 = (name, sec, fill) => {
      const L = Math.round(sec * Lo), X = Math.round(0.6 * Lo);
      J(() => { this.buf[name] = [this.ctx.createBuffer(2, L, Lo)]; });
      for (const ch of [0, 1]) J(() => { const tmp = new Float32Array(L + X); fill(tmp, ch); this.buf[name][0].getChannelData(ch).set(loopify(tmp, X)); });
    };
    loop2('rain', 7, (d, ch) => { rRain(d, Lo, rng(400 + ch)); dcBlock(d, Lo); setRms(d, 0.2); });
    loop2('wind', 10, (d, ch) => { rWind(d, Lo, rng(420 + ch)); dcBlock(d, Lo); setRms(d, 0.2); });
    this._fallback.crickets = () => {
      const L = Math.round(6 * Lo), X = Math.round(0.4 * Lo);
      J(() => {
        const a = new Float32Array(L + X), b = new Float32Array(L + X);
        rCrickets(a, b, Lo, rng(410));
        const B = this.ctx.createBuffer(2, L, Lo);
        B.getChannelData(0).set(loopify(a, X)); B.getChannelData(1).set(loopify(b, X));
        this.buf.crickets = [B];
        if (this._ambReady) { this._ambDone = false; this._ambApply(); }
      });
    };
    this._fallback.bird = () => ([0, 1, 2, 3, 4, 5, 0, 3, 1, 2].forEach((kind, v) => J(() => {
      const notes = birdNotes(rng(600 + v), kind);
      const len = notes.reduce((m, n) => Math.max(m, n[0] + n[1]), 0) + 0.05;
      this._one('bird', len, H, (d, sr) => rBird(d, sr, notes));
    })));
    F('owl', 2.2, rOwl, 1, Lo);
    S('rumble', 4, rRumble, 1, Lo);
    J(() => { this._ambReady = true; this.stats.ambReadyMs = performance.now() - T0; this._ambApply(); });
    // Musik-Instrumente
    for (let m = 48; m <= 84; m += 4) J(() => this._ins('harp', m, 3.4, Lo, rHarp));
    for (let m = 70; m <= 94; m += 4) J(() => this._ins('cel', m, 2.4, H, (d, sr, f) => { rBell(d, sr, f, 0); return f; }));
    for (let m = 69; m <= 84; m += 5) J(() => this._ins('flute', m, 2.8, H, rFlute));
    for (let m = 69; m <= 84; m += 5) J(() => this._ins('glass', m, 5, Lo, rGlass));
    J(() => { this.stats.musicReadyMs = performance.now() - T0; this._musicReady(); });
  }
  // arbeitet die Warteschlange in kleinen Häppchen ab (je ~6 ms), damit das Bild nicht ruckelt
  _work() {
    const t0 = performance.now();
    while (this._jobs.length && performance.now() - t0 < 6) {
      const j = this._jobs.shift(), tj = performance.now();
      try { j(); } catch (e) { this.stats.errors.push(String(e)); console.warn('Audio-Vorberechnung:', e); }
      this.stats.longestJobMs = Math.max(this.stats.longestJobMs, performance.now() - tj);
    }
    const dt = performance.now() - t0;
    this.stats.renderMs += dt; this.stats.chunks++;
    if (dt > this.stats.longestChunkMs) this.stats.longestChunkMs = dt;
    this._busy = this._jobs.length > 0;
    if (this._busy) setTimeout(() => this._work(), 0);
  }
  _tick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this._pump(this.ctx.currentTime + 1.0);
  }
  // plant Musik und Natur-Ereignisse bis zum Zeitpunkt "until"
  _pump(until) {
    this._musicPump(until);
    this._ambPump(until);
  }

  // ---------- Grundbausteine ----------
  // Lautstärke nach Entfernung zum nächsten Spieler
  vol(pos) {
    if (!pos || !this.listeners.length) return 1;
    let d = 1e9;
    for (const l of this.listeners) d = Math.min(d, l.pos.distanceTo(pos));
    return Math.max(0, 1 - d / 18);
  }
  env(g, t0, a, peak, dcy) {
    peak = Math.max(0.0002, peak || 0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dcy);
  }
  tone(freq, dur, type = 'sine', vol = 0.3, o = {}) {
    if (!this.ctx || !(vol > 0.0005)) return;
    const t0 = this.t + (o.delay ?? 0);
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    const g = this.ctx.createGain();
    this.env(g, t0, o.attack ?? 0.005, vol, dur);
    osc.connect(g);
    g.connect(o.dest ?? this.sfx);
    if (o.rev) g.connect(this.revIn);
    osc.start(t0); osc.stop(t0 + dur + 0.1);
    return osc;
  }
  noise(dur, vol, f, q = 1, type = 'bandpass', o = {}) {
    if (!this.ctx || !(vol > 0.0005)) return;
    const t0 = this.t + (o.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    const g = this.ctx.createGain();
    this.env(g, t0, o.attack ?? 0.003, vol, dur);
    src.connect(fl); fl.connect(g); g.connect(this.sfx);
    if (o.rev) g.connect(this.revIn);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.1);
  }
  // vorberechneten Klang abspielen. o: { rate, delay, at (absolute Zeit), dest, rev (true|Anteil), pan }
  play(b, vol = 0.3, o = {}) {
    if (!this.ctx || !b || !(vol > 0.0005)) return null;
    const ctx = this.ctx, t0 = o.at ?? this.t + (o.delay ?? 0);
    const s = ctx.createBufferSource();
    s.buffer = b;
    if (o.rate) s.playbackRate.value = o.rate;
    const g = ctx.createGain();
    g.gain.value = vol;
    s.connect(g);
    let out = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); g.connect(p); out = p; }
    out.connect(o.dest ?? this.sfx);
    if (o.rev) {
      if (o.rev === true) out.connect(this.revIn);
      else { const sg = ctx.createGain(); sg.gain.value = o.rev; out.connect(sg); sg.connect(this.revIn); }
    }
    s.start(t0);
    return s;
  }
  pick(name) { const a = this.buf[name]; return a && a.length ? a[(Math.random() * a.length) | 0] : null; }
  vary(x = 0.06) { return 1 + (Math.random() * 2 - 1) * x; }
  // Glöckchen-Ton (in G-Dur passend zur Musik)
  bell(midi, vol, delay = 0, o = {}) {
    if (midi > 90) midi -= 12;   // ganz hohe Töne klingen schrill
    const set = this.ins.glock;
    if (!set) { this.tone(mtof(midi), 0.5, 'sine', vol * 0.8, { delay, rev: true }); return; }
    const s = this._near(set, midi);
    this.play(s.b, vol, { rate: mtof(midi) / s.f, delay, rev: o.rev ?? 0.6, dest: o.dest });
  }
  _near(set, m) {
    let best = set[0];
    for (const s of set) if (Math.abs(s.m - m) < Math.abs(best.m - m)) best = s;
    return best;
  }

  // ---------- Effekte ----------
  step(v = 1, water = false, snow = false) {
    if (water) { this.play(this.pick('wstep'), 0.2 * v * this.vary(0.15), { rate: this.vary(0.1) }); return; }
    if (snow) { this.play(this.pick('snowStep') ?? this.pick('step'), 0.34 * v * this.vary(0.18), { rate: this.vary(0.10) }); return; }
    this.play(this.pick('step'), 0.2 * v * this.vary(0.2), { rate: this.vary(0.12) });
  }
  // ein einzelner Huf setzt auf (im Takt der Beine). o: { pony, speed (m/s), snow, mine (eigenes Pferd) }
  hoof(pos, o = {}) {
    const v = this.vol(pos);
    if (v < 0.05 || !this.ctx) return;
    // viele Pferde auf einmal: höchstens ein fremder Huf alle 60 ms
    if (!o.mine) { if (this.t - (this._lastHoof ?? -1) < 0.06) return; this._lastHoof = this.t; }
    const sp = Math.abs(o.speed ?? 2), kind = sp < 2.8 ? 0 : sp < 5.6 ? 1 : 2, lv = [0.2, 0.24, 0.3][kind] * (o.mine ? 1 : 0.5) * v * v * this.vary(0.16);
    const rate = (o.pony ? 1.18 : 1) * this.vary(0.06);
    if (o.snow) this.play(this.pick('snowHoof') ?? this.pick('hoof0'), lv * 1.35, { rate: rate * [0.92, 1, 1.12][kind] });
    else this.play(this.pick('hoof' + kind), lv, { rate });
  }
  jump(small) { this.play(this.pick('whoosh'), small ? 0.2 : 0.26, { rate: (small ? 1.2 : 1) * this.vary(0.05) }); }
  jumpHorse() {
    this.play(this.pick('whoosh'), 0.32, { rate: 0.6 * this.vary(0.05) });
    this.play(this.pick('hoof2'), 0.32, { rate: 0.9 });
    this.play(this.pick('hoof2'), 0.26, { rate: 0.95, delay: 0.06 });
  }
  land(snow = false) {
    if (snow) { this.play(this.pick('snowLand'), 0.42 * this.vary(0.1), { rate: this.vary(0.08) }); return; }
    this.play(this.pick('land'), 0.42 * this.vary(0.1), { rate: this.vary(0.08) });
  }
  climb() { this.play(this.pick('thunk'), 0.1, { rate: 2.4 * this.vary(0.06) }); this.play(this.pick('rustle'), 0.06, { rate: 1.6 }); }
  pickup() { this.bell(86, 0.1, 0, { rev: 0.3 }); this.bell(91, 0.09, 0.07, { rev: 0.3 }); }
  drop() { this.bell(79, 0.08, 0, { rev: 0.3 }); this.bell(74, 0.07, 0.08, { rev: 0.3 }); this.play(this.pick('land'), 0.12, { rate: 1.8 }); }
  door() { this.play(this.pick('door'), 0.3, { rate: this.vary(0.04), rev: 0.25 }); }
  munch() { this.play(this.pick('munch'), this.real.munch ? 0.42 : 0.34, { rate: this.vary(0.06) }); }
  slurp() { this.play(this.pick('slurp'), 0.34, { rate: this.vary(0.05) }); }
  brush() { this.play(this.pick('brush'), 0.2 * this.vary(0.2), { rate: this.vary(0.1) }); }
  fork() { this.play(this.pick('fork'), 0.2 * this.vary(0.1), { rate: this.vary(0.08) }); }
  splash() { this.play(this.pick('splash'), 0.36, { rate: this.vary(0.08), rev: 0.3 }); }
  bounce(pos) { const v = this.vol(pos); this.play(this.pick('ball'), 0.32 * v * this.vary(0.1), { rate: this.vary(0.06) }); }
  // Belohnungen: Glöckchen in G-Dur (passend zur Musik)
  sparkle() { [86, 91, 95, 98].forEach((m, i) => this.bell(m, 0.07, i * 0.06)); }
  coin() { this.bell(83, 0.12); this.bell(88, 0.12, 0.08); }
  horseshoe() {
    [79, 83, 86, 91].forEach((m, i) => this.bell(m, 0.1, i * 0.075));
    this.bell(95, 0.1, 0.32); this.bell(98, 0.07, 0.36);
    this.play(this.pick('shimmer'), 0.05, { delay: 0.3, rev: 0.5 });
  }
  success() {
    [74, 79, 83, 86].forEach((m, i) => this.bell(m, 0.11, i * 0.1));
    this.bell(91, 0.1, 0.42);
    const g = this.ins.harp;
    if (g) [55, 59, 62, 67, 71].forEach((m, i) => { const s = this._near(g, m); this.play(s.b, 0.1, { rate: mtof(m) / s.f, delay: 0.4 + i * 0.014, rev: 0.3 }); });
  }
  // Begrüßung: ruhiges Harfen-Arpeggio, darüber zwei Celesta-Töne
  fanfare() {
    if (!this.ctx) return;
    const g = this.ins.harp;
    [52, 59, 64, 67, 71, 74, 79].forEach((m, i) => { if (g) { const s = this._near(g, m); this.play(s.b, 0.16 - i * 0.008, { rate: mtof(m) / s.f, delay: i * 0.17, rev: 0.8 }); } else this.bell(m + 12, 0.05, i * 0.17); });
    this.bell(83, 0.05, 1.5, { rev: 0.9 }); this.bell(86, 0.045, 1.95, { rev: 0.9 });
  }
  // pitch: 1 Pferd, 1.3 Pony, 1.6 Fohlen (echte Aufnahmen werden nur wenig höher gestimmt, sonst klingen sie unecht)
  whinny(pitch = 1, vol = 0.3) {
    const r = this.real.whinny ? 1 + (pitch - 1) * 0.42 : pitch;
    this.play(this.pick('whinny'), (vol || 0) * 1.2, { rate: r * this.vary(0.04), rev: 0.35 });
  }
  // leises Brummeln zur Begrüßung oder wenn es Futter gibt
  nicker(pos, pitch = 1, vol = 0.3) {
    const v = this.vol(pos) * vol;
    this.play(this.pick('nicker') ?? this.pick('snort'), v * 0.95, { rate: (1 + (pitch - 1) * 0.42) * this.vary(0.05), rev: 0.15 });
  }
  snort(pos) { this.play(this.pick('snort'), (this.real.snort ? 0.36 : 0.26) * this.vol(pos) * this.vary(0.1), { rate: this.vary(0.08) }); }
  bark(pos, pitch = 1) {
    const v = this.vol(pos);
    if (v < 0.02) return;
    const real = this.real.woof, r = real ? 1 + (pitch - 1) * 0.6 : pitch;
    this.play(this.pick('woof'), (real ? 0.33 : 0.28) * v, { rate: r * this.vary(0.04), rev: 0.15 });
    if (!real) this.play(this.pick('woof'), 0.24 * v, { rate: r * 0.96 * this.vary(0.03), delay: 0.17 + Math.random() * 0.05 });
  }
  meow(pos) { const v = this.vol(pos); if (v > 0.02) this.play(this.pick('meow'), 0.32 * v, { rate: this.vary(0.07), rev: 0.1 }); }
  purr(pos) { const v = this.vol(pos); if (v > 0.02) this.play(this.pick('purr'), 0.2 * v, { rate: this.vary(0.04) }); }
  cluck(pos) {
    const v = this.vol(pos) * 0.3;
    if (v < 0.01) return;
    if (this.real.bok) { this.play(this.pick('bok'), v * 1.05, { rate: this.vary(0.06), rev: 0.1 }); return; }
    const pat = Math.random() < 0.5 ? [[0, 1], [0.14, 0.97], [0.27, 1.02]] : [[0, 1], [0.13, 0.98], [0.24, 1], [0.31, 1.45]];
    for (const [d, rt] of pat) this.play(this.pick('bok'), v * this.vary(0.15), { delay: d, rate: rt * this.vary(0.03) });
  }
  // ---------- Spielplatz, Einhorn, Pferdepflege ----------
  // Schaukel: Kette quietscht leise; v = Schwung 0..1
  swing(pos, v = 0.6) {
    const a = this.vol(pos), s = clamp(v || 0, 0, 1);
    if (a < 0.02) return;
    this.play(this.pick('creak'), a * (0.04 + 0.14 * s), { rate: (0.92 + 0.12 * s) * this.vary(0.04) });
  }
  slide() { this.play(this.pick('slide'), 0.34, { rate: this.vary(0.05) }); }
  // Trampolin; strength 0..1
  boing(pos, strength = 0.6) {
    const a = this.vol(pos), s = clamp(strength ?? 0.6, 0, 1);
    if (a < 0.02) return;
    this.play(this.pick('boing'), a * (0.16 + 0.26 * s), { rate: (0.85 + 0.3 * s) * this.vary(0.03) });
  }
  seesaw(pos) { const a = this.vol(pos); if (a > 0.02) this.play(this.pick('thunk'), a * 0.42, { rate: this.vary(0.07) }); }
  // Einhorn: kurze, jedes Mal etwas andere Glitzer-Tonfolge (G-Dur-Pentatonik) + Schimmer
  magic(pos) {
    const a = this.vol(pos);
    if (a < 0.03) return;
    const pent = [74, 76, 79, 81, 83, 86, 88, 91, 93, 95, 98];
    const n = 4 + ((Math.random() * 3) | 0), up = Math.random() < 0.75;
    let i = up ? (Math.random() * 4) | 0 : 6 + ((Math.random() * 4) | 0);
    for (let k = 0; k < n; k++) {
      this.bell(pent[clamp(i, 0, pent.length - 1)], 0.06 * a * (1 - k * 0.08), k * 0.075 + Math.random() * 0.015, { rev: 0.7 });
      i += up ? 1 + (Math.random() < 0.3 ? 1 : 0) : -1;
    }
    this.play(this.pick('shimmer'), 0.05 * a, { rate: this.vary(0.03), rev: 0.6 });
  }
  rustle() { this.play(this.pick('rustle'), 0.3 * this.vary(0.1), { rate: this.vary(0.08) }); }
  clip() { this.play(this.pick('clip'), 0.16, { rate: this.vary(0.04) }); }

  // ---------- Musik ----------
  _musicReady() {
    const ctx = this.ctx;
    // Instrumenten-Busse: Lautstärke, Stereo-Position, Hall-Anteil (viel Raum, wenig Direktklang)
    this.mb = { harp: this._bus(0.42, -0.25, 0.7), cel: this._bus(0.2, 0.35, 0.9), flute: this._bus(0.13, 0.12, 1.0), glass: this._bus(0.2, 0.1, 0.8) };
    // Flächenklang (Pad): eigene weiche Wellenform, links/rechts leicht verstimmt, durch einen Tiefpass
    const n = 24, re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    for (let k = 1; k <= n; k++) im[k] = Math.pow(k, -1.7) * Math.exp(-k / 6);
    this.padWave = ctx.createPeriodicWave(re, im);
    this.padL = ctx.createGain(); this.padR = ctx.createGain();
    this.padSum = ctx.createGain(); this.padSum.gain.value = 0.5;
    for (const [g, p] of [[this.padL, -0.6], [this.padR, 0.6]]) {
      if (ctx.createStereoPanner) { const sp = ctx.createStereoPanner(); sp.pan.value = p; g.connect(sp); sp.connect(this.padSum); }
      else g.connect(this.padSum);
    }
    this.padLP = ctx.createBiquadFilter(); this.padLP.type = 'lowpass'; this.padLP.Q.value = 0.5;
    this.padLP.frequency.value = MOOD[this.mood]?.lp ?? 1000;
    this.padSum.connect(this.padLP); this.padLP.connect(this.mDry);
    const ps = ctx.createGain(); ps.gain.value = 0.6; this.padLP.connect(ps); ps.connect(this.mVerb);
    this._mr = rng(2024);
    this.mus = { next: ctx.currentTime + 1.5, pass: 0, si: -1, bi: 0, sec: null, name: '', mood: MOOD[this.mood] ? this.mood : 'tag', pendingMood: null };
    this._musReady = true;
    if (this._readyRes) this._readyRes();
    if (!this.offline && this.ctx.state === 'running') this._pump(ctx.currentTime + 1.0);
  }
  _bus(gain, pan, send) {
    const ctx = this.ctx, g = ctx.createGain();
    g.gain.value = gain;
    let out = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    out.connect(this.mDry);
    if (send) { const s = ctx.createGain(); s.gain.value = send; out.connect(s); s.connect(this.mVerb); }
    return g;
  }
  // (alter Name, startet nichts doppelt)
  startMusic() { if (this.mus && this.ctx && this.mus.next < this.ctx.currentTime) this.mus.next = this.ctx.currentTime + 0.1; }
  setMusic(on) {
    this.musicOn = on;
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(on ? MUSIC_GAIN : 0, this.ctx.currentTime, 0.3);
  }
  // Stimmung der Musik: 'tag' | 'abend' | 'nacht' – wechselt mit dem nächsten Akkord
  setMood(phase) {
    if (!MOOD[phase]) return;
    this.mood = phase;
    if (this.mus) this.mus.pendingMood = this.mus.mood !== phase ? phase : null;
  }
  // eine Note eines Instruments (Probe umgestimmt, sanft abgedämpft)
  _note(inst, m, t, vel, dur, rel = 0.2) {
    const set = this.ins[inst];
    if (!set || !(vel > 0.001)) return;
    const s = this._near(set, m), rate = mtof(m) / s.f;
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = s.b; src.playbackRate.value = rate;
    g.gain.value = vel;
    src.connect(g); g.connect(this.mb[inst]);
    src.start(t);
    if (dur + rel < s.b.duration / rate) {
      g.gain.setValueAtTime(vel, t + dur);
      g.gain.setTargetAtTime(0, t + dur, rel / 4);
      src.stop(t + dur + rel + 0.05);
    }
  }
  // Klangfläche: sehr langsam an- und abschwellend, geht weich in den nächsten Akkord über
  _pad(notes, t, dur, vel) {
    const ctx = this.ctx, att = 3.2, rel = 4.2;
    for (const m of notes) for (const k of [0, 1]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.setPeriodicWave(this.padWave); o.frequency.value = mtof(m); o.detune.value = k ? 5 : -5;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + att);
      g.gain.setValueAtTime(vel, t + dur - 0.5); g.gain.linearRampToValueAtTime(0, t + dur + rel);
      o.connect(g); g.connect(k ? this.padR : this.padL);
      o.start(t); o.stop(t + dur + rel + 0.05);
    }
  }
  _musicPump(until) {
    const M = this.mus;
    if (!M) return;
    const now = this.ctx.currentTime;
    if (M.next < now - 0.05) M.next = now + 0.05;   // nach einer Pause nichts nachholen
    const silent = !this.musicOn;   // stumm: Takte laufen weiter, es werden nur keine Noten erzeugt
    let guard = 0;
    while (M.next < until && guard++ < 8) M.next += this._bar(M.next, silent);
  }
  // einen Akkord planen; gibt seine Dauer zurück
  _bar(t0, silent) {
    const M = this.mus, r = this._mr;
    if (M.pendingMood) { M.mood = M.pendingMood; M.pendingMood = null; this.padLP.frequency.setTargetAtTime(MOOD[M.mood].lp, t0, 3); }
    if (!M.sec || M.bi >= M.sec.ch.length) { M.si++; if (M.si >= FORM.length) { M.si = 0; M.pass++; } M.name = FORM[M.si]; M.sec = SONG[M.name]; M.bi = 0; }
    const q = MOOD[M.mood], c = CH[M.sec.ch[M.bi]], mel = M.sec.mel[M.bi], still = M.name === 'Stille', D = q.sec * (0.96 + r() * 0.08);
    // Zufall immer gleich weit drehen, auch wenn stumm
    const dice = [r(), r(), r(), r()];
    M.bi++;
    if (silent) return D;
    this._pad(c.p, t0, D, 0.055);
    this._pad([c.b], t0, D, 0.085);
    // Harfe: ein paar Töne nach oben, frei im Tempo; in der "Stille" nur zwei
    if (dice[0] < q.harp) {
      const n = still ? 2 : 3 + ((dice[1] * 4) | 0), i0 = (r() * 2) | 0, gap = still ? 1.5 : 0.42 + r() * 0.3;
      let t = t0 + 0.6 + r() * 1.2;
      for (let i = 0; i < n; i++) { this._note('harp', c.h[Math.min(c.h.length - 1, i0 + i)], t, (0.62 - i * 0.05) * (0.85 + r() * 0.3), 3, 0.6); t += gap * (0.85 + r() * 0.4) * (1 + i * 0.09); }
    }
    // Celesta: ein einzelner Stern mit leiser werdendem Echo
    if (dice[2] < q.cel) {
      const m = c.h[4 + ((r() * 4) | 0)] + (r() < 0.6 ? 12 : 0), t = t0 + D * (0.45 + r() * 0.4);
      for (let k = 0; k < 3; k++) this._note('cel', Math.min(m, 91), t + k * 0.62, 0.5 * Math.pow(0.45, k), 2, 0.5);
    }
    // Thema: ferne Flöte oder Glas
    if (mel.length) { if (M.bi === 1) M.sing = dice[3] < q.theme; if (M.sing) for (const [a, m, l] of mel) this._note(q.lead, m, t0 + a * D, 0.7 * (0.85 + r() * 0.3), l * D, 0.9); }
    return D;
  }

  // ---------- Natur-Hintergrund ----------
  // phase: 'tag' | 'abend' | 'nacht', weather: 'sonne' | 'regen' | 'schnee'.
  // Darf schon vor init() aufgerufen werden – der Zustand wird dann übernommen, sobald alles bereit ist.
  setAmbience(phase = 'tag', weather = 'sonne') {
    const s = this.ambState;
    if (s.phase === phase && s.weather === weather && this._ambDone) return;
    this.ambState = { phase, weather };
    if (this.ctx && this._ambReady) this._ambApply();
  }
  _ambApply() {
    const ctx = this.ctx, now = ctx.currentTime, { phase, weather } = this.ambState;
    const night = phase === 'nacht', eve = phase === 'abend', rain = weather === 'regen', snow = weather === 'schnee';
    this._ambDone = true;
    if (!this.layers) {
      this.layers = {};
      for (const [k, base] of [['rain', 0.05], ['wind', 0.032], ['crickets', 0.022]]) {
        const g = ctx.createGain(); g.gain.value = 0; g.connect(this.ambGain);
        this.layers[k] = { g, base, src: null, offAt: 0 };
      }
    }
    // Zielpegel der Schleifen (weich überblendet)
    const tg = {
      rain: rain ? 1 : 0,
      wind: snow ? 1 : rain ? 0.3 : 0,
      crickets: snow ? 0 : night ? (rain ? 0.15 : 1) : eve && !rain ? 0.35 : 0,
    };
    for (const k in tg) {
      const L = this.layers[k], v = tg[k];
      if (v > 0 && !L.src && this.buf[k]) {
        const s = ctx.createBufferSource();
        s.buffer = this.buf[k][0]; s.loop = true; s.connect(L.g);
        s.start(now, Math.random() * s.buffer.duration);
        L.src = s;
      }
      L.g.gain.setTargetAtTime(v * L.base, now, 1.2);
      L.offAt = v > 0 ? 0 : now + 8;   // stille Schleifen nach dem Ausblenden anhalten (spart Rechenzeit)
    }
    // Vögel: mittlerer Abstand in Sekunden (0 = keine); nachts Grillen und ab und zu eine Eule, bei Regen fernes Grollen
    this._birdGap = night ? 0 : rain ? (eve ? 0 : 30) : snow ? (eve ? 45 : 20) : eve ? 12 : 7;
    this._owl = night && !rain;
    this._rumble = rain;
    if (this._birdGap && !(this._nextBird > now && this._nextBird < now + this._birdGap * 2)) this._nextBird = now + 0.5 + Math.random() * this._birdGap;
    if (this._owl && !(this._nextOwl > now)) this._nextOwl = now + 8 + Math.random() * 25;
    if (this._rumble && !(this._nextRumble > now)) this._nextRumble = now + 20 + Math.random() * 40;
    if (!this.offline && ctx.state === 'running') this._ambPump(now + 1.0);
  }
  _ambPump(until) {
    if (!this._ambReady || !this.layers) return;
    const now = this.ctx.currentTime;
    for (const k in this.layers) {
      const L = this.layers[k];
      if (L.src && L.offAt && now > L.offAt) { L.src.stop(); L.src.disconnect(); L.src = null; }
    }
    const A = this.ambGain;
    if (this._birdGap) {
      while (this._nextBird < until) {
        const t = Math.max(this._nextBird, now);
        this._birdCall(t);
        this._nextBird = t + this._birdGap * (0.4 + Math.random() * 1.2);
      }
    }
    if (this._owl) {
      while (this._nextOwl < until) {
        const t = Math.max(this._nextOwl, now);
        this.play(this.pick('owl'), 0.085, { at: t, dest: A, rev: 0.6, pan: Math.random() * 1.2 - 0.6, rate: this.vary(0.04) });
        this._nextOwl = t + 35 + Math.random() * 50;
      }
    }
    if (this._rumble) {
      while (this._nextRumble < until) {
        const t = Math.max(this._nextRumble, now);
        this.play(this.pick('rumble'), 0.14, { at: t, dest: A, rate: this.vary(0.1) });
        this._nextRumble = t + 50 + Math.random() * 70;
      }
    }
  }
  // Vögel: Amsel und Rotkehlchen am Tag, abends auch die Nachtigall. Jeder Ruf kommt aus eigener Richtung und Entfernung.
  _birdCall(t) {
    const q = Math.random(), eve = this.ambState.phase === 'abend';
    const b = (eve && q < 0.4 ? this.pick('nightbird') : q > 0.62 ? this.pick('robin') : null) ?? this.pick('bird');
    if (!b) return;
    const far = Math.random(), pan = Math.random() * 1.6 - 0.8, v = 0.085 * (1 - far * 0.72), rate = this.vary(0.03);
    // je weiter weg, desto dumpfer und halliger
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6500 - far * 3600; lp.Q.value = 0.3; lp.connect(this.ambGain);
    const s = this.play(b, v, { at: t, dest: lp, pan, rate, rev: 0.25 + far * 0.6 });
    if (s) s.onended = () => lp.disconnect();
  }
}
