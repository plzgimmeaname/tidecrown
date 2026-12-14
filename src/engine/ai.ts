import { BUILDINGS, MONUMENTS, TECHS, UNITS } from './data';
import { dist } from './mapgen';
import {
  applyAction, atPeace, attackTargets, canBuild, canCapture, canFound, canHarvest, canMend, canMonument,
  canRecover, canResearch, canRuin, canTrain, cityById, defenceBonus, maxHp, moveTargets, preview, rewardOptions,
  skill, techCost, trainable, unitAt, upgradeTarget,
} from './rules';
import type { Action, BuildKind, GameState, Monument, TechId, Unit } from './types';

/** Greedy opponent. Deterministic. */
export function chooseAction(s: GameState): Action {
  const me = s.players[s.current]!;
  const mine = s.cities.filter((c) => c.owner === me.id);
  const units = s.units.filter((u) => u.owner === me.id);
  const foes = s.units.filter((u) => u.owner !== me.id && !atPeace(s, me.id, u.owner));
  const threatened = (at: number) => foes.some((f) => dist(f.at, at, s.size) <= 3);

  for (const c of mine) {
    if (c.pending.length) {
      const [a, b] = rewardOptions(c.pending[0]!);
      const second = (a === 'rampart' && !threatened(c.at)) || (a === 'park' && foes.length > 0);
      return { type: 'reward', city: c.id, reward: second ? b : a };
    }
  }
  for (const id of me.offers) {
    const strength = (p: number) => s.units.filter((u) => u.owner === p).length;
    if (strength(id) >= strength(me.id)) return { type: 'acceptPeace', target: id };
  }

  // Fight: take the best-valued attack.
  let best: { score: number; action: Action } | null = null;
  for (const u of units) {
    for (const to of attackTargets(s, u)) {
      const d = unitAt(s, to)!;
      const { dmg, ret } = preview(s, u, d);
      const kill = dmg >= d.hp;
      const dies = !kill && ret >= u.hp;
      const score = dmg + (kill ? 8 + UNITS[d.type].cost : 0) - ret * 0.8 - (dies ? 8 : 0);
      if (score > 0 && (!best || score > best.score)) best = { score, action: { type: 'attack', unit: u.id, to } };
    }
  }
  if (best) return best.action;

  for (const u of units) {
    if (canCapture(s, u)) return { type: 'capture', unit: u.id };
    if (canRuin(s, u)) return { type: 'ruin', unit: u.id };
    if (canFound(s, u)) return { type: 'found', unit: u.id };
    if (canMend(s, u)) return { type: 'mend', unit: u.id };
    if (upgradeTarget(s, u)) return { type: 'upgrade', unit: u.id };
    if (canRecover(s, u) && u.hp < maxHp(u) * 0.5) return { type: 'recover', unit: u.id };
  }

  // Move units toward goals, spreading them across different targets.
  const claimed = new Set<number>();
  for (const u of units) {
    const targets = moveTargets(s, u);
    if (!targets.size) continue;
    const goal = pickGoal(s, u, claimed);
    if (goal === null) continue;
    claimed.add(goal);
    if (goal === u.at) continue;
    let choice: number | null = null;
    let value = -dist(u.at, goal, s.size) * 10 - 1;
    for (const to of targets.keys()) {
      const danger = foes.some((f) => dist(f.at, to, s.size) <= 1) ? (u.hp < maxHp(u) / 2 ? 12 : 3) : 0;
      const v = -dist(to, goal, s.size) * 10 - danger + defenceBonus(s, { ...u, at: to }) * 2 + (to === goal ? 5 : 0);
      if (v > value) { value = v; choice = to; }
    }
    if (choice !== null) return { type: 'move', unit: u.id, to: choice };
  }

  // Grow: monuments, harvests and buildings, best population per coin first.
  for (let at = 0; at < s.tiles.length; at++) {
    const tile = s.tiles[at]!;
    if (cityById(s, tile.city)?.owner !== me.id) continue;
    for (const m of Object.keys(MONUMENTS) as Monument[]) {
      if (canMonument(s, at, m)) return { type: 'monument', at, kind: m };
    }
  }
  const threatenedCity = mine.find((c) => threatened(c.at) && !unitAt(s, c.at));
  const wantUnits = units.length < mine.length * 2 + 1 || !!threatenedCity;
  if (wantUnits) {
    for (const c of threatenedCity ? [threatenedCity, ...mine] : mine) {
      const options = trainable(s, c)
        .filter((k) => canTrain(s, c, k) && k !== 'mender' && k !== 'settler')
        .sort((a, b) => UNITS[b].cost - UNITS[a].cost);
      if (options[0]) return { type: 'train', city: c.id, kind: options[0] };
    }
  }
  for (let at = 0; at < s.tiles.length; at++) {
    if (canHarvest(s, at)) return { type: 'harvest', at };
    for (const kind of ['farm', 'orchard', 'plantation', 'stiltFarm', 'trapperPost', 'quarry', 'mine', 'pearlBed', 'fishery', 'lumberCamp', 'granary', 'sawmill', 'forge', 'market', 'library', 'shrine'] as BuildKind[]) {
      if (BUILDINGS[kind] && canBuild(s, at, kind)) return { type: 'build', at, kind };
    }
  }

  // Research the tech that unlocks the most for the land in reach.
  const count = (f: (at: number) => boolean) => s.tiles.filter((t, i) => cityById(s, t.city)?.owner === me.id && f(i)).length;
  const worth = (t: TechId): number => {
    const res = (r: string) => count((i) => s.tiles[i]!.r === r);
    const base: Partial<Record<TechId, number>> = {
      foraging: res('berries') * 3, trapping: res('game') * 3, netting: res('shoals') * 3,
      cultivation: res('grain') * 4, mining: res('ore') * 4, pearling: res('pearls') * 4,
      herbalism: res('reeds') * 3 + 1, delving: 3, saddlery: 4, woodcraft: 5, fortification: 3, smelting: 4, lancecraft: 4,
      sailing: count((i) => s.tiles[i]!.t === 'shallow') ? 3 : 0, envoys: 2,
      irrigation: count((i) => s.tiles[i]!.b === 'farm') * 4, deepmining: count((i) => s.tiles[i]!.b === 'mine') * 4,
      stewardship: count((i) => s.tiles[i]!.t === 'forest') * 2, fletching: 6, blastworks: 8, chivalry: 9, sovereignty: 20,
      masonry: 5,
      husbandry: res('spice') * 3 + 3, orchards: res('berries') * 3, spicecraft: res('spice') * 4,
      drainage: res('reeds') * 4, furtrade: res('furs') * 5, quarrying: res('stone') * 5, aquaculture: res('shoals') * 4,
      mountaineering: 4, forestry: 4, lighthouses: 3, taxation: 6, caravans: 5, drill: 5, tracking: 3, engineering: 6,
      admiralty: 3, festivals: 4, shipwrights: 2, wayfinding: 2, medicine: 5, scholarship: 6, banking: me.coins > 20 ? 10 : 3, logistics: 4, trade: 4,
    };
    return (base[t] ?? 1) / TECHS[t].tier;
  };
  const tech = (Object.keys(TECHS) as TechId[]).filter((t) => canResearch(s, t))
    .sort((a, b) => worth(b) - worth(a) || techCost(s, me.id, a) - techCost(s, me.id, b))[0];
  if (tech && (worth(tech) >= 1 || me.coins > 20)) return { type: 'research', tech };

  return { type: 'endTurn' };
}

