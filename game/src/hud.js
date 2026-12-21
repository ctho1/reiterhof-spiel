// Bildschirmanzeigen (DOM)
import { ITEM_INFO, itemName } from './items.js';

const SHOE_SVG = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 20 C2 13 3 5 12 4 C21 5 22 13 19 20 L16 20 C18 14 17 8 12 8 C7 8 6 14 8 20 Z" fill="#ffc83a" stroke="#a87a00" stroke-width="1.2"/><circle cx="6.2" cy="16" r="0.9" fill="#a87a00"/><circle cx="17.8" cy="16" r="0.9" fill="#a87a00"/><circle cx="6.5" cy="11" r="0.9" fill="#a87a00"/><circle cx="17.5" cy="11" r="0.9" fill="#a87a00"/></svg>`;

export class HUD {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div id="topbar">
        <div class="chip" id="stars">⭐ <b>0</b></div>
        <div class="chip" id="level">🏆 Level <b>1</b></div>
        <div class="chip" id="shoes" title="Jedes goldene Hufeisen macht den Galopp schneller">${SHOE_SVG} <b>0</b>/<span class="tot">12</span><span class="gal"></span></div>
      </div>
      <div id="tasks"></div>
      <div id="toasts"></div>
      <div id="course" class="hidden"></div>
      <div id="players"></div>
      <div id="hint"></div>
    `;
    this.el = {
      stars: root.querySelector('#stars b'),
      level: root.querySelector('#level b'),
      shoes: root.querySelector('#shoes b'),
      tasks: root.querySelector('#tasks'),
      toasts: root.querySelector('#toasts'),
      course: root.querySelector('#course'),
      players: root.querySelector('#players'),
      hint: root.querySelector('#hint'),
    };
    this.panels = [];
    this.taskKey = '';
  }
  setupPlayers(players, split) {
    this.el.players.innerHTML = '';
    this.panels = players.map((p, i) => {
      const d = document.createElement('div');
      d.className = 'ppanel ' + (p.name === 'Linda' ? 'linda' : 'lollo');
      if (split && i === 1) { d.style.right = '14px'; d.style.textAlign = 'right'; } else d.style.left = '14px';
      d.innerHTML = `<div class="pname">${p.name}</div><div class="pitem"></div><div class="pprompt"></div><div class="pkeys">${p.keysText}</div>`;
      this.el.players.appendChild(d);
      return { root: d, item: d.querySelector('.pitem'), prompt: d.querySelector('.pprompt'), lastItem: undefined, lastPrompt: undefined };
    });
    this.root.classList.toggle('split', split);
  }
  update(game) {
    const s = game.save;
    this.el.stars.textContent = s.stars;
    this.el.level.textContent = game.level();
    this.el.shoes.textContent = s.found.length;
    // Gesamtzahl und Galopp-Bonus neben dem Hufeisen
    const tot = game.horseshoes?.length ?? 12, gal = Math.round((game.gallopBonus?.() ?? 0) * 100);
    const sk = tot + '|' + gal;
    if (sk !== this.shoeKey) {
      this.shoeKey = sk;
      const chip = document.getElementById('shoes');
      chip.querySelector('.tot').textContent = tot;
      chip.querySelector('.gal').textContent = gal ? ` · 🐎 +${gal} %` : '';
    }
    game.players.forEach((p, i) => {
      const P = this.panels[i];
      if (!P) return;
      const it = p.item ? `${ITEM_INFO[p.item].icon} ${itemName(p.item, p.itemVar)}${p.leading ? ` · führt ${p.leading.name}` : ''}` : (p.mount ? `${p.mount.unicorn ? '🦄' : '🐴'} reitet ${p.mount.name}` : '');
      if (it !== P.lastItem) { P.item.textContent = it; P.item.style.display = it ? '' : 'none'; P.lastItem = it; }
      if (p.prompt !== P.lastPrompt) { P.prompt.innerHTML = p.prompt; P.prompt.style.display = p.prompt ? '' : 'none'; P.lastPrompt = p.prompt; }
    });
    const key = game.tasks.map((t) => t.text + t.prog + '/' + t.need + (t.done ? 'd' : '')).join('|');
    if (key !== this.taskKey) {
      this.taskKey = key;
      this.el.tasks.innerHTML = '<div class="thead">Hof-Aufgaben</div>' + game.tasks.map((t) => `
        <div class="task ${t.done ? 'done' : ''}"><span class="ticon">${t.icon}</span><span class="ttext">${t.text}</span>${t.need > 1 ? `<span class="tprog">${t.prog}/${t.need}</span>` : ''}</div>`).join('');
    }
    const c = game.courseState;
    if (c && c.active) {
      this.el.course.classList.remove('hidden');
      this.el.course.innerHTML = `🏇 ${c.player.name}: Hindernis <b>${c.next + 1}</b>/6 · ⏱ ${c.time.toFixed(1)} s`;
    } else this.el.course.classList.add('hidden');
  }
  toast(text, kind = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.innerHTML = text;
    this.el.toasts.appendChild(d);
    setTimeout(() => d.classList.add('out'), 2600);
    setTimeout(() => d.remove(), 3200);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }
  hint(text) {
    this.el.hint.innerHTML = text; this.el.hint.style.opacity = text ? 1 : 0;
    this.root.classList.toggle('nokeys', !text);
  }
}
