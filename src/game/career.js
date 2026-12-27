// Career rules: money, garage, standings and race offers. Pure data, saved as JSON.
import { CARS, CAR_KEYS, FACTORY, MAX_LEVEL, carStats, upgradeCost } from './cars.js';

export const TIERS = {
  easy: { name: 'Kelas Kampung', prize: [1300, 800, 400, 100], points: [4, 2, 1, 0], laps: 3 },
  medium: { name: 'Kelas Regional', prize: [3400, 2100, 1000, 200], points: [8, 5, 2, 0], laps: 3 },
  hard: { name: 'Kelas Maut', prize: [7000, 4200, 2000, 400], points: [13, 8, 4, 0], laps: 4 },
  final: { name: 'Duel Penghabisan', prize: [20000, 0], points: [30, 0], laps: 4 },
};
export const KILL_BONUS = { easy: 150, medium: 350, hard: 700, final: 0 };
export const DIFFICULTY = {
  santai: { name: 'Santai', skill: -0.18 },
  normal: { name: 'Normal', skill: 0 },
  sadis: { name: 'Sadis', skill: 0.15 },
};
export const EXTRAS = {
  missiles: { name: 'Rudal', price: 400, note: 'Tambahan 3 rudal. Mencari sendiri mobil terdekat di depanmu.' },
  mines: { name: 'Ranjau', price: 200, note: '5 ranjau untuk dijatuhkan ke belakang.' },
  spikes: { name: 'Bemper duri', price: 350, note: 'Tabrakan melukai lawan jauh lebih parah.' },
  rocket: { name: 'Bahan bakar roket', price: 450, note: 'Turbo lebih kencang, tapi mesin ikut terbakar.' },
  sabotage: { name: 'Sabotase', price: 700, note: 'Lawan terkuat mulai dengan mobil setengah rusak.' },
};
export const LOAN = { amount: 2000, repay: 2900, races: 4 };
export const PLAYER_COLOR = '#ffb51f';
export const BOSS = { id: 'boss', name: 'Si Hantu Kawah', car: 'spray', skill: 1, aggression: 0.9, color: '#d9d2ff', up: { gun: 3, launcher: 3, engine: 3, tire: 3, armor: 3 } };

// Drivers from champion to back marker, with the slogan on their tailgate
const RIVALS = [
  ['Baron Tanduk', 'Minggir dulu, baru kenalan'], ['Ratu Karat', 'Cantik itu relatif, menang itu wajib'],
  ['Mbah Knalpot', 'Tua di jalan, muda di tikungan'], ['Kobra Selatan', 'Sekali patuk, dua kali bengkel'],
  ['Sersan Bor', 'Rem cuma saran'], ['Nona Bensin', 'Dekat boleh, nempel jangan'], ['Gareng Baja', 'Pincang asal duluan'],
  ['Tukang Las', 'Hati retak bisa disambung'], ['Dewi Kerikil', 'Kecil-kecil bikin ban bocor'], ['Paman Oli', 'Licin tapi jujur'],
  ['Jago Rawa', 'Berani kotor itu baik'], ['Bang Rantai', 'Putus cinta, bukan rantai'], ['Lintah Pasir', 'Utangmu kutagih di garis finis'],
  ['Codet', 'Jangan tanya bekas apa'], ['Ucup Turbo', 'Pulang malu, tak pulang rindu'], ['Teh Gardan', 'Tanjakan curam, senyum tetap manis'],
  ['Kang Busi', 'Nyala terus walau hujan'], ['Mas Dongkrak', 'Angkat derajat orang tua'], ['Si Bontot', 'Bontot di rumah, bukan di lomba'],
];
export const sloganOf = (id) => (id === 'boss' ? 'Yang lewat, tinggal nama' : RIVALS[Number(id.slice(1))]?.[1] ?? '');
const COLORS = ['#ff5a4a', '#43c7ff', '#7ee04a', '#ff7fd0', '#b58bff', '#38e0b8', '#ff9966', '#e8e8e8'];
const TRACK_ORDER = ['debu', 'rawa', 'pinus', 'tambang', 'beku'];
const TIER_KEYS = ['easy', 'medium', 'hard'];