function pickGoal(s: GameState, u: Unit, claimed: Set<number>): number | null {
  const me = s.players[u.owner]!;
  const naval = skill(u, 'naval');
  let goal: number | null = null;
  let best = Infinity;
  const consider = (at: number, weight: number) => {
    const d = dist(u.at, at, s.size) + weight + (claimed.has(at) ? 4 : 0);
    if (d < best) { best = d; goal = at; }
  };
  // Keep a defender in a threatened home city.
  const home = s.cities.find((c) => c.at === u.at && c.owner === me.id);
  if (home && s.units.some((f) => f.owner !== me.id && !atPeace(s, me.id, f.owner) && dist(f.at, u.at, s.size) <= 2)) return u.at;
  s.tiles.forEach((t, i) => {
    if (naval) return;
    if (t.village) consider(i, -3);
    else if (t.ruin) consider(i, -1);
  });
  for (const c of s.cities) if (c.owner !== me.id && !atPeace(s, me.id, c.owner)) consider(c.at, -1);
  for (const f of s.units) if (f.owner !== me.id && !atPeace(s, me.id, f.owner)) consider(f.at, 0);
  return goal;
}

/** Play the current bot's whole turn; returns the actions taken. */
export function botTurn(state: GameState): Action[] {
  const actions: Action[] = [];
  let s = state;
  const player = s.current;
  for (let i = 0; i < 400 && !s.over && s.current === player; i++) {
    let action = i === 399 ? ({ type: 'endTurn' } as Action) : chooseAction(s);
    try {
      s = applyAction(s, action).state;
    } catch {
      action = { type: 'endTurn' };
      s = applyAction(s, action).state;
    }
    actions.push(action);
  }
  return actions;
}
