import { botTurn } from '../engine/ai';
import { AGES, ageOf, BUILDINGS, MONUMENTS, REWARDS, TECHS, TERRAIN_NAMES, TRIBES, TURN_LIMIT, UNITS } from '../engine/data';
import {
  applyAction, atPeace, attackRange, attackOf, buildCost, harvestCost, incomeExtras, moveRange, unitCap, upgradeCost, attackTargets, canBuild, canCapture, canFound, canHarvest, canMend, canMonument, canRecover,
  canRuin, canTerraform, canTrain, cityAt, income, maxHp, monumentReady, moveTargets, newGame,
  ownerOf, preview, rewardOptions, score, trainable, unitAt, unitCount, upgradeTarget,
} from '../engine/rules';
import type { Action, BuildKind, GameEvent, GameSetup, GameState, Monument, TechId, TerraKind, TribeId, UnitType } from '../engine/types';
import type * as Net from '../net/online';
import { Renderer } from '../render/renderer';
import * as art from '../render/sprites';
import * as audio from './audio';
import { esc, options } from './dom';
import { icon } from './icons';
import { techTree } from './techtree';

const SAVE = 'tidecrown.save.v2';
const tribeIds = Object.keys(TRIBES) as TribeId[];
const TRIBE_OPTIONS = tribeIds.map((id) => [id, TRIBES[id].name] as const);
const RULE_FIELDS = {
  mapSize: ['Map size', [['tiny', 'Tiny 11×11'], ['small', 'Small 14×14'], ['normal', 'Normal 18×18'], ['large', 'Large 22×22'], ['huge', 'Huge 26×26'], ['giant', 'Giant 30×30']], 'normal'],
  climate: ['Climate', [['mixed', 'Mixed: every terrain'], ['temperate', 'Temperate'], ['arid', 'Arid desert'], ['frozen', 'Frozen north'], ['wetlands', 'Wetlands']], 'mixed'],
  mapType: ['Terrain', [['dry', 'Dry land'], ['lakes', 'Lakes'], ['continents', 'Continents'], ['archipelago', 'Archipelago']], 'lakes'],
  mode: ['Victory', [['score', `Best score in ${TURN_LIMIT} turns`], ['domination', 'Take every capital'], ['endless', 'Last tribe standing']], 'score'],
  difficulty: ['Bot strength', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['brutal', 'Brutal']], 'normal'],
} as const;

const perkLine = (id: TribeId) => `${TRIBES[id].blurb} ${TRIBES[id].perk}. Starts with ${TECHS[TRIBES[id].tech].name}.`;

const ruleSelects = () => `<div class="grid">${Object.entries(RULE_FIELDS)
  .map(([key, [label, list, value]]) => `<label>${label}<select id="${key}">${options(list as never, value as never)}</select></label>`)
  .join('')}</div>`;

