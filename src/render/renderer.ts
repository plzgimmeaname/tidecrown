import { TRIBES } from '../engine/data';
import { around, xy } from '../engine/mapgen';
import { cityAt, cityById, isWater, maxHp, ownerOf, visibleTiles } from '../engine/rules';
import type { GameEvent, GameState, Unit, UnitType } from '../engine/types';
import * as art from './sprites';
import { TH, TW, type Ctx } from './sprites';

export interface Overlay { selected: number | null; moves: number[]; attacks: number[] }
interface Walk { unit: number; points: number[]; start: number; dur: number }
interface Strike { unit: number; from: number; to: number; start: number; ranged: UnitType | null; target: number | null }
interface Ghost { id: number; type: UnitType; owner: number; at: number; fall: number }
interface Floater { at: number; text: string; color: string; start: number }
interface Particle { x: number; y: number; vx: number; vy: number; g: number; size: number; color: string; start: number; life: number; star: boolean }

const STRIKE = 420;
const UI_FONT = '"Avenir Next", system-ui, sans-serif';

export class Renderer {
  private c: Ctx;
  private zoom = 1;
  private camX = 0;
  private camY = 0;
  private goal: [number, number] | null = null;
  private state: GameState | null = null;
  private viewer = 0;
  private visible: boolean[] = [];
  private known: boolean[] = [];
  private revealed = new Map<number, number>();
  private popped = new Map<number, number>();
  private order: number[] = [];
  overlay: Overlay = { selected: null, moves: [], attacks: [] };
  private walks: Walk[] = [];
  private strikes: Strike[] = [];
  private ghosts: Ghost[] = [];
  private floaters: Floater[] = [];
  private particles: Particle[] = [];
  private facing = new Map<number, 1 | -1>();
  private raf = 0;
  private last = 0;
  private minimap: HTMLCanvasElement | null = null;
  private dpr = 2;
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  onTile: (i: number) => void = () => {};

  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
    this.bindInput();
    const resize = () => {
      // Supersample low-density screens for smoother edges.
      this.dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
      canvas.width = Math.round(canvas.clientWidth * this.dpr);
      canvas.height = Math.round(canvas.clientHeight * this.dpr);
    };
    new ResizeObserver(resize).observe(canvas);
    resize();
    const frame = (t: number) => { this.draw(t); this.raf = requestAnimationFrame(frame); };
    this.raf = requestAnimationFrame(frame);
  }

  destroy() { cancelAnimationFrame(this.raf); }

  set(state: GameState, viewer: number) {
    const fresh = !this.state || this.state.size !== state.size || this.state.setup.seed !== state.setup.seed || this.viewer !== viewer;
    this.state = state;
    this.viewer = viewer;
    this.visible = visibleTiles(state, viewer);
    const explored = state.players[viewer]!.explored;
    if (fresh) {
      this.revealed.clear();
      this.popped.clear();
      this.walks = []; this.strikes = []; this.ghosts = []; this.floaters = []; this.particles = [];
      this.order = Array.from({ length: state.size * state.size }, (_, i) => i).sort((a, b) => {
        const [ax, ay] = xy(a, state.size); const [bx, by] = xy(b, state.size); return ax + ay - bx - by || ax - bx;
      });
    } else {
      const now = performance.now();
      explored.forEach((seen, i) => { if (seen && !this.known[i]) this.revealed.set(i, now); });
    }
    this.known = [...explored];
  }

  /** World position of a tile centre. */
  private world(i: number): [number, number] {
    const [x, y] = xy(i, this.state!.size);
    return [(x - y) * (TW / 2), (x + y) * (TH / 2)];
  }

  private lift(i: number) { return isWater(this.state!.tiles[i]!) ? 4 : -4; }

  centre(i: number, smooth = false) {
    if (!this.state) return;
    const to = this.world(i);
    if (smooth && !this.still) this.goal = to;
    else { [this.camX, this.camY] = to; this.goal = null; }
  }

  fit() {
    const w = this.canvas.clientWidth;
    this.zoom = Math.max(0.6, Math.min(1.3, w / 850));
  }

  private toScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.camX) * this.zoom + this.canvas.clientWidth / 2, (wy - this.camY) * this.zoom + this.canvas.clientHeight / 2];
  }

  tileToScreen(i: number): [number, number] { return this.toScreen(...this.world(i)); }

  private pick(px: number, py: number): number | null {
    const s = this.state;
    if (!s) return null;
    const wx = (px - this.canvas.clientWidth / 2) / this.zoom + this.camX;
    const wy = (py - this.canvas.clientHeight / 2) / this.zoom + this.camY;
    const x = Math.round(wx / TW + wy / TH);
    const y = Math.round(wy / TH - wx / TW);
    return x >= 0 && y >= 0 && x < s.size && y < s.size ? y * s.size + x : null;
  }

  zoomBy(factor: number) { this.zoom = Math.max(0.4, Math.min(2.6, this.zoom * factor)); }

  private bindInput() {
    const pointers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pinch = 0;
    const el = this.canvas;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.goal = null;
      if (pointers.size === 1) moved = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const next = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, next);
      if (pointers.size === 1) {
        this.camX -= (next.x - prev.x) / this.zoom;
        this.camY -= (next.y - prev.y) / this.zoom;
        moved += Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y);
      } else {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        if (pinch) this.zoomBy(d / pinch);
        pinch = d;
        moved = 99;
      }
    });
    const up = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      pinch = 0;
      if (e.type === 'pointerup' && moved < 8 && !pointers.size) {
        const r = el.getBoundingClientRect();
        const i = this.pick(e.clientX - r.left, e.clientY - r.top);
        if (i !== null) this.onTile(i);
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  }

  private burst(at: number, colors: string[], count: number, star = false, delay = 0) {
    if (this.still) return;
    const [x, y] = this.world(at);
    const start = performance.now() + delay;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.04 + Math.random() * 0.1;
      this.particles.push({
        x: x + Math.cos(a) * 10, y: y - 14 + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 0.09,
        g: 0.00022, size: 2 + Math.random() * 3, color: colors[i % colors.length]!, start, life: 550 + Math.random() * 450, star,
      });
    }
  }

  /** Queue animations for what the viewer can see; returns how long they run. */
  play(events: GameEvent[]): number {
    const now = performance.now();
    let cursor = 0;
    let length = 0;
    for (const e of events) {
      if (e.k === 'attack') {
        if (!this.visible[e.from] && !this.visible[e.to]) continue;
        const target = this.state!.units.find((u) => u.at === e.to)?.id ?? null;
        this.strikes.push({ unit: e.unit, from: e.from, to: e.to, start: now, ranged: e.ranged, target });
        this.floaters.push({ at: e.to, text: `-${e.dmg}`, color: '#ff6b5e', start: now + STRIKE / 2 });
        this.burst(e.to, ['#fff', '#ffd766', '#ff6b5e'], 12, false, STRIKE / 2);
        if (e.ret) this.floaters.push({ at: e.from, text: `-${e.ret}`, color: '#ffb05e', start: now + STRIKE });
        cursor = STRIKE;
      } else if (e.k === 'move') {
        const points = [e.from, ...e.path];
        if (!points.some((p) => this.visible[p])) continue;
        const dur = 190 * e.path.length;
        this.walks.push({ unit: e.unit, points, start: now + cursor, dur });
        length = Math.max(length, cursor + dur);
      } else if (e.k === 'die') {
        if (!this.visible[e.at]) continue;
        const fall = now + (cursor ? STRIKE / 2 : 0);
        this.ghosts.push({ id: e.unit, type: e.type, owner: e.owner, at: e.at, fall });
        this.burst(e.at, ['#e8ecf5', '#aab3c8', '#fff'], 16, false, fall - now);
      } else if (e.k === 'float' && this.visible[e.at]) {
        this.floaters.push({ at: e.at, text: e.text, color: '#ffe27a', start: now });
      } else if (e.k === 'fx' && this.visible[e.at]) {
        if (e.fx !== 'heal') this.popped.set(e.at, now);
        const colors = e.fx === 'build' ? ['#d8c49a', '#a98a62', '#fff1c9'] : e.fx === 'heal' ? ['#8ff0a0', '#e6ffe9'] : ['#ffd766', '#fff', '#8ff0ff'];
        this.burst(e.at, colors, e.fx === 'build' ? 14 : 26, e.fx !== 'build');
        length = Math.max(length, 300);
      }
    }
    return Math.max(cursor, length);
  }

  private draw(t: number) {
    const c = this.c;
    const dt = Math.min(64, t - this.last || 16);
    this.last = t;
    if (this.goal) {
      const k = 1 - Math.exp(-dt / 140);
      this.camX += (this.goal[0] - this.camX) * k;
      this.camY += (this.goal[1] - this.camY) * k;
      if (Math.hypot(this.goal[0] - this.camX, this.goal[1] - this.camY) < 1) this.goal = null;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.state;
    if (!s) return;
    const clock = this.still ? 0 : t;
    const me = s.players[this.viewer]!;
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    const z = this.zoom;
    c.setTransform(this.dpr * z, 0, 0, this.dpr * z, this.dpr * (W / 2 - this.camX * z), this.dpr * (H / 2 - this.camY * z));
    c.imageSmoothingQuality = 'high';

    const drawn = this.order.filter((i) => {
      const [sx, sy] = this.tileToScreen(i);
      return sx > -TW * z && sx < W + TW * z && sy > -TH * z * 2 && sy < H + TH * z * 3;
    });
    for (const i of drawn) this.ground(i, clock, me.explored[i]!);
    this.highlights(clock);

    this.walks = this.walks.filter((w) => t < w.start + w.dur);
    this.strikes = this.strikes.filter((k) => t < k.start + STRIKE);
    this.ghosts = this.ghosts.filter((g) => t < g.fall + 450);
    for (const i of drawn) if (me.explored[i]) this.objects(i, t, clock);
    for (const w of this.walks) this.walking(w, t, clock);
    for (const k of this.strikes) if (k.ranged) this.projectile(k, t);
    this.sky(clock);

    for (const city of s.cities) if (me.explored[city.at]) this.banner(...this.world(city.at), city.id);
    this.markers(clock);
    this.effects(t, dt);
    this.drawMinimap();
  }

  private ground(i: number, t: number, explored: boolean) {
    const c = this.c;
    const s = this.state!;
    const tile = s.tiles[i]!;
    const [x, y] = this.world(i);
    const hw = TW / 2;
    const hh = TH / 2;
    const fade = this.revealed.has(i) ? Math.min(1, (performance.now() - this.revealed.get(i)!) / 700) : 1;
    c.save();
    c.translate(x, y);
    if (!explored || fade < 1) {
      const drift = Math.sin(t / 1600 + i) * 3;
      art.poly(c, [0, -hh, hw, 0, 0, hh, -hw, 0], '#192a45', '#243a5e', 1);
      art.disc(c, -14 + drift, 2, 26, 12, 'rgba(120,145,190,.16)');
      art.disc(c, 14 - drift, -6, 20, 10, 'rgba(140,165,205,.13)');
      art.disc(c, drift, 8, 16, 7, 'rgba(100,125,170,.14)');
    }
    if (!explored) { c.restore(); return; }
    c.globalAlpha = fade;
    const water = isWater(tile);
    c.translate(0, this.lift(i) - (1 - fade) * 14);
    art.ground(c, tile.t, i % 5);
    if (water) this.water(i, t);

    const owner = ownerOf(s, i);
    if (owner !== null) {
      const color = TRIBES[s.players[owner]!.tribe].color;
      const [tx, ty] = xy(i, s.size);
      const edge = (nx: number, ny: number, pts: number[]) => {
        const out = nx < 0 || ny < 0 || nx >= s.size || ny >= s.size || ownerOf(s, ny * s.size + nx) !== owner;
        if (out) art.line(c, pts, color, 3.5);
      };
      c.setLineDash([9, 6]);
      c.lineDashOffset = -t / 90;
      edge(tx, ty - 1, [3, -hh + 2, hw - 3, -1]);
      edge(tx + 1, ty, [hw - 3, 1, 3, hh - 2]);
      edge(tx, ty + 1, [-3, hh - 2, -hw + 3, 1]);
      edge(tx - 1, ty, [-hw + 3, -1, -3, -hh + 2]);
      c.setLineDash([]);
    }

    if (tile.road || tile.bridge) {
      const links = around(i, 1, s.size).filter((j) => s.tiles[j]!.road || s.tiles[j]!.bridge || cityAt(s, j));
      const [tx, ty] = xy(i, s.size);
      const ends = (links.length ? links : [i]).map((j) => {
        const [jx, jy] = xy(j, s.size);
        return [((jx - tx - (jy - ty)) * hw) / 2, ((jx - tx + jy - ty) * hh) / 2] as const;
      });
      const stroke = (color: string, width: number) => { for (const [ex, ey] of ends) art.line(c, [0, 0, ex, ey], color, width); };
      stroke(tile.bridge ? '#5d3f2b' : '#a8905f', tile.bridge ? 18 : 12);
      stroke(tile.bridge ? '#c49a6a' : '#e8d8ac', tile.bridge ? 13 : 8);
      c.setLineDash(tile.bridge ? [3, 5] : [2, 9]);
      stroke('rgba(90,65,35,.55)', tile.bridge ? 13 : 4);
      c.setLineDash([]);
    }
    c.restore();
  }

  /** Waves plus surf along every edge that touches land. */
  private water(i: number, t: number) {
    const c = this.c;
    const s = this.state!;
    const [tx, ty] = xy(i, s.size);
    const hw = TW / 2;
    const hh = TH / 2;
    const wave = Math.sin(t / 900 + i * 1.7) * 8;
    c.lineCap = 'round';
    c.lineWidth = 1.8;
    c.strokeStyle = `rgba(255,255,255,${0.28 + Math.sin(t / 700 + i) * 0.14})`;
    c.beginPath();
    c.moveTo(-24 + wave, -4); c.quadraticCurveTo(-14 + wave, -10, -4 + wave, -4);
    c.moveTo(4 - wave, 11); c.quadraticCurveTo(14 - wave, 5, 24 - wave, 11);
    c.stroke();
    const sides: [number, number, number, number, number, number][] = [
      [0, -1, 0, -hh, hw, 0], [1, 0, hw, 0, 0, hh], [0, 1, 0, hh, -hw, 0], [-1, 0, -hw, 0, 0, -hh],
    ];
    for (const [dx, dy, x0, y0, x1, y1] of sides) {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= s.size || ny >= s.size || isWater(s.tiles[ny * s.size + nx]!)) continue;
      const inset = 0.9 - Math.abs(Math.sin(t / 800 + i + dx)) * 0.08;
      art.line(c, [x0 * inset, y0 * inset, x1 * inset, y1 * inset], 'rgba(240,253,255,.75)', 3);
      art.line(c, [x0 * (inset - 0.14), y0 * (inset - 0.14), x1 * (inset - 0.14), y1 * (inset - 0.14)], 'rgba(240,253,255,.25)', 2);
    }
    const spark = Math.sin(t / 500 + i * 2.3);
    if (spark > 0.9) art.disc(c, ((i * 29) % 50) - 25, ((i * 13) % 20) - 10, (spark - 0.9) * 24, 1.2, '#fff');
  }

  private objects(i: number, now: number, t: number) {
    const c = this.c;
    const s = this.state!;
    const tile = s.tiles[i]!;
    const [x, y] = this.world(i);
    const owner = ownerOf(s, i);
    const tribe = owner === null ? null : TRIBES[s.players[owner]!.tribe];
    c.save();
    c.translate(x, y + this.lift(i));
    const city = cityAt(s, i);
    if (tile.t === 'mountain') art.mountain(c, i % 3, tile.r === 'ore' && !tile.b);
    if (tile.t === 'forest') {
      const spots = tile.r || tile.b ? [[-33, -1], [-12, -17], [27, -9]] : [[-10, -15], [-31, 2], [24, -4], [4, 13]];
      spots.forEach(([tx, ty], k) => {
        const kind = (Math.floor(i / 7) + (k % 4 === 0 ? 1 : 0)) % 3;
        art.tree(c, tx!, ty!, 0.72 + ((i + k) % 3) * 0.1, kind, Math.sin(t / 900 + i + k) * 0.035);
      });
    }
    if (tile.r && tile.r !== 'ore') art.resource(c, tile.r, t);
    const pop = this.popped.get(i);
    if (pop !== undefined) {
      const p = Math.min(1, (now - pop) / 420);
      if (p >= 1) this.popped.delete(i);
      // overshoot, then settle
      const k = 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
      c.scale(Math.max(0.05, k), Math.max(0.05, k));
    }
    if (tile.b) art.building(c, tile.b, tribe?.color ?? '#999', tribe?.dark ?? '#666', t);
    if (tile.monument) art.monument(c, tile.monument, tribe?.color ?? '#999', tribe?.dark ?? '#666', t);
    if (tile.village) art.village(c, t);
    if (tile.ruin) art.ruin(c, t);
    if (city && tribe) art.city(c, city.level, tribe.color, tribe.dark, city.wall, city.capitalOf >= 0, t, i);
    c.restore();

    for (const g of this.ghosts) {
      if (g.at !== i) continue;
      const p = Math.max(0, (now - g.fall) / 450);
      const look = TRIBES[s.players[g.owner]!.tribe];
      c.save();
      c.globalAlpha = 1 - p;
      c.translate(x, y + this.lift(i) - p * 16);
      art.unit(c, g.type, look.color, look.dark, { t, seed: g.id, walking: false, facing: this.facing.get(g.id) ?? 1, swing: 0 });
      c.restore();
    }
    const u = s.units.find((v) => v.at === i);
    if (u && !this.walks.some((w) => w.unit === u.id) && this.shown(u.owner, i, u.type === 'shade')) {
      let ux = x;
      let uy = y + this.lift(i) + (city ? 16 : 0);
      let swing = 0;
      const strike = this.strikes.find((k) => k.unit === u.id);
      if (strike) {
        swing = Math.min(1, Math.max(0.001, (now - strike.start) / STRIKE));
        const [tx, ty] = this.world(strike.to);
        const [fx, fy] = this.world(strike.from);
        this.facing.set(u.id, tx - ty * 0.001 >= fx ? 1 : -1);
        if (!strike.ranged) {
          const reach = Math.sin(swing * Math.PI) * 0.4;
          ux += (tx - fx) * reach;
          uy += (ty - fy) * reach - Math.sin(swing * Math.PI) * 8;
        }
      }
      const hit = this.strikes.find((k) => k.target === u.id);
      if (hit) {
        const p = (now - hit.start - STRIKE / 2) / (STRIKE / 2);
        if (p > 0 && p < 1) ux += Math.sin(p * Math.PI * 6) * 6 * (1 - p);
      }
      this.drawUnit(u, ux, uy, t, false, swing);
    }
  }

  private walking(w: Walk, now: number, t: number) {
    const u = this.state!.units.find((v) => v.id === w.unit);
    if (!u) return;
    const f = Math.max(0, Math.min(0.999, (now - w.start) / w.dur)) * (w.points.length - 1);
    const k = Math.floor(f);
    const [x0, y0] = this.world(w.points[k]!);
    const [x1, y1] = this.world(w.points[k + 1]!);
    if (x1 !== x0) this.facing.set(u.id, x1 > x0 ? 1 : -1);
    const part = f - k;
    const ease = part * part * (3 - 2 * part);
    this.drawUnit(u, x0 + (x1 - x0) * ease, y0 + (y1 - y0) * ease - Math.sin(part * Math.PI) * 12, t, now >= w.start, 0);
  }

  private projectile(k: Strike, now: number) {
    const c = this.c;
    const p = (now - k.start) / (STRIKE / 2);
    if (p < 0 || p > 1) return;
    const [x0, y0] = this.world(k.from);
    const [x1, y1] = this.world(k.to);
    const arc = (q: number): [number, number] => [x0 + (x1 - x0) * q, y0 + (y1 - y0) * q - 22 - Math.sin(q * Math.PI) * 46];
    const [x, y] = arc(p);
    const [bx, by] = arc(Math.max(0, p - 0.1));
    if (k.ranged === 'bowman' || k.ranged === 'longbow' || k.ranged === 'ballista') {
      art.line(c, [bx, by, x, y], '#3b2a1c', k.ranged === 'ballista' ? 4 : 2.4);
      art.disc(c, x, y, 2.6, 2.6, '#eef3fa');
    } else {
      art.line(c, [bx, by, x, y], 'rgba(255,170,80,.6)', 6);
      art.disc(c, x, y, 5, 5, '#232a3a', '#ffb037', 2);
    }
  }

  /** Cloud shadows and a few birds drifting over the known map. */
  private sky(t: number) {
    if (this.still) return;
    const c = this.c;
    const s = this.state!;
    const spanX = s.size * TW;
    const spanY = s.size * TH;
    for (let i = 0; i < 4; i++) {
      const x = ((t * 0.012 + i * spanX * 0.31) % (spanX * 1.3)) - spanX * 0.65;
      const y = ((i * 0.27 + 0.1) % 1) * spanY;
      c.fillStyle = 'rgba(12,26,50,.09)';
      for (const [dx, dy, r] of [[0, 0, 70], [52, 8, 48], [-55, 12, 44]] as const) {
        c.beginPath(); c.ellipse(x + dx, y + dy, r, r * 0.45, 0, 0, Math.PI * 2); c.fill();
      }
    }
    const bx = ((t * 0.035) % (spanX * 1.6)) - spanX * 0.8;
    const by = spanY * 0.3 + Math.sin(t / 2600) * 60;
    for (let i = 0; i < 3; i++) {
      const x = bx - i * 17;
      const y = by + (i % 2) * 11 - 70;
      const flap = Math.sin(t / 130 + i * 2) * 4;
      art.line(c, [x - 6, y - flap, x, y, x + 6, y - flap], 'rgba(244,247,255,.85)', 1.6);
    }
  }

  private shown(owner: number, at: number, stealthy: boolean) {
    if (owner === this.viewer) return true;
    if (!this.visible[at]) return false;
    const s = this.state!;
    return !stealthy || around(at, 1, s.size).some((j) => s.units.some((u) => u.owner === this.viewer && u.at === j));
  }

  private banner(x: number, y: number, id: number) {
    const c = this.c;
    const city = cityById(this.state!, id)!;
    const tribe = TRIBES[this.state!.players[city.owner]!.tribe];
    c.font = `700 13px ${UI_FONT}`;
    const label = `${city.capitalOf >= 0 ? '★ ' : ''}${city.name}`;
    const w = c.measureText(label).width + 36;
    const pips = city.level + 1;
    c.fillStyle = tribe.dark;
    c.strokeStyle = '#14233a';
    c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(x - w / 2, y + 27, w, 20, 7); c.fill(); c.stroke();
    art.disc(c, x + w / 2 - 11, y + 37, 8, 8, '#fbf2da', '#14233a', 1);
    c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.fillText(label, x - 9, y + 41);
    c.fillStyle = '#14233a';
    c.font = `800 11px ${UI_FONT}`;
    c.fillText(String(city.level), x + w / 2 - 11, y + 41);
    const pw = Math.min(11, 72 / pips);
    for (let k = 0; k < pips; k++) {
      c.fillStyle = k < city.pop ? '#8ff0ff' : 'rgba(20,35,58,.8)';
      c.fillRect(x - (pips * pw) / 2 + k * pw, y + 49, pw - 1.5, 5);
    }
  }

  private drawUnit(u: Unit, x: number, y: number, t: number, walking: boolean, swing: number) {
    const c = this.c;
    const s = this.state!;
    const tribe = TRIBES[s.players[u.owner]!.tribe];
    c.save();
    c.translate(x, y);
    const spent = u.owner === s.current && u.owner === this.viewer && (u.done || (u.moved && u.attacked));
    if (spent) c.globalAlpha = 0.72;
    if (u.type === 'shade') c.globalAlpha *= 0.75;
    const facing = this.facing.get(u.id) ?? (u.owner % 2 ? -1 : 1);
    art.unit(c, u.type, tribe.color, tribe.dark, { t, seed: u.id, walking, facing, swing });
    c.globalAlpha = 1;
    const max = maxHp(u);
    const part = Math.max(0, u.hp / max);
    c.fillStyle = tribe.dark;
    c.strokeStyle = u.veteran ? '#ffd766' : '#fff';
    c.lineWidth = 1.6;
    c.beginPath(); c.roundRect(-34, -44, 21, 18, 6); c.fill(); c.stroke();
    c.fillStyle = part < 0.4 ? '#ffb0a5' : '#fff';
    c.font = `800 12px ${UI_FONT}`;
    c.textAlign = 'center';
    c.fillText(String(u.hp), -23.5, -30.5);
    c.fillStyle = '#14233a';
    c.fillRect(-34, -24, 21, 4);
    c.fillStyle = part > 0.6 ? '#7ce08a' : part > 0.3 ? '#ffd766' : '#ff6b5e';
    c.fillRect(-33, -23, 19 * part, 2);
    c.restore();
  }

  private highlights(t: number) {
    const c = this.c;
    const mark = (i: number, fill: string, stroke: string) => {
      const [x, y] = this.world(i);
      const lift = this.lift(i);
      const k = 0.84 + Math.sin(t / 260) * 0.03;
      art.poly(c, [x, y + lift - (TH / 2) * k, x + (TW / 2) * k, y + lift, x, y + lift + (TH / 2) * k, x - (TW / 2) * k, y + lift], fill, stroke, 2.5);
    };
    if (this.overlay.selected !== null) mark(this.overlay.selected, 'rgba(255,255,255,.2)', '#fff');
    for (const i of this.overlay.moves) mark(i, 'rgba(140,235,255,.34)', '#d6faff');
    for (const i of this.overlay.attacks) mark(i, 'rgba(255,80,60,.45)', '#ffd0c8');
  }

  /** Drawn above the scenery so trees and peaks never hide a legal target. */
  private markers(t: number) {
    const c = this.c;
    const pulse = 1 + Math.sin(t / 240) * 0.12;
    for (const i of this.overlay.moves) {
      const [x, y] = this.world(i);
      art.disc(c, x, y, 8 * pulse, 5 * pulse, '#e6fdff', '#14233a', 2);
    }
    for (const i of this.overlay.attacks) {
      const [x, y] = this.world(i);
      c.strokeStyle = '#ff5440';
      c.lineWidth = 3.5;
      c.beginPath(); c.ellipse(x, y + 2, 30 * pulse, 16 * pulse, 0, 0, Math.PI * 2); c.stroke();
    }
    if (this.overlay.selected !== null) {
      const [x, y] = this.world(this.overlay.selected);
      const by = y - 68 + Math.sin(t / 220) * 4;
      art.poly(c, [x - 8, by - 9, x + 8, by - 9, x, by + 2], '#ffd766', '#14233a', 2);
    }
  }

  private effects(now: number, dt: number) {
    const c = this.c;
    this.particles = this.particles.filter((p) => now < p.start + p.life);
    for (const p of this.particles) {
      if (now < p.start) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      c.globalAlpha = 1 - ((now - p.start) / p.life) ** 2;
      if (p.star) art.poly(c, [p.x, p.y - p.size * 1.6, p.x + p.size * 0.5, p.y, p.x, p.y + p.size * 1.6, p.x - p.size * 0.5, p.y], p.color);
      else art.disc(c, p.x, p.y, p.size, p.size, p.color);
    }
    c.globalAlpha = 1;
    this.floaters = this.floaters.filter((f) => now - f.start < 1500);
    for (const f of this.floaters) {
      if (now < f.start) continue;
      const [x, y] = this.world(f.at);
      const p = (now - f.start) / 1500;
      c.globalAlpha = 1 - p * p;
      c.font = `800 ${Math.round(20 + Math.max(0, 0.15 - p) * 60)}px ${UI_FONT}`;
      c.textAlign = 'center';
      c.lineWidth = 4.5;
      c.lineJoin = 'round';
      c.strokeStyle = '#14233a';
      c.strokeText(f.text, x, y - 46 - p * 36);
      c.fillStyle = f.color;
      c.fillText(f.text, x, y - 46 - p * 36);
      c.globalAlpha = 1;
    }
  }

  // ---------- minimap ----------
  setMinimap(el: HTMLCanvasElement | null) {
    this.minimap = el;
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      const s = this.state;
      if (!s) return;
      const r = el.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width - 0.5) * s.size;
      const v = ((e.clientY - r.top) / r.height) * s.size;
      const x = Math.max(0, Math.min(s.size - 1, Math.floor(v + u)));
      const y = Math.max(0, Math.min(s.size - 1, Math.floor(v - u)));
      this.centre(y * s.size + x, true);
    });
  }

  private drawMinimap() {
    const el = this.minimap;
    const s = this.state!;
    if (!el?.isConnected) return;
    const c = el.getContext('2d')!;
    const W = el.width;
    const H = el.height;
    c.clearRect(0, 0, W, H);
    const w = W / s.size / 2;
    const h = H / s.size / 2;
    const me = s.players[this.viewer]!;
    const fills: Record<string, string> = { field: '#93c464', forest: '#4f9358', mountain: '#9a9db0', shallow: '#45aac4', ocean: '#1f618c' };
    for (let i = 0; i < s.tiles.length; i++) {
      const [x, y] = xy(i, s.size);
      const cx = W / 2 + (x - y) * w;
      const cy = (x + y + 1) * h;
      const owner = ownerOf(s, i);
      const fill = !me.explored[i] ? '#22344f' : owner !== null ? TRIBES[s.players[owner]!.tribe].color : fills[s.tiles[i]!.t]!;
      art.poly(c, [cx, cy - h - 0.4, cx + w + 0.4, cy, cx, cy + h + 0.4, cx - w - 0.4, cy], fill);
      const u = s.units.find((v) => v.at === i);
      if (cityAt(s, i) && me.explored[i]) art.disc(c, cx, cy, w * 0.9, w * 0.9, '#fff', '#14233a', 1);
      else if (u && this.shown(u.owner, i, u.type === 'shade')) art.disc(c, cx, cy, w * 0.6, w * 0.6, TRIBES[s.players[u.owner]!.tribe].color, '#fff', 1);
    }
    // viewport outline
    const vw = (this.canvas.clientWidth / this.zoom / (s.size * TW)) * W;
    const vh = (this.canvas.clientHeight / this.zoom / (s.size * TH)) * H;
    const px = W / 2 + (this.camX / (s.size * TW)) * W;
    const py = ((this.camY + TH / 2) / (s.size * TH)) * H;
    c.strokeStyle = '#ffd766';
    c.lineWidth = 2;
    c.strokeRect(px - vw / 2, py - vh / 2, vw, vh);
  }
}
