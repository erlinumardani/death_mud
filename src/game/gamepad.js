// Real gamepads: one reading per frame for the race and for moving through the menus

// Button numbers of the standard layout are the same on every brand; only the printed names differ
const FIRE = [0, 5];
const TURBO = [1, 4];
const MISSILE = 2;
const MINE = 3;
const [LT, RT, SELECT, START, UP, DOWN, LEFT, RIGHT] = [6, 7, 8, 9, 12, 13, 14, 15];

const BRANDS = [
  [/054c|dualshock|dualsense|playstation|^wireless controller/i, { a: '✕', b: '○', x: '□', y: '△', drive: 'R2, L2, stik', select: 'Share', start: 'Options' }],
  [/057e|nintendo|joy-?con|^pro controller/i, { a: 'B', b: 'A', x: 'Y', y: 'X', drive: 'ZR, ZL, stik', select: '−', start: '+' }],
  [/^/, { a: 'A', b: 'B', x: 'X', y: 'Y', drive: 'RT, LT, stik', select: 'View', start: 'Menu' }],
];

// A stick at rest is never exactly zero, and a worn one never quite reaches one
export const shape = (v, dead) => (Math.abs(v) < dead ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - dead) / (0.95 - dead)));

function connected() {
  try {
    return [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected);
  } catch {
    return []; // The page may be shown in a frame that is not allowed to read gamepads
  }
}

export class Gamepads {
  constructor() {
    this.held = new Set();
    this.muted = new Set(); // still down from the previous screen
    this.dir = null;
    this.next = 0;
    this.quiet = 0;
    this.drive = { gas: 0, brake: 0, steer: 0, fire: false, turbo: false, mine: false, missile: false };
  }

  // Buttons that are down now count again only after they are let go
  swallow(ms = 0) {
    this.muted = new Set(this.held);
    this.quiet = performance.now() + ms;
  }

  // Returns { active, pressed: Set of buttons, dir: menu step or null, scroll }
  poll() {
    const now = performance.now();
    const held = new Set();
    const value = [];
    let [x, y, scroll, active] = [0, 0, 0, false];
    for (const p of connected()) {
      let used = false;
      p.buttons.forEach((b, i) => {
        value[i] = Math.max(value[i] ?? 0, b.value, b.pressed ? 1 : 0);
        if (b.pressed || b.value > 0.5) held.add(i);
        used ||= b.pressed;
      });
      const [ax = 0, ay = 0, , ry = 0] = p.axes;
      if (Math.abs(ax) > Math.abs(x)) x = ax;
      if (Math.abs(ay) > Math.abs(y)) y = ay;
      if (Math.abs(ry) > Math.abs(scroll)) scroll = ry;
      used ||= Math.max(Math.abs(ax), Math.abs(ay)) > 0.5;
      if (used) this.name(p.id);
      active ||= used;
    }
    for (const b of this.muted) if (!held.has(b)) this.muted.delete(b);
    const pressed = new Set([...held].filter((b) => !this.held.has(b) && now > this.quiet));
    this.held = held;

    const on = (b) => held.has(b) && !this.muted.has(b);
    const pull = (b) => (this.muted.has(b) || !(value[b] > 0.08) ? 0 : Math.min(1, value[b]));
    this.drive = {
      gas: on(UP) ? 1 : pull(RT),
      brake: on(DOWN) || pull(LT) > 0.15 ? 1 : 0,
      steer: (on(RIGHT) ? 1 : 0) - (on(LEFT) ? 1 : 0) || shape(x, 0.14),
      fire: FIRE.some(on), turbo: TURBO.some(on), mine: on(MINE), missile: on(MISSILE),
    };

    const tilt = Math.max(Math.abs(x), Math.abs(y)) < 0.55 ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    const dir = held.has(UP) ? 'up' : held.has(DOWN) ? 'down' : held.has(LEFT) ? 'left' : held.has(RIGHT) ? 'right' : tilt;
    let step = null;
    if (dir !== this.dir) {
      this.next = now + 380;
      step = dir;
    } else if (dir && now >= this.next) {
      this.next = now + 130;
      step = dir;
    }
    this.dir = dir;
    return { active, pressed, dir: now > this.quiet ? step : null, scroll: shape(scroll, 0.2) };
  }

  // Key labels on the page follow the names printed on this gamepad (see kbd[data-pad] in game.css)
  name(id) {
    if (id === this.id) return;
    this.id = id;
    const names = BRANDS.find(([test]) => test.test(id))[1];
    for (const [k, v] of Object.entries(names)) document.documentElement.style.setProperty(`--pad-${k}`, `"${v}"`);
  }
}

export const PAUSE = START;
export const RESPAWN = SELECT;
export const MENU = { ok: 0, back: 1, prev: 4, next: 5, start: START };

/* ---------- highlight ---------- */

const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const box = (el) => (el.type === 'radio' ? el.parentElement : el).getBoundingClientRect();

function choices(root) {
  return [...root.querySelectorAll('button:not(:disabled), a[href], summary, input[type="radio"]')]
    .filter((el) => (el.matches('summary') || !el.closest('details:not([open])')) && box(el).width > 0);
}

// The closest button in that direction, preferring one that is straight ahead
export function neighbour(root, from, dir) {
  const [dx, dy] = DIRS[dir];
  const a = box(from);
  const gap = (lo, hi, lo2, hi2) => Math.max(0, lo2 - hi, lo - hi2);
  let best = null;
  let least = Infinity;
  for (const el of choices(root)) {
    if (el === from) continue;
    const b = box(el);
    const ahead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : (dy > 0 ? b.top - a.bottom : a.top - b.bottom);
    if (ahead < -4) continue;
    const [side, middle] = dx
      ? [gap(a.top, a.bottom, b.top, b.bottom), Math.abs(a.top + a.bottom - b.top - b.bottom) / 2]
      : [gap(a.left, a.right, b.left, b.right), Math.abs(a.left + a.right - b.left - b.right) / 2];
    const cost = ahead + side * 3 + middle * 0.2;
    if (cost < least) [best, least] = [el, cost];
  }
  return best;
}

export const firstChoice = (root) => choices(root)[0] ?? null;
