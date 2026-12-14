import { describe, expect, it } from 'vitest';
import { AGES, ageOf, TECHS, UNITS } from '../src/engine/data';
import { applyAction, incomeExtras, newGame, techCost, trainable } from '../src/engine/rules';
import type { GameSetup, GameState, TechId } from '../src/engine/types';

const setup: GameSetup = {
  seed: 11, mode: 'endless', difficulty: 'normal', mapSize: 'small', mapType: 'lakes', climate: 'mixed',
  players: [{ tribe: 'corran', bot: false, name: 'A' }, { tribe: 'orrin', bot: true, name: 'B' }],
};

/** Research every tech in any order the prerequisites allow. */
function learnAll(state: GameState): GameState {
  let s = state;
  for (;;) {
    const p = s.players[0]!;
    const next = (Object.keys(TECHS) as TechId[]).find((t) => !p.techs.includes(t) && TECHS[t].needs.every((n) => p.techs.includes(n)));
    if (!next) return s;
    s.players[0]!.coins = 500;
    s = applyAction(s, { type: 'research', tech: next }).state;
  }
}

describe('tech tree and ages', () => {
  it('has prerequisites that come from earlier tiers', () => {
    for (const def of Object.values(TECHS)) for (const n of def.needs) expect(TECHS[n].tier).toBeLessThan(def.tier);
  });

  it('can be learned completely, reaching the final age and unlocking every trainable unit', () => {
    const s = learnAll(newGame(setup));
    expect(s.players[0]!.techs.length).toBe(Object.keys(TECHS).length);
    expect(ageOf(s.players[0]!.techs.length)).toBe(AGES.length - 1);
    const units = trainable(s, s.cities[0]!);
    for (const kind of ['longbow', 'grenadier', 'warden', 'paragon'] as const) expect(units).toContain(kind);
    for (const kind of units) expect(UNITS[kind]).toBeDefined();
    const extras = incomeExtras(s, 0);
    expect(extras.Age).toBe(4);
    expect(extras.Sovereignty).toBe(1);
  });

  it('makes late tiers dearer and announces each new age once', () => {
    const start = newGame(setup);
    expect(techCost(start, 0, 'irrigation')).toBeGreaterThan(techCost(start, 0, 'granaries') + 5);
    let s = start;
    const ages: number[] = [];
    for (const tech of ['foraging', 'cultivation', 'granaries', 'herbalism'] as const) {
      s.players[0]!.coins = 100;
      const r = applyAction(s, { type: 'research', tech });
      for (const e of r.events) if (e.k === 'age') ages.push(e.age);
      s = r.state;
    }
    expect(ages).toEqual([1]);
  });
});
