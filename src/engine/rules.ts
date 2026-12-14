import { AGES, ageOf, BUILDINGS, MONUMENTS, REWARDS, TECHS, TRIBES, TURN_LIMIT, UNITS } from './data';
import { around, dist, generateMap } from './mapgen';
import { Rng } from './rng';
import type {
  Action, BuildKind, Building, City, GameEvent, GameSetup, GameState, Monument, Player, Reward,
  Resource, TechId, TerraKind, Terrain, Tile, Unit, UnitType,
} from './types';

export const clone = <T>(v: T): T => structuredClone(v);
const has = (p: Player, t: TechId) => p.techs.includes(t);
export const skill = (u: Unit, s: (typeof UNITS)[UnitType]['skills'][number]) => UNITS[u.type].skills.includes(s);
export const maxHp = (u: Unit) => (u.type === 'ferry' && u.cargo ? UNITS[u.cargo].hp : UNITS[u.type].hp) + (u.veteran ? 5 : 0) + (u.bonus ?? 0);
export const unitAt = (s: GameState, i: number) => s.units.find((u) => u.at === i);
export const cityAt = (s: GameState, i: number) => s.cities.find((c) => c.at === i);
export const cityById = (s: GameState, id: number | undefined) => s.cities.find((c) => c.id === id);
export const ownerOf = (s: GameState, i: number): number | null => cityById(s, s.tiles[i]!.city)?.owner ?? null;
export const isWater = (t: Tile) => t.t === 'shallow' || t.t === 'ocean';
export const atPeace = (s: GameState, a: number, b: number) => s.players[a]!.peace.includes(b);
const hostile = (s: GameState, a: number, b: number) => a !== b && !atPeace(s, a, b);

// ---------- setup ----------
export function newGame(setup: GameSetup): GameState {
  const rng = new Rng(setup.seed);
  const map = generateMap(setup, rng);
  const s: GameState = {
    setup, rng: rng.state, turn: 1, current: 0, size: map.size, tiles: map.tiles,
    players: setup.players.map((p, id) => ({
      id, tribe: p.tribe, name: p.name, bot: p.bot, alive: true, coins: 5 + (TRIBES[p.tribe].coins ?? 0), techs: [TRIBES[p.tribe].tech],
      kills: 0, peace: [], offers: [], embassy: [],
      peaceTurns: 0, monuments: [],
    })),
    units: [], cities: [], nextId: 1, over: false, winner: null,
  };
  for (const p of s.players) {
    const city = makeCity(s, map.capitals[p.id]!, p.id, p.id);
    const extra = TRIBES[p.tribe].extra?.[0];
    spawn(s, extra ?? replaced(p, 'militia'), p.id, city.at, city.id, false);
  }
  return s;
}

export const replaced = (p: Player, type: UnitType): UnitType => TRIBES[p.tribe].replaces?.[type] ?? type;

function makeCity(s: GameState, at: number, owner: number, capitalOf: number): City {
  const tribe = TRIBES[s.players[owner]!.tribe];
  const count = s.cities.filter((c) => c.owner === owner).length;
  const city: City = {
    id: s.nextId++, name: tribe.cities[count % tribe.cities.length]!, owner, at, capitalOf, level: 1, pop: 0,
    radius: 1, wall: false, workshop: false, parks: 0, linked: false, pending: [],
  };
  s.cities.push(city);
  const tile = s.tiles[at]!;
  tile.village = false;
  tile.ruin = false;
  delete tile.r;
  claim(s, city);
  return city;
}

function claim(s: GameState, city: City) {
  for (const i of around(city.at, city.radius, s.size, true)) {
    const tile = s.tiles[i]!;
    if (tile.city === undefined || i === city.at) tile.city = city.id;
  }
}

function spawn(s: GameState, type: UnitType, owner: number, at: number, home: number | null, done: boolean): Unit {
  const unit: Unit = {
    id: s.nextId++, type, owner, at, hp: UNITS[type].hp, kills: 0, veteran: false, home,
    moved: done, attacked: done, done,
  };
  const p = s.players[owner]!;
  const bonus = (TRIBES[p.tribe].hp ?? 0) + (ageOf(p.techs.length) >= 3 ? 3 : 0);
  if (bonus) { unit.bonus = bonus; unit.hp += bonus; }
  s.units.push(unit);
  return unit;
}

// ---------- movement ----------
interface Step { cost: number; path: number[] }

export function moveRange(s: GameState, u: Unit): number {
  const p = s.players[u.owner]!;
  const onNetwork = !!(s.tiles[u.at]!.road || cityAt(s, u.at));
  return UNITS[u.type].move
    + (skill(u, 'naval') && has(p, 'seamanship') ? 1 : 0)
    + (!skill(u, 'naval') && !skill(u, 'fly') && onNetwork && has(p, 'logistics') ? 1 : 0)
    + (s.tiles[u.at]!.t === 'desert' && has(p, 'wayfinding') ? 1 : 0);
}

const isNative = (p: Player, t: Terrain) => TRIBES[p.tribe].native === t;
/** Rough ground ends a unit's move unless the tribe knows it. */
function slows(p: Player, t: Terrain): boolean {
  if (isNative(p, t)) return false;
  if (t === 'forest') return !has(p, 'wildbond');
  if (t === 'hills' || t === 'snow') return !has(p, 'mountaineering');
  if (t === 'marsh') return !has(p, 'drainage');
  return t === 'mountain';
}

