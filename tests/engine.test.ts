import { describe, expect, it } from 'vitest';
import { botTurn, chooseAction } from '../src/engine/ai';
import { TRIBES } from '../src/engine/data';
import { applyAction, IllegalAction, newGame, score } from '../src/engine/rules';
import type { GameSetup, GameState, MapType, TribeId } from '../src/engine/types';

const tribes = Object.keys(TRIBES) as TribeId[];
const setup = (seed: number, mapType: MapType = 'lakes', players = 4): GameSetup => ({
  seed, mapType, mapSize: 'small', mode: 'score', difficulty: 'normal', climate: 'mixed',
  players: Array.from({ length: players }, (_, i) => ({ tribe: tribes[(seed + i) % tribes.length]!, bot: true, name: `Bot ${i}` })),
});

function play(s: GameState): { state: GameState; log: ReturnType<typeof botTurn>; illegal: string[] } {
  const log: ReturnType<typeof botTurn> = [];
  const illegal: string[] = [];
  for (let i = 0; i < 20000 && !s.over; i++) {
    const a = chooseAction(s);
    try {
      s = applyAction(s, a).state;
      log.push(a);
    } catch (e) {
      illegal.push(`${a.type}: ${(e as Error).message}`);
      s = applyAction(s, { type: 'endTurn' }).state;
    }
  }
  return { state: s, log, illegal };
}

describe('engine', () => {
  it('generates the same map from the same seed', () => {
    expect(newGame(setup(5))).toEqual(newGame(setup(5)));
    expect(newGame(setup(5)).tiles).not.toEqual(newGame(setup(6)).tiles);
  });

  it('gives every tribe a full game on the largest map', () => {
    for (let i = 0; i < tribes.length; i += 4) {
      const start = newGame({ ...setup(i, 'continents'), mapSize: 'giant', climate: (['mixed', 'arid', 'frozen', 'wetlands', 'temperate'] as const)[i / 4] });
      expect(start.size).toBe(30);
      let s = start;
      for (let turn = 0; turn < 24; turn++) for (const a of botTurn(s)) s = applyAction(s, a).state;
      expect(s.cities.length).toBeGreaterThan(4);
    }
  }, 120000);

  it('grows every new kind of terrain', () => {
    const seen = new Set(newGame({ ...setup(3), mapSize: 'giant' }).tiles.map((t) => t.t));
    for (const t of ['hills', 'desert', 'marsh', 'snow']) expect(seen).toContain(t);
  });

  it('rejects illegal actions without changing state', () => {
    const s = newGame(setup(1));
    const copy = structuredClone(s);
    expect(() => applyAction(s, { type: 'move', unit: 999, to: 0 })).toThrow(IllegalAction);
    expect(() => applyAction(s, { type: 'research', tech: 'trade' })).toThrow(IllegalAction);
    expect(s).toEqual(copy);
  });

  for (const [seed, map] of [[1, 'dry'], [2, 'lakes'], [3, 'continents'], [4, 'archipelago'], [9, 'lakes']] as const) {
    it(`bots finish a full ${map} game (seed ${seed}) with only legal actions`, () => {
      const start = newGame(setup(seed, map));
      const { state, log, illegal } = play(start);
      expect(illegal).toEqual([]);
      expect(state.over).toBe(true);
      expect(state.winner).not.toBeNull();
      // Replaying the log (what online clients do) gives the identical state.
      let replay = newGame(setup(seed, map));
      for (const a of log) replay = applyAction(replay, a).state;
      expect(replay).toEqual(state);
      console.log(map, 'turn', state.turn, 'actions', log.length, 'cities', state.cities.length,
        'kills', state.players.map((p) => p.kills).join('/'), 'scores', state.players.map((p) => score(state, p.id)).join('/'),
        'techs', state.players.map((p) => p.techs.length).join('/'));
    });
  }
});