const pick = (list, random) => list[Math.floor(random() * list.length)];

export function newCareer(name, difficulty = 'normal', random = Math.random) {
  const career = {
    version: 1, name, difficulty, cash: 500, car: 'mn128', up: { ...FACTORY }, hp: 100,
    points: 0, round: 1, extras: {}, loan: null, champion: false, wins: 0, kills: 0,
    drivers: RIVALS.map(([n], i) => {
      const form = 1 - i / (RIVALS.length - 1); // 1 = title holder, 0 = back marker
      return {
        id: `d${i}`, name: n, points: Math.round(2 + 88 * form ** 1.5), skill: 0.12 + form * 0.8,
        aggression: 0.25 + random() * 0.65, color: COLORS[i % COLORS.length],
        car: CAR_KEYS[Math.min(4, Math.floor(form * 4.2 + random() * 0.8))],
      };
    }),
  };
  career.offers = makeOffers(career, random);
  return career;
}

// Careers saved before a part existed start it at factory level
export function revive(career) {
  career.up = { ...FACTORY, ...career.up };
  career.extras ??= {};
  return career;
}

// Everything bolted to the player's car, as gear.js wants it
export const gearOf = (career) => ({ ...career.up, spikes: !!career.extras.spikes, mines: !!career.extras.mines, rocket: !!career.extras.rocket });

export function standings(career) {
  return [...career.drivers, { id: 'player', name: career.name, points: career.points, player: true, car: career.car }]
    .sort((a, b) => b.points - a.points || (b.player ? 1 : 0) - (a.player ? 1 : 0));
}
export const playerRank = (career) => standings(career).findIndex((d) => d.player) + 1;

// Twelve of the drivers sign up each round, three per class from their part of the table
export function makeOffers(career, random = Math.random) {
  const rivals = [...career.drivers].sort((a, b) => a.points - b.points);
  const tracks = [...TRACK_ORDER].sort(() => random() - 0.5);
  const third = rivals.length / 3;
  return TIER_KEYS.map((tier, i) => {
    const pool = rivals.slice(Math.floor(i * third), Math.floor((i + 1) * third)).sort(() => random() - 0.5);
    return { tier, track: tracks[i], rivals: pool.slice(0, 3).map((d) => d.id) };
  });
}

export const finalOpen = (career) => !career.champion && playerRank(career) === 1;
export const repairPrice = (career) => Math.ceil((100 - career.hp) * (3 + CARS[career.car].price / 4000));
export const tradeIn = (career) => {
  const levels = Object.entries(career.up).reduce((sum, [, lvl]) => {
    for (let l = 0; l < lvl; l += 1) sum += upgradeCost(career.car, l);
    return sum;
  }, 0);
  return Math.round(((CARS[career.car].price * 0.6 + levels * 0.4) * (0.5 + career.hp / 200)) / 50) * 50;
};

function pay(career, price) {
  if (career.cash < price) return false;
  career.cash -= price;
  return true;
}

export function buyUpgrade(career, part) {
  const level = career.up[part];
  if (level >= MAX_LEVEL || !pay(career, upgradeCost(career.car, level))) return false;
  career.up[part] += 1;
  return true;
}

// Repairs as much as the player can afford
export function repair(career) {
  const price = repairPrice(career);
  if (!price || !career.cash) return false;
  const share = Math.min(1, career.cash / price);
  career.cash -= Math.round(price * share);
  career.hp = share === 1 ? 100 : career.hp + (100 - career.hp) * share;
  return true;
}

export function buyCar(career, key) {
  if (key === career.car || !pay(career, CARS[key].price - tradeIn(career))) return false;
  Object.assign(career, { car: key, up: { ...FACTORY }, hp: 100 });
  return true;
}

export function buyExtra(career, key) {
  if (career.extras[key] || !pay(career, EXTRAS[key].price)) return false;
  career.extras[key] = true;
  return true;
}