/** Reachable destinations for a unit this turn, with the path to each. */
export function moveTargets(s: GameState, u: Unit): Map<number, number[]> {
  const out = new Map<number, number[]>();
  if (u.owner !== s.current || u.moved || s.over) return out;
  const p = s.players[u.owner]!;
  const fly = skill(u, 'fly');
  const naval = skill(u, 'naval');
  const sneaks = fly || skill(u, 'stealth');
  const reach = moveRange(s, u);
  const best = new Map<number, Step>([[u.at, { cost: 0, path: [] }]]);
  const queue = [u.at];
  while (queue.length) {
    const from = queue.shift()!;
    const cur = best.get(from)!;
    if (cur.cost >= reach) continue;
    const a = s.tiles[from]!;
    for (const to of around(from, 1, s.size)) {
      const b = s.tiles[to]!;
      const other = unitAt(s, to);
      if (other && hostile(s, u.owner, other.owner)) continue;
      const owner = ownerOf(s, to);
      const friendly = owner === null || owner === u.owner;
      const roadStep = (a.road || cityAt(s, from)) && (b.road || cityAt(s, to)) && friendly;
      let cost = roadStep || b.bridge ? 0.5 : 1;
      let stop = false;
      if (fly) {
        cost = 1;
      } else if (naval) {
        if (isWater(b)) {
          if (b.t === 'ocean' && !has(p, 'navigation')) continue;
        } else stop = true; // landing ends the move
      } else if (isWater(b) && !b.bridge) {
        const embark = b.b === 'harbor' && owner === u.owner;
        if (skill(u, 'amphibious') && b.t === 'shallow') stop = !embark;
        else if (embark) stop = true;
        else continue;
      } else {
        if (b.t === 'mountain' && !has(p, 'delving')) continue;
        if (b.t === 'mountain' || (!roadStep && slows(p, b.t))) stop = true;
      }
      if (!sneaks && around(to, 1, s.size).some((j) => {
        const e = unitAt(s, j);
        return e && hostile(s, u.owner, e.owner);
      })) stop = true;
      const total = stop ? Math.max(reach, cur.cost + cost) : cur.cost + cost;
      const known = best.get(to);
      if (known && known.cost <= total) continue;
      best.set(to, { cost: total, path: [...cur.path, to] });
      queue.push(to);
    }
  }
  for (const [to, step] of best) if (to !== u.at && !unitAt(s, to)) out.set(to, step.path);
  return out;
}

// ---------- combat ----------
export function defenceBonus(s: GameState, u: Unit): number {
  const tile = s.tiles[u.at]!;
  const p = s.players[u.owner]!;
  const city = cityAt(s, u.at);
  if (city && city.owner === u.owner && skill(u, 'fortify')) return (city.wall ? 3 : 1.5) + (has(p, 'masonry') ? 1 : 0);
  if (tile.t === 'mountain' && has(p, 'fortification')) return 1.5;
  if (isNative(p, tile.t)) return 1.5;
  if (tile.t === 'hills') return 1.3;
  if (tile.t === 'marsh' && !has(p, 'drainage')) return 0.75;
  if (tile.t === 'forest' && has(p, 'shadecraft')) return 1.5;
  if (isWater(tile) && has(p, 'netting')) return 1.5;
  return 1;
}

export function attackOf(s: GameState, u: Unit): number {
  const p = s.players[u.owner]!;
  const naval = skill(u, 'naval');
  return UNITS[u.type].atk
    + (naval && has(p, 'admiralty') ? 1 : 0)
    + (s.tiles[u.at]!.t === 'forest' && has(p, 'tracking') ? 1 : 0)
    + (!naval && UNITS[u.type].range === 1 && has(p, 'drill') ? 0.5 : 0);
}
export const attackRange = (s: GameState, u: Unit) =>
  UNITS[u.type].range + (skill(u, 'naval') && UNITS[u.type].atk > 0 && has(s.players[u.owner]!, 'cartography') ? 1 : 0);

export function preview(s: GameState, a: Unit, d: Unit): { dmg: number; ret: number } {
  const atk = attackOf(s, a);
  const def = UNITS[d.type].def;
  const af = atk * (a.hp / maxHp(a));
  const df = def * (d.hp / maxHp(d)) * defenceBonus(s, d);
  const total = af + df || 1;
  const dmg = Math.max(1, Math.round((af / total) * atk * 4.6));
  const canRet = dmg < d.hp && !skill(d, 'noRetaliate') && !skill(a, 'noRetaliate') && UNITS[d.type].atk > 0
    && dist(a.at, d.at, s.size) <= attackRange(s, d);
  return { dmg, ret: canRet ? Math.round((df / total) * def * 4.4) : 0 };
}

export function attackTargets(s: GameState, u: Unit): number[] {
  if (u.owner !== s.current || u.attacked || !UNITS[u.type].atk || s.over) return [];
  if (u.moved && !skill(u, 'dash')) return [];
  const range = attackRange(s, u);
  return s.units
    .filter((e) => hostile(s, u.owner, e.owner) && dist(u.at, e.at, s.size) <= range)
    .filter((e) => !skill(e, 'stealth') || dist(u.at, e.at, s.size) <= 1)
    .map((e) => e.at);
}

