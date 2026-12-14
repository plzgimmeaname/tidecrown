/** The research screen: branches as bands, tiers as columns, lines showing what leads where. */
import { AGES, ageOf, TECHS, type TechDef } from '../engine/data';
import { techCost } from '../engine/rules';
import type { GameState, Player, TechId } from '../engine/types';
import { esc } from './dom';
import { icon } from './icons';

const W = 158;
const H = 62;
const COL = 196;
const ROW = 74;
const HEAD = 26;
const ids = Object.keys(TECHS) as TechId[];
const BRANCHES: TechDef['branch'][] = ['Hearth', 'Grove', 'Stone', 'Tide', 'Way'];
const COLORS = { Hearth: '#d9902b', Grove: '#3f8f5a', Stone: '#7a7f97', Tide: '#2586a8', Way: '#b4553f' };

// Lay each branch out as a tree: leaves take rows, parents sit between their children.
const pos = new Map<TechId, { x: number; y: number }>();
const bands: { name: TechDef['branch']; y: number; h: number }[] = [];
let row = 0;
for (const branch of BRANCHES) {
  const start = row;
  const place = (id: TechId): number => {
    const known = pos.get(id);
    if (known) return (known.y - HEAD) / ROW;
    const children = ids.filter((c) => TECHS[c].branch === branch && TECHS[c].needs[0] === id);
    const ys = children.map(place);
    const y = ys.length ? (ys[0]! + ys[ys.length - 1]!) / 2 : row++;
    pos.set(id, { x: (TECHS[id].tier - 1) * COL, y: HEAD + y * ROW });
    return y;
  };
  ids.filter((id) => TECHS[id].branch === branch && !TECHS[id].needs.length).forEach(place);
  bands.push({ name: branch, y: HEAD + start * ROW - 6, h: (row - start) * ROW });
  row += 0.25;
}
const HEIGHT = HEAD + row * ROW;
const WIDTH = 4 * COL + W;

export function techTree(s: GameState, me: Player, inspect: TechId | null, myTurn: boolean): string {
  const has = (t: TechId) => me.techs.includes(t);
  const open = (t: TechId) => !has(t) && TECHS[t].needs.every(has);
  const focus = inspect ?? ids.find((t) => open(t) && me.coins >= techCost(s, me.id, t)) ?? ids.find(open) ?? ids[0]!;
  const age = ageOf(me.techs.length);

  const lines = ids.flatMap((id) => TECHS[id].needs.map((need) => {
    const a = pos.get(need)!;
    const b = pos.get(id)!;
    const x0 = a.x + W;
    const y0 = a.y + H / 2;
    const y1 = b.y + H / 2;
    const color = has(id) ? '#1f7a8c' : has(need) ? '#d9902b' : '#b9ac8c';
    return `<path d="M${x0} ${y0} C${x0 + 30} ${y0} ${b.x - 30} ${y1} ${b.x} ${y1}" fill="none" stroke="${color}" stroke-width="${has(need) ? 3.5 : 2.5}"${has(need) ? '' : ' stroke-dasharray="5 5"'}/>`;
  })).join('');

  const nodes = ids.map((id) => {
    const def = TECHS[id];
    const p = pos.get(id)!;
    const cost = techCost(s, me.id, id);
    const state = has(id) ? 'owned' : !open(id) ? 'locked' : me.coins >= cost ? 'afford' : 'open';
    return `<button class="node ${state}${id === focus ? ' focus' : ''}" data-do="inspect" data-arg="${id}" aria-pressed="${id === focus}"
      style="left:${p.x}px;top:${p.y}px;width:${W}px;height:${H}px;--branch:${COLORS[def.branch]}">
      <span class="glyph">${def.icon}</span><span><b>${def.name}</b><small>${has(id) ? '✔ Learned' : `${cost} coins`}</small></span></button>`;
  }).join('');

  const def = TECHS[focus];
  const cost = techCost(s, me.id, focus);
  const missing = def.needs.filter((n) => !has(n));
  const can = myTurn && open(focus) && me.coins >= cost;
  const reason = has(focus) ? 'Learned' : missing.length ? `Needs ${missing.map((n) => TECHS[n].name).join(' and ')}`
    : me.coins < cost ? `${cost - me.coins} more coins needed` : !myTurn ? 'Wait for your turn' : 'Ready to learn';
  const next = AGES[age + 1];

  return `<div class="screen dim"><div class="card tech-card">
    <div class="row between"><h2>Tech tree</h2>
      <span class="pill">${icon('coin')} ${me.coins}</span>
      <span class="pill">${AGES[age]!.name} · ${me.techs.length}/${ids.length} learned</span>
      <button class="primary" data-do="close">Close</button></div>
    <div class="ages">${AGES.map((a, i) => `<span class="${i <= age ? 'on' : ''}" title="${esc(a.perk)}"><b>${a.name}</b><small>${a.techs ? `${a.techs} techs · ` : ''}${a.perk}</small></span>`).join('')}</div>
    ${next ? `<p class="muted">${next.techs - me.techs.length} more to reach the ${next.name}.</p>` : ''}
    <div class="treewrap"><div class="treecanvas" style="width:${WIDTH}px;height:${HEIGHT}px">
      ${bands.map((b) => `<div class="band" style="top:${b.y}px;height:${b.h}px;width:${WIDTH}px;--branch:${COLORS[b.name]}"><span>${b.name}</span></div>`).join('')}
      <svg width="${WIDTH}" height="${HEIGHT}">${lines}</svg>${nodes}</div></div>
    <div class="detail" style="--branch:${COLORS[def.branch]}"><span class="glyph big">${def.icon}</span>
      <div><h3>${def.name} <span class="muted">· ${def.branch}, tier ${def.tier}</span></h3><p>${def.unlocks}</p><small>${reason}</small></div>
      <button class="primary" data-do="act" data-arg="${esc(JSON.stringify({ type: 'research', tech: focus }))}" ${can ? '' : 'disabled'}>Research · ${cost}</button></div>
  </div></div>`;
}