export function takeLoan(career) {
  if (career.loan) return false;
  career.cash += LOAN.amount;
  career.loan = { races: LOAN.races };
  return true;
}
export function repayLoan(career) {
  if (!career.loan || !pay(career, LOAN.repay)) return false;
  career.loan = null;
  return true;
}

// Every lost duel leaves the boss with a little less car and nerve, so the last race cannot stall a career
export const bossWear = (career) => Math.min(5, career.duels ?? 0);

export function makeEntrants(career, offer) {
  const shift = DIFFICULTY[career.difficulty].skill;
  const wear = offer.tier === 'final' ? bossWear(career) : 0;
  const { extras } = career;
  const rivals = offer.tier === 'final' ? [BOSS] : offer.rivals.map((id) => career.drivers.find((d) => d.id === id));
  const best = rivals.reduce((a, b) => (b.skill > a.skill ? b : a));
  const entrants = rivals.map((d) => {
    const level = Math.round(d.skill * 2.4);
    const up = d.up ?? { gun: level, launcher: level, engine: level, tire: level, armor: level };
    return {
      id: d.id, name: d.name, color: d.color, car: d.car, skill: Math.min(1, Math.max(0.05, d.skill + shift)) - wear * 0.08,
      aggression: d.aggression, stats: carStats(d.car, up), gear: { ...up, mines: d.skill > 0.45 },
      mines: d.skill > 0.45 ? 3 : 0, missiles: d.skill > 0.7 ? 2 : d.skill > 0.35 ? 1 : 0, hp: (extras.sabotage && d === best ? 50 : 100) - wear * 8,
    };
  });
  // The player starts from the back of the grid
  entrants.push({
    id: 'player', player: true, name: career.name, color: PLAYER_COLOR, car: career.car, skill: 0.7,
    stats: carStats(career.car, career.up), gear: gearOf(career), hp: career.hp,
    mines: extras.mines ? 5 : 0, missiles: carStats(career.car, career.up).rockets + (extras.missiles ? 3 : 0), spikes: !!extras.spikes, rocket: !!extras.rocket,
  });
  return entrants;
}

// Applies one finished race: order is a list of ids from first to last
export function settleRace(career, offer, { order, wrecked, hp, cash, kills }, random = Math.random) {
  const tier = TIERS[offer.tier];
  const place = order.indexOf('player');
  const report = {
    place: place + 1, wrecked, prize: wrecked ? 0 : tier.prize[place], points: wrecked ? 0 : tier.points[place],
    cash, kills, bounty: kills * KILL_BONUS[offer.tier], rankBefore: playerRank(career), loan: null, champion: false,
  };
  career.cash += report.prize + report.cash + report.bounty;
  career.points += report.points;
  // The crew always patches a wreck up enough to drive again
  career.hp = Math.max(35, Math.round(hp));
  career.kills += kills;
  career.extras = {};
  if (report.place === 1 && !wrecked) career.wins += 1;
  if (offer.tier === 'final') {
    if (report.place === 1 && !wrecked) report.champion = career.champion = true;
    else career.duels = (career.duels ?? 0) + 1;
  } else {
    order.forEach((id, i) => {
      const d = career.drivers.find((r) => r.id === id);
      if (d) d.points += Math.round(tier.points[i] * 0.25);
    });
    // The other two classes run without the player
    for (const other of career.offers) {
      if (other.tier === offer.tier) continue;
      other.rivals.map((id) => career.drivers.find((d) => d.id === id))
        .sort((a, b) => b.skill + random() * 0.4 - a.skill - random() * 0.4)
        .forEach((d, i) => { d.points += Math.round(TIERS[other.tier].points[i] * 0.2); });
    }
  }
  if (career.loan) {
    career.loan.races -= 1;
    if (career.loan.races <= 0) {
      report.loan = career.cash >= LOAN.repay ? 'paid' : 'beaten';
      if (report.loan === 'paid') career.cash -= LOAN.repay;
      else {
        career.cash = 0;
        career.hp = Math.min(career.hp, 25);
      }
      career.loan = null;
    }
  }
  career.round += 1;
  career.offers = makeOffers(career, random);
  report.rank = playerRank(career);
  return report;
}