// ---------- economy ----------
export function techCost(s: GameState, player: number, tech: TechId): number {
  const cities = s.cities.filter((c) => c.owner === player).length;
  const tier = TECHS[tech].tier;
  const libraries = s.tiles.filter((t) => t.b === 'library' && cityById(s, t.city)?.owner === player).length;
  const base = 4 + tier * Math.max(1, cities) + (tier >= 4 ? (tier - 3) * 6 : 0);
  return Math.ceil(base * (1 - Math.min(4, libraries) * 0.1) * (1 - (TRIBES[s.players[player]!.tribe].cheapTech ?? 0)));
}
export const buildCost = (s: GameState, kind: BuildKind) =>
  Math.max(1, BUILDINGS[kind].cost - (has(s.players[s.current]!, 'engineering') ? 2 : 0));
export const harvestCost = (s: GameState) => {
  const p = s.players[s.current]!;
  return has(p, 'husbandry') || TRIBES[p.tribe].harvest === 1 ? 1 : 2;
};
export const canResearch = (s: GameState, tech: TechId) => {
  const p = s.players[s.current]!;
  return !has(p, tech) && TECHS[tech].needs.every((n) => has(p, n)) && p.coins >= techCost(s, p.id, tech);
};

export function income(s: GameState, player: number): number {
  const p = s.players[player]!;
  let total = 0;
  for (const c of s.cities) {
    if (c.owner !== player) continue;
    const squatter = unitAt(s, c.at);
    if (squatter && hostile(s, player, squatter.owner)) continue;
    total += c.level + (c.capitalOf === player ? 1 : 0) + (c.workshop ? 1 : 0) + c.parks;
  }
  total += Object.values(incomeExtras(s, player)).reduce((a, b) => a + b, 0);
  total += 2 * p.embassy.filter((q) => atPeace(s, player, q)).length;
  if (p.bot) total += { easy: -1, normal: 0, hard: 2, brutal: 5 }[s.setup.difficulty];
  return Math.max(0, total);
}

/** Income from tiles, techs and the current age, by source. */
export function incomeExtras(s: GameState, player: number): Record<string, number> {
  const p = s.players[player]!;
  const mine = s.tiles.filter((t) => cityById(s, t.city)?.owner === player);
  const count = (f: (t: Tile) => boolean) => mine.filter(f).length;
  const age = ageOf(p.techs.length);
  return {
    Markets: mine.reduce((n, t) => n + (t.b === 'market' ? t.level ?? 0 : 0), 0),
    Libraries: count((t) => t.b === 'library'),
    Irrigation: has(p, 'irrigation') ? count((t) => t.b === 'farm') : 0,
    'Deep mining': has(p, 'deepmining') ? count((t) => t.b === 'mine') : 0,
    Stewardship: has(p, 'stewardship') ? Math.floor(count((t) => t.t === 'forest') / 3) : 0,
    Banking: has(p, 'banking') ? Math.min(5, Math.floor(p.coins / 10)) : 0,
    Sovereignty: has(p, 'sovereignty') ? s.cities.filter((c) => c.owner === player).length : 0,
    Forestry: has(p, 'forestry') ? count((t) => t.b === 'lumberCamp') : 0,
    Lighthouses: has(p, 'lighthouses') ? count((t) => t.b === 'harbor') : 0,
    Caravans: has(p, 'caravans') ? s.cities.filter((c) => c.owner === player && c.linked).length : 0,
    Taxation: has(p, 'taxation') ? s.cities.filter((c) => c.owner === player && c.level >= 3).length : 0,
    Festivals: has(p, 'festivals') ? count((t) => t.b === 'shrine') + s.cities.reduce((n, c) => n + (c.owner === player ? c.parks : 0), 0) : 0,
    Tribe: (TRIBES[p.tribe].mineCoin ? count((t) => t.b === 'mine') : 0) + (TRIBES[p.tribe].harborCoin ? count((t) => t.b === 'harbor') : 0),
    Age: (age >= 1 ? 1 : 0) + (age >= 4 ? 3 : 0),
  };
}

export function score(s: GameState, player: number): number {
  const p = s.players[player]!;
  const cities = s.cities.filter((c) => c.owner === player);
  return s.tiles.filter((t) => cityById(s, t.city)?.owner === player).length * 20
    + cities.reduce((n, c) => n + 100 + c.level * 50 + c.parks * 250, 0)
    + p.techs.reduce((n, t) => n + TECHS[t].tier * 100, 0)
    + s.units.filter((u) => u.owner === player).reduce((n, u) => n + UNITS[u.type].cost * 5, 0)
    + p.kills * 40
    + p.monuments.length * 400
    + s.tiles.filter((t) => t.b === 'shrine' && cityById(s, t.city)?.owner === player).length * 100;
}

export const unitCount = (s: GameState, cityId: number) => s.units.filter((u) => u.home === cityId).length;
export const unitCap = (s: GameState, city: City) => city.level + 1 + (TRIBES[s.players[city.owner]!.tribe].capacity ?? 0);

export function trainable(s: GameState, city: City): UnitType[] {
  const p = s.players[city.owner]!;
  const base: UnitType[] = ['militia', 'bowman', 'longbow', 'outrider', 'shieldbearer', 'blademaster', 'lancer', 'warden', 'ballista', 'grenadier', 'shade', 'mender', 'settler', 'paragon'];
  const list = base.filter((t) => !UNITS[t].tech || has(p, UNITS[t].tech!)).map((t) => replaced(p, t));
  return [...list, ...(TRIBES[p.tribe].extra ?? [])];
}

