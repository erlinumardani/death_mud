// Menu screens over the garage. Every render rebuilds the panel from the career state.
import { CARS, CAR_KEYS, MAX_LEVEL, UPGRADES, carStats, upgradeCost } from './cars.js';
import { TERRAIN_NAMES, TRACKS, buildTrack } from './tracks.js';
import {
  BOSS, DIFFICULTY, EXTRAS, KILL_BONUS, LOAN, TIERS, bossWear, buyCar, buyExtra, buyUpgrade, finalOpen, playerRank, repair, repairPrice,
  repayLoan, sloganOf, standings, takeLoan, tradeIn,
} from './career.js';
import { isMuted, play } from './audio.js';
import { STAGES, stageOf } from './damage.js';
import { icon } from './icons.js';
import { canFill, isFull, needsHomeScreen } from './fullscreen.js';
import { MENU, firstChoice, neighbour } from './gamepad.js';

export const money = (n) => `$${Math.round(n).toLocaleString('id-ID')}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const KMH = 3.4;
const TABS = { race: 'Balapan', shop: 'Bengkel', dealer: 'Dealer', market: 'Pasar gelap', table: 'Klasemen' };
const KEYS_HELP = [
  ['↑ ↓ ← →', 'Gas, rem, belok', 'drive'], ['Spasi', 'Tembak', 'a'], ['Q', 'Rudal', 'x'], ['E', 'Ranjau', 'y'], ['Shift', 'Turbo', 'b'],
  ['R', 'Kembali ke jalur', 'select'], ['P', 'Jeda', 'start'], ['N', 'Suara'],
  ...(canFill ? [['L', 'Layar penuh']] : []),
];
const keysHtml = () => `<dl class="keys">${KEYS_HELP.map(([k, v, pad]) => `<div${pad ? '' : ' class="no-pad"'}><dt><kbd${pad ? ` data-pad="${pad}"` : ''}>${k}</kbd></dt><dd>${v}</dd></div>`).join('')}</dl>`;
// Two faces, one button: the page's styles show the one that fits
const fullHtml = (text) => (canFill ? `<button class="flat full-btn" data-do="full" aria-label="Layar penuh" aria-pressed="${isFull()}" title="Layar penuh">${icon('full')}${icon('window')}${text ? '<b>Layar penuh</b><b>Keluar dari layar penuh</b>' : ''}</button>` : '');
const rosette = `<svg class="rosette" viewBox="-50 -50 100 100" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<ellipse rx="10" ry="21" cy="-25" transform="rotate(${i * 45})"/>`).join('')}<circle r="11"/></svg>`;

const outlines = {};
function outline(key) {
  if (!outlines[key]) {
    const t = buildTrack(key);
    const { x0, x1, z0, z1 } = t.bounds;
    const d = t.nodes.filter((_, i) => i % 3 === 0).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join('');
    const s = t.place(0);
    outlines[key] = `<svg class="map" viewBox="${x0 - 14} ${z0 - 14} ${x1 - x0 + 28} ${z1 - z0 + 28}" aria-hidden="true"><path d="${d}Z"/><circle cx="${s.x}" cy="${s.z}" r="7"/></svg>`;
  }
  return outlines[key];
}
const terrain = (key) => [...new Set(TRACKS[key].features.map((f) => f.type))].filter((t) => t !== 'boulder').slice(0, 4).map((t) => TERRAIN_NAMES[t]);

