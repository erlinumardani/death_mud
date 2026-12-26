// The seven states of a car's body. Race rules, visuals, sound and screens all read them from here.
// note is said during a race, shop describes the parked car in the garage
export const STAGES = [
  { from: 100, name: 'Mulus', note: 'Bodi masih utuh', shop: 'Bodi mulus.' },
  { from: 85, name: 'Lecet', note: 'Cat tergores dan penyok kecil', shop: 'Cat tergores dan ada penyok kecil.' },
  { from: 70, name: 'Penyok', note: 'Panel lepas, satu lampu mati', shop: 'Ada panel lepas dan satu lampu mati.' },
  { from: 55, name: 'Berasap', note: 'Radiator bocor, uap keluar dari kap', shop: 'Radiator bocor dan suspensi turun.' },
  { from: 40, name: 'Pincang', note: 'Oli bocor, mesin tersendat', shop: 'Roda bengkok, oli bocor, mesin tersendat.' },
  { from: 25, name: 'Terbakar', note: 'Ruang mesin terbakar!', shop: 'Ruang mesin hangus bekas api.' },
  { from: 12, name: 'Sekarat', note: 'Satu benturan lagi dan tamat!', shop: 'Nyaris jadi besi tua.' },
];
export const LAST = STAGES.length - 1;

// 0 (as new) .. 6 (about to blow up)
export function stageOf(hp) {
  let s = 0;
  while (s < LAST && hp <= STAGES[s + 1].from) s += 1;
  return s;
}

// What falls off, in this order. The places on the models are in vehicles.js.
export const PARTS = {
  mn128: ['Bumper depan', 'Rak atap', 'Ban serep'],
  mn212: ['Bumper depan', 'Panel atap', 'Ban serep'],
  mn300: ['Bumper depan', 'Atap', 'Ban serep'],
  xlh9145: ['Lampu sorot depan', 'Rel bak', 'Sayap samping'],
  batman: ['Bumper depan', 'Sayap belakang', 'Turbin jet'],
  spray: ['Lampu atap', 'Atap', 'Turbin belakang'],
};

// How many body parts are gone at each stage
export const PARTS_LOST = [0, 0, 1, 2, 3, 3, 3];