export function canTrain(s: GameState, city: City, kind: UnitType): boolean {
  const p = s.players[s.current]!;
  return city.owner === p.id && !unitAt(s, city.at) && unitCount(s, city.id) < unitCap(s, city)
    && p.coins >= UNITS[kind].cost && trainable(s, city).includes(kind);
}

// ---------- tile actions ----------
const HARVEST: Partial<Record<Resource, TechId>> = {
  berries: 'foraging', game: 'trapping', shoals: 'netting', reeds: 'herbalism', furs: 'furtrade', spice: 'husbandry',
};

const workable = (s: GameState, at: number) => {
  const e = unitAt(s, at);
  return ownerOf(s, at) === s.current && !(e && hostile(s, s.current, e.owner));
};

export function canHarvest(s: GameState, at: number): boolean {
  const t = s.tiles[at]!;
  const p = s.players[s.current]!;
  const tech = t.r && HARVEST[t.r];
  return !!tech && !t.b && workable(s, at) && has(p, tech) && p.coins >= harvestCost(s);
}

const BOOSTS: Partial<Record<Building, Building[]>> = {
  granary: ['farm', 'orchard', 'plantation', 'stiltFarm'], sawmill: ['lumberCamp', 'trapperPost'], forge: ['mine', 'quarry'], market: ['granary', 'sawmill', 'forge', 'harbor'],
};

const adjacentLevel = (s: GameState, at: number, kind: Building) =>
  around(at, 1, s.size).reduce((n, j) => {
    const t = s.tiles[j]!;
    return n + (t.b && BOOSTS[kind]!.includes(t.b) ? (kind === 'market' ? Math.max(1, t.level ?? 1) : 1) : 0);
  }, 0);

export function canBuild(s: GameState, at: number, kind: BuildKind): boolean {
  const t = s.tiles[at]!;
  const p = s.players[s.current]!;
  const def = BUILDINGS[kind];
  if (!has(p, def.tech) || p.coins < buildCost(s, kind) || !def.on.includes(t.t) || cityAt(s, at) || t.village || t.ruin) return false;
  if (kind === 'road' || kind === 'bridge') {
    const owner = ownerOf(s, at);
    if (t.road || t.bridge || (owner !== null && owner !== p.id)) return false;
    if (kind === 'road') return owner === p.id || around(at, 1, s.size).some((j) => s.tiles[j]!.road || cityAt(s, j)?.owner === p.id);
    return around(at, 1, s.size).filter((j) => !isWater(s.tiles[j]!)).length >= 2;
  }
  if (!workable(s, at) || t.b || t.monument) return false;
  if (def.needs && t.r !== def.needs) return false;
  if (kind === 'library' && (t.r || s.tiles.some((o) => o.city === t.city && o.b === 'library'))) return false;
  if (BOOSTS[kind]) {
    if (t.r) return false;
    if (s.tiles.some((o) => o.city === t.city && o.b === kind)) return false;
    if (!adjacentLevel(s, at, kind)) return false;
  }
  return true;
}

export function canTerraform(s: GameState, at: number, kind: TerraKind): boolean {
  const t = s.tiles[at]!;
  const p = s.players[s.current]!;
  if (!workable(s, at) || t.b || t.road || cityAt(s, at) || t.monument) return false;
  if (kind === 'clear') return t.t === 'forest' && has(p, 'woodcraft');
  if (kind === 'burn') return t.t === 'forest' && has(p, 'wildbond') && p.coins >= 5;
  return t.t === 'field' && !t.r && !t.village && !t.ruin && has(p, 'shadecraft') && p.coins >= 5;
}

export function monumentReady(s: GameState, player: number, m: Monument): boolean {
  const p = s.players[player]!;
  if (p.monuments.includes(m)) return false;
  const mine = s.cities.filter((c) => c.owner === player);
  switch (m) {
    case 'hallOfArms': return p.kills >= 10;
    case 'crownSpire': return mine.some((c) => c.level >= 5);
    case 'pillarOfAccord': return p.peaceTurns >= 5;
    case 'wayfarersArch': return mine.filter((c) => c.linked && c.capitalOf !== player).length >= 4;
    case 'silverGate': return p.coins >= 80;
  }
}

export const canMonument = (s: GameState, at: number, m: Monument) => {
  const t = s.tiles[at]!;
  return (t.t === 'field' || t.t === 'desert' || t.t === 'snow') && !t.b && !t.r && !t.monument && !cityAt(s, at) && !t.village && !t.ruin
    && workable(s, at) && monumentReady(s, s.current, m);
};

function addPop(s: GameState, city: City, amount: number, events: GameEvent[]) {
  if (amount <= 0) return;
  city.pop += amount;
  events.push({ k: 'float', at: city.at, text: `+${amount}` });
  while (city.pop >= city.level + 1) {
    city.pop -= city.level + 1;
    city.level++;
    city.pending.push(city.level);
    events.push({ k: 'sound', name: 'levelup' }, { k: 'fx', at: city.at, fx: 'levelup' });
  }
}

export function rewardOptions(level: number): [Reward, Reward] {
  return level === 2 ? ['workshop', 'levy'] : level === 3 ? ['rampart', 'treasury']
    : level === 4 ? ['bloom', 'borderGrowth'] : ['park', 'colossus'];
}