export class Menu {
  // hooks: { start(name, difficulty), resume(), unpause(), respawn(), quit(), title(), career(), race(offer), save(), mute(),
  //          stage(shot), showCar(key), work(part), togglePad(), padShown(), full() }
  constructor(el, hooks) {
    this.el = el;
    this.hooks = hooks;
    this.tab = 'race';
    this.pick = 0;
    this.shownCash = null;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') this.act(b.dataset.do, b.dataset.arg);
      else if (b) play('deny');
    });
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      this.tab = 'race';
      hooks.start(String(f.get('name')).trim().slice(0, 16) || 'Pendatang', f.get('difficulty'));
    });
    addEventListener('keydown', (e) => this.key(e));
  }

  // 1 to 5 open the tabs, arrows choose, Enter races
  key(e) {
    if (this.el.hidden || this.el.className !== 'garage' || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const names = Object.keys(TABS);
    if (/^[1-5]$/.test(e.key)) this.act('tab', names[Number(e.key) - 1]);
    else if (this.tab === 'race' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const n = this.cards.length;
      this.act('pick', (this.pick + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (this.tab === 'dealer' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const i = CAR_KEYS.indexOf(this.browse) + (e.key === 'ArrowRight' ? 1 : CAR_KEYS.length - 1);
      this.act('browse', CAR_KEYS[i % CAR_KEYS.length]);
    } else if (this.tab === 'race' && e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) this.act('race');
    else return;
    e.preventDefault();
  }

  // Gamepad: stick or d-pad moves the highlight, A chooses, B goes back, the shoulder buttons change tabs
  pad({ pressed, dir, scroll }, dt) {
    if (this.el.hidden) return;
    const screen = this.el.className;
    const garage = screen === 'garage';
    if (scroll) (this.el.querySelector('.panel') ?? this.el).scrollTop += scroll * 900 * dt;
    if (garage && (pressed.has(MENU.prev) || pressed.has(MENU.next))) {
      const names = Object.keys(TABS);
      this.act('tab', names[(names.indexOf(this.tab) + (pressed.has(MENU.next) ? 1 : names.length - 1)) % names.length]);
      document.activeElement?.blur();
    } else if (pressed.has(MENU.start)) {
      if (screen === 'pause') this.act('unpause');
      else if (garage && this.tab === 'race') this.act('race');
    } else if (pressed.has(MENU.back)) {
      if (screen === 'pause') this.act('unpause');
      else if (screen === 'result') this.act('garage');
      else if (garage && this.tab !== 'race') this.act('tab', 'race');
    }
    if (this.el.hidden) return;
    let now = this.el.contains(document.activeElement) ? document.activeElement : null;
    if (!now) {
      // In the shops the highlight starts on the goods, never on a button that spends money
      const start = garage && this.tab !== 'race' ? ['.picker [aria-pressed="true"]', 'nav [aria-current]'] : ['.go'];
      now = start.map((s) => this.el.querySelector(s)).find(Boolean) ?? firstChoice(this.el);
      now?.focus();
    } else if (dir) {
      const next = neighbour(this.el, now, dir);
      if (next) next.focus();
      else if (dir === 'up' || dir === 'down') (now.closest('.panel') ?? this.el).scrollBy({ top: dir === 'down' ? 120 : -120 });
    } else if (pressed.has(MENU.ok)) now.click();
  }

  hide() {
    this.el.hidden = true;
    this.el.innerHTML = '';
  }

  show(screen, html) {
    // Rebuilding the page must not lose the keyboard focus
    const held = this.el.contains(document.activeElement) ? document.activeElement.dataset : null;
    const same = this.el.className === screen && !this.el.hidden;
    this.el.hidden = false;
    this.el.className = screen;
    this.el.toggleAttribute('data-fresh', !same);
    this.el.innerHTML = html;
    if (held?.do) this.el.querySelector(`[data-do="${held.do}"]${held.arg === undefined ? '' : `[data-arg="${held.arg}"]`}`)?.focus({ preventScroll: true });
  }

  title(saved) {
    this.hooks.stage('title');
    this.shownCash = null;
    const form = `<form>
        <label>Nama pembalap<input name="name" maxlength="16" autocomplete="off" placeholder="Pendatang" /></label>
        <fieldset><legend>Tingkat lawan</legend>
          ${Object.entries(DIFFICULTY).map(([k, d]) => `<label><input type="radio" name="difficulty" value="${k}" ${k === 'normal' ? 'checked' : ''} /><span>${d.name}</span></label>`).join('')}
        </fieldset>
        ${saved ? '<p class="warn">Karier yang tersimpan akan terhapus.</p>' : ''}
        <button class="${saved ? '' : 'go'}">Mulai karier</button>
      </form>`;
    this.show('title', `
      <section class="side">
        <h1 class="logo">Lumpur <span>Maut</span></h1>
        <p class="lead">Balap tempur di jalur tanah. Naik dari peringkat 20, lalu tantang Si Hantu Kawah.</p>
        ${saved ? `<button class="go resume" data-do="resume"><b>Lanjutkan</b><small>${esc(saved.name)}, peringkat ${playerRank(saved)}, ${money(saved.cash)}</small></button>
          <details><summary>Karier baru</summary>${form}</details>` : form}
        ${keysHtml()}
        ${needsHomeScreen ? '<p class="hint">Mau layar penuh di iPhone? Buka menu Bagikan, lalu tambahkan game ini ke Layar Utama.</p>' : ''}
        <div class="links">${fullHtml(true)}<a href="./index.html">Lihat koleksi model 3D</a></div>
      </section>`);
  }

  garage(career, tab = this.tab) {
    this.career = career;
    this.tab = tab;
    this.browse = tab === 'dealer' ? this.browse ?? career.car : career.car;
    this.hooks.stage(tab);
    this.hooks.showCar(this.browse, this.browse === career.car ? career.hp : 100);
    const top = this.el.querySelector('.panel')?.scrollTop ?? 0;
    const hp = Math.round(career.hp);
    this.show('garage', `
      <header>
        <div class="plate" aria-label="Peringkat ${playerRank(career)} dari 20"><b>${playerRank(career)}</b><span>${esc(career.name)}</span></div>
        <div class="cash"><strong>${money(career.cash)}</strong><span>${career.loan ? `Utang ${money(LOAN.repay)}, ${career.loan.races} lomba lagi` : `Lomba ke-${career.round}`}</span></div>
        <div class="body ${hp < 50 ? 'low' : ''}"><strong>${CARS[career.car].name}</strong><i role="img" aria-label="Bodi ${hp}%"><u style="width:${hp}%"></u></i><span>Bodi ${hp}%, ${STAGES[stageOf(hp)].name.toLowerCase()}</span></div>
        <button class="flat" data-do="mute" aria-label="${isMuted() ? 'Nyalakan suara' : 'Matikan suara'}">${isMuted() ? 'Bisu' : 'Suara'}</button>
        ${fullHtml(false)}
        <button class="flat" data-do="title">Menu</button>
      </header>
      <nav aria-label="Garasi">${Object.entries(TABS).map(([k, v]) => `<button data-do="tab" data-arg="${k}" ${k === tab ? 'aria-current="page"' : ''}>${v}</button>`).join('')}</nav>
      <section class="panel ${tab}">${this[`${tab}Tab`](career)}</section>
      ${tab === 'race' ? this.raceBar(career) : ''}`);
    this.el.querySelector('.panel').scrollTop = top;
    this.countCash(career.cash);
  }

  // Money runs up or down to its new amount
  countCash(to) {
    const el = this.el.querySelector('.cash strong');
    const from = this.shownCash ?? to;
    this.shownCash = to;
    if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.add(to > from ? 'up' : 'down');
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 450);
      el.textContent = money(from + (to - from) * k);
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.textContent = money(to); }, 700);
  }

  raceTab(c) {
    this.cards = [...(finalOpen(c) ? [{ tier: 'final', track: 'arena', rivals: [] }] : []), ...c.offers];
    this.pick = Math.min(this.pick, this.cards.length - 1);
    return this.cards.map((o, i) => {
      const t = TIERS[o.tier];
      const on = i === this.pick;
      const rivals = (o.tier === 'final' ? [BOSS] : o.rivals.map((id) => c.drivers.find((d) => d.id === id))).sort((a, b) => b.skill - a.skill);
      return `<article class="offer ${o.tier} ${on ? 'on' : ''}">
        <button class="pick" data-do="pick" data-arg="${i}" aria-pressed="${on}">
          ${outline(o.track)}
          <span class="what"><small>${t.name}</small><b>${TRACKS[o.track].name}</b><span>${t.laps} putaran, ${TRACKS[o.track].sky.toLowerCase()}</span></span>
          <span class="prize"><b>${money(t.prize[0])}</b><span>${t.points[0]} poin</span></span>
        </button>
        ${on ? `<div class="more">
          <ul class="chips">${terrain(o.track).map((n) => `<li>${n}</li>`).join('')}</ul>
          <ul class="rivals">${rivals.map((d) => `<li><i style="background:${d.color}"></i><b>${esc(d.name)}</b><span>${CARS[d.car].name}</span></li>`).join('')}</ul>
          <blockquote>${rosette}<p>${esc(sloganOf(rivals[0].id))}</p><cite>di bak ${esc(rivals[0].name)}</cite></blockquote>
          ${o.tier === 'final' && bossWear(c) ? `<p class="bonus">Mobilnya belum pulih dari duel terakhir. Bodinya tinggal ${100 - bossWear(c) * 8}%.</p>` : ''}
          ${KILL_BONUS[o.tier] ? `<p class="bonus">Tiap lawan yang kamu hancurkan dibayar ${money(KILL_BONUS[o.tier])}.</p>` : ''}
        </div>` : ''}
      </article>`;
    }).join('');
  }

  raceBar(c) {
    const cost = repairPrice(c);
    return `<footer>
      ${c.hp < 75 && c.cash > 0 ? `<button data-do="repair">Perbaiki dulu, ${money(Math.min(cost, c.cash))}</button>` : ''}
      <button class="go" data-do="race">Balapan</button>
    </footer>`;
  }

  // Buy button that says what is missing instead of just going grey
  price(action, arg, price, { owned = null, label = null, go = false } = {}) {
    const { cash } = this.career;
    if (owned) return `<button disabled>${owned}</button>`;
    const short = cash < price;
    return `<button class="${go ? 'go' : ''}" data-do="${action}" ${arg === null ? '' : `data-arg="${arg}"`} aria-disabled="${short}">${short ? `Kurang ${money(price - cash)}` : label ?? money(price)}</button>`;
  }

  shopTab(c) {
    const cost = repairPrice(c);
    const now = carStats(c.car, c.up);
    const show = {
      engine: (s) => `${Math.round(s.vmax * KMH)} km/j`,
      tire: (s) => `cengkeram ${s.grip.toFixed(1)}`,
      armor: (s) => `tahan ${Math.round(s.armor)}`,
    };
    return `
      <article class="row"><span class="badge">${icon('repair')}</span><div><h2>Perbaiki bodi</h2><p>${cost ? `Sekarang ${Math.round(c.hp)}%. ${STAGES[stageOf(c.hp)].shop} Mobil rusak lebih pelan.` : 'Bodi mulus.'}</p></div>
        ${cost ? `<button data-do="repair" aria-disabled="${!c.cash}">${c.cash < cost ? `Sebagian, ${money(c.cash)}` : money(cost)}</button>` : '<button disabled>Beres</button>'}</article>
      ${Object.entries(UPGRADES).map(([k, u]) => {
        const lvl = c.up[k];
        const next = lvl < MAX_LEVEL ? carStats(c.car, { ...c.up, [k]: lvl + 1 }) : null;
        return `<article class="row"><span class="badge">${icon(k)}</span><div><h2>${u.name}</h2>
          <p>${show[k](now)}${next ? ` <b class="gain">jadi ${show[k](next).replace(/^\D+ /, '')}</b>` : ''}</p>
          <span class="pips" role="img" aria-label="Tingkat ${lvl} dari ${MAX_LEVEL}">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</span></div>
          ${this.price('upgrade', k, next ? upgradeCost(c.car, lvl) : 0, { owned: next ? null : 'Penuh' })}</article>`;
      }).join('')}`;
  }

  dealerTab(c) {
    const key = this.browse;
    const car = CARS[key];
    const mine = key === c.car;
    const now = carStats(c.car, c.up);
    const s = mine ? now : carStats(key);
    const price = car.price - tradeIn(c);
    const bar = (label, v, own, max) => {
      const [a, b] = [v / max, own / max].map((n) => Math.min(100, n * 100));
      return `<div class="stat"><span>${label}</span><i><u style="width:${Math.min(a, b)}%"></u><u class="${a >= b ? 'plus' : 'minus'}" style="left:${Math.min(a, b)}%;width:${Math.abs(a - b)}%"></u></i></div>`;
    };
    return `
      <div class="picker" role="group" aria-label="Pilih mobil">${CAR_KEYS.map((k) => `<button data-do="browse" data-arg="${k}" aria-pressed="${k === key}">${CARS[k].name}${k === c.car ? '<small>milikmu</small>' : ''}</button>`).join('')}</div>
      <h2 class="name">${car.name}</h2><p>${car.note}</p>
      <div class="stats">${bar('Laju', s.vmax, now.vmax, 38)}${bar('Tarikan', s.accel, now.accel, 28)}${bar('Cengkeraman', s.grip, now.grip, 9.6)}${bar('Medan berat', s.offroad, now.offroad, 1)}${bar('Pelindung', s.armor, now.armor, 210)}${bar('Senapan', s.gun, now.gun, 1.4)}</div>
      ${mine ? '' : '<p class="legend"><i class="plus"></i>lebih baik dari mobilmu <i class="minus"></i>lebih buruk</p>'}
      <article class="deal"><div><h2>${mine ? 'Mobilmu sekarang' : price > 0 ? money(price) : `Kembali ${money(-price)}`}</h2>
        <p>${mine ? `Laku ${money(tradeIn(c))} kalau ditukar.` : `Sudah dipotong tukar tambah ${money(tradeIn(c))}.`}</p></div>
        ${mine ? '' : this.price('buy', key, Math.max(0, price), { label: 'Tukar', go: true })}</article>`;
  }

  marketTab(c) {
    const art = { missiles: 'missile', mines: 'mine', spikes: 'spikes', rocket: 'rocket', sabotage: 'sabotage' };
    return `<p>Terpakai habis di lomba berikutnya.</p>
      <div class="goods">${Object.entries(EXTRAS).map(([k, x]) => `<article class="${c.extras[k] ? 'has' : ''}"><span class="badge">${icon(art[k])}</span><h2>${x.name}</h2><p>${x.note}</p>
        ${this.price('extra', k, x.price, { owned: c.extras[k] ? 'Terpasang' : null })}</article>`).join('')}
      <article class="${c.loan ? 'has' : ''}"><span class="badge">${icon('cash')}</span><h2>Rentenir</h2><p>${c.loan
        ? `Bayar dalam ${c.loan.races} lomba, atau mobilmu dihajar dan uangmu disita.`
        : `Pinjam ${money(LOAN.amount)}, kembalikan ${money(LOAN.repay)} dalam ${LOAN.races} lomba.`}</p>
        ${c.loan ? this.price('repay', null, LOAN.repay, { label: `Lunasi ${money(LOAN.repay)}` }) : '<button data-do="loan">Pinjam</button>'}</article></div>`;
  }

  chase(c) {
    const list = standings(c);
    const i = list.findIndex((d) => d.player);
    if (i === 0) return c.champion ? 'Kamu juara Lumpur Maut.' : 'Kamu di puncak. Duel penghabisan sudah terbuka.';
    return `Butuh ${Math.max(0, list[i - 1].points - c.points)} poin lagi untuk menyalip ${esc(list[i - 1].name)}.`;
  }

  tableTab(c) {
    return `<p class="lead">${this.chase(c)}</p>
      <ol class="table">${standings(c).map((d) => `<li class="${d.player ? 'me' : ''}"><span>${esc(d.name)}</span><small>${CARS[d.car].name}</small><b>${d.points}</b></li>`).join('')}</ol>`;
  }

  result(career, r, order) {
    this.hooks.stage('result');
    this.career = career;
    this.shownCash = null;
    const headline = r.champion ? 'Juara!' : r.wrecked ? 'Hancur' : r.place === 1 ? 'Menang!' : `Finis ke-${r.place}`;
    const lines = [
      ['Hadiah', money(r.prize)], ['Uang di jalur', money(r.cash)],
      ...(r.bounty ? [[`${r.kills} lawan hancur`, money(r.bounty)]] : []),
      ...(r.loan === 'paid' ? [['Bayar rentenir', `-${money(LOAN.repay)}`]] : []),
      ['Poin', `+${r.points}`],
    ];
    const move = r.rankBefore - r.rank;
    const hp = Math.round(career.hp);
    this.show('result', `
      <section class="side">
        <h1 class="${r.wrecked ? 'bad' : ''}">${headline}</h1>
        ${r.champion ? '<p class="lead">Si Hantu Kawah kalah. Sekarang namamu yang ditakuti di setiap jalur tanah.</p>' : ''}
        <ol class="table">${order.map((c) => `<li class="${c.player ? 'me' : ''}"><span>${esc(c.name)}</span><small>${CARS[c.car].name}</small><b>${c.dead ? 'Hancur' : c.finished ? `${c.time.toFixed(1)} dtk` : 'Belum finis'}</b></li>`).join('')}</ol>
        <dl class="sum">${lines.map(([k, v], i) => `<div style="--i:${i}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        ${r.loan === 'beaten' ? '<p class="warn">Rentenir datang menagih. Uangmu disita dan mobilmu dihajar.</p>' : ''}
        <div class="standing"><div class="plate"><b>${r.rank}</b><span>${move > 0 ? `naik ${move}` : move < 0 ? `turun ${-move}` : 'tetap'}</span></div><p>${this.chase(career)}</p></div>
        <div class="acts"><button class="go" data-do="garage">Ke garasi</button>
        ${hp < 100 && career.cash > 0 ? `<button data-do="fix">Perbaiki ${money(Math.min(repairPrice(career), career.cash))}</button>` : ''}</div>
        <p>Bodi mobil ${hp}%, ${STAGES[stageOf(hp)].name.toLowerCase()}.</p>
      </section>`);
  }

  pause() {
    this.show('pause', `<section class="side"><h1>Jeda</h1>
      <button class="go" data-do="unpause">Lanjut balapan</button>
      <button data-do="respawn">Kembali ke jalur</button>
      <button data-do="mute">${isMuted() ? 'Nyalakan suara' : 'Matikan suara'}</button>
      ${fullHtml(true)}
      ${this.hooks.padShown() === null ? '' : `<button data-do="pad">${this.hooks.padShown() ? 'Sembunyikan' : 'Tampilkan'} tombol layar</button>`}
      <button class="quit" data-do="quit">Menyerah, mobil dianggap hancur</button>
      ${keysHtml()}</section>`);
  }

  act(name, arg) {
    const { career: c, hooks } = this;
    const deal = (ok, work = null) => {
      if (!ok) play('deny');
      else {
        play('cash');
        hooks.save();
      }
      this.garage(c);
      if (ok && work) hooks.work(work);
    };
    const actions = {
      resume: () => hooks.resume(), title: () => hooks.title(), unpause: () => hooks.unpause(), quit: () => hooks.quit(), respawn: () => hooks.respawn(),
      garage: () => { this.pick = 0; this.garage(hooks.career(), 'race'); },
      mute: () => { hooks.mute(); if (this.el.className === 'pause') this.pause(); else this.garage(c); },
      pad: () => { hooks.togglePad(); this.pause(); },
      full: () => hooks.full(),
      tab: () => { this.browse = c.car; play('click'); this.garage(c, arg); this.el.querySelector('.panel').scrollTop = 0; this.el.querySelector('.table .me')?.scrollIntoView({ block: 'center' }); },
      browse: () => { this.browse = arg; play('click'); this.garage(c); },
      pick: () => { this.pick = Number(arg); play('click'); this.garage(c); },
      race: () => hooks.race(this.cards[this.pick]),
      repair: () => deal(repair(c), 'repair'), upgrade: () => deal(buyUpgrade(c, arg), arg), extra: () => deal(buyExtra(c, arg)),
      fix: () => { const ok = repair(c); this.pick = 0; this.tab = 'shop'; deal(ok, 'repair'); },
      buy: () => deal(buyCar(c, arg), 'sold'), loan: () => deal(takeLoan(c)), repay: () => deal(repayLoan(c)),
    };
    actions[name]?.();
  }
}
