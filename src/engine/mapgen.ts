import { MAP_SIZES, TRIBES } from './data';
import { Rng } from './rng';
import type { GameSetup, Terrain, Tile } from './types';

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

export function generateMap(setup: GameSetup, rng: Rng): { size: number; tiles: Tile[]; capitals: number[] } {
  const size = MAP_SIZES[setup.mapSize];
  const n = size * size;

  // Smoothed noise gives the elevation; the lowest share becomes water.
  let height = Array.from({ length: n }, () => rng.next());
  for (let pass = 0; pass < 2; pass++) {
    height = height.map((h, i) => {
      const ns = around(i, 1, size);
      return (h * 2 + ns.reduce((s, j) => s + height[j]!, 0)) / (ns.length + 2);
    });
  }
  const level = [...height].sort((a, b) => a - b)[Math.floor(n * WATER[setup.mapType])]!;
  const land = height.map((h) => h >= level);

  // Capitals: spread out by repeatedly taking the farthest candidate.
  const margin = 2;
  const candidates: number[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = xy(i, size);
    if (x >= margin - 1 && y >= margin - 1 && x <= size - margin && y <= size - margin) candidates.push(i);
  }
  rng.shuffle(candidates);
  const capitals: number[] = [];
  const onLand = candidates.filter((i) => land[i]);
  const pool = onLand.length >= setup.players.length * 4 ? onLand : candidates;
  capitals.push(pool[0]!);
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

  const tiles: Tile[] = land.map((isLand, i) => {
    if (!isLand) {
      const coastal = around(i, 1, size).some((j) => land[j]);
      return { t: (coastal ? 'shallow' : 'ocean') as Terrain };
    }
    return { t: 'field' as Terrain };
  });

  // Land terrain and resources follow the nearest capital's tribe.
  for (let i = 0; i < n; i++) {
    const tile = tiles[i]!;
    const owner = capitals.reduce((b, c, p) => (dist(i, c, size) < dist(i, capitals[b]!, size) ? p : b), 0);
    const tribe = TRIBES[setup.players[owner]!.tribe];
    if (tile.t === 'field') {
      const roll = rng.next();
      const m = 0.14 * (tribe.bias.mountain ?? 1);
      const f = 0.28 * (tribe.bias.forest ?? 1);
      tile.t = roll < m ? 'mountain' : roll < m + f ? 'forest' : 'field';
    }
    if (tile.t === 'field' && rng.chance(0.4)) tile.r = rng.chance(0.55) ? 'grain' : 'berries';
    else if (tile.t === 'forest' && rng.chance(0.45)) tile.r = 'game';
    else if (tile.t === 'mountain' && rng.chance(0.5)) tile.r = 'ore';
    else if (tile.t === 'shallow' && rng.chance(0.4)) tile.r = rng.chance(0.75) ? 'shoals' : 'pearls';
    else if (tile.t === 'ocean' && rng.chance(0.08)) tile.r = 'shoals';
  }

  // Each capital starts on open ground with two easy population sources.
  for (const [p, c] of capitals.entries()) {
    tiles[c] = { t: 'field' };
    const near = rng.shuffle(around(c, 1, size).filter((j) => tiles[j]!.t !== 'shallow' && tiles[j]!.t !== 'ocean'));
    const start = TRIBES[setup.players[p]!.tribe].tech;
    const want: Tile = start === 'trapping' ? { t: 'forest', r: 'game' }
      : start === 'delving' ? { t: 'mountain', r: 'ore' }
      : { t: 'field', r: 'berries' };
    for (const j of near.slice(0, 2)) tiles[j] = { ...want };
    if (start === 'netting') {
      for (const j of rng.shuffle(around(c, 1, size)).slice(0, 2)) tiles[j] = { t: 'shallow', r: 'shoals' };
    }
  }

  // Villages and ruins, kept apart from capitals and each other.
  const taken = [...capitals];
  const spots = rng.shuffle(Array.from({ length: n }, (_, i) => i)
    .filter((i) => { const [x, y] = xy(i, size); return x > 0 && y > 0 && x < size - 1 && y < size - 1; }));
  const villages = Math.max(setup.players.length * 2, Math.round(n / 24));
  let placed = 0;
  for (const i of spots) {
    if (placed >= villages) break;
    const tile = tiles[i]!;
    if ((tile.t !== 'field' && tile.t !== 'forest') || taken.some((k) => dist(i, k, size) < 3)) continue;
    tiles[i] = { t: 'field', village: true };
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
