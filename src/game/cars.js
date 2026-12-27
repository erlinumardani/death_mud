// Vehicle catalogue. Speeds are world units per second; a car is about 4 units long.
export const CARS = {
  mn128: {
    name: 'MN128', price: 0, vmax: 24, accel: 15, grip: 6.2, armor: 90, offroad: 0.55, mass: 1, gun: 1,
    note: 'Crawler ringan. Pelan, tapi jarang kehilangan laju di lumpur.',
  },
  mn212: {
    name: 'MN212', price: 3500, vmax: 26, accel: 16.5, grip: 6.4, armor: 115, offroad: 0.6, mass: 1.15, gun: 1.08,
    note: 'Bodi kotak yang tebal. Enak dipakai untuk menyeruduk.',
  },
  mn300: {
    name: 'MN300', price: 8000, vmax: 28, accel: 18, grip: 6.8, armor: 135, offroad: 0.7, mass: 1.25, gun: 1.16,
    note: 'Paling kebal dan paling tenang di medan rusak.',
  },
  xlh9145: {
    name: 'XLH 9145', price: 15000, vmax: 31, accel: 20.5, grip: 7.1, armor: 115, offroad: 0.55, mass: 1.05, gun: 1.24,
    note: 'Monster truck lincah dengan akselerasi kuat.',
  },
  spray: {
    name: 'Spray Jet', price: 26000, vmax: 34, accel: 23, grip: 7.6, armor: 125, offroad: 0.45, mass: 0.95, gun: 1.32,
    note: 'Tercepat di jalur kering, tapi rewel di lumpur.',
  },
  batman: {
    name: 'GPT Mobil Batman', price: 20000, vmax: 32.5, accel: 21.5, grip: 7.3, armor: 150, offroad: 0.45, mass: 1.2, gun: 1.32,
    note: 'Lapis baja bertenaga jet. Tahan dihajar, tapi kurang betah di lumpur.',
  },
};
export const CAR_KEYS = Object.keys(CARS);

export const MAX_LEVEL = 3;
// levels: what the part is called from factory state to the last upgrade; gear.js has a model for each
export const UPGRADES = {
  gun: { name: 'Senapan', effect: 'Peluru lebih menyakitkan', levels: ['Senapan tua', 'Laras kembar', 'Gatling', 'Gatling berat'] },
  launcher: { name: 'Peluncur', effect: 'Rudal lebih banyak dan lebih kuat', levels: ['Rel tunggal', 'Tabung kembar', 'Kotak enam', 'Menara rudal'] },
  engine: { name: 'Mesin', effect: 'Laju dan tarikan', levels: ['Mesin bawaan', 'Corong udara', 'Turbo ganda', 'Supercharger'] },
  tire: { name: 'Ban', effect: 'Cengkeraman di semua medan', levels: ['Ban bawaan', 'Ban lumpur', 'Ban beadlock', 'Ban paku'] },
  armor: { name: 'Pelindung', effect: 'Tahan peluru dan benturan', levels: ['Bodi polos', 'Bemper besi', 'Pelat baja', 'Zirah perang'] },
};
export const FACTORY = Object.fromEntries(Object.keys(UPGRADES).map((k) => [k, 0]));

export function upgradeCost(carKey, level) {
  const base = 350 + CARS[carKey].price * 0.09;
  return Math.round((base * (level + 1) ** 1.35) / 50) * 50;
}

export function carStats(carKey, up = {}) {
  const c = CARS[carKey];
  const { gun = 0, launcher = 0, engine = 0, tire = 0, armor = 0 } = up;
  return {
    vmax: c.vmax * (1 + engine * 0.035),
    accel: c.accel * (1 + engine * 0.07),
    grip: c.grip * (1 + tire * 0.08),
    offroad: Math.min(0.9, c.offroad + tire * 0.07),
    armor: c.armor * (1 + armor * 0.18),
    mass: c.mass,
    gun: c.gun * (1 + gun * 0.14),
    launcher: 1 + launcher * 0.12,
    rockets: 1 + launcher,
  };
}
