// Spielzeit für Eltern: Wie viele Minuten dauert ein Spiel?
// Die Uhr läuft nur, solange wirklich gespielt wird (nicht im Pause-Menü). Ist die Zeit um, gehen die
// Pferde schlafen und das Spiel bleibt gesperrt, bis die Eltern es freigeben – oder, je nach Einstellung,
// nach einer Stunde Pause bzw. am nächsten Tag. Einstellung und Restzeit liegen im localStorage,
// damit ein Neustart der App die Zeit nicht zurücksetzt.

const CFG_KEY = 'hofSpielzeit', ST_KEY = 'hofSpielzeitStand';
const PAUSE_MS = 60 * 60 * 1000;
const PRESETS = [10, 15, 20, 30, 45, 60];
const MIN = 1, MAX = 240;

const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const uhr = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const clampMin = (m) => Math.min(MAX, Math.max(MIN, Math.round(Number(m) || 0)));
const mk = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const minText = (m) => (m === 1 ? '1 Minute' : `${m} Minuten`);

export class PlayTimer {
  constructor({ hud, audio, onEnd, onFree }) {
    this.hud = hud; this.audio = audio;
    this.cfg = load(CFG_KEY, { on: false, min: 20, nach: 'eltern' });
    this.cfg.min = clampMin(this.cfg.min);
    this.st = load(ST_KEY, { left: this.cfg.min * 60, endedAt: 0 });
    this.names = 'Linda & Lollo';
    this.saveT = 0; this.checkT = 0; this.shown = {};
    this.buildUI();
    this.checkFree();
    this.refresh();
    // erst jetzt: main.js ist beim Aufbau noch nicht bereit für die Rückrufe
    this.onEnd = onEnd; this.onFree = onFree;
  }
  get active() { return !!this.cfg.on; }
  get locked() { return this.active && this.st.endedAt > 0; }
  persist() { localStorage.setItem(ST_KEY, JSON.stringify(this.st)); }

  // ---------- Ablauf ----------
  tick(raw, playing) {
    if (!this.active) return;
    if (this.locked) { if ((this.checkT += raw) > 2) { this.checkT = 0; this.checkFree(); } return; }
    if (!playing) return;
    const before = this.st.left;
    const L = (this.st.left = Math.max(0, before - Math.min(raw, 0.25)));
    if (before > 300 && L <= 300) { this.hud.toast('⏱ Noch 5 Minuten Spielzeit!', 'gold'); this.audio.sparkle?.(); }
    if (before > 60 && L <= 60) { this.hud.toast('⏱ Noch 1 Minute! Sagt den Pferden schon mal gute Nacht 🐴', 'big'); this.audio.success?.(); }
    if (L > 0 && L <= 10 && Math.ceil(L) !== Math.ceil(before)) this.audio.tone?.(L <= 3 ? 1175 : 880, 0.09, 'sine', 0.06);
    if ((this.saveT += raw) > 2) { this.saveT = 0; this.persist(); }
    this.refresh();
    if (L <= 0) this.end();
  }
  started(players) {
    this.names = players.map((p) => p.name).join(' & ');
    if (this.active && !this.locked) this.hud.toast(`⏱ Ihr habt ${minText(Math.ceil(this.st.left / 60))} Spielzeit – viel Spaß!`);
  }
  end() {
    this.st.left = 0; this.st.endedAt = Date.now();
    this.persist();
    this.onEnd?.();
    this.showEnd();
    const a = this.audio;
    if (a.ctx) {
      a.musicGain?.gain.setTargetAtTime(0, a.ctx.currentTime, 0.8);
      [784, 659, 587, 523, 440, 392, 523].forEach((f, i) => a.tone(f, 0.9, 'triangle', 0.09, { delay: 0.3 + i * 0.42, rev: true }));
    }
  }
  // automatisch wieder frei nach der eingestellten Pause
  checkFree() {
    if (!this.locked) return;
    const now = Date.now(), e = this.st.endedAt;
    if ((this.cfg.nach === 'pause' && now - e >= PAUSE_MS) || (this.cfg.nach === 'morgen' && now > e && !sameDay(e, now))) {
      this.free();
      this.hud.toast('⏱ Die Pause ist vorbei – es geht weiter!', 'good');
    }
  }
  free(was = this.locked) {
    this.st = { left: this.cfg.min * 60, endedAt: 0 };
    this.persist();
    this.el.end.classList.add('hidden');
    document.body.classList.remove('zeitum');
    this.refresh();
    if (was) { this.audio.setMusic?.(this.audio.musicOn); this.onFree?.(); }
  }

