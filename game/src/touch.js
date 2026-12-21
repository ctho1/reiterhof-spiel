// Touch-Steuerung für iPhone und iPad (nach dem Vorbild des Küchen-Spiels):
// links ein Joystick dort, wo der Daumen hinkommt, rechts große Knöpfe, auf der freien Fläche wischen zum Umsehen.
// Zu zweit bekommt jede eine Bildschirmhälfte. Im Browser zum Ausprobieren: index.html?touch
export const TOUCH = /[?&]touch\b/.test(location.search) || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);

export const SVG = {
  jump: '<svg viewBox="0 0 24 24"><path d="M12 2.5 3.5 11.5h5.2V21h6.6v-9.5h5.2Z"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 17 4.5 9.5h4.7V3h5.6v6.5h4.7Z"/><rect x="4" y="19" width="16" height="2.8" rx="1.4"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg>',
};
const R = 52, DZ = 0.12, LOOK = 0.009;
const DEG = Math.PI / 180;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mk = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };

class Pad {
  constructor(host, i) {
    this.i = i; this.x = this.y = 0; this.look = 0; this.hit = {}; this.btn = new Map(); this.looks = new Map(); this.stick = null;
    const el = (this.el = mk(`<div class="tz tz${i}"><div class="stick rest"><i></i></div>
      <button class="tb b-jump" data-k="jump" aria-label="Springen">${SVG.jump}</button>
      <button class="tb b-act off" data-k="action" aria-label="Aktion">✋</button>
      <button class="tb b-drop gone" data-k="drop" aria-label="Ablegen oder absteigen">${SVG.drop}</button></div>`));
    host.append(el);
    this.st = el.querySelector('.stick'); this.knob = this.st.firstChild;
    this.b = Object.fromEntries([...el.querySelectorAll('.tb')].map((b) => [b.dataset.k, b]));
    el.addEventListener('pointerdown', (e) => this.down(e));
  }
  get held() { const s = new Set(this.btn.values()); return s; }
  down(e) {
    e.preventDefault();
    const id = e.pointerId, r = this.el.getBoundingClientRect(), b = e.target.closest('.tb');
    try { this.el.setPointerCapture(id); } catch {}
    if (b) { const k = b.dataset.k; this.btn.set(id, k); b.classList.add('down'); this.hit[k] = true; return; }
    if (!this.stick && e.clientX - r.left < r.width * 0.5) {
      const x = Math.min(Math.max(e.clientX - r.left, R + 10), r.width - R - 10), y = Math.min(Math.max(e.clientY - r.top, R + 10), r.height - R - 10);
      this.stick = { id, x, y }; this.st.className = 'stick on'; this.st.style.left = x + 'px'; this.st.style.top = y + 'px';
      this.move(e); return;
    }
    this.looks.set(id, e.clientX);
  }
  move(e) {
    const id = e.pointerId, s = this.stick;
    if (s && s.id === id) {
      const r = this.el.getBoundingClientRect();
      let dx = e.clientX - r.left - s.x, dy = e.clientY - r.top - s.y, l = Math.hypot(dx, dy);
      if (l > R * 1.5) { // der Joystick wandert mit dem Daumen
        const k = (l - R * 1.5) / l; s.x += dx * k; s.y += dy * k; dx -= dx * k; dy -= dy * k; l = R * 1.5;
        this.st.style.left = s.x + 'px'; this.st.style.top = s.y + 'px';
      }
      const c = Math.min(l, R), m = l < 1e-3 ? 0 : clamp01((Math.min(1, l / R) - DZ) / (1 - DZ));
      this.knob.style.transform = l ? `translate(${(dx / l) * c}px,${(dy / l) * c}px)` : '';
      this.x = l ? (dx / l) * m : 0; this.y = l ? (-dy / l) * m : 0;
      return true;
    }
    const p = this.looks.get(id);
    if (p !== undefined) { this.look += (e.clientX - p) * LOOK; this.looks.set(id, e.clientX); return true; }
    return this.btn.has(id);
  }
  up(e) {
    const id = e.pointerId;
    if (this.stick?.id === id) this.free();
    this.looks.delete(id);
    const k = this.btn.get(id);
    if (k) { this.btn.delete(id); if (![...this.btn.values()].includes(k)) this.b[k].classList.remove('down'); }
  }
  free() { this.stick = null; this.x = this.y = 0; this.st.className = 'stick rest'; this.st.style.left = this.st.style.top = this.knob.style.transform = ''; }
  reset() { this.free(); this.looks.clear(); this.btn.clear(); this.hit = {}; this.look = 0; for (const b of Object.values(this.b)) b.classList.remove('down'); }
  // Joystick → dieselben Eingaben wie Tastatur/Gamepad: vorne = laufen, seitlich = drehen, hinten = rückwärts
  read() {
    const m = Math.hypot(this.x, this.y), o = { jump: this.held.has('jump') };
    if (m > 0) {
      const th = Math.atan2(this.x, this.y), a = Math.abs(th);
      const turn = a < 90 * DEG ? clamp01((a - 8 * DEG) / (55 * DEG)) : clamp01((180 * DEG - a) / (60 * DEG));
      if (turn > 0) { o[th > 0 ? 'right' : 'left'] = true; o.analogTurn = turn; }
      if (a <= 100 * DEG) { o.fwd = true; o.analog = m * (1 - 0.55 * clamp01((a - 15 * DEG) / (75 * DEG))); o.run = m > 0.92 && a < 30 * DEG; }
      else if (a >= 125 * DEG) o.back = true;
    }
    return o;
  }
  state(act, drop) {
    this.b.action.classList.toggle('off', !act); this.b.action.classList.toggle('hot', act);
    this.b.drop.classList.toggle('gone', !drop);
  }
}

export class Touch {
  constructor({ onPause }) {
    document.body.classList.add('touch');
    const host = mk('<div id="touch"></div>');
    document.body.append(host);
    this.pads = [0, 1].map((i) => new Pad(host, i));
    this.pause = mk(`<button class="tpause" aria-label="Pause">${SVG.pause}</button>`);
    document.body.append(this.pause);
    this.pause.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); onPause(); });
    const mv = (e) => { for (const p of this.pads) if (p.move(e)) e.preventDefault(); };
    const up = (e) => this.pads.forEach((p) => p.up(e));
    addEventListener('pointermove', mv, { passive: false });
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
    this.layout(1);
  }
  layout(n) {
    this.n = n;
    document.body.classList.toggle('duo', n > 1);
    this.pads[1].el.hidden = n < 2;
    this.reset();
  }
  /** Eingaben für Spieler i, dazu die Kamera-Drehung durchs Wischen (wird verbraucht) */
  read(i) { const p = this.pads[i]; return p ? p.read() : {}; }
  hits(i) { return this.pads[i]?.hit || {}; }
  takeLook(i) { const p = this.pads[i]; if (!p) return 0; const l = p.look; p.look = 0; return l; }
  lookHeld(i) { return (this.pads[i]?.looks.size || 0) > 0; }
  end() { for (const p of this.pads) p.hit = {}; }
  reset() { this.pads.forEach((p) => p.reset()); }
  state(i, act, drop) { this.pads[i]?.state(act, drop); }
}