/** Raise adjacency buildings whose neighbours changed. */
function refreshBoosts(s: GameState, events: GameEvent[]) {
  s.tiles.forEach((t, i) => {
    if (!t.b || !BOOSTS[t.b]) return;
    const next = t.b === 'market' ? Math.min(8, adjacentLevel(s, i, t.b)) : adjacentLevel(s, i, t.b) * (t.b === 'forge' ? 2 : 1);
    const gain = next - (t.level ?? 0);
    if (gain <= 0) return;
    t.level = next;
    const city = cityById(s, t.city);
    if (city && t.b !== 'market') addPop(s, city, gain, events);
  });
}

/** A city joined to its capital by roads or harbours gains population once. */
function refreshLinks(s: GameState, player: number, events: GameEvent[]) {
  const capital = s.cities.find((c) => c.capitalOf === player && c.owner === player);
  if (!capital) return;
  const seen = new Set([capital.at]);
  const queue = [capital.at];
  const node = (i: number) => {
    const t = s.tiles[i]!;
    const own = ownerOf(s, i);
    if (own !== null && own !== player) return false;
    return !!(t.road || t.bridge || cityAt(s, i) || t.b === 'harbor');
  };
  while (queue.length) {
    const from = queue.shift()!;
    const next = around(from, 1, s.size).filter(node);
    if (s.tiles[from]!.b === 'harbor') next.push(...around(from, 5, s.size).filter((j) => s.tiles[j]!.b === 'harbor' && node(j)));
    for (const j of next) if (!seen.has(j)) { seen.add(j); queue.push(j); }
  }
  for (const c of s.cities) {
    if (c.owner !== player || c === capital || c.linked || !seen.has(c.at)) continue;
    c.linked = true;
    addPop(s, c, 1, events);
    addPop(s, capital, 1, events);
  }
}

// ---------- unit actions ----------
const fresh = (s: GameState, u: Unit) => u.owner === s.current && !u.moved && !u.attacked && !u.done;

export function canCapture(s: GameState, u: Unit): boolean {
  const city = cityAt(s, u.at);
  return fresh(s, u) && !skill(u, 'stiff') && !skill(u, 'naval')
    && (!!s.tiles[u.at]!.village || (!!city && hostile(s, u.owner, city.owner)));
}
export const canRuin = (s: GameState, u: Unit) => fresh(s, u) && !!s.tiles[u.at]!.ruin;
export const canRecover = (s: GameState, u: Unit) => fresh(s, u) && u.hp < maxHp(u);
export const canMend = (s: GameState, u: Unit) =>
  u.owner === s.current && !u.done && skill(u, 'heal') && !u.attacked
  && around(u.at, 1, s.size).some((j) => { const o = unitAt(s, j); return o && o.owner === u.owner && o.hp < maxHp(o); });
export const canFound = (s: GameState, u: Unit) => {
  const t = s.tiles[u.at]!;
  return fresh(s, u) && skill(u, 'settle') && !['forest', 'mountain', 'marsh', 'shallow', 'ocean'].includes(t.t) && !t.ruin && !t.b && !t.monument
    && s.cities.every((c) => dist(c.at, u.at, s.size) >= 3);
};
export const upgradeCost = (s: GameState, player: number, next: UnitType) =>
  Math.ceil(UNITS[next].cost / (has(s.players[player]!, 'shipwrights') ? 2 : 1));
export function upgradeTarget(s: GameState, u: Unit): UnitType | null {
  const p = s.players[u.owner]!;
  if (!fresh(s, u) || ownerOf(s, u.at) !== u.owner) return null;
  const next = u.type === 'ferry' ? replaced(p, 'skiff') : (u.type === 'skiff' || u.type === 'reedSkiff' || u.type === 'corsair') ? 'dreadhull' : null;
  if (!next || !has(p, UNITS[next].tech!) || p.coins < upgradeCost(s, u.owner, next)) return null;
  return next;
}

function removeUnit(s: GameState, u: Unit, events: GameEvent[]) {
  s.units = s.units.filter((x) => x !== u);
  events.push({ k: 'die', at: u.at, unit: u.id, type: u.type, owner: u.owner });
}

function credit(s: GameState, u: Unit) {
  u.kills++;
  s.players[u.owner]!.kills++;
}

function placeUnit(s: GameState, u: Unit, to: number, path: number[], events: GameEvent[]) {
  const from = u.at;
  const tile = s.tiles[to]!;
  u.at = to;
  events.push({ k: 'move', unit: u.id, from, path });
  if (skill(u, 'fly')) return;
  if (skill(u, 'naval') && !isWater(tile)) {
    u.type = u.cargo ?? 'militia';
    delete u.cargo;
    u.hp = Math.min(u.hp, maxHp(u));
    u.done = true;
    u.attacked = true;
  } else if (!skill(u, 'naval') && tile.b === 'harbor' && ownerOf(s, to) === u.owner && !tile.bridge) {
    u.cargo = u.type;
    u.type = 'ferry';
    u.done = true;
    u.attacked = true;
  }
}

