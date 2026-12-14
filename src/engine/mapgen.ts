import { MAP_SIZES, TRIBES } from './data';
import { Rng } from './rng';
import type { GameSetup, Resource, TechId, Terrain, Tile } from './types';

export const xy = (i: number, size: number): [number, number] => [i % size, Math.floor(i / size)];
export const dist = (a: number, b: number, size: number): number => {
  const [ax, ay] = xy(a, size);
  const [bx, by] = xy(b, size);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
};
export function around(i: number, r: number, size: number, self = false): number[] {
  const [x, y] = xy(i, size);
  const out: number[] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx;
      const ny = y + dy;
      if ((!self && !dx && !dy) || nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      out.push(ny * size + nx);
    }
  }
  return out;
}

const WATER = { dry: 0.05, lakes: 0.22, continents: 0.42, archipelago: 0.6 } as const;

type Zone = 'temperate' | 'desert' | 'snow' | 'marsh' | 'highland';
/** Share of the map each climate gives to each kind of region. */
const CLIMATES: Record<GameSetup['climate'], Partial<Record<Zone, number>>> = {
  mixed: { snow: 0.17, temperate: 0.32, highland: 0.15, marsh: 0.15, desert: 0.21 },
  temperate: { temperate: 0.8, highland: 0.12, marsh: 0.08 },
  arid: { desert: 0.62, highland: 0.2, temperate: 0.18 },
  frozen: { snow: 0.68, highland: 0.14, temperate: 0.18 },
  wetlands: { marsh: 0.56, temperate: 0.34, highland: 0.1 },
};
const ZONES: Record<Zone, [Terrain, number][]> = {
  temperate: [['field', 0.55], ['forest', 0.3], ['mountain', 0.11], ['hills', 0.04]],
  desert: [['desert', 0.76], ['hills', 0.13], ['mountain', 0.06], ['field', 0.05]],
  snow: [['snow', 0.68], ['forest', 0.17], ['mountain', 0.15]],
  marsh: [['marsh', 0.62], ['forest', 0.2], ['field', 0.18]],
  highland: [['hills', 0.55], ['mountain', 0.25], ['field', 0.12], ['forest', 0.08]],
};
const RESOURCES: Partial<Record<Terrain, [Resource, number][]>> = {
  field: [['grain', 0.22], ['berries', 0.18]],
  forest: [['game', 0.45]],
  mountain: [['ore', 0.5]],
  hills: [['stone', 0.35], ['ore', 0.15]],
  desert: [['spice', 0.3]],
  marsh: [['reeds', 0.4]],
  snow: [['furs', 0.32]],
  shallow: [['shoals', 0.3], ['pearls', 0.1]],
  ocean: [['shoals', 0.08]],
};
const START_RESOURCE: Partial<Record<TechId, Tile>> = {
  trapping: { t: 'forest', r: 'game' }, delving: { t: 'mountain', r: 'ore' },
};

function smooth(values: number[], size: number, passes: number): number[] {
  for (let pass = 0; pass < passes; pass++) {
    values = values.map((v, i) => {
      const ns = around(i, 1, size);
      return (v * 2 + ns.reduce((s, j) => s + values[j]!, 0)) / (ns.length + 2);
    });
  }
  return values;
}