  // ---------- Anzeigen ----------
  refresh() {
    const on = this.active, lock = this.locked, L = this.st.left;
    const set = (k, el, fn) => { const v = fn(); if (this.shown[k] !== v) { this.shown[k] = v; el(v); } };
    set('chip', (v) => { this.el.chip.classList.toggle('hidden', !v); this.el.chipTime.textContent = v; }, () => (on && !lock ? mmss(L) : ''));
    set('warn', (v) => this.el.chip.classList.toggle('warn', v), () => on && L <= 60);
    set('btn', (v) => { this.el.btn.textContent = v; }, () => (on ? `⏱ Spielzeit: ${this.cfg.min} Min.` : '⏱ Spielzeit: aus'));
    set('menu', (v) => { this.el.menu.textContent = v; this.el.menu.classList.toggle('hidden', !v); },
      () => (on && !lock ? `⏱ Noch ${L >= 60 ? minText(Math.ceil(L / 60)) : 'weniger als 1 Minute'} Spielzeit` : ''));
  }
  showEnd() {
    const nach = this.cfg.nach;
    this.el.end.querySelector('.zmsg').innerHTML = `Die Pferde sind müde und gehen jetzt schlafen.<br>Bis zum nächsten Mal, ${this.names}! 💤`;
    this.el.end.querySelector('.zwhen').textContent =
      nach === 'pause' ? `Nach einer Stunde Pause geht es weiter – ab ${uhr(this.st.endedAt + PAUSE_MS)} Uhr.`
      : nach === 'morgen' ? 'Morgen geht es weiter. Schlaft gut!'
      : 'Weiterspielen geht wieder, wenn eure Eltern das Spiel freigeben.';
    this.el.end.classList.remove('hidden');
    document.body.classList.add('zeitum');
  }

  buildUI() {
    // Chip oben im Spiel
    const chip = mk('<div class="chip hidden" id="ptime">⏱ <b>0:00</b></div>');
    this.hud.root.querySelector('#topbar').appendChild(chip);
    // Knopf + Restzeit im Menü
    const btn = mk('<button id="timerBtn">⏱ Spielzeit</button>');
    document.getElementById('helpBtn').before(btn);
    const menuLine = mk('<div class="ztime hidden"></div>');
    document.querySelector('#menu .modes').after(menuLine);
    btn.addEventListener('click', () => this.openParents());
    // „Zeit ist um“
    const end = mk(`<div id="zeitum" class="hidden"><div class="zbox">
      <div class="moon">🌙</div><h1>Die Spielzeit ist um!</h1><p class="zmsg"></p><p class="zwhen"></p></div>
      <button class="zparent">🔒 Eltern</button></div>`);
    for (let i = 0; i < 46; i++) {
      const s = document.createElement('i'); s.className = 'zstar';
      Object.assign(s.style, { left: `${Math.random() * 100}%`, top: `${Math.random() * 100}%`, animationDelay: `${-Math.random() * 3}s`, transform: `scale(${0.6 + Math.random() * 1.4})` });
      end.prepend(s);
    }
    end.querySelector('.zparent').addEventListener('click', () => this.openParents());
    document.body.appendChild(end);
    // Elternbereich: erst eine Rechenaufgabe, dann die Einstellungen
    const opts = PRESETS.map((m) => `<button type="button" data-m="${m}">${m}</button>`).join('');
    const par = mk(`<div id="eltern" class="hidden"><div class="card">
      <form class="gate">
        <h3>🔒 Nur für Eltern</h3>
        <p>Bitte diese Aufgabe lösen:</p>
        <div class="q"></div>
        <input class="ans" type="text" inputmode="numeric" autocomplete="off" aria-label="Ergebnis">
        <div class="err"></div>
        <div class="btns"><button type="button" class="cancel">Abbrechen</button><button type="submit" class="primary">Weiter</button></div>
      </form>
      <form class="settings hidden">
        <h3>⏱ Spielzeit</h3>
        <p>Wie viele Minuten dauert ein Spiel? Die Zeit läuft nur, während gespielt wird – nicht im Pause-Menü.
          Ist sie um, gehen die Pferde schlafen und das Spiel hält an.</p>
        <div class="presets"><button type="button" data-m="0">Aus</button>${opts}</div>
        <div class="stepper"><button type="button" class="minus" aria-label="weniger">−</button>
          <input class="mins" type="text" inputmode="numeric" autocomplete="off" aria-label="Minuten"><span>Minuten</span>
          <button type="button" class="plus" aria-label="mehr">+</button></div>
        <label>Wenn die Zeit um ist:
          <select class="nach">
            <option value="eltern">bleibt gesperrt, bis ihr es freigebt</option>
            <option value="pause">nach 1 Stunde Pause wieder frei</option>
            <option value="morgen">am nächsten Tag wieder frei</option>
          </select></label>
        <div class="status"></div>
        <div class="btns"><button type="button" class="cancel">Abbrechen</button><button type="submit" class="primary">✓ Speichern – Zeit startet neu</button></div>
      </form>
    </div></div>`);
    document.body.appendChild(par);
    // Tasten im Elternbereich gehören nicht dem Spiel (sonst springt Lollo bei Enter)
    for (const t of ['keydown', 'keyup']) par.addEventListener(t, (e) => {
      e.stopPropagation();
      if (t === 'keydown' && e.code === 'Escape') this.closeParents();
    });
    const gate = par.querySelector('.gate'), sets = par.querySelector('.settings');
    gate.addEventListener('submit', (e) => { e.preventDefault(); this.checkAnswer(); });
    sets.addEventListener('submit', (e) => { e.preventDefault(); this.saveSettings(); });
    for (const c of par.querySelectorAll('.cancel')) c.addEventListener('click', () => this.closeParents());
    par.addEventListener('pointerdown', (e) => { if (e.target === par) this.closeParents(); });
    for (const b of sets.querySelectorAll('.presets button')) b.addEventListener('click', () => {
      const m = +b.dataset.m;
      this.draft.on = m > 0; if (m) this.draft.min = m;
      this.renderSettings();
    });
    const step = (d) => { this.draft.on = true; this.draft.min = clampMin(this.draft.min + d); this.renderSettings(); };
    sets.querySelector('.minus').addEventListener('click', () => step(this.draft.min > 10 ? -5 : -1));
    sets.querySelector('.plus').addEventListener('click', () => step(this.draft.min >= 10 ? 5 : 1));
    const mins = sets.querySelector('.mins');
    mins.addEventListener('input', () => { mins.value = mins.value.replace(/\D/g, '').slice(0, 3); if (mins.value) { this.draft.on = true; this.draft.min = clampMin(mins.value); this.renderSettings(false); } });
    mins.addEventListener('blur', () => this.renderSettings());
    sets.querySelector('.nach').addEventListener('change', (e) => { this.draft.nach = e.target.value; this.renderSettings(); });
    this.el = { chip, chipTime: chip.querySelector('b'), btn, menu: menuLine, end, par, gate, sets };
  }