function eliminate(s: GameState, events: GameEvent[]) {
  for (const p of s.players) {
    if (!p.alive || s.cities.some((c) => c.owner === p.id)) continue;
    p.alive = false;
    s.units = s.units.filter((u) => u.owner !== p.id);
    for (const q of s.players) {
      q.peace = q.peace.filter((x) => x !== p.id);
      q.offers = q.offers.filter((x) => x !== p.id);
    }
    events.push({ k: 'float', at: 0, text: `${p.name} has fallen` });
  }
  const alive = s.players.filter((p) => p.alive);
  if (alive.length <= 1) finish(s, alive[0]?.id ?? null, events);
}

function finish(s: GameState, winner: number | null, events: GameEvent[]) {
  if (s.over) return;
  s.over = true;
  s.winner = winner;
  events.push({ k: 'sound', name: 'over' });
}

function beginTurn(s: GameState, events: GameEvent[]) {
  const p = s.players[s.current]!;
  if (s.turn > 1) p.coins += income(s, p.id);
  if (has(p, 'medicine')) {
    for (const u of s.units) if (u.owner === p.id && ownerOf(s, u.at) === p.id && u.hp < maxHp(u)) u.hp = Math.min(maxHp(u), u.hp + 3);
  }
  p.peaceTurns = p.peace.length ? p.peaceTurns + 1 : 0;
  for (const u of s.units) if (u.owner === p.id) { u.moved = false; u.attacked = false; u.done = false; }
  refreshLinks(s, p.id, events);
  events.push({ k: 'sound', name: 'turn' });
}

function endTurn(s: GameState, events: GameEvent[]) {
  // Cities must not keep unchosen rewards: take the first option.
  for (const c of s.cities) {
    while (c.owner === s.current && c.pending.length) applyReward(s, c, rewardOptions(c.pending[0]!)[0], events);
  }
  let next = s.current;
  do {
    next = (next + 1) % s.players.length;
    if (next === 0) {
      s.turn++;
      if (s.setup.mode === 'score' && s.turn > TURN_LIMIT) {
        const ranked = s.players.filter((p) => p.alive).sort((a, b) => score(s, b.id) - score(s, a.id));
        s.turn = TURN_LIMIT;
        finish(s, ranked[0]?.id ?? null, events);
        return;
      }
    }
  } while (!s.players[next]!.alive);
  s.current = next;
  beginTurn(s, events);
}

function applyReward(s: GameState, c: City, reward: Reward, events: GameEvent[]) {
  c.pending.shift();
  const p = s.players[c.owner]!;
  switch (reward) {
    case 'workshop': c.workshop = true; break;
    case 'levy': {
      const at = [c.at, ...around(c.at, 1, s.size)].find((i) => !unitAt(s, i) && !isWater(s.tiles[i]!) && s.tiles[i]!.t !== 'mountain');
      if (at !== undefined) spawn(s, replaced(p, 'militia'), p.id, at, null, true);
      break;
    }
    case 'rampart': c.wall = true; break;
    case 'treasury': p.coins += 6; break;
    case 'bloom': addPop(s, c, 3, events); break;
    case 'borderGrowth': c.radius = 2; claim(s, c); refreshBoosts(s, events); break;
    case 'park': c.parks++; break;
    case 'colossus': {
      const at = [c.at, ...around(c.at, 1, s.size)].find((i) => !unitAt(s, i) && !isWater(s.tiles[i]!) && s.tiles[i]!.t !== 'mountain');
      if (at !== undefined) spawn(s, 'colossus', p.id, at, null, true);
      break;
    }
  }
  events.push({ k: 'float', at: c.at, text: REWARDS[reward].name });
}

/** Grant the one-off perk of every age just reached. */
function advanceAge(s: GameState, p: Player, before: number, events: GameEvent[]) {
  const after = ageOf(p.techs.length);
  for (let age = before + 1; age <= after; age++) {
    if (age === 1) p.coins += 5;
    if (age === 2) for (const c of s.cities.filter((c) => c.owner === p.id)) addPop(s, c, 1, events);
    events.push({ k: 'age', player: p.id, age }, { k: 'sound', name: 'levelup' });
    const capital = s.cities.find((c) => c.owner === p.id);
    if (capital) events.push({ k: 'fx', at: capital.at, fx: 'levelup' }, { k: 'float', at: capital.at, text: AGES[age]!.name });
  }
}

function exploreRuin(s: GameState, u: Unit, rng: Rng, events: GameEvent[]) {
  const p = s.players[u.owner]!;
  s.tiles[u.at]!.ruin = false;
  u.done = u.moved = u.attacked = true;
  const open = (Object.keys(TECHS) as TechId[]).filter((t) => TECHS[t].tier < 4 && !has(p, t) && TECHS[t].needs.every((n) => has(p, n)));
  const capital = s.cities.find((c) => c.owner === p.id && c.capitalOf === p.id) ?? s.cities.find((c) => c.owner === p.id);
  const roll = rng.int(0, 9);
  let text: string;
  if (roll <= 1 && open.length) {
    const tech = rng.pick(open);
    const before = ageOf(p.techs.length);
    p.techs.push(tech);
    advanceAge(s, p, before, events);
    text = `Old scrolls: ${TECHS[tech].name}`;
  } else if (roll <= 3 && capital) {
    addPop(s, capital, 3, events);
    text = 'Settlers join your capital';
  } else if (roll === 4) {
    p.coins += 15;
    text = 'A buried strongbox: +15 coins';
  } else if (roll === 5) {
    u.veteran = true;
    u.hp = maxHp(u);
    text = 'Veteran training';
  } else if (roll === 6 && !isWater(s.tiles[u.at]!)) {
    const at = around(u.at, 1, s.size).find((i) => !unitAt(s, i) && !isWater(s.tiles[i]!) && s.tiles[i]!.t !== 'mountain');
    if (at !== undefined) spawn(s, 'colossus', p.id, at, null, true);
    else p.coins += 10;
    text = at !== undefined ? 'A sleeping colossus wakes' : 'A hoard: +10 coins';
  } else {
    p.coins += 10;
    text = 'A hoard: +10 coins';
  }
  events.push({ k: 'float', at: u.at, text }, { k: 'sound', name: 'levelup' }, { k: 'fx', at: u.at, fx: 'ruin' });
}