export class App {
  private renderer: Renderer;
  private state: GameState | null = null;
  private selected: number | null = null;
  private unitSelected = false;
  private viewer = 0;
  private overlayName: 'tech' | 'diplo' | 'menu' | 'handoff' | 'end' | null = null;
  private busy = false;
  private inspect: TechId | null = null;
  private banner: { text: string; sub: string; key: number } | null = null;
  private bannerKey = 0;
  private minimap = Object.assign(document.createElement('canvas'), { width: 220, height: 116, id: 'minimap', title: 'Minimap: tap to jump' });
  private timers = new Set<number>();
  // online
  private net: typeof Net | null = null;
  private code = '';
  private uid = '';
  private room: Net.Room | null = null;
  private seq = 0;
  private unwatch: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement, private ui: HTMLElement) {
    this.renderer = new Renderer(canvas);
    this.renderer.onTile = (i) => this.tapTile(i);
    this.renderer.setMinimap(this.minimap);
    ui.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (el && !(el as HTMLButtonElement).disabled) {
        audio.play('click');
        this.handle(el.dataset.do!, el.dataset.arg ?? '');
      }
    });
    window.addEventListener('keydown', (e) => {
      if (!this.state || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key === 'Escape') { this.overlayName = this.overlayName === 'handoff' ? 'handoff' : null; this.select(null); }
      if (e.key === '+' || e.key === '=') this.renderer.zoomBy(1.15);
      if (e.key === 'n') this.handle('next', '');
      if (e.key === 't') this.handle('open', 'tech');
      if (e.key === 'e' && !this.overlayName) this.handle('end', '');
      if (e.key === '-') this.renderer.zoomBy(0.87);
    });
    const room = new URLSearchParams(location.search).get('room');
    if (room) this.onlineScreen(room.toUpperCase());
    else this.title();
  }

  // ---------- menus ----------
  private screen(html: string, cls = 'screen') { this.ui.innerHTML = `<div class="${cls}">${html}</div>`; }

  private leave() {
    this.unwatch.forEach((f) => f());
    this.unwatch = [];
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.state = null;
    this.room = null;
    this.code = '';
    this.busy = false;
    this.overlayName = null;
    this.selected = null;
  }

  private later(ms: number, f: () => void) {
    const id = window.setTimeout(() => { this.timers.delete(id); f(); }, ms);
    this.timers.add(id);
  }

  private title() {
    this.leave();
    this.backdrop();
    this.screen(`<div class="title"><h1>Tidecrown</h1><p>Raise a tribe from one village to an island empire.</p>
      ${localStorage.getItem(SAVE) ? '<button class="primary" data-do="continue">Continue saved game</button>' : ''}
      <button class="primary" data-do="setup">New game on this device</button>
      <button data-do="online">Play online</button>
      <button data-do="help">How to play</button></div>`);
  }

  private backdrop() {
    const demo = newGame({ seed: 7, mode: 'endless', difficulty: 'normal', mapSize: 'small', mapType: 'lakes', climate: 'mixed', players: [
      { tribe: 'corran', bot: false, name: '' }, { tribe: 'orrin', bot: true, name: '' }, { tribe: 'velmire', bot: true, name: '' }] });
    this.renderer.overlay = { selected: null, moves: [], attacks: [] };
    this.renderer.set(demo, 0);
    this.renderer.centre(Math.floor(demo.tiles.length / 2));
    this.renderer.fit();
  }

  private setup() {
    const seat = (i: number, kind: string, tribe: TribeId) => `<div class="seat">
      <span class="swatch" style="background:${TRIBES[tribe].color}" id="sw${i}"></span>
      <select id="kind${i}" aria-label="Player ${i + 1} type">${options([['human', 'Human'], ['bot', 'Bot'], ['none', 'Empty']] as const, kind as 'bot')}</select>
      <select id="tribe${i}" aria-label="Player ${i + 1} tribe">${options(TRIBE_OPTIONS, tribe)}</select>
      <input id="name${i}" maxlength="16" placeholder="Player ${i + 1}" aria-label="Player ${i + 1} name">
      <small id="perk${i}" class="perk">${esc(perkLine(tribe))}</small></div>`;
    const defaults: [string, TribeId][] = [['human', 'corran'], ['bot', 'sunscar'], ['bot', 'rimehold'], ['bot', 'fenwardens'], ['none', 'orrin'], ['none', 'quillan'], ['none', 'tharn'], ['none', 'inkspire']];
    this.screen(`<div class="card"><h2>New game</h2>
      <p>${tribeIds.length} tribes. Two or more humans take turns on this device (pass and play).</p>
      ${defaults.map(([kind, tribe], i) => seat(i, kind, tribe)).join('')}
      ${ruleSelects()}<div class="error" id="err"></div>
      <div class="row end"><button data-do="title">Back</button><button class="primary" data-do="start">Start game</button></div></div>`, 'screen dim');
    for (let i = 0; i < defaults.length; i++) {
      this.input(`tribe${i}`).addEventListener('change', (e) => {
        const id = (e.target as HTMLSelectElement).value as TribeId;
        document.getElementById(`sw${i}`)!.style.background = TRIBES[id].color;
        document.getElementById(`perk${i}`)!.textContent = perkLine(id);
      });
    }
  }

  private input(id: string) { return document.getElementById(id) as HTMLInputElement; }

  private readRules() {
    return Object.fromEntries(Object.keys(RULE_FIELDS).map((k) => [k, this.input(k).value])) as unknown as Pick<GameSetup, 'mapSize' | 'mapType' | 'climate' | 'mode' | 'difficulty'>;
  }

  private startLocal() {
    const players: GameSetup['players'] = [];
    for (let i = 0; i < 8; i++) {
      const kind = this.input(`kind${i}`).value;
      if (kind === 'none') continue;
      const tribe = this.input(`tribe${i}`).value as TribeId;
      players.push({ tribe, bot: kind === 'bot', name: this.input(`name${i}`).value.trim() || (kind === 'bot' ? `${TRIBES[tribe].name} bot` : `Player ${i + 1}`) });
    }
    const err = document.getElementById('err')!;
    if (players.length < 2) { err.textContent = 'Add at least two players.'; return; }
    if (!players.some((p) => !p.bot)) { err.textContent = 'At least one player must be human.'; return; }
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    this.begin(newGame({ seed, players, ...this.readRules() }));
  }

  private help() {
    this.screen(`<div class="card"><h2>How to play</h2>
      <p><b>Move.</b> Tap one of your units, then a lit tile to move or a red tile to attack. Drag to pan, scroll or pinch to zoom.</p>
      <p><b>Terrain.</b> Forests, hills, marshes and snow slow you unless your tribe or research says otherwise. Hills help defence; marshes hurt it.</p>
      <p><b>Expand.</b> Start a turn on a village or enemy city and press <b>Capture</b>. Ruins hide rewards.</p>
      <p><b>Grow.</b> Inside your borders, harvest and build to add population. Each city level earns a reward and more coins.</p>
      <p><b>Research.</b> The tech tree unlocks units, buildings, sailing and peace treaties. Costs rise as you gain cities.</p>
      <p><b>Sail.</b> Build a harbour, move a unit onto it, then upgrade the ferry into a warship.</p>
      <p><b>Connect.</b> Join cities to your capital with roads or harbours for extra population.</p>
      <div class="row end"><button class="primary" data-do="title">Back</button></div></div>`, 'screen dim');
  }

  // ---------- online ----------
  private onlineScreen(code = '') {
    const name = localStorage.getItem('tidecrown.name') ?? '';
    this.screen(`<div class="card"><h2>Play online</h2>
      <p>Share a room code with friends. Empty seats are played by bots.</p>
      <div class="grid"><label>Your name<input id="oname" maxlength="16" value="${esc(name)}"></label>
      <label>Your tribe<select id="otribe">${options(TRIBE_OPTIONS, 'corran')}</select></label></div>
      <div class="row"><label>Room code<input id="ocode" maxlength="6" value="${esc(code)}" style="text-transform:uppercase"></label>
      <button class="primary" data-do="join">Join or rejoin</button></div>
      <h3>Or host a room</h3>
      <label>Seats<select id="oseats">${options([['2', '2 players'], ['3', '3 players'], ['4', '4 players'], ['6', '6 players'], ['8', '8 players']] as const, '4')}</select></label>
      ${ruleSelects()}<div class="error" id="err"></div>
      <div class="row end"><button data-do="title">Back</button><button class="primary" data-do="host">Create room</button></div></div>`, 'screen dim');
  }

  private async online(kind: 'host' | 'join') {
    const err = document.getElementById('err')!;
    const name = this.input('oname').value.trim() || 'Player';
    const tribe = this.input('otribe').value as TribeId;
    localStorage.setItem('tidecrown.name', name);
    try {
      err.textContent = 'Connecting…';
      this.net ??= await import('../net/online');
      let code = this.input('ocode').value.trim().toUpperCase();
      if (kind === 'host') {
        const count = Number(this.input('oseats').value);
        const spare = tribeIds.filter((t) => t !== tribe);
        const seats: Net.Seat[] = Array.from({ length: count }, (_, i) => i === 0
          ? { kind: 'human', uid: '', name, tribe }
          : { kind: 'open', uid: '', name: TRIBES[spare[i - 1]!].name, tribe: spare[i - 1]! });
        code = await this.net.createRoom({ ...this.readRules(), seed: crypto.getRandomValues(new Uint32Array(1))[0]! }, seats);
      } else {
        if (!/^[A-Z2-9]{6}$/.test(code)) { err.textContent = 'Enter the 6-character room code.'; return; }
        await this.net.joinRoom(code, name, tribe);
      }
      this.uid = await this.net.signIn();
      this.code = code;
      history.replaceState(null, '', `?room=${code}`);
      this.unwatch.push(this.net.watchRoom(code, (room) => this.onRoom(room), (e) => this.toast(e.message)));
    } catch (e) {
      err.textContent = (e as Error).message;
    }
  }

  private onRoom(room: Net.Room) {
    this.room = room;
    if (room.status === 'lobby') { this.lobby(); return; }
    if (this.state) return;
    this.viewer = Math.max(0, room.seats.findIndex((s) => s.uid === this.uid));
    this.seq = 0;
    this.begin(newGame(this.net!.setupFor(room)));
    this.unwatch.push(this.net!.watchMoves(this.code, (moves) => this.onMoves(moves), (e) => this.toast(e.message)));
  }

  private lobby() {
    const room = this.room!;
    const link = `${location.origin}${location.pathname}?room=${this.code}`;
    this.screen(`<div class="card"><h2>Room</h2><div class="code">${this.code}</div>
      <p>Invite link: <a href="${esc(link)}">${esc(link)}</a></p>
      ${room.seats.map((s) => `<div class="row"><span class="swatch" style="background:${TRIBES[s.tribe].color}"></span>
        <b>${s.kind === 'open' ? 'Open seat (bot if unfilled)' : esc(s.name)}</b><span>${TRIBES[s.tribe].name}${s.uid === this.uid ? ' · you' : ''}</span></div>`).join('')}
      <div class="row end"><button data-do="title">Leave</button>
      ${room.host === this.uid ? '<button class="primary" data-do="begin">Start game</button>' : '<span>Waiting for the host…</span>'}</div></div>`, 'screen dim');
  }

  private queue: { action: Action; seat: number; uid: string }[] = [];
  private draining = false;

  private onMoves(moves: Net.Move[]) {
    for (const m of moves) {
      if (m.seq !== this.seq) continue;
      this.seq++;
      this.queue.push(...m.actions.map((action) => ({ action, seat: m.seat, uid: m.uid })));
    }
    this.busy = false;
    this.drain();
  }

  /** Apply logged actions in order; every client rejects the same illegal ones. */
  private drain() {
    if (this.draining || !this.state) return;
    const next = this.queue.shift();
    if (!next) { this.render(); this.driveBots(); return; }
    this.draining = true;
    const seat = this.room!.seats[this.state.current]!;
    let wait = 0;
    if (next.seat === this.state.current && (seat.kind === 'bot' || seat.uid === next.uid)) {
      try { wait = this.commit(next.action); } catch (e) { console.warn('Skipped an invalid move', e); }
    }
    this.later(this.queue.length > 40 ? 0 : wait, () => { this.draining = false; this.drain(); });
  }

  /** The host plays bot seats; other members step in if the host goes quiet. */
  private driveBots() {
    const s = this.state;
    if (!s || !this.room || s.over || this.room.seats[s.current]!.kind !== 'bot') return;
    const seq = this.seq;
    const host = this.room.host === this.uid;
    this.later(host ? 500 : 20000, () => {
      if (this.seq !== seq || !this.state || this.queue.length) return;
      this.send(seq, this.state.current, botTurn(this.state));
    });
  }

  private send(seq: number, seat: number, actions: Action[]) {
    this.net!.submitMove(this.code, seq, seat, actions).catch((e: Error) => {
      this.busy = false;
      this.toast(`Could not send your move: ${e.message}`);
      this.render();
    });
  }

  // ---------- game flow ----------
  private begin(state: GameState) {
    this.state = state;
    this.selected = null;
    this.overlayName = null;
    this.inspect = null;
    this.banner = null;
    this.queue = [];
    this.draining = false;
    if (!this.room) {
      this.viewer = state.players[state.current]!.bot ? state.players.findIndex((p) => !p.bot) : state.current;
      if (state.players.filter((p) => !p.bot).length > 1) this.overlayName = 'handoff';
    }
    this.renderer.set(state, this.viewer);
    this.renderer.fit();
    this.focusHome();
    this.render();
    if (!this.room) this.runLocalBots();
  }

  private focusHome() {
    const s = this.state!;
    const city = s.cities.find((c) => c.owner === this.viewer);
    if (city) this.renderer.centre(city.at);
  }

  private myTurn() {
    const s = this.state!;
    return !s.over && s.current === this.viewer && !s.players[s.current]!.bot && !this.busy && !this.draining;
  }

  /** Apply one action to the live game and animate it; returns how long to pause. */
  private commit(action: Action): number {
    const { state, events } = applyAction(this.state!, action);
    this.state = state;
    if (!this.room && action.type === 'endTurn') this.afterTurnChange();
    if (!this.room || action.type === 'endTurn') this.selected = null;
    this.renderer.set(state, this.viewer);
    const length = this.renderer.play(events);
    this.sounds(events);
    for (const e of events) {
      if (e.k === 'age' && e.player === this.viewer) this.announce(AGES[e.age]!.name, AGES[e.age]!.perk);
    }
    if (action.type === 'endTurn' && !state.over && this.myTurn() && !this.banner) this.announce(`Turn ${state.turn}`, state.players[this.viewer]!.name);
    if (!this.room) {
      if (state.over) localStorage.removeItem(SAVE);
      else localStorage.setItem(SAVE, JSON.stringify(state));
    }
    if (state.over) this.overlayName = 'end';
    this.render();
    return length ? length + 60 : 0;
  }

  private announce(text: string, sub: string) {
    const key = ++this.bannerKey;
    this.banner = { text, sub, key };
    this.later(2100, () => { if (this.banner?.key === key) { this.banner = null; this.render(); } });
  }

  private sounds(events: GameEvent[]) {
    for (const e of events) {
      if (e.k === 'attack') audio.play('attack');
      else if (e.k === 'move') audio.play('move');
      else if (e.k === 'sound' && (this.myTurn() || e.name === 'over')) audio.play(e.name);
    }
  }

  private afterTurnChange() {
    const s = this.state!;
    const p = s.players[s.current]!;
    if (p.bot || s.current === this.viewer) return;
    this.viewer = s.current;
    this.overlayName = 'handoff';
    this.focusHome();
  }

  private act(action: Action) {
    if (!this.state || !this.myTurn()) return;
    try {
      if (this.room) {
        applyAction(this.state, action); // validate before publishing
        this.busy = true;
        this.send(this.seq, this.viewer, [action]);
        if (action.type !== 'move') this.selected = null;
        this.render();
      } else {
        const unit = 'unit' in action ? action.unit : null;
        this.commit(action);
        // Keep the unit selected if it can still do something.
        const u = this.state.units.find((x) => x.id === unit);
        if (u && this.myTurn() && !this.overlayName && (attackTargets(this.state, u).length || moveTargets(this.state, u).size)) this.select(u.at, true);
        this.runLocalBots();
      }
    } catch (e) {
      this.toast((e as Error).message);
    }
  }

  private runLocalBots() {
    const s = this.state;
    if (!s || this.room || s.over || !s.players[s.current]!.bot) return;
    const actions = botTurn(s);
    const step = () => {
      const a = actions.shift();
      if (!a) return this.runLocalBots();
      const wait = this.commit(a);
      this.later(wait, step);
    };
    this.later(200, step);
  }

  // ---------- selection ----------
  private select(at: number | null, unit = false) {
    this.selected = at;
    this.unitSelected = unit;
    this.render();
  }

  private tapTile(i: number) {
    const s = this.state;
    if (!s || this.overlayName) return;
    const current = this.selected !== null && this.unitSelected ? unitAt(s, this.selected) : null;
    if (current && this.myTurn() && current.owner === this.viewer) {
      if (moveTargets(s, current).has(i)) {
        this.selected = i;
        return this.act({ type: 'move', unit: current.id, to: i });
      }
      if (attackTargets(s, current).includes(i)) {
        this.selected = null;
        return this.act({ type: 'attack', unit: current.id, to: i });
      }
    }
    // First tap picks the unit, a second tap picks the ground beneath it.
    const u = unitAt(s, i);
    this.select(i, !!u && !(this.selected === i && this.unitSelected));
  }

  // ---------- rendering ----------
  private toastText = '';
  private toast(text: string) {
    this.toastText = text;
    if (this.state) this.render();
    else document.getElementById('err')?.replaceChildren(text);
    this.later(3500, () => { this.toastText = ''; if (this.state) this.render(); });
  }

  /** Own units that can still move or strike this turn. */
  private idle() {
    const s = this.state!;
    return s.units.filter((u) => u.owner === this.viewer && (moveTargets(s, u).size > 0 || attackTargets(s, u).length > 0));
  }

  private render() {
    const s = this.state;
    if (!s) return;
    const me = s.players[this.viewer]!;
    const current = s.players[s.current]!;
    const mine = this.myTurn();
    const sel = this.selected !== null && this.unitSelected ? unitAt(s, this.selected) : null;
    this.renderer.overlay = {
      selected: this.selected,
      moves: sel && mine && sel.owner === this.viewer ? [...moveTargets(s, sel).keys()] : [],
      attacks: sel && mine && sel.owner === this.viewer ? attackTargets(s, sel) : [],
    };
    const stat = (name: Parameters<typeof icon>[0], label: string, value: string, title = '') =>
      `<span class="stat" title="${esc(title)}">${icon(name)}<span><small>${label}</small><b>${value}</b></span></span>`;
    const age = ageOf(me.techs.length);
    const next = AGES[age + 1];
    const from = AGES[age]!.techs;
    const fill = next ? ((me.techs.length - from) / (next.techs - from)) * 100 : 100;
    const extras = Object.entries(incomeExtras(s, me.id)).filter(([, v]) => v).map(([k, v]) => `${k} +${v}`);
    const total = income(s, me.id);
    const breakdown = [`Cities and more +${total - Object.values(incomeExtras(s, me.id)).reduce((a, b) => a + b, 0)}`, ...extras].join('\n');
    const idle = mine ? this.idle().length : 0;

    const top = `<div id="top"><div class="stats">
      <span class="crest" style="--tribe:${TRIBES[me.tribe].color}" title="${TRIBES[me.tribe].name}"></span>
      <span class="who"><small>${TRIBES[me.tribe].name}</small><b>${esc(me.name)}</b></span>
      ${stat('coin', 'Coins', `${me.coins} <em>+${total}</em>`, breakdown)}
      ${stat('turn', 'Turn', s.setup.mode === 'score' ? `${s.turn}/${TURN_LIMIT}` : String(s.turn))}
      ${stat('score', 'Score', String(score(s, me.id)))}
      <button class="age" data-do="open" data-arg="tech" title="${next ? `${next.techs - me.techs.length} more techs to the ${next.name}: ${next.perk}` : 'The final age'}">
        <small>${AGES[age]!.name}</small><span class="bar"><i style="width:${fill}%"></i></span></button></div>
      <div class="row nav"><button data-do="open" data-arg="tech">${icon('tech')}<span>Tech tree</span></button>
      <button data-do="open" data-arg="diplo">${icon('tribes')}<span>Tribes</span>${me.offers.length ? '<i class="dot"></i>' : ''}</button>
      <button data-do="open" data-arg="menu" aria-label="Menu">${icon('menu')}<span>Menu</span></button></div></div>`;
    const waiting = !mine && !s.over ? `<div class="toast thinking"><i></i><i></i><i></i> ${s.current === this.viewer ? 'Sending…' : `${esc(current.name)} is playing`}</div>` : '';
    const banner = this.banner ? `<div class="banner" aria-live="polite"><h2>${esc(this.banner.text)}</h2><p>${esc(this.banner.sub)}</p></div>` : '';
    const bottom = `<div id="bottom">${this.panel()}
      <div class="corner"><div class="mapslot"></div>
      <div class="row end">${idle ? `<button data-do="next" title="Next unit (N)">Next unit <b class="count">${idle}</b></button>` : ''}
      <button id="endturn" class="primary${mine && !idle ? ' ready' : ''}" data-do="end" ${mine ? '' : 'disabled'}>End turn ▶</button></div></div></div>`;

    // Rebuilding the DOM would lose scroll positions inside dialogs and the panel.
    const scrolled = ['.treewrap', '.card', '#panel'].map((q) => { const el = this.ui.querySelector(q); return [q, el?.scrollLeft ?? 0, el?.scrollTop ?? 0] as const; });
    this.ui.innerHTML = top + banner + waiting + bottom + (this.toastText ? `<div class="toast" role="alert">${esc(this.toastText)}</div>` : '') + this.modal();
    this.ui.querySelector('.mapslot')!.append(this.minimap);
    for (const [q, x, y] of scrolled) { const el = this.ui.querySelector(q); if (el) { el.scrollLeft = x; el.scrollTop = y; } }
    this.paintPortraits();
  }

  private paintPortraits() {
    const s = this.state!;
    for (const el of this.ui.querySelectorAll<HTMLCanvasElement>('canvas[data-unit]')) {
      const tribe = TRIBES[s.players[Number(el.dataset.owner)]!.tribe];
      const c = el.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, el.width, el.height);
      const k = el.width / 84;
      c.setTransform(k, 0, 0, k, el.width / 2, el.height * 0.74);
      art.unit(c, el.dataset.unit as UnitType, tribe.color, tribe.dark, { t: 0, seed: 1, walking: false, facing: 1, swing: 0 });
    }
  }

  private portrait(type: UnitType, owner: number, size = 44) {
    return `<canvas class="portrait" data-unit="${type}" data-owner="${owner}" width="${size * 3}" height="${size * 3}" style="width:${size}px;height:${size}px"></canvas>`;
  }

  private button(label: string, sub: string, action: Action, ok = true) {
    const art = action.type === 'train' ? this.portrait(action.kind, this.viewer, 38) : '';
    return `<button class="act" data-do="act" data-arg="${esc(JSON.stringify(action))}" ${ok && this.myTurn() ? '' : 'disabled'}>${art}<span>${esc(label)}<small>${esc(sub)}</small></span></button>`;
  }

  private panel(): string {
    const s = this.state!;
    const i = this.selected;
    if (i === null) return '<span></span>';
    const tile = s.tiles[i]!;
    const me = s.players[this.viewer]!;
    const u = unitAt(s, i);
    const city = cityAt(s, i);
    const parts: string[] = [];
    const acts: string[] = [];
    const rich: GameState = { ...s, players: s.players.map((p) => (p.id === s.current ? { ...p, coins: 9999 } : p)) };

    if (u && this.unitSelected) {
      const def = UNITS[u.type];
      const chip = (label: string, v: number | string) => `<span class="chip"><small>${label}</small><b>${v}</b></span>`;
      parts.push(`<div class="head">${this.portrait(u.type, u.owner, 56)}<div><h3>${def.name}${u.veteran ? ' ★' : ''} <span class="muted">· ${esc(s.players[u.owner]!.name)}</span></h3>
        <span class="bar hp"><i style="width:${(u.hp / maxHp(u)) * 100}%"></i></span>
        <div class="row chips">${chip('HP', `${u.hp}/${maxHp(u)}`)}${chip('ATK', attackOf(s, u))}${chip('DEF', def.def)}${chip('MOVE', moveRange(s, u))}${chip('RANGE', attackRange(s, u))}</div>
        ${u.cargo ? `<div class="muted">Carrying ${UNITS[u.cargo].name}</div>` : ''}</div></div>`);
      if (u.owner === this.viewer && s.current === this.viewer) {
        if (canCapture(s, u)) acts.push(this.button('Capture', 'Claim this place', { type: 'capture', unit: u.id }));
        if (canRuin(s, u)) acts.push(this.button('Explore ruin', 'Find a reward', { type: 'ruin', unit: u.id }));
        if (canFound(s, u)) acts.push(this.button('Found city', 'Settle here', { type: 'found', unit: u.id }));
        if (canMend(s, u)) acts.push(this.button('Mend allies', '+4 to neighbours', { type: 'mend', unit: u.id }));
        const up = upgradeTarget(rich, u);
        if (up) acts.push(this.button(`Refit: ${UNITS[up].name}`, `${upgradeCost(s, me.id, up)} coins`, { type: 'upgrade', unit: u.id }, me.coins >= upgradeCost(s, me.id, up)));
        if (canRecover(s, u)) acts.push(this.button('Recover', 'Heal and wait', { type: 'recover', unit: u.id }));
        if (!u.done && !u.moved) acts.push(this.button('Disband', 'Refund half', { type: 'disband', unit: u.id }));
        const odds = attackTargets(s, u).map((to) => { const d = unitAt(s, to)!; const p = preview(s, u, d); return `${UNITS[d.type].name}: deal ${p.dmg}, take ${p.ret}`; });
        if (odds.length) parts.push(`<div class="muted">${esc(odds.join(' · '))}</div>`);
      }
    } else {
      const owner = ownerOf(s, i);
      const title = city ? city.name : tile.village ? 'Village' : tile.ruin ? 'Ruin' : tile.monument ? MONUMENTS[tile.monument].name
        : tile.b ? BUILDINGS[tile.b].name : TERRAIN_NAMES[tile.t];
      parts.push(`<h3>${esc(title)}${tile.r ? ` <span class="muted">· ${tile.r}</span>` : ''}${owner !== null ? ` <span class="muted">· ${esc(s.players[owner]!.name)}</span>` : ''}</h3>`);
      if (city && city.owner === this.viewer) {
        parts.push(`<span class="bar pop"><i style="width:${(city.pop / (city.level + 1)) * 100}%"></i></span><div class="muted">Level ${city.level} · population ${city.pop}/${city.level + 1} · units ${unitCount(s, city.id)}/${unitCap(s, city)}${city.wall ? ' · rampart' : ''}</div>`);
        if (s.current === this.viewer) {
          for (const kind of trainable(s, city)) acts.push(this.button(UNITS[kind].name, `${UNITS[kind].cost} coins`, { type: 'train', city: city.id, kind }, canTrain(s, city, kind)));
        }
      } else if (s.current === this.viewer) {
        if (canHarvest(rich, i)) acts.push(this.button('Harvest', `${harvestCost(s)} coins · +1 pop`, { type: 'harvest', at: i }, canHarvest(s, i)));
        for (const kind of Object.keys(BUILDINGS) as BuildKind[]) {
          const def = BUILDINGS[kind];
          if (canBuild(rich, i, kind)) acts.push(this.button(def.name, `${buildCost(s, kind)} coins${def.pop ? ` · +${def.pop} pop` : ''}`, { type: 'build', at: i, kind }, canBuild(s, i, kind)));
        }
        const terra: [TerraKind, string, string][] = [['clear', 'Clear forest', '+2 coins'], ['burn', 'Burn forest', '5 coins · grain'], ['grow', 'Grow forest', '5 coins']];
        for (const [kind, label, sub] of terra) if (canTerraform(rich, i, kind)) acts.push(this.button(label, sub, { type: 'terraform', at: i, kind }, canTerraform(s, i, kind)));
        for (const kind of Object.keys(MONUMENTS) as Monument[]) if (monumentReady(s, me.id, kind) && canMonument(s, i, kind)) acts.push(this.button(MONUMENTS[kind].name, 'Monument · +3 pop', { type: 'monument', at: i, kind }));
      }
    }
    return `<div id="panel">${parts.join('')}${acts.length ? `<div class="acts">${acts.join('')}</div>` : ''}</div>`;
  }

  private modal(): string {
    const s = this.state!;
    const me = s.players[this.viewer]!;
    const wrap = (body: string, wide = false, solid = false) => `<div class="screen ${solid ? 'solid' : 'dim'}"><div class="card${wide ? ' wide' : ''}">${body}</div></div>`;
    const close = '<div class="row end"><button class="primary" data-do="close">Close</button></div>';

    if (this.overlayName === 'handoff') {
      return wrap(`<h2>Pass the device</h2><p><b style="color:${TRIBES[me.tribe].dark}">${esc(me.name)}</b> of the ${TRIBES[me.tribe].name}, turn ${s.turn}. Your move.</p>
        <div class="row end"><button class="primary" data-do="close">I'm ready</button></div>`, false, true);
    }
    if (this.overlayName === 'end') {
      const rows = [...s.players].sort((a, b) => score(s, b.id) - score(s, a.id))
        .map((p) => `<div class="row"><span class="swatch" style="background:${TRIBES[p.tribe].color}"></span><b>${esc(p.name)}</b><span>${score(s, p.id)} points${p.alive ? '' : ' · fallen'}</span></div>`).join('');
      return wrap(`<h2>${s.winner === null ? 'No one is left' : `${esc(s.players[s.winner]!.name)} wins`}</h2>${rows}<div class="row end"><button data-do="close">View map</button><button class="primary" data-do="title">Main menu</button></div>`);
    }
    const pending = s.cities.find((c) => c.owner === this.viewer && c.pending.length);
    if (pending && this.myTurn()) {
      return wrap(`<h2>${esc(pending.name)} reached level ${pending.pending[0]}</h2><p>Choose one reward.</p><div class="grid">${rewardOptions(pending.pending[0]!)
        .map((r) => this.button(REWARDS[r].name, REWARDS[r].text, { type: 'reward', city: pending.id, reward: r })).join('')}</div>`);
    }
    if (this.overlayName === 'tech') return techTree(s, me, this.inspect, this.myTurn());
    if (this.overlayName === 'diplo') {
      const rows = s.players.filter((p) => p.id !== me.id).map((p) => {
        const peace = atPeace(s, me.id, p.id);
        const acts: string[] = [];
        if (p.alive) {
          if (me.offers.includes(p.id)) acts.push(this.button('Accept peace', 'They offered', { type: 'acceptPeace', target: p.id }));
          else if (!peace && me.techs.includes('envoys')) acts.push(this.button('Offer peace', p.offers.includes(me.id) ? 'Sent' : 'Needs their yes', { type: 'offerPeace', target: p.id }, !p.offers.includes(me.id)));
          if (peace) acts.push(this.button('Declare war', 'Break the treaty', { type: 'declareWar', target: p.id }));
          if (peace && me.techs.includes('envoys') && !me.embassy.includes(p.id)) acts.push(this.button('Embassy', '8 coins · +2/turn', { type: 'embassy', target: p.id }, me.coins >= 8));
        }
        return `<div class="row"><span class="swatch" style="background:${TRIBES[p.tribe].color}"></span><b>${esc(p.name)}</b><span>${TRIBES[p.tribe].name} · ${!p.alive ? 'fallen' : peace ? 'peace' : 'war'}</span><span class="acts">${acts.join('')}</span></div>`;
      }).join('');
      const goals = (Object.keys(MONUMENTS) as Monument[]).map((m) => `<p>${me.monuments.includes(m) ? '✔' : '○'} <b>${MONUMENTS[m].name}</b> — ${MONUMENTS[m].goal}</p>`).join('');
      return wrap(`<h2>Tribes</h2>${rows}<p><i>${TRIBES[me.tribe].blurb}</i></p><h3>Monuments</h3>${goals}${close}`);
    }
    if (this.overlayName === 'menu') {
      return wrap(`<h2>Menu</h2>${this.room ? `<p>Room code <b>${this.code}</b></p>` : '<p>This game saves automatically.</p>'}
        <div class="grid"><button data-do="mute">Sound: ${audio.muted ? 'off' : 'on'}</button><button data-do="title">Main menu</button>
        <button class="danger" data-do="act" data-arg="${esc('{"type":"resign"}')}" ${this.myTurn() ? '' : 'disabled'}>Resign</button></div>${close}`);
    }
    return '';
  }

  private handle(what: string, arg: string) {
    switch (what) {
      case 'title': history.replaceState(null, '', location.pathname); this.title(); break;
      case 'setup': this.setup(); break;
      case 'start': this.startLocal(); break;
      case 'help': this.help(); break;
      case 'continue': {
        try { this.begin(JSON.parse(localStorage.getItem(SAVE)!) as GameState); }
        catch { localStorage.removeItem(SAVE); this.title(); }
        break;
      }
      case 'online': this.onlineScreen(); break;
      case 'host': case 'join': void this.online(what); break;
      case 'begin': void this.net!.startRoom(this.code, this.room!.seats).catch((e: Error) => this.toast(e.message)); break;
      case 'open': if (this.state && this.overlayName !== 'handoff' && this.overlayName !== 'end') { this.overlayName = arg as 'tech'; this.render(); } break;
      case 'inspect': this.inspect = arg as TechId; this.render(); break;
      case 'next': {
        if (!this.state || !this.myTurn()) break;
        const list = this.idle();
        if (!list.length) break;
        const at = list.findIndex((u) => u.at === this.selected && this.unitSelected);
        const u = list[(at + 1) % list.length]!;
        this.renderer.centre(u.at, true);
        this.select(u.at, true);
        break;
      }
      case 'close': this.overlayName = null; this.render(); break;
      case 'mute': audio.toggleMute(); this.render(); break;
      case 'end': this.overlayName = null; this.act({ type: 'endTurn' }); break;
      case 'act': {
        const action = JSON.parse(arg) as Action;
        if (action.type === 'resign') this.overlayName = null;
        this.act(action);
        break;
      }
    }
  }
}
