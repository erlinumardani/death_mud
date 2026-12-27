// Race input: keyboard, the on-screen gamepad of phones, and real gamepads
import { SUPPLY, icon, supplyIcon } from './icons.js';
import { Gamepads, shape } from './gamepad.js';
import { canFill } from './fullscreen.js';

const KEYS = {
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'fire', ControlLeft: 'fire', ShiftLeft: 'turbo', ShiftRight: 'turbo', KeyE: 'mine', KeyM: 'mine', KeyQ: 'missile', KeyF: 'missile',
};
const PAD_KEY = 'lumpur-maut-tombol';
const REACH = 46; // thumb travel for full lock, in pixels
const page = document.documentElement.classList;

export class Controls {
  // on: { pause(), full(), lost() }: lost runs when the gamepad in use goes away
  constructor(touchEl, on) {
    this.held = new Set();
    this.active = false;
    this.touchEl = touchEl;
    this.on = on;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.stick = 0;
    this.gamepads = new Gamepads();
    this.handedOver = false; // a real gamepad took the place of the on-screen one
    try {
      this.wanted = localStorage.getItem(PAD_KEY) !== 'off';
    } catch {
      this.wanted = true;
    }
    addEventListener('keydown', (e) => {
      const action = KEYS[e.code];
      page.remove('joy');
      if (!this.active || !action) return;
      e.preventDefault();
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.release());
    addEventListener('pointerdown', () => page.remove('joy'));
    addEventListener('gamepaddisconnected', () => {
      if (!page.contains('joy') && !this.handedOver) return;
      page.remove('joy');
      this.handedOver = false;
      this.layout();
      on.lost();
    });
    this.build();
    this.layout();
  }

  /* ---------- on-screen gamepad ---------- */

  build() {
    const button = (act, kind, label) => `<button data-act="${act}" class="${act}" style="--c:${SUPPLY[kind].color}" aria-label="${label}">${icon(supplyIcon(kind))}<span data-count="${kind}"></span></button>`;
    this.touchEl.innerHTML = `
      <div class="tools"><button class="pause-btn" aria-label="Jeda">${icon('pause')}</button><button class="pad-btn">${icon('pad')}<b>Tampilkan tombol</b></button>${canFill ? `<button class="full-btn" aria-label="Layar penuh">${icon('full')}${icon('window')}</button>` : ''}</div>
      <div class="zone" aria-label="Stik kemudi"><div class="stick"><i></i></div></div>
      <div class="arms"><button data-act="brake" class="brake">Rem</button>${button('turbo', 'turbo', 'Turbo')}${button('missile', 'missile', 'Rudal')}${button('mine', 'mines', 'Ranjau')}${button('fire', 'ammo', 'Tembak')}</div>`;
    this.touchEl.addEventListener('contextmenu', (e) => e.preventDefault());
    this.touchEl.querySelector('.pause-btn').addEventListener('click', () => this.on.pause());
    this.touchEl.querySelector('.full-btn')?.addEventListener('click', () => this.on.full());
    this.padButton = this.touchEl.querySelector('.pad-btn');
    this.padButton.addEventListener('click', () => this.togglePad());
    for (const b of this.touchEl.querySelectorAll('[data-act]')) {
      const act = `touch:${b.dataset.act}`;
      const release = () => {
        this.held.delete(act);
        b.classList.remove('on');
      };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.held.add(act);
        b.classList.add('on');
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, release);
    }
    this.buildStick();
  }

  buildStick() {
    const zone = this.touchEl.querySelector('.zone');
    const base = zone.querySelector('.stick');
    const knob = base.querySelector('i');
    let finger = null;
    let middle = null;
    const move = (e) => {
      if (e.pointerId !== finger) return;
      const dx = e.clientX - middle.x;
      const dy = e.clientY - middle.y;
      const k = Math.min(1, REACH / (Math.hypot(dx, dy) || 1));
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
      this.stick = shape(Math.max(-1, Math.min(1, dx / REACH)), 0.12);
    };
    this.releaseStick = () => {
      finger = null;
      this.stick = 0;
      base.classList.remove('on');
      base.style.transform = '';
      knob.style.transform = '';
    };
    zone.addEventListener('pointerdown', (e) => {
      if (finger !== null) return;
      e.preventDefault();
      zone.setPointerCapture(e.pointerId);
      finger = e.pointerId;
      const z = zone.getBoundingClientRect();
      const b = base.getBoundingClientRect();
      const half = b.width / 2;
      middle = { x: b.left + half, y: b.top + half };
      // A thumb that lands beside the stick brings the stick along
      if (Math.hypot(e.clientX - middle.x, e.clientY - middle.y) > half) {
        const to = { x: Math.max(z.left + half, Math.min(z.right - half, e.clientX)), y: Math.max(z.top + half, Math.min(z.bottom - half, e.clientY)) };
        base.style.transform = `translate(${to.x - middle.x}px, ${to.y - middle.y}px)`;
        middle = to;
      }
      base.classList.add('on');
      move(e);
    });
    zone.addEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, (e) => { if (e.pointerId === finger) this.releaseStick(); });
  }

  // Shown on touch screens unless the player hid it or picked up a real gamepad
  get padShown() {
    return this.touch && this.wanted && !this.handedOver;
  }

  togglePad() {
    this.wanted = !this.padShown;
    this.handedOver = false;
    try {
      localStorage.setItem(PAD_KEY, this.wanted ? 'on' : 'off');
    } catch {
      // Private windows may refuse storage; the choice then lasts until the page closes
    }
    this.layout();
  }

  layout() {
    this.release();
    page.toggle('pad-on', this.padShown);
    this.padButton.setAttribute('aria-pressed', this.padShown);
    this.padButton.setAttribute('aria-label', this.padShown ? 'Sembunyikan tombol layar' : 'Tampilkan tombol layar');
  }

  release() {
    this.held.clear();
    this.releaseStick();
    for (const b of this.touchEl.querySelectorAll('.on')) b.classList.remove('on');
  }

  /* ---------- reading ---------- */

  enable(on) {
    this.active = on;
    this.release();
    this.gamepads.swallow();
    this.touchEl.hidden = !(on && this.touch);
  }

  // Once per frame, also in the menus
  poll() {
    const pad = this.gamepads.poll();
    if (pad.active) {
      page.add('joy');
      if (this.padShown) {
        this.handedOver = true;
        this.layout();
      }
    }
    pad.joy = page.contains('joy');
    return pad;
  }

  read() {
    const on = {};
    for (const code of this.held) on[code.startsWith('touch:') ? code.slice(6) : KEYS[code]] = true;
    const pad = this.gamepads.drive;
    const brake = on.brake || pad.brake ? 1 : 0;
    // With the on-screen gamepad the car keeps its foot down, so both thumbs are free
    const gas = on.gas || (this.padShown && !brake) ? 1 : pad.gas;
    return {
      gas, brake, steer: Math.max(-1, Math.min(1, (on.right ? 1 : 0) - (on.left ? 1 : 0) + this.stick + pad.steer)),
      fire: !!on.fire || pad.fire, turbo: !!on.turbo || pad.turbo, mine: !!on.mine || pad.mine, missile: !!on.missile || pad.missile,
    };
  }
}