  // ---------- Elternbereich ----------
  newQuestion() {
    let a = 13 + Math.floor(Math.random() * 17); if (a % 10 === 0) a++;
    const b = 4 + Math.floor(Math.random() * 6);
    this.answer = a * b;
    this.el.gate.querySelector('.q').textContent = `${a} × ${b} = ?`;
    const ans = this.el.gate.querySelector('.ans'); ans.value = '';
    return ans;
  }
  openParents() {
    const { par, gate, sets } = this.el;
    gate.classList.remove('hidden'); sets.classList.add('hidden');
    gate.querySelector('.err').textContent = '';
    const ans = this.newQuestion();
    par.classList.remove('hidden');
    setTimeout(() => ans.focus(), 30);
  }
  closeParents() { this.el.par.classList.add('hidden'); document.activeElement?.blur?.(); }
  checkAnswer() {
    const g = this.el.gate, v = g.querySelector('.ans').value.trim();
    if (v !== '' && Number(v) === this.answer) {
      this.draft = { ...this.cfg };
      g.classList.add('hidden'); this.el.sets.classList.remove('hidden');
      this.renderSettings();
      return;
    }
    g.querySelector('.err').textContent = 'Das stimmt leider nicht – hier ist eine neue Aufgabe.';
    const card = this.el.par.querySelector('.card');
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    this.newQuestion().focus();
  }
  renderSettings(fillInput = true) {
    const d = this.draft, s = this.el.sets;
    for (const b of s.querySelectorAll('.presets button')) b.classList.toggle('on', +b.dataset.m === 0 ? !d.on : d.on && +b.dataset.m === d.min);
    s.classList.toggle('off', !d.on);
    if (fillInput) s.querySelector('.mins').value = d.min;
    s.querySelector('.nach').value = d.nach;
    const L = this.st.left;
    s.querySelector('.status').textContent = !this.active ? 'Im Moment ist die Spielzeit nicht begrenzt.'
      : this.locked ? `Die Zeit ist seit ${uhr(this.st.endedAt)} Uhr um – Speichern gibt das Spiel wieder frei.`
      : `Gerade läuft ein Spiel: noch ${mmss(L)} Minuten übrig.`;
    s.querySelector('button[type=submit]').textContent = d.on ? `✓ Speichern – ${minText(d.min)} ab jetzt` : '✓ Speichern – ohne Zeitlimit';
  }
  saveSettings() {
    const d = this.draft, was = this.locked;
    d.min = clampMin(d.min);
    this.cfg = { on: !!d.on, min: d.min, nach: d.nach };
    localStorage.setItem(CFG_KEY, JSON.stringify(this.cfg));
    this.free(was);
    this.closeParents();
    this.hud.toast(this.cfg.on ? `⏱ Ein Spiel dauert jetzt ${minText(this.cfg.min)}` : '⏱ Spielzeit nicht begrenzt');
  }
}