export function generateMap(setup: GameSetup, rng: Rng): { size: number; tiles: Tile[]; capitals: number[] } {
  const size = MAP_SIZES[setup.mapSize];
  const n = size * size;
  const all = Array.from({ length: n }, (_, i) => i);

  // Smoothed noise gives the elevation; the lowest share becomes water.
  const height = smooth(all.map(() => rng.next()), size, 2);
  const level = [...height].sort((a, b) => a - b)[Math.floor(n * WATER[setup.mapType])]!;
  const land = height.map((h) => h >= level);

  // Capitals: spread out by repeatedly taking the farthest candidate.
  const candidates = rng.shuffle(all.filter((i) => {
    const [x, y] = xy(i, size);
    return x >= 1 && y >= 1 && x <= size - 2 && y <= size - 2;
  }));
  const onLand = candidates.filter((i) => land[i]);
  const pool = onLand.length >= setup.players.length * 4 ? onLand : candidates;
  const capitals = [pool[0]!];
  while (capitals.length < setup.players.length) {
    let best = pool[0]!;
    let score = -1;
    for (const c of pool) {
      const d = Math.min(...capitals.map((k) => dist(c, k, size))) + rng.next() * 0.5;
      if (d > score) { score = d; best = c; }
    }
    capitals.push(best);
  }
  for (const c of capitals) {
    land[c] = true;
    for (const j of around(c, 1, size)) if (rng.chance(0.8)) land[j] = true;
  }

  // A second, smoother noise field carves the land into climate regions.
  const region = smooth(all.map(() => rng.next()), size, 4);
  const rank = new Array<number>(n);
  all.slice().sort((a, b) => region[a]! - region[b]!).forEach((i, order) => { rank[i] = order / n; });
  const zones = Object.entries(CLIMATES[setup.climate]) as [Zone, number][];
  const zoneOf = (i: number) => {
    let sum = 0;
    for (const [zone, share] of zones) if (rank[i]! < (sum += share)) return zone;
    return zones[zones.length - 1]![0];
  };

  const tiles: Tile[] = all.map((i) => {
    if (!land[i]) {
      const coastal = around(i, 1, size).some((j) => land[j]);
      return { t: (coastal ? 'shallow' : 'ocean') as Terrain };
    }
    // Terrain follows the region, nudged by the nearest tribe's tastes and homeland.
    const near = capitals.reduce((b, c, p) => (dist(i, c, size) < dist(i, capitals[b]!, size) ? p : b), 0);
    const tribe = TRIBES[setup.players[near]!.tribe];
    if (tribe.home && dist(i, capitals[near]!, size) <= 3 && rng.chance(0.55)) return { t: tribe.home };
    return { t: rng.weighted(ZONES[zoneOf(i)].map(([t, w]) => [t, w * (tribe.bias[t] ?? 1)] as const)) };
  });
  for (const tile of tiles) {
    let roll = rng.next();
    for (const [resource, share] of RESOURCES[tile.t] ?? []) {
      if ((roll -= share) < 0) { tile.r = resource; break; }
    }
  }

  // Each capital starts on open ground with two easy population sources.
  for (const [p, c] of capitals.entries()) {
    const tribe = TRIBES[setup.players[p]!.tribe];
    tiles[c] = { t: tribe.home === 'desert' || tribe.home === 'snow' ? tribe.home : 'field' };
    const near = rng.shuffle(around(c, 1, size).filter((j) => tiles[j]!.t !== 'shallow' && tiles[j]!.t !== 'ocean'));
    const want = START_RESOURCE[tribe.tech] ?? { t: 'field', r: 'berries' };
    for (const j of near.slice(0, 2)) tiles[j] = { ...want };
    if (tribe.tech === 'netting') {
      for (const j of rng.shuffle(around(c, 1, size)).slice(0, 2)) tiles[j] = { t: 'shallow', r: 'shoals' };
    }
  }

  // Villages and ruins, kept apart from capitals and each other.
  const taken = [...capitals];
  const spots = rng.shuffle(all.filter((i) => { const [x, y] = xy(i, size); return x > 0 && y > 0 && x < size - 1 && y < size - 1; }));
  const villages = Math.max(setup.players.length * 2, Math.round(n / 24));
  let placed = 0;
  for (const i of spots) {
    if (placed >= villages) break;
    const t = tiles[i]!.t;
    if (t === 'mountain' || t === 'shallow' || t === 'ocean' || taken.some((k) => dist(i, k, size) < 3)) continue;
    tiles[i] = { t: t === 'desert' || t === 'snow' ? t : 'field', village: true };
    taken.push(i);
    placed++;
  }
  let ruins = Math.round(n / 40);
  for (const i of spots) {
    if (ruins <= 0) break;
    const tile = tiles[i]!;
    if (tile.village || tile.r || taken.some((k) => dist(i, k, size) < 2)) continue;
    tile.ruin = true;
    taken.push(i);
    ruins--;
  }
  return { size, tiles, capitals };
}