export class IllegalAction extends Error {}

/** Pure: validates, then returns a new state. Throws IllegalAction. */
export function applyAction(prev: GameState, a: Action): { state: GameState; events: GameEvent[] } {
  if (prev.over) throw new IllegalAction('The game is over');
  const s = clone(prev);
  const events: GameEvent[] = [];
  const rng = new Rng(s.rng);
  const p = s.players[s.current]!;
  const need = <T>(v: T | null | undefined | false, why = a.type): T => {
    if (!v) throw new IllegalAction(why);
    return v as T;
  };
  const unit = () => need('unit' in a && s.units.find((u) => u.id === a.unit && u.owner === s.current));

  switch (a.type) {
    case 'move': {
      const u = unit();
      const path = need(moveTargets(s, u).get(a.to));
      u.moved = true;
      if (!skill(u, 'dash') || u.attacked) u.attacked = true;
      placeUnit(s, u, a.to, path, events);
      break;
    }
    case 'attack': {
      const u = unit();
      need(attackTargets(s, u).includes(a.to));
      const d = need(unitAt(s, a.to));
      const { dmg, ret } = preview(s, u, d);
      events.push({ k: 'attack', unit: u.id, from: u.at, to: d.at, dmg, ret, ranged: UNITS[u.type].range > 1 ? u.type : null });
      p.peaceTurns = 0;
      d.hp -= dmg;
      u.attacked = true;
      u.moved = u.moved || !skill(u, 'escape');
      u.done = true;
      if (d.hp <= 0) {
        removeUnit(s, d, events);
        credit(s, u);
        const t = s.tiles[d.at]!;
        const canEnter = skill(u, 'fly') || (skill(u, 'naval') ? isWater(t) : !isWater(t) && (t.t !== 'mountain' || has(p, 'delving')));
        if (UNITS[u.type].range === 1 && canEnter) placeUnit(s, u, d.at, [d.at], events);
        if (skill(u, 'persist')) { u.attacked = false; u.done = false; }
      } else if (ret > 0) {
        u.hp -= ret;
        if (u.hp <= 0) { removeUnit(s, u, events); credit(s, d); }
      }
      break;
    }
    case 'capture': {
      const u = unit();
      need(canCapture(s, u));
      const city = cityAt(s, u.at);
      if (city) {
        const lost = city.owner;
        city.owner = u.owner;
        city.linked = false;
        city.pending = [];
        for (const o of s.units) if (o.home === city.id && o.owner === lost) o.home = null;
        u.home = city.id;
      } else {
        u.home = makeCity(s, u.at, u.owner, -1).id;
      }
      u.done = u.moved = u.attacked = true;
      events.push({ k: 'sound', name: 'capture' }, { k: 'fx', at: u.at, fx: 'capture' });
      refreshBoosts(s, events);
      eliminate(s, events);
      break;
    }
    case 'found': {
      const u = unit();
      need(canFound(s, u));
      removeUnit(s, u, events);
      makeCity(s, u.at, u.owner, -1);
      events.push({ k: 'sound', name: 'capture' }, { k: 'fx', at: u.at, fx: 'capture' });
      break;
    }
    case 'ruin': { const u = unit(); need(canRuin(s, u)); exploreRuin(s, u, rng, events); break; }
    case 'recover': {
      const u = unit();
      need(canRecover(s, u));
      u.hp = Math.min(maxHp(u), u.hp + (ownerOf(s, u.at) === u.owner ? 4 : 2));
      u.done = u.moved = u.attacked = true;
      break;
    }
    case 'mend': {
      const u = unit();
      need(canMend(s, u));
      for (const j of around(u.at, 1, s.size)) {
        const o = unitAt(s, j);
        if (o && o.owner === u.owner && o.hp < maxHp(o)) {
          o.hp = Math.min(maxHp(o), o.hp + 4);
          events.push({ k: 'float', at: j, text: '+4' }, { k: 'fx', at: j, fx: 'heal' });
        }
      }
      u.done = u.moved = u.attacked = true;
      break;
    }
    case 'upgrade': {
      const u = unit();
      const next = need(upgradeTarget(s, u));
      p.coins -= upgradeCost(s, p.id, next);
      const hurt = maxHp(u) - u.hp;
      u.type = next;
      u.hp = Math.max(1, maxHp(u) - hurt);
      u.done = u.moved = u.attacked = true;
      events.push({ k: 'sound', name: 'build' });
      break;
    }
    case 'disband': {
      const u = unit();
      need(fresh(s, u));
      p.coins += Math.floor(UNITS[u.cargo ?? u.type].cost / 2);
      removeUnit(s, u, events);
      break;
    }
    case 'train': {
      const city = need(cityById(s, a.city));
      need(canTrain(s, city, a.kind));
      p.coins -= UNITS[a.kind].cost;
      spawn(s, a.kind, p.id, city.at, city.id, true);
      events.push({ k: 'sound', name: 'build' });
      break;
    }
    case 'research': {
      need(Object.hasOwn(TECHS, a.tech) && canResearch(s, a.tech));
      p.coins -= techCost(s, p.id, a.tech);
      const before = ageOf(p.techs.length);
      p.techs.push(a.tech);
      events.push({ k: 'sound', name: 'research' });
      advanceAge(s, p, before, events);
      break;
    }
    case 'harvest': {
      need(s.tiles[a.at] && canHarvest(s, a.at));
      p.coins -= harvestCost(s);
      delete s.tiles[a.at]!.r;
      events.push({ k: 'sound', name: 'build' });
      addPop(s, need(cityById(s, s.tiles[a.at]!.city)), 1, events);
      break;
    }
    case 'build': {
      need(s.tiles[a.at] && Object.hasOwn(BUILDINGS, a.kind) && canBuild(s, a.at, a.kind));
      const def = BUILDINGS[a.kind];
      const t = s.tiles[a.at]!;
      p.coins -= buildCost(s, a.kind);
      if (a.kind === 'road') t.road = true;
      else if (a.kind === 'bridge') t.bridge = true;
      else {
        t.b = a.kind;
        delete t.r;
        addPop(s, need(cityById(s, t.city)), def.pop, events);
      }
      events.push({ k: 'sound', name: 'build' }, { k: 'fx', at: a.at, fx: 'build' });
      refreshBoosts(s, events);
      refreshLinks(s, p.id, events);
      break;
    }
    case 'terraform': {
      need(s.tiles[a.at] && canTerraform(s, a.at, a.kind));
      const t = s.tiles[a.at]!;
      delete t.r;
      if (a.kind === 'clear') { t.t = 'field'; p.coins += 2; }
      else if (a.kind === 'burn') { t.t = 'field'; t.r = 'grain'; p.coins -= 5; }
      else { t.t = 'forest'; p.coins -= 5; }
      events.push({ k: 'sound', name: 'build' });
      break;
    }
    case 'monument': {
      need(s.tiles[a.at] && Object.hasOwn(MONUMENTS, a.kind) && canMonument(s, a.at, a.kind));
      const t = s.tiles[a.at]!;
      t.monument = a.kind;
      p.monuments.push(a.kind);
      events.push({ k: 'sound', name: 'levelup' }, { k: 'fx', at: a.at, fx: 'levelup' });
      addPop(s, need(cityById(s, t.city)), 3, events);
      break;
    }
    case 'reward': {
      const c = need(cityById(s, a.city));
      need(c.owner === p.id && c.pending.length && rewardOptions(c.pending[0]!).includes(a.reward));
      applyReward(s, c, a.reward, events);
      break;
    }
    case 'offerPeace': {
      const q = need(s.players[a.target]);
      need(has(p, 'envoys') && q.alive && q !== p && !atPeace(s, p.id, q.id) && !q.offers.includes(p.id));
      q.offers.push(p.id);
      break;
    }
    case 'acceptPeace': {
      const q = need(s.players[a.target]);
      need(p.offers.includes(q.id));
      p.offers = p.offers.filter((x) => x !== q.id);
      q.offers = q.offers.filter((x) => x !== p.id);
      p.peace.push(q.id);
      q.peace.push(p.id);
      break;
    }
    case 'declareWar': {
      const q = need(s.players[a.target]);
      need(atPeace(s, p.id, q.id));
      p.peace = p.peace.filter((x) => x !== q.id);
      q.peace = q.peace.filter((x) => x !== p.id);
      p.embassy = p.embassy.filter((x) => x !== q.id);
      q.embassy = q.embassy.filter((x) => x !== p.id);
      p.peaceTurns = 0;
      break;
    }
    case 'embassy': {
      const q = need(s.players[a.target]);
      need(has(p, 'envoys') && atPeace(s, p.id, q.id) && !p.embassy.includes(q.id) && p.coins >= 8);
      p.coins -= 8;
      p.embassy.push(q.id);
      break;
    }
    case 'endTurn': endTurn(s, events); break;
    case 'resign': {
      p.alive = false;
      s.cities = s.cities.filter((c) => {
        if (c.owner !== p.id) return true;
        for (const t of s.tiles) if (t.city === c.id) delete t.city;
        s.tiles[c.at]!.village = true;
        return false;
      });
      s.units = s.units.filter((u) => u.owner !== p.id);
      for (const q of s.players) q.peace = q.peace.filter((x) => x !== p.id);
      eliminate(s, events);
      if (!s.over) endTurn(s, events);
      break;
    }
    default:
      throw new IllegalAction('Unknown action');
  }

  if (!s.over) {
    if (s.setup.mode === 'domination') {
      const capitals = s.cities.filter((c) => c.capitalOf >= 0);
      const owners = new Set(capitals.map((c) => c.owner));
      if (capitals.length === s.players.length && owners.size === 1) finish(s, [...owners][0]!, events);
    }
  }
  if (a.type === 'ruin') s.rng = rng.state;
  return { state: s, events };
}
