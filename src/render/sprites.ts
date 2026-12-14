/** Original vector art for Tidecrown, drawn on a Canvas 2D context. Origin = tile centre. */
import type { Building, Monument, Resource, Terrain, UnitType } from '../engine/types';

export type Ctx = CanvasRenderingContext2D;
export const TW = 128;
export const TH = 66;
const INK = '#14233a';
const SCALE = 3; // cached art is painted at 3x so it stays crisp when zoomed

export function poly(c: Ctx, pts: number[], fill: string | CanvasGradient, stroke?: string, width = 1.2) {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.lineJoin = 'round'; c.stroke(); }
}
export function disc(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, stroke?: string, width = 1.2) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
export function line(c: Ctx, pts: number[], color: string, width: number) {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
}
const linear = (c: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: string[]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
const ball = (c: Ctx, x: number, y: number, r: number, light: string, dark: string) => {
  const g = c.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x, y, r * 1.1);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  return g;
};

/** Small deterministic noise so each tile variant gets its own details. */
const noise = (n: number) => {
  let seed = n * 2654435761;
  return () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 374761393) | 0;
    return ((seed >>> 0) % 10000) / 10000;
  };
};

const cache = new Map<string, HTMLCanvasElement>();
/** Paint once into an offscreen bitmap, then stamp it. (ax, ay) is the origin inside the box. */
export function stamp(c: Ctx, key: string, w: number, h: number, ax: number, ay: number, paint: (o: Ctx) => void) {
  let img = cache.get(key);
  if (!img) {
    img = document.createElement('canvas');
    img.width = w * SCALE;
    img.height = h * SCALE;
    const o = img.getContext('2d')!;
    o.scale(SCALE, SCALE);
    o.translate(ax, ay);
    paint(o);
    cache.set(key, img);
  }
  c.drawImage(img, -ax, -ay, w, h);
}

// ---------- ground ----------
const TOPS: Record<Terrain, [string, string]> = {
  field: ['#a6d577', '#7db455'],
  forest: ['#79b869', '#538f4f'],
  mountain: ['#aeb29a', '#878c7c'],
  hills: ['#a9c96a', '#7f9d4a'],
  desert: ['#f3d58e', '#dcae60'],
  marsh: ['#7f9a62', '#556f4a'],
  snow: ['#fbfdff', '#c9d9ec'],
  shallow: ['#5cc4d4', '#3299b8'],
  ocean: ['#2a75a3', '#175079'],
};

export function ground(c: Ctx, t: Terrain, variant: number) {
  const water = t === 'shallow' || t === 'ocean';
  stamp(c, `g-${t}-${variant}`, TW + 4, TH + 32, TW / 2 + 2, TH / 2 + 2, (o) => {
    const hw = TW / 2;
    const hh = TH / 2;
    const depth = water ? 10 : 20;
    const rnd = noise(variant * 31 + t.length * 977 + t.charCodeAt(0));
    // cliff faces with soil layers
    poly(o, [-hw, 0, 0, hh, 0, hh + depth, -hw, depth], water ? '#1b5a7e' : linear(o, 0, 0, 0, hh + depth, '#a57f55', '#6d5036'));
    poly(o, [0, hh, hw, 0, hw, depth, 0, hh + depth], water ? '#123f5e' : linear(o, 0, 0, 0, hh + depth, '#806043', '#4f3927'));
    if (!water) {
      for (const d of [8, 14]) {
        line(o, [-hw + 2, d, -2, hh + d - 1], 'rgba(40,24,14,.22)', 1.2);
        line(o, [2, hh + d - 1, hw - 2, d], 'rgba(40,24,14,.28)', 1.2);
      }
      for (let i = 0; i < 6; i++) {
        const x = (rnd() - 0.5) * TW * 0.85;
        const y = hh * (1 - Math.abs(x) / hw) + 5 + rnd() * 11;
        disc(o, x, y, 1.6 + rnd() * 2, 1.2 + rnd(), 'rgba(220,200,170,.4)');
      }
    }
    const [light, dark] = TOPS[t];
    const top = [0, -hh, hw, 0, 0, hh, -hw, 0];
    poly(o, top, linear(o, -hw / 2, -hh, hw / 2, hh, light, dark), 'rgba(20,35,58,.28)', 1);
    o.save();
    o.beginPath();
    o.moveTo(0, -hh); o.lineTo(hw, 0); o.lineTo(0, hh); o.lineTo(-hw, 0);
    o.clip();
    const spot = () => [(rnd() - 0.5) * TW, (rnd() - 0.5) * TH] as const;
    // soft patches
    for (let i = 0; i < 7; i++) {
      const [x, y] = spot();
      disc(o, x, y, 10 + rnd() * 16, 5 + rnd() * 8, rnd() < 0.5 ? 'rgba(255,255,220,.07)' : 'rgba(10,50,40,.07)');
    }
    if (water) {
      for (let i = 0; i < 9; i++) { const [x, y] = spot(); line(o, [x, y, x + 5 + rnd() * 6, y], 'rgba(255,255,255,.12)', 1.4); }
    } else if (t === 'desert') {
      for (let i = 0; i < 9; i++) {
        const [x, y] = spot();
        o.beginPath(); o.moveTo(x - 9, y); o.quadraticCurveTo(x, y - 4, x + 9, y);
        o.strokeStyle = i % 2 ? 'rgba(255,245,200,.75)' : 'rgba(150,100,40,.35)'; o.lineWidth = 1.2; o.stroke();
      }
      for (let i = 0; i < 22; i++) { const [x, y] = spot(); disc(o, x, y, 0.8, 0.6, 'rgba(140,95,40,.45)'); }
    } else if (t === 'snow') {
      for (let i = 0; i < 7; i++) { const [x, y] = spot(); disc(o, x, y, 8 + rnd() * 9, 3 + rnd() * 3, 'rgba(255,255,255,.85)'); disc(o, x + 2, y + 3, 7, 2, 'rgba(130,160,200,.18)'); }
      for (let i = 0; i < 18; i++) { const [x, y] = spot(); disc(o, x, y, 0.9, 0.7, 'rgba(120,150,190,.45)'); }
    } else if (t === 'marsh') {
      for (let i = 0; i < 6; i++) {
        const [x, y] = spot();
        disc(o, x, y, 7 + rnd() * 10, 3 + rnd() * 4, 'rgba(36,72,84,.7)', 'rgba(20,45,40,.5)', 1);
        line(o, [x - 4, y - 1, x + 2, y - 1], 'rgba(190,230,230,.5)', 1);
      }
      for (let i = 0; i < 26; i++) { const [x, y] = spot(); line(o, [x, y, x + (rnd() - 0.5) * 3, y - 5 - rnd() * 4], 'rgba(45,70,30,.75)', 1); }
    } else {
      // grass tufts, pebbles and the odd flower
      const blade = t === 'mountain' ? 'rgba(80,90,70,.55)' : t === 'forest' ? 'rgba(30,80,40,.6)' : 'rgba(80,135,50,.7)';
      for (let i = 0; i < 34; i++) {
        const [x, y] = spot();
        line(o, [x - 2, y - 3, x, y, x + 2, y - 4], i % 3 ? blade : 'rgba(215,240,160,.6)', 0.9);
      }
      for (let i = 0; i < (t === 'mountain' ? 16 : 5); i++) {
        const [x, y] = spot();
        disc(o, x, y + 1, 2.4, 1.4, 'rgba(30,40,40,.25)');
        disc(o, x, y, 2, 1.3, '#c4c6bd');
      }
      if (t === 'hills') for (let i = 0; i < 4; i++) { const [x, y] = spot(); disc(o, x, y, 9 + rnd() * 6, 4, 'rgba(230,245,170,.2)'); }
      if (t === 'field') for (let i = 0; i < 6; i++) { const [x, y] = spot(); disc(o, x, y, 1.5, 1.2, ['#fff6d8', '#ffd1e0', '#fff1a0'][i % 3]!); }
    }
    o.restore();
    line(o, [-hw + 1, 0, 0, -hh + 0.5, hw - 1, 0], 'rgba(255,255,230,.28)', 1.4);
  });
}

// ---------- scenery ----------
export function tree(c: Ctx, x: number, y: number, s: number, kind: number, sway: number) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  disc(c, 2, 0, 12, 5, 'rgba(10,35,25,.28)');
  c.transform(1, 0, sway, 1, 0, 0);
  stamp(c, `tree-${kind}`, 36, 50, 18, 46, (o) => {
    if (kind === 3) { // snow-laden pine
      poly(o, [-2.5, 0, -2, -10, 2, -10, 2.5, 0], '#5a3d28', INK, 0.8);
      for (const [y0, w] of [[-7, 14], [-17, 11.5], [-27, 9]] as const) {
        poly(o, [-w, y0, 0, y0 - 17, w, y0, 0, y0 + 3], linear(o, -w, 0, w, 0, '#5f8f84', '#2b5560'), INK, 1);
        poly(o, [-w * 0.62, y0 - 7, 0, y0 - 17, w * 0.62, y0 - 7, w * 0.25, y0 - 5, 0, y0 - 9, -w * 0.3, y0 - 4], '#f7fbff');
      }
    } else if (kind === 1) { // pine
      poly(o, [-2.5, 0, -2, -10, 2, -10, 2.5, 0], '#5a3d28', INK, 0.8);
      for (const [y0, w] of [[-7, 14], [-17, 11.5], [-27, 9]] as const) {
        poly(o, [-w, y0, 0, y0 - 17, w, y0, 0, y0 + 3], linear(o, -w, 0, w, 0, '#4c9a6b', '#1f5c48'), INK, 1);
        line(o, [-w * 0.45, y0 - 5, -1, y0 - 14], 'rgba(200,255,210,.35)', 1.2);
      }
    } else if (kind === 2) { // birch
      poly(o, [-2, 0, -1.5, -20, 1.5, -20, 2, 0], '#efe9d8', INK, 0.8);
      for (const y0 of [-5, -11, -15]) line(o, [-1.5, y0, 1, y0 - 1], '#4a4a48', 1);
      for (const [bx, by, r] of [[-6, -22, 8], [6, -24, 8], [0, -33, 9]] as const) disc(o, bx, by, r, r, ball(o, bx, by, r, '#c4dd6a', '#6f9c3c'), INK, 0.8);
    } else { // oak
      poly(o, [-3.5, 0, -2, -13, 2, -13, 3.5, 0], '#6a472e', INK, 0.8);
      line(o, [0, -9, -6, -16], '#6a472e', 2);
      for (const [bx, by, r] of [[-7, -18, 8.5], [7, -19, 8.5], [0, -27, 11]] as const) disc(o, bx, by, r, r, ball(o, bx, by, r, '#62b874', '#22603f'), INK, 0.9);
      const rnd = noise(7);
      for (let i = 0; i < 14; i++) disc(o, (rnd() - 0.5) * 20, -34 + rnd() * 18, 1.3, 1, 'rgba(190,240,170,.55)');
    }
  });
  c.restore();
}

export function mountain(c: Ctx, variant: number, ore: boolean) {
  stamp(c, `mt-${variant}-${ore}`, TW, 104, TW / 2, 74, (o) => {
    const h = 48 + variant * 5;
    disc(o, 4, 14, 46, 15, 'rgba(20,30,40,.22)');
    // back shoulder, then the main peak
    poly(o, [4, 6, 22, -h * 0.66, 44, 6], linear(o, 0, -h, 0, 10, '#9d9fb4', '#6d6c80'), INK);
    poly(o, [22, -h * 0.66, 44, 6, 26, 10], '#55546a');
    poly(o, [-46, 10, -22, -h * 0.45, -14, -h * 0.4, -6, -h, 8, -h * 0.55, 16, -h * 0.62, 34, 14, 4, 24],
      linear(o, -30, -h, 20, 20, '#b4b7ca', '#797a90'), INK);
    poly(o, [-6, -h, 8, -h * 0.55, 16, -h * 0.62, 34, 14, 4, 24, 0, -h * 0.35], '#66657d');
    for (const [a, b] of [[[-6, -h], [-16, 4]], [[-22, -h * 0.45], [-30, 8]], [[16, -h * 0.62], [18, 8]]] as const) {
      line(o, [a[0]!, a[1]!, (a[0]! + b[0]!) / 2 + 4, (a[1]! + b[1]!) / 2, b[0]!, b[1]!], 'rgba(35,35,60,.35)', 1.3);
    }
    poly(o, [-6, -h, 3, -h * 0.74, -2, -h * 0.68, -5, -h * 0.76, -9, -h * 0.66, -11, -h * 0.72, -14, -h * 0.7], '#fbfdff', INK, 0.8);
    poly(o, [-6, -h, 3, -h * 0.74, -2, -h * 0.68], '#d5e4f5');
    for (const [x, y, r] of [[-34, 12, 5], [-24, 17, 3.5], [27, 15, 4.5]] as const) disc(o, x, y, r, r * 0.7, ball(o, x, y, r, '#c9cbd6', '#6d6e82'), INK, 0.8);
    if (ore) {
      for (const [x, y] of [[-18, 2], [-7, 11], [17, 3], [-2, -h * 0.3]] as const) {
        poly(o, [x, y - 7, x + 5, y - 1, x, y + 4, x - 5, y - 1], linear(o, x - 5, y - 7, x + 5, y + 4, '#fff2ad', '#e8961e'), INK, 0.9);
        line(o, [x - 2, y - 2, x, y - 5], '#fff', 1);
      }
    }
  });
}

export function resource(c: Ctx, r: Resource, t: number) {
  if (r === 'grain') {
    for (const [i, [x, y]] of [[-16, 0], [-2, 9], [13, -1], [-3, -9], [6, 6]].entries()) {
      const s = Math.sin(t / 600 + i) * 1.8;
      line(c, [x!, y!, x! + s, y! - 14], '#b8892a', 1.6);
      for (let k = 0; k < 4; k++) {
        disc(c, x! + s - 2.2, y! - 12 - k * 2.6, 1.8, 2.6, '#ffdc73', INK, 0.6);
        disc(c, x! + s + 2.2, y! - 13 - k * 2.6, 1.8, 2.6, '#f6c955', INK, 0.6);
      }
    }
  } else if (r === 'berries') {
    disc(c, 0, 6, 17, 6, 'rgba(10,35,25,.25)');
    for (const [x, y, rr] of [[-8, 1, 9], [8, 2, 9], [0, -5, 10]] as const) disc(c, x, y, rr, rr * 0.85, ball(c, x, y, rr, '#5fb46c', '#256343'), INK, 0.9);
    for (const [x, y] of [[-10, -2], [-3, -8], [4, -3], [10, 2], [-2, 3], [7, -9]] as const) disc(c, x, y, 3, 3, ball(c, x, y, 3, '#ff9ab2', '#b81e4c'), INK, 0.7);
  } else if (r === 'game') {
    const graze = Math.max(0, Math.sin(t / 900)) * 4;
    disc(c, 18, 15, 14, 4, 'rgba(10,35,25,.25)');
    for (const x of [10, 14, 22, 26]) line(c, [x, 8, x, 15], '#6f4a2d', 2);
    disc(c, 18, 6, 11, 6.5, ball(c, 18, 6, 11, '#d9a676', '#98663a'), INK, 0.9);
    line(c, [25, 4, 28, -3 + graze], '#b9834f', 5);
    disc(c, 29, -5 + graze, 4.8, 4, '#c9935f', INK, 0.9);
    line(c, [27, -8 + graze, 23, -15 + graze, 26, -13 + graze], '#5b4332', 1.3);
    line(c, [31, -8 + graze, 35, -15 + graze, 32, -13 + graze], '#5b4332', 1.3);
    disc(c, 8, 4, 2.2, 2.6, '#fff4e4');
    disc(c, 31, -6 + graze, 0.9, 0.9, INK);
  } else if (r === 'shoals') {
    for (const [i, [x, y]] of [[-12, -5], [9, 6], [-4, 10]].entries()) {
      const dx = Math.sin(t / 700 + i * 2) * 6;
      const dir = Math.cos(t / 700 + i * 2) >= 0 ? 1 : -1;
      disc(c, x! + dx, y!, 7.5, 3.8, ball(c, x! + dx, y!, 8, '#f2fbff', '#7fb3cc'), INK, 0.8);
      poly(c, [x! + dx - 6 * dir, y!, x! + dx - 12 * dir, y! - 4, x! + dx - 12 * dir, y! + 4], '#a9d3e4', INK, 0.8);
      disc(c, x! + dx + 4 * dir, y! - 1, 0.9, 0.9, INK);
    }
  } else if (r === 'spice') {
    for (const [x, y] of [[-13, 2], [3, 8], [12, -3], [-2, -7]] as const) {
      for (const k of [-4, 0, 4]) line(c, [x, y, x + k, y - 9 + Math.abs(k) / 2], '#4f7d3a', 2);
      disc(c, x - 3, y - 9, 2.6, 3.6, '#e8432f', INK, 0.8);
      disc(c, x + 3, y - 11, 2.6, 3.6, '#ff8a2b', INK, 0.8);
    }
  } else if (r === 'furs') {
    const look = Math.sin(t / 1100) > 0.4 ? -2 : 2;
    disc(c, 4, 12, 17, 4, 'rgba(60,90,130,.25)');
    c.beginPath(); c.moveTo(-6, 6); c.quadraticCurveTo(-22, 8, -20, -6); c.quadraticCurveTo(-10, -2, -2, 0);
    c.fillStyle = '#e8722c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke();
    disc(c, -19, -5, 3, 4, '#fff6ea');
    disc(c, 4, 4, 11, 7, ball(c, 4, 4, 12, '#ffa457', '#c4521a'), INK, 0.9);
    disc(c, 14 + look, -3, 6, 5.5, '#e8722c', INK, 0.9);
    poly(c, [9 + look, -6, 10 + look, -14, 14 + look, -8], '#e8722c', INK, 0.8);
    poly(c, [15 + look, -8, 19 + look, -13, 19 + look, -5], '#e8722c', INK, 0.8);
    disc(c, 17 + look, -1, 2.6, 2, '#fff6ea');
    disc(c, 13 + look, -4, 0.9, 1, INK);
  } else if (r === 'reeds') {
    disc(c, 0, 6, 19, 8, '#2f5d66', INK, 0.9);
    for (const [x, y] of [[-9, 5], [1, 2], [10, 7]] as const) {
      disc(c, x, y, 6, 3, '#6fae55', INK, 0.8);
      line(c, [x, y, x + Math.sin(t / 700 + x) * 1.5, y - 17], '#5f8a3a', 1.8);
      disc(c, x + Math.sin(t / 700 + x) * 1.5, y - 19, 2.4, 5, '#8a5430', INK, 0.8);
    }
    disc(c, -3, 9, 3, 2, '#ffd1e0', INK, 0.6);
  } else if (r === 'stone') {
    for (const [x, y, s] of [[-12, 4, 1.1], [6, 9, 1], [11, -5, 0.85], [-4, -6, 0.75]] as const) {
      poly(c, [x - 9 * s, y, x - 6 * s, y - 9 * s, x + 2 * s, y - 11 * s, x + 9 * s, y - 4 * s, x + 7 * s, y + 3 * s, x - 3 * s, y + 5 * s], linear(c, x - 9 * s, y - 11 * s, x + 9 * s, y + 5 * s, '#e9ebf2', '#878da3'), INK, 1);
      line(c, [x - 4 * s, y - 7 * s, x + 2 * s, y - 2 * s], 'rgba(20,35,58,.35)', 0.8);
    }
  } else if (r === 'pearls') {
    disc(c, 0, 5, 16, 8, ball(c, 0, 5, 16, '#dca6c8', '#8d5580'), INK);
    for (let i = -3; i <= 3; i++) line(c, [0, 12, i * 4.5, 1 + Math.abs(i)], 'rgba(60,20,60,.3)', 0.8);
    disc(c, 0, -1, 6, 6, ball(c, 0, -1, 6, '#ffffff', '#d8c6ea'), INK, 0.8);
    const glint = Math.max(0, Math.sin(t / 420));
    line(c, [-5, -6, 1, -6], `rgba(255,255,255,${glint})`, 1);
    line(c, [-2, -9, -2, -3], `rgba(255,255,255,${glint})`, 1);
  }
}

/** Terrain that stands up off the ground: hills, cacti, reeds and drifts. */
export function feature(c: Ctx, t: Terrain, variant: number, busy: boolean, time: number) {
  if (t === 'hills') {
    stamp(c, `hill-${variant}`, TW, 80, TW / 2, 52, (o) => {
      for (const [x, y, w, h] of [[-22, 0, 27, 25 + variant * 2], [22, 3, 24, 19], [1, 15, 23, 15]] as const) {
        disc(o, x + 4, y + 3, w, 7, 'rgba(30,50,30,.22)');
        o.beginPath(); o.moveTo(x - w, y); o.bezierCurveTo(x - w * 0.55, y - h * 1.35, x + w * 0.55, y - h * 1.35, x + w, y); o.quadraticCurveTo(x, y + 9, x - w, y);
        o.fillStyle = linear(o, x - w, y - h, x + w, y, '#bddc78', '#5f8338'); o.fill(); o.strokeStyle = INK; o.lineWidth = 1.1; o.stroke();
        line(o, [x - w * 0.5, y - h * 0.62, x - w * 0.1, y - h * 0.9], 'rgba(255,255,210,.55)', 2);
        for (let i = 0; i < 4; i++) line(o, [x - w * 0.4 + i * 8, y - 4 - (i % 2) * 5, x - w * 0.4 + i * 8 + 1, y - 8 - (i % 2) * 5], 'rgba(60,95,35,.7)', 1);
      }
    });
  } else if (t === 'desert' && !busy && variant !== 1) {
    stamp(c, `cactus-${variant}`, 80, 70, 40, 52, (o) => {
      const x = variant % 2 ? -18 : 20;
      disc(o, x + 3, 7, 11, 4, 'rgba(90,60,20,.28)');
      line(o, [x, 6, x, -24], INK, 9);
      line(o, [x, -6, x - 9, -8, x - 9, -16], INK, 7);
      line(o, [x, -12, x + 9, -14, x + 9, -22], INK, 7);
      line(o, [x, 6, x, -24], '#4f9a5c', 6.5);
      line(o, [x, -6, x - 9, -8, x - 9, -16], '#4f9a5c', 4.5);
      line(o, [x, -12, x + 9, -14, x + 9, -22], '#4f9a5c', 4.5);
      line(o, [x - 1.5, 3, x - 1.5, -22], 'rgba(200,255,200,.45)', 1.2);
      disc(o, x, -26, 3, 2.4, '#ff7a93', INK, 0.8);
    });
  } else if (t === 'marsh') {
    const sway = Math.sin(time / 800 + variant) * 2;
    for (const [x, y] of busy ? [[-34, 0], [33, 3]] : [[-30, 1], [28, 5], [-4, -16], [8, 17]]) {
      for (let i = -2; i <= 2; i++) line(c, [x! + i * 3, y!, x! + i * 4 + sway, y! - 14 - (2 - Math.abs(i)) * 4], '#51702f', 1.5);
      disc(c, x! + sway, y! - 22, 2.2, 5, '#7a4a2a', INK, 0.7);
    }
  } else if (t === 'snow' && !busy) {
    stamp(c, `drift-${variant}`, TW, 60, TW / 2, 36, (o) => {
      for (const [x, y, w] of [[-20, -2, 17], [18, 8, 13]] as const) {
        o.beginPath(); o.moveTo(x - w, y); o.quadraticCurveTo(x - 2, y - 13 - variant, x + w, y); o.quadraticCurveTo(x, y + 5, x - w, y);
        o.fillStyle = linear(o, x, y - 10, x, y + 3, '#ffffff', '#bccfe8'); o.fill(); o.strokeStyle = 'rgba(20,35,58,.45)'; o.lineWidth = 0.9; o.stroke();
      }
    });
  }
}

// ---------- structures ----------
/** A small isometric cottage with a gabled roof, windows and door. */
function house(c: Ctx, x: number, y: number, w: number, h: number, roof: string, roofDark: string) {
  const d = w / 2;
  poly(c, [x - w, y - d, x, y, x, y - h, x - w, y - d - h], linear(c, x - w, y - h, x, y, '#fbf2da', '#e3d2a8'), INK, 1);
  poly(c, [x, y, x + w, y - d, x + w, y - d - h, x, y - h], linear(c, x, y - h, x + w, y, '#c9b68c', '#ab9870'), INK, 1);
  // gable end and two roof slopes
  const peak = w * 0.8;
  const gx = x - d;
  const gy = y - d / 2 - h - peak;
  poly(c, [x - w, y - d - h, x, y - h, gx, gy], '#efe2bf', INK, 1);
  poly(c, [x, y - h, x + w, y - d - h, gx + w, gy - d, gx, gy], linear(c, gx, gy, x + w, y - h, roof, roofDark), INK, 1);
  line(c, [gx, gy, gx + w, gy - d], 'rgba(255,255,255,.45)', 1.2);
  for (let i = 1; i < 4; i++) line(c, [x + (gx - x) * (i / 4) + 2, y - h + (gy - y + h) * (i / 4), x + w + (gx + w - x - w) * (i / 4) - 2, y - d - h + (gy - y + h) * (i / 4)], 'rgba(20,35,58,.22)', 0.8);
  poly(c, [x - w * 0.62, y - d * 0.62, x - w * 0.36, y - d * 0.36, x - w * 0.36, y - d * 0.36 - h * 0.62, x - w * 0.62, y - d * 0.62 - h * 0.62], '#6b4a31', INK, 0.8);
  for (const k of [0.3, 0.68]) {
    const wx = x + w * k;
    const wy = y - d * k - h * 0.55;
    poly(c, [wx - 2.2, wy + 1.1 - 2.6, wx + 2.2, wy - 1.1 - 2.6, wx + 2.2, wy - 1.1 + 2.6, wx - 2.2, wy + 1.1 + 2.6], '#ffdf8a', INK, 0.8);
  }
}

function smoke(c: Ctx, x: number, y: number, t: number, phase: number) {
  for (let i = 0; i < 3; i++) {
    const p = (t / 2200 + i / 3 + phase) % 1;
    disc(c, x + p * 9 + Math.sin(p * 6) * 2, y - p * 24, 2 + p * 4.5, 2 + p * 4, `rgba(240,242,250,${0.55 * (1 - p)})`);
  }
}

export function flag(c: Ctx, x: number, y: number, h: number, color: string, t: number) {
  line(c, [x, y, x, y - h], '#4d3826', 1.8);
  const w = (k: number) => Math.sin(t / 260 + k) * 2;
  poly(c, [x, y - h, x + 8, y - h + 1 + w(0), x + 16, y - h + 3 + w(1.4), x + 8, y - h + 8 + w(0), x, y - h + 9], color, INK, 0.9);
  disc(c, x, y - h - 1.5, 2, 2, '#ffd766', INK, 0.8);
}

export function city(c: Ctx, level: number, color: string, dark: string, wall: boolean, capital: boolean, t: number, seed: number) {
  const stage = Math.min(level, 7);
  stamp(c, `city-${stage}-${color}-${wall}-${capital}`, 132, 140, 66, 100, (o) => {
    disc(o, 0, 4, 48, 25, linear(o, 0, -20, 0, 30, '#e8d9b0', '#c2ab7c'), INK, 1.1);
    for (let i = -3; i <= 3; i++) line(o, [i * 9 - 8, 4 + i * 2, i * 9 + 6, 10 + i * 2], 'rgba(120,95,55,.35)', 1);
    const wallAt = (front: boolean) => {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.2;
        const x = Math.cos(a) * 49;
        const y = 4 + Math.sin(a) * 26;
        if (front !== y > 4) continue;
        poly(o, [x - 6, y + 3, x - 6, y - 11, x + 6, y - 11, x + 6, y + 3], linear(o, x - 6, 0, x + 6, 0, '#cbd0de', '#8a90a6'), INK, 1);
        for (const bx of [-6, 2]) poly(o, [x + bx, y - 11, x + bx, y - 15, x + bx + 4, y - 15, x + bx + 4, y - 11], '#c3c8d8', INK, 0.8);
      }
    };
    if (wall) wallAt(false);
    const spots = [[2, -8], [-24, -2], [24, 0], [-6, 14], [18, 16], [-22, -16], [22, -16], [-30, 12]] as const;
    spots.slice(0, Math.min(spots.length, stage + 1)).slice().sort((a, b) => a[1] - b[1]).forEach(([x, y], i) => {
      house(o, x, y, 10, 11 + ((i * 7) % 3) * 3 + stage, i % 2 ? color : dark, dark);
    });
    if (capital || stage >= 5) {
      const h = 34 + stage * 2;
      poly(o, [-9, -6, -9, -h, 0, -h + 4, 0, -1], '#f6ecd0', INK, 1);
      poly(o, [0, -1, 0, -h + 4, 9, -h, 9, -6], '#c4b087', INK, 1);
      for (const y of [-16, -28]) disc(o, -4.5, y, 2, 3.4, '#ffdf8a', INK, 0.8);
      poly(o, [-12, -h, 0, -h - 22, 0, -h + 6], color, INK, 1);
      poly(o, [0, -h + 6, 0, -h - 22, 12, -h], dark, INK, 1);
    }
    if (wall) wallAt(true);
  });
  if (capital || stage >= 5) flag(c, 0, -34 - stage * 2 - 21, 13, color, t);
  smoke(c, -18, -28, t, seed * 0.37);
  if (stage >= 3) smoke(c, 27, -24, t, seed * 0.71);
}

export function village(c: Ctx, t: number) {
  stamp(c, 'village', 100, 70, 50, 48, (o) => {
    disc(o, 0, 4, 40, 20, '#d6c59b', INK, 1);
    for (const [x, y] of [[-16, 2], [18, 4], [0, 14]] as const) {
      poly(o, [x - 13, y, x, y - 20, x + 13, y, x, y + 5], linear(o, x - 13, 0, x + 13, 0, '#d9b776', '#9a7a48'), INK, 1);
      poly(o, [x - 4, y + 3, x, y - 7, x + 4, y + 3], '#4a3524');
    }
  });
  flag(c, 3, -4, 30, '#f4ead2', t);
}

export function ruin(c: Ctx, t: number) {
  stamp(c, 'ruin', 100, 90, 50, 62, (o) => {
    disc(o, 0, 8, 34, 16, 'rgba(90,100,90,.45)');
    for (const [x, y, h] of [[-19, 6, 26], [1, -2, 38], [20, 8, 16]] as const) {
      poly(o, [x - 6, y, x - 6, y - h, x, y - h + 3, x, y + 3], '#dbd5c2', INK, 1);
      poly(o, [x, y + 3, x, y - h + 3, x + 6, y - h + 6, x + 6, y - 2], '#a9a390', INK, 1);
      for (let k = 8; k < h; k += 8) line(o, [x - 5, y - k, x + 5, y - k + 4], 'rgba(20,35,58,.3)', 0.8);
      disc(o, x - 3, y - 3, 4, 2.5, 'rgba(70,140,80,.8)');
    }
    for (const [x, y] of [[-6, 15], [11, 17]] as const) poly(o, [x - 6, y, x - 2, y - 6, x + 6, y - 3, x + 3, y + 3], '#c4bfae', INK, 1);
  });
  const y = -44 + Math.sin(t / 500) * 3;
  disc(c, 2, y, 11, 11, 'rgba(143,240,255,.22)');
  poly(c, [2, y - 7, 7, y, 2, y + 7, -3, y], '#bff8ff', '#2a8fa8', 1);
}

export function building(c: Ctx, b: Building, color: string, dark: string, t: number) {
  disc(c, 2, 12, 34, 14, 'rgba(20,30,20,.18)');
  switch (b) {
    case 'farm':
      for (let i = -3; i <= 3; i++) {
        line(c, [-30 + i * 6, i * 3.6 + 3, 8 + i * 6, -16 + i * 3.6], '#8b6428', 4.5);
        for (let k = 0; k < 8; k++) disc(c, -28 + i * 6 + k * 5, i * 3.6 + 1 - k * 2.5 + Math.sin(t / 500 + k + i), 1.6, 3, i % 2 ? '#ffd966' : '#e6b93e');
      }
      house(c, 20, 17, 11, 11, color, dark);
      for (let i = 0; i < 4; i++) line(c, [-32 + i * 9, 6 + i * 4.5, -32 + i * 9, 0 + i * 4.5], '#7a5536', 2);
      line(c, [-32, 2, -5, 16], '#9b714a', 1.5);
      break;
    case 'lumberCamp':
      for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) {
        const x = -24 + i * 9 + row * 4.5;
        const y = 12 - row * 7;
        line(c, [x, y, x + 13, y + 6], '#8a5a34', 7);
        disc(c, x, y, 3.6, 3.6, '#e2bd8a', INK, 0.8);
        disc(c, x, y, 1.4, 1.4, '#a4764a');
      }
      house(c, 17, 4, 12, 13, color, dark);
      line(c, [2, 16, 10, 8], '#6b4a31', 2.5);
      poly(c, [8, 6, 15, 4, 13, 11], '#dbe2ea', INK, 0.8);
      break;
    case 'mine':
      poly(c, [-18, 14, -17, -6, 0, -16, 17, -6, 18, 14, 0, 21], linear(c, -18, 0, 18, 0, '#7a675c', '#44352f'), INK);
      poly(c, [-9, 15, -9, 0, -4, -5, 4, -5, 9, 0, 9, 15], '#120d0b');
      line(c, [-12, 14, -12, -2, 0, -9, 12, -2, 12, 14], '#c99b69', 3.5);
      line(c, [-4, 16, -16, 26], '#8b929f', 1.5);
      line(c, [4, 16, -8, 27], '#8b929f', 1.5);
      poly(c, [-22, 17, -8, 17, -10, 26, -20, 26], '#6f7482', INK, 1);
      for (const x of [-19, -15, -11]) disc(c, x, 16, 2.6, 2.2, '#ffc94a', INK, 0.7);
      disc(c, 13, -4, 2.5 + Math.sin(t / 160) * 0.3, 3, '#ffd766');
      break;
    case 'harbor':
      for (const [x, y] of [[-30, 2], [-12, 12], [8, 16], [26, 5]] as const) line(c, [x, y, x, y + 9], '#5d3f2b', 3);
      poly(c, [-32, -1, -4, -15, 30, 2, 2, 18], linear(c, -32, -15, 30, 18, '#d8b17e', '#a57a4c'), INK);
      for (let i = -3; i <= 3; i++) line(c, [-18 + i * 6.4, -8 + i * 3.2, 14 + i * 6.4, 8 + i * 3.2], 'rgba(90,60,35,.55)', 1);
      house(c, 8, -1, 11, 12, color, dark);
      for (const [x, y] of [[-20, -1], [-13, 3]] as const) { disc(c, x, y, 4.5, 3, '#8a5a34', INK, 0.8); poly(c, [x - 4.5, y, x - 4.5, y - 7, x + 4.5, y - 7, x + 4.5, y], '#a9754a', INK, 0.8); }
      flag(c, -28, -2, 22, color, t);
      break;
    case 'pearlBed':
      for (const [x, y] of [[-18, -2], [2, 10], [17, -5], [-4, -11]] as const) {
        disc(c, x, y, 11, 5.5, ball(c, x, y, 11, '#dca6c8', '#86507a'), INK, 0.9);
        disc(c, x, y - 3.5, 3.6, 3.6, ball(c, x, y - 3.5, 4, '#fff', '#d6c4ea'), INK, 0.7);
      }
      for (const x of [-30, 28]) { disc(c, x, 4 + Math.sin(t / 500 + x) * 1.5, 4, 3, '#ff8b5a', INK, 0.8); }
      break;
    case 'granary':
      for (const [x, y] of [[-14, 6], [12, 12]] as const) {
        disc(c, x, y, 12, 6, '#8d6f45', INK, 0.9);
        poly(c, [x - 12, y, x - 12, y - 20, x + 12, y - 20, x + 12, y], linear(c, x - 12, 0, x + 12, 0, '#f0d9a2', '#b3904f'), INK);
        for (const k of [6, 13]) line(c, [x - 12, y - k, x + 12, y - k], 'rgba(90,60,30,.5)', 1.3);
        poly(c, [x - 15, y - 19, x, y - 37, x + 15, y - 19, x, y - 14], linear(c, x - 15, 0, x + 15, 0, color, dark), INK);
      }
      break;
    case 'sawmill': {
      house(c, -7, 12, 17, 17, color, dark);
      const a = t / 420;
      disc(c, 20, 5, 12, 12, ball(c, 20, 5, 12, '#f2f5fa', '#8f9bb0'), INK);
      for (let i = 0; i < 10; i++) {
        const k = a + i * 0.628;
        poly(c, [20 + Math.cos(k) * 12, 5 + Math.sin(k) * 12, 20 + Math.cos(k + 0.25) * 15, 5 + Math.sin(k + 0.25) * 15, 20 + Math.cos(k + 0.5) * 12, 5 + Math.sin(k + 0.5) * 12], '#c3ccda', INK, 0.6);
      }
      disc(c, 20, 5, 2.5, 2.5, '#59647a');
      line(c, [-30, 15, -12, 23], '#b98a58', 5);
      break;
    }
    case 'forge':
      house(c, 0, 14, 21, 16, '#7a5c6c', '#4a3342');
      poly(c, [9, -16, 9, -38, 17, -38, 17, -20], '#7d6370', INK);
      smoke(c, 13, -40, t * 1.6, 0);
      disc(c, -11, 4, 5, 7, '#2a1a14', INK, 0.8);
      disc(c, -11, 6, 3.5, 4 + Math.sin(t / 130), '#ff9b35');
      poly(c, [16, 14, 30, 8, 28, 4, 14, 9], '#6e7686', INK, 1);
      for (let i = 0; i < 3; i++) { const p = (t / 500 + i / 3) % 1; disc(c, 22 + (i - 1) * p * 9, 6 - p * 14, 1.3 * (1 - p), 1.3 * (1 - p), '#ffd766'); }
      break;
    case 'market':
      for (const [x, y] of [[-17, 4], [15, 10]] as const) {
        line(c, [x - 12, y, x - 12, y - 18], '#7a5536', 2.5);
        line(c, [x + 12, y, x + 12, y - 18], '#7a5536', 2.5);
        poly(c, [x - 13, y - 2, x + 13, y - 2, x + 13, y + 5, x - 13, y + 5], '#b98a58', INK, 1);
        for (const [dx, f] of [[-7, '#ff6b5e'], [0, '#ffd766'], [7, '#7ccf6b']] as const) disc(c, x + dx, y - 4, 3.4, 3, f, INK, 0.7);
        poly(c, [x - 16, y - 16, x, y - 29, x + 16, y - 16], color, INK);
        for (let i = -1; i <= 1; i++) poly(c, [x + i * 9 - 3, y - 16, x, y - 29, x + i * 9 + 3, y - 16], '#fbf2da');
        for (let i = -2; i <= 2; i++) disc(c, x + i * 6.4, y - 15.5, 3.2, 3, i % 2 ? '#fbf2da' : color);
      }
      break;
    case 'shrine':
      disc(c, 0, 10, 25, 12, '#b9b4a4', INK);
      disc(c, 0, 6, 19, 9, '#e3ded0', INK, 1);
      for (const x of [-15, 15]) poly(c, [x - 3, 9, x - 3, -10, x + 3, -10, x + 3, 9], '#f4efe0', INK, 1);
      poly(c, [-6, 7, -4, -28, 0, -35, 4, -28, 6, 7], linear(c, -6, 0, 6, 0, '#fffdf4', '#cdc6b0'), INK);
      disc(c, 0, -45 + Math.sin(t / 600) * 2, 10, 11, 'rgba(143,240,255,.25)');
      disc(c, 0, -45 + Math.sin(t / 600) * 2, 4, 5.5, '#bff8ff', '#2a8fa8', 1);
      break;
    case 'orchard':
      for (const [x, y] of [[-22, 2], [0, -8], [22, 2], [-10, 13], [13, 14]] as const) {
        line(c, [x, y, x, y - 9], '#6a472e', 3);
        disc(c, x, y - 15, 10, 9, ball(c, x, y - 15, 10, '#86cf6a', '#2f6e3a'), INK, 0.9);
        for (const [dx, dy] of [[-4, -16], [3, -18], [1, -11]] as const) disc(c, x + dx, y + dy, 2, 2, '#ff5a4a', INK, 0.5);
      }
      break;
    case 'plantation':
      for (let i = -2; i <= 2; i++) {
        line(c, [-28 + i * 7, i * 4 + 4, 10 + i * 7, -15 + i * 4], '#a5683a', 5);
        for (let k = 0; k < 5; k++) disc(c, -24 + i * 7 + k * 8, i * 4 + 1 - k * 4 + Math.sin(t / 600 + k + i) * 0.6, 3, 3.5, k % 2 ? '#e8432f' : '#ff9a2b', INK, 0.5);
      }
      house(c, 20, 17, 10, 10, color, dark);
      break;
    case 'stiltFarm':
      for (const [x, y] of [[-20, 6], [-4, 14], [12, 6], [-4, -2]] as const) line(c, [x, y, x, y + 10], '#5d3f2b', 3);
      poly(c, [-24, 4, -4, -7, 16, 4, -4, 15], '#c49a6a', INK, 1);
      house(c, -4, 6, 11, 11, color, dark);
      for (const x of [20, 27, -31]) for (let k = -1; k <= 1; k++) { line(c, [x + k * 3, 10, x + k * 4 + Math.sin(t / 700 + x), -6], '#7ea63c', 1.6); disc(c, x + k * 4 + Math.sin(t / 700 + x), -7, 2, 3.4, '#e6c956', INK, 0.5); }
      break;
    case 'trapperPost':
      poly(c, [-22, 12, -8, -22, 8, 16], linear(c, -22, -22, 8, 16, '#d9b581', '#8a5f3c'), INK, 1.2);
      poly(c, [-10, 14, -8, -2, -1, 15], '#3a2416');
      line(c, [-12, -19, -5, -28], '#5d3f2b', 2);
      line(c, [12, 12, 12, -10, 28, -3, 28, 18], '#6a472e', 2.6);
      for (const x of [16, 23]) disc(c, x, x === 16 ? -2 : 1, 3.4, 8, '#b9774a', INK, 0.8);
      smoke(c, -8, -26, t, 0.2);
      break;
    case 'quarry':
      poly(c, [-26, 2, -4, -10, 22, 2, -2, 18], '#8d93a8', INK, 1);
      poly(c, [-20, 3, -4, -5, 16, 3, -2, 13], '#6b7086');
      for (const [x, y] of [[-20, 12], [-10, 17], [-15, 6]] as const) poly(c, [x - 7, y, x, y - 4, x + 7, y, x + 7, y + 5, x, y + 9, x - 7, y + 5], '#d9dce6', INK, 0.9);
      line(c, [18, 6, 18, -26], '#6a472e', 3);
      line(c, [18, -26, -4, -20], '#6a472e', 2.6);
      line(c, [-4, -20, -4, -8 + Math.sin(t / 600) * 4], '#3a2c28', 1);
      poly(c, [-9, -8 + Math.sin(t / 600) * 4, 1, -8 + Math.sin(t / 600) * 4, 1, -1 + Math.sin(t / 600) * 4, -9, -1 + Math.sin(t / 600) * 4], '#c9cedd', INK, 0.9);
      break;
    case 'fishery':
      for (const [x, y] of [[-24, 4], [-6, 13], [20, 3]] as const) line(c, [x, y, x, y + 9], '#5d3f2b', 2.6);
      poly(c, [-26, 2, -8, -7, 24, 1, -5, 14], '#c49a6a', INK, 1);
      line(c, [-18, 1, -18, -18, 8, -6, 8, 6], '#6a472e', 2.4);
      for (let i = 0; i < 4; i++) line(c, [-16 + i * 6, -16 + i * 3, -16 + i * 6, -3 + i * 2], 'rgba(235,245,255,.8)', 0.8);
      for (const x of [-12, -2]) disc(c, x, x === -12 ? -10 : -5, 2.4, 5, '#cfe9f2', INK, 0.7);
      for (const x of [22, -30]) disc(c, x, 14 + Math.sin(t / 500 + x) * 1.5, 4, 2.6, '#ff8b5a', INK, 0.8);
      break;
    case 'library':
      house(c, -3, 14, 22, 20, color, dark);
      for (const x of [3, 9, 15]) line(c, [x, 12 - x * 0.5, x, -7 - x * 0.5], '#fdf6e0', 2.6);
      poly(c, [14, -30, 24, -34, 24, -26, 14, -22], '#fdf6e0', INK, 0.9);
      poly(c, [14, -30, 4, -34, 4, -26, 14, -22], '#eadfbd', INK, 0.9);
      disc(c, 14, -42 + Math.sin(t / 500) * 2, 3, 3, '#ffe27a', INK, 0.8);
      break;
  }
}

export function monument(c: Ctx, m: Monument, color: string, dark: string, t: number) {
  disc(c, 0, 12, 34, 16, '#b9b4a4', INK);
  disc(c, 0, 8, 26, 12, '#e3ded0', INK, 1);
  if (m === 'crownSpire' || m === 'pillarOfAccord') {
    poly(c, [-11, 9, -6, -48, 0, -62, 0, 13], '#fbf4de', INK);
    poly(c, [0, 13, 0, -62, 6, -48, 11, 9], '#c9bd99', INK);
    for (const y of [-6, -22, -38]) line(c, [-9, y, 0, y + 3, 9, y], color, 3);
  } else {
    for (const x of [-18, 18]) {
      poly(c, [x - 6, 11, x - 5, -36, x + 5, -36, x + 6, 11], linear(c, x - 6, 0, x + 6, 0, '#fbf4de', '#bfb390'), INK);
      for (const y of [-6, -20]) line(c, [x - 5, y, x + 5, y], 'rgba(20,35,58,.3)', 1);
    }
    poly(c, [-27, -35, -18, -50, 18, -50, 27, -35], linear(c, 0, -50, 0, -35, color, dark), INK);
    disc(c, 0, -42, 4, 4, '#ffd766', INK, 0.8);
  }
  const y = -72 + Math.sin(t / 500) * 3;
  disc(c, 0, y, 14, 14, 'rgba(255,215,102,.25)');
  poly(c, [-8, y + 4, -9, y - 5, -4, y - 1, 0, y - 8, 4, y - 1, 9, y - 5, 8, y + 4], '#ffd766', INK, 1);
}

// ---------- units ----------
export interface Pose { t: number; seed: number; walking: boolean; facing: 1 | -1; swing: number }
const NAVAL: UnitType[] = ['ferry', 'skiff', 'dreadhull', 'reedSkiff', 'corsair'];
const MOUNTED: UnitType[] = ['outrider', 'steppeRunner', 'lancer', 'warden', 'sandrider'];

/** `swing` runs 0..1 while attacking and tilts the weapon arm. */
export function unit(c: Ctx, type: UnitType, color: string, dark: string, pose: Pose) {
  const { t, seed, walking, facing, swing } = pose;
  const naval = NAVAL.includes(type);
  c.save();
  if (type !== 'kite') disc(c, 0, 8, naval ? 30 : 17, naval ? 10 : 8, 'rgba(8,16,30,.32)');
  c.scale(facing, 1);
  if (naval) { ship(c, type, color, dark, t, seed, swing); c.restore(); return; }
  if (type === 'kite') { kite(c, color, dark, t, seed); c.restore(); return; }
  const big = type === 'colossus' ? 1.6 : 1.08;
  c.scale(big, big);
  const step = walking ? Math.sin(t / 70) : 0;
  const breathe = walking ? -Math.abs(Math.cos(t / 70)) * 2 : Math.sin(t / 480 + seed) * 0.8;
  if (MOUNTED.includes(type)) {
    mount(c, type, step);
    c.translate(-2, -11 + breathe);
  } else {
    // legs
    const leg = type === 'colossus' ? '#787f96' : '#3a2c28';
    line(c, [-5, 0, -5 + step * 5, 9 - Math.max(0, step) * 3], leg, 5);
    line(c, [5, 0, 5 - step * 5, 9 - Math.max(0, -step) * 3], leg, 5);
    c.translate(0, breathe);
  }
  const armour = type === 'colossus' ? '#a5aec4' : type === 'shade' ? '#3b3457' : color;
  const shade = type === 'colossus' ? '#6f7790' : type === 'shade' ? '#231f38' : dark;
  // cape behind
  if (['blademaster', 'lancer', 'warden', 'lightbearer', 'paragon', 'frostguard', 'ironclad'].includes(type)) {
    const flap = Math.sin(t / 200 + seed) * 2 + (walking ? -4 : 0);
    poly(c, [-6, -19, 6, -19, -2, 4, -15 + flap, 2], shade, INK, 1);
  }
  // back arm
  line(c, [-7, -13, -12, -5 - step * 3], shade, 4.5);
  // torso
  c.beginPath();
  c.moveTo(-10, 3); c.quadraticCurveTo(-12, -12, -7, -18); c.quadraticCurveTo(0, -22, 7, -18); c.quadraticCurveTo(12, -12, 10, 3); c.quadraticCurveTo(0, 7, -10, 3);
  c.fillStyle = linear(c, -11, -18, 11, 4, armour, shade);
  c.fill();
  c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke();
  line(c, [-10, -3, 0, -1, 10, -3], '#5d3f2b', 3);
  disc(c, 0, -1.5, 2, 2, '#ffd766', INK, 0.7);
  if (['blademaster', 'warden', 'lancer', 'shieldbearer', 'stonebrand', 'grenadier', 'ironclad'].includes(type)) {
    disc(c, -8, -16, 4.5, 3.5, ball(c, -8, -16, 5, '#f4f7fd', '#8e99ae'), INK, 0.9);
    disc(c, 8, -16, 4.5, 3.5, ball(c, 8, -16, 5, '#f4f7fd', '#8e99ae'), INK, 0.9);
  }
  // head
  const skin = type === 'colossus' ? '#c2cade' : seed % 3 === 0 ? '#d9a273' : '#f4cca2';
  disc(c, 0, -27, 9, 9, ball(c, 0, -27, 10, type === 'colossus' ? '#e2e8f5' : '#ffe3c4', skin), INK, 1.4);
  if (type !== 'colossus') {
    const blink = (t / 1000 + seed) % 4 < 0.12;
    for (const x of [-1, 5]) disc(c, x, -26.5, 1.2, blink ? 0.3 : 1.7, INK);
    disc(c, -4, -24, 2, 1.2, 'rgba(220,90,80,.35)');
  }
  outfit(c, type, color, dark, t, swing);
  c.restore();
}

function mount(c: Ctx, type: UnitType, step: number) {
  const heavy = type === 'warden';
  const coat = heavy ? '#54454a' : type === 'steppeRunner' ? '#c99a5c' : '#8c5f3f';
  for (const [x, s] of [[-12, step], [-5, -step], [8, -step], [14, step]] as const) line(c, [x, 1, x + s * 5, 12], '#43291c', 3.2);
  c.beginPath(); c.moveTo(-18, -4); c.quadraticCurveTo(-27, -2, -25, 8); c.strokeStyle = '#2e1d14'; c.lineWidth = 3.5; c.stroke();
  disc(c, -1, -2, 18, 10, ball(c, -1, -2, 19, heavy ? '#877179' : '#c08d62', coat), INK, 1.3);
  poly(c, [10, -6, 17, -22, 24, -20, 18, -2], coat, INK, 1.2);
  disc(c, 23, -21, 8, 5.5, ball(c, 23, -21, 8, '#c9956a', coat), INK, 1.2);
  poly(c, [18, -25, 20, -31, 23, -25], coat, INK, 1);
  disc(c, 26, -23, 1.1, 1.3, INK);
  line(c, [14, -20, 11, -10], '#2e1d14', 3);
  poly(c, [-11, -10, 7, -10, 5, 2, -9, 2], heavy ? '#c9d2e4' : '#b23b3b', INK, 1);
}

function outfit(c: Ctx, type: UnitType, color: string, dark: string, t: number, swing: number) {
  const hat = (fill: string, rim = INK) => poly(c, [-10.5, -29, -8, -37, 0, -40, 8, -37, 10.5, -29, 0, -32.5], fill, rim, 1.2);
  const helm = (crest?: string) => {
    poly(c, [-10, -27, -9, -36, -3, -39.5, 4, -39.5, 10, -34, 10, -30, -10, -30], linear(c, -10, -39, 10, -28, '#f6f9ff', '#8e99ae'), INK, 1.2);
    if (crest) { c.beginPath(); c.moveTo(-6, -39); c.quadraticCurveTo(2, -49, 11, -37); c.quadraticCurveTo(2, -43, -6, -39); c.fillStyle = crest; c.fill(); c.stroke(); }
  };
  // Weapon arm rotates about the shoulder while attacking.
  const arm = (draw: () => void, reach = 1) => {
    c.save();
    c.translate(8, -13);
    c.rotate(Math.sin(swing * Math.PI) * 0.9 * reach);
    c.translate(-8, 13);
    draw();
    line(c, [7, -13, 13, -8], color, 4.5);
    disc(c, 13.5, -8, 2.6, 2.6, '#f4cca2', INK, 0.9);
    c.restore();
  };
  const shaft = (top: number) => line(c, [13, 6, 13, top], '#8a5f3c', 2.6);
  const tip = (x: number, y: number) => poly(c, [x, y - 10, x - 4, y, x, y + 2, x + 4, y], '#eef3fa', INK, 0.9);
  switch (type) {
    case 'sandrider':
      poly(c, [-11, -28, -9, -38, 0, -42, 9, -38, 11, -28, 6, -33, -6, -33], '#fbf0d0', INK, 1.2);
      poly(c, [-10, -30, -18, -18, -9, -23], '#fbf0d0', INK, 1);
      line(c, [-8, -36, 8, -36], '#c0442c', 2.6);
      arm(() => { c.beginPath(); c.moveTo(13, -8); c.quadraticCurveTo(34, -18, 30, -36); c.strokeStyle = INK; c.lineWidth = 6.5; c.stroke(); c.strokeStyle = '#ffe9a8'; c.lineWidth = 4; c.stroke(); });
      break;
    case 'frostguard':
      for (const x of [-9, -3, 3, 9]) disc(c, x, -33 - (Math.abs(x) < 5 ? 3 : 0), 4.5, 4.5, '#f6f9ff', INK, 0.9);
      arm(() => { shaft(-34); poly(c, [13, -46, 8, -36, 13, -32, 18, -36], '#bfeaff', INK, 0.9); });
      poly(c, [-19, -17, -5, -17, -5, -2, -12, 7, -19, -2], linear(c, -19, -17, -5, 7, '#e6f6ff', '#7fb0d0'), INK, 1.5);
      line(c, [-12, -13, -12, 0], color, 2.6);
      break;
    case 'mirestalker':
      for (let i = -3; i <= 3; i++) line(c, [i * 3, -33, i * 4.6, -26 + Math.abs(i)], i % 2 ? '#5f7f2e' : '#88a845', 3);
      disc(c, 0, -35, 9, 5, '#6f8f38', INK, 1.1);
      for (let i = -2; i <= 2; i++) line(c, [i * 4, -10, i * 5, 4], '#5f7f2e', 2);
      arm(() => { line(c, [6, -6, 30, -26], '#7a5536', 3.4); disc(c, 31, -27, 2.4, 2.4, '#7ce08a', INK, 0.8); });
      break;
    case 'slinger':
      hat('#8aa83e');
      disc(c, -12, -3, 6, 7, '#b98a58', INK, 1);
      for (const [x, y] of [[-14, -6], [-10, -4]] as const) disc(c, x, y, 2, 2, '#d9dce6', INK, 0.6);
      arm(() => {
        const a = swing * Math.PI * 4 - 1.2;
        const x = 14 + Math.cos(a) * 14;
        const y = -24 + Math.sin(a) * 9;
        line(c, [13, -8, x, y], '#e8d8ac', 1.6);
        disc(c, x, y, 3.6, 3.6, '#c4c9d8', INK, 1);
      }, 0.5);
      break;
    case 'ironclad':
      poly(c, [-11, -22, -11, -38, -4, -42, 4, -42, 11, -38, 11, -22], linear(c, -11, -42, 11, -22, '#dfe5f2', '#69748c'), INK, 1.4);
      line(c, [-8, -29, 8, -29], INK, 2.4);
      poly(c, [-2, -42, 0, -50, 2, -42], color, INK, 0.9);
      poly(c, [-19, -18, -2, -18, -2, 1, -10, 10, -19, 1], linear(c, -19, -18, -2, 10, '#aab4c8', '#4f586e'), INK, 1.8);
      disc(c, -10.5, -6, 3.4, 3.4, color, INK, 0.9);
      arm(() => { line(c, [13, -4, 19, -28], '#6a472e', 3.4); poly(c, [10, -36, 28, -32, 26, -22, 9, -26], linear(c, 9, -36, 28, -22, '#eef3fa', '#7b869e'), INK, 1.2); });
      break;
    case 'militia':
    case 'tideguard':
      hat(dark);
      arm(() => {
        shaft(-34);
        tip(13, -34);
        if (type === 'tideguard') { line(c, [8, -37, 8, -31, 18, -31, 18, -37], '#eef3fa', 2); }
      });
      disc(c, -12, -6, 7, 8, ball(c, -12, -6, 8, '#d9b581', '#8a5f3c'), INK, 1.1);
      disc(c, -12, -6, 2.4, 2.8, color, INK, 0.8);
      break;
    case 'bowman':
    case 'longbow': {
      hat(type === 'longbow' ? '#245c46' : '#3c7a4a');
      poly(c, [5, -39, 14, -46, 9, -35], '#e4604a', INK, 0.8);
      line(c, [-10, -20, -15, -32], '#8a5f3c', 6);
      for (const x of [-17, -14]) poly(c, [x, -36, x - 2, -31, x + 2, -31], '#eee', INK, 0.6);
      const r = type === 'longbow' ? 23 : 17;
      arm(() => {
        c.beginPath(); c.arc(10, -12, r, -1.15, 1.15); c.strokeStyle = '#8a5f3c'; c.lineWidth = 3.2; c.stroke();
        const pull = 16 - Math.sin(swing * Math.PI) * 10;
        line(c, [10 + r * 0.41, -12 - r * 0.91, pull, -12, 10 + r * 0.41, -12 + r * 0.91], '#f3f3f3', 0.9);
        line(c, [pull, -12, pull + 17, -12], '#4a3524', 1.6);
      }, 0.2);
      break;
    }
    case 'outrider':
    case 'steppeRunner':
      hat(type === 'steppeRunner' ? '#ffd766' : dark);
      arm(() => { c.beginPath(); c.moveTo(13, -8); c.quadraticCurveTo(30, -20, 24, -36); c.strokeStyle = INK; c.lineWidth = 6; c.stroke(); c.strokeStyle = '#eef3fa'; c.lineWidth = 3.5; c.stroke(); });
      break;
    case 'lancer':
    case 'warden':
      helm(type === 'warden' ? '#ffd766' : color);
      arm(() => {
        line(c, [-4, -2, 34, -30], '#8a5f3c', type === 'warden' ? 5 : 3.6);
        poly(c, [42, -36, 30, -33, 36, -25], '#eef3fa', INK, 0.9);
        poly(c, [24, -23, 30, -33, 34, -22], color, INK, 0.8);
      }, 0.35);
      if (type === 'warden') { poly(c, [-18, -16, -5, -16, -5, -3, -11.5, 4, -18, -3], linear(c, -18, -16, -5, 4, '#f4f7fd', '#8e99ae'), INK, 1.4); disc(c, -11.5, -8, 2.6, 2.6, '#ffd766', INK, 0.8); }
      break;
    case 'shieldbearer':
    case 'stonebrand': {
      helm();
      const stone = type === 'stonebrand';
      poly(c, [-19, -20, 1, -20, 1, -3, -9, 9, -19, -3], linear(c, -19, -20, 1, 9, stone ? '#b9c0d4' : '#fbf4de', stone ? '#6f7790' : '#c2b388'), INK, 1.8);
      line(c, [-9, -17, -9, 3], color, 3.5);
      line(c, [-16, -12, -2, -12], color, 3.5);
      arm(() => { line(c, [13, -4, 15, -24], '#8a5f3c', 3); disc(c, 15, -26, 4.5, 4.5, '#aeb8cc', INK, 1); });
      break;
    }
    case 'blademaster':
      helm('#e4604a');
      arm(() => {
        poly(c, [12, -12, 20, -44, 27, -48, 26, -39, 17, -10], linear(c, 12, -12, 27, -48, '#aeb8cc', '#ffffff'), INK, 1.1);
        line(c, [8, -13, 22, -7], '#ffd766', 3.4);
      });
      break;
    case 'ballista': {
      hat(dark);
      const kick = Math.sin(swing * Math.PI) * 4;
      poly(c, [-24 - kick, 3, 24 - kick, -7, 27 - kick, 2, -22 - kick, 13], linear(c, -24, 0, 27, 10, '#b98a58', '#6f4a2d'), INK);
      line(c, [-4, -16, 14, 10], '#5d3f2b', 4.5);
      c.beginPath(); c.moveTo(-9, -22); c.quadraticCurveTo(26, -12, 20, 16); c.strokeStyle = '#8a5f3c'; c.lineWidth = 4; c.stroke();
      line(c, [-9, -22, -10 - kick * 2, 2, 20, 16], '#eee', 1);
      line(c, [-18, 5, 30, -11], '#dfe6f0', 2.4);
      tip(30, -9);
      for (const x of [-17, 17]) { disc(c, x, 11, 7, 7, '#c99b69', INK, 1.2); disc(c, x, 11, 2, 2, '#5d3f2b'); }
      break;
    }
    case 'grenadier':
      helm();
      line(c, [-13, -22, -13, -8], '#5d3f2b', 9);
      arm(() => {
        disc(c, 17, -13, 6.5, 6.5, ball(c, 17, -13, 7, '#8b93a8', '#1d2436'), INK, 1.1);
        line(c, [19, -19, 23, -24], '#c9a46b', 1.6);
        const spark = 2 + Math.sin(t / 60) * 1.2;
        disc(c, 23.5, -25, spark, spark, '#ffb037');
        disc(c, 23.5, -25, spark / 2, spark / 2, '#fff6c0');
      });
      break;
    case 'shade':
      poly(c, [-12, -24, -6, -40, 2, -45, 10, -36, 12, -25, 6, -22, 0, -33, -7, -22], linear(c, 0, -45, 0, -22, '#4d4473', '#231f38'), INK, 1.2);
      poly(c, [-8, -24, 8, -24, 0, -18], '#231f38');
      arm(() => { line(c, [13, -9, 24, -19], '#eef3fa', 3); line(c, [11, -6, 15, -11], '#8a5f3c', 3); });
      break;
    case 'mender':
    case 'lightbearer': {
      hat('#fbf4de');
      const glow = type === 'lightbearer' ? '#ffe27a' : '#8ff0a0';
      const pulse = 8 + Math.sin(t / 300) * 2;
      line(c, [0, -14, 0, -5], '#fbf4de', 2.6);
      line(c, [-4, -10, 4, -10], '#fbf4de', 2.6);
      arm(() => {
        shaft(-32);
        disc(c, 13, -38, pulse + 3, pulse + 3, type === 'lightbearer' ? 'rgba(255,226,122,.28)' : 'rgba(143,240,160,.25)');
        disc(c, 13, -38, 5.5, 5.5, ball(c, 13, -38, 6, '#ffffff', glow), INK, 1);
      }, 0.3);
      break;
    }
    case 'settler':
      poly(c, [-13, -31, 13, -31, 9, -35, -9, -35], '#8d6a3c', INK, 1);
      hat('#b98a52');
      disc(c, -13, -12, 9, 11, ball(c, -13, -12, 11, '#e0c28c', '#9a7a48'), INK, 1.2);
      line(c, [-20, -12, -6, -12], '#7a5536', 1.6);
      arm(() => { shaft(-24); disc(c, 13, -24, 2.6, 2.6, '#7a5536', INK, 0.8); }, 0.3);
      break;
    case 'colossus':
      for (const x of [-15, 15]) disc(c, x, -12, 8, 8, ball(c, x, -12, 9, '#d3d9ea', '#6f7790'), INK, 1.2);
      poly(c, [-6, -14, 0, -20, 6, -14, 0, -6], ball(c, 0, -13, 9, '#ffffff', color), INK, 1);
      disc(c, -1, -27, 2, 2, '#ffd766');
      disc(c, 6, -27, 2, 2, '#ffd766');
      line(c, [-9, -34, -2, -31, 9, -34], INK, 1.6);
      for (const [x, y] of [[-7, -5], [5, 0], [-3, -38]] as const) disc(c, x, y, 3, 2, 'rgba(90,150,90,.8)');
      arm(() => { disc(c, 17, -6, 7, 7, ball(c, 17, -6, 8, '#d3d9ea', '#6f7790'), INK, 1.2); });
      break;
    case 'paragon':
      helm('#ffffff');
      disc(c, 0, -30, 15, 15, 'rgba(255,215,102,.18)');
      poly(c, [-8, -38, -9, -46, -4, -42, 0, -49, 4, -42, 9, -46, 8, -38], '#ffd766', INK, 1);
      arm(() => {
        poly(c, [12, -12, 19, -46, 24, -52, 27, -45, 17, -10], linear(c, 12, -12, 24, -52, '#ffd766', '#fff7d0'), INK, 1.1);
        line(c, [8, -13, 22, -7], color, 3.6);
      });
      break;
  }
}

function ship(c: Ctx, type: UnitType, color: string, dark: string, t: number, seed: number, swing: number) {
  const k = type === 'dreadhull' ? 1.3 : type === 'ferry' ? 0.95 : 1.05;
  const rock = Math.sin(t / 620 + seed) * 0.05;
  // wake
  for (let i = 0; i < 2; i++) {
    const p = (t / 1300 + i / 2) % 1;
    c.beginPath(); c.ellipse(0, 9, 24 + p * 18, 6 + p * 5, 0, 0, Math.PI * 2);
    c.strokeStyle = `rgba(255,255,255,${0.45 * (1 - p)})`; c.lineWidth = 1.5; c.stroke();
  }
  c.rotate(rock);
  c.scale(k, k);
  const hull = type === 'corsair' ? ['#4a4f5e', '#1f2330'] : type === 'reedSkiff' ? ['#e3c879', '#98793a'] : type === 'dreadhull' ? ['#6d5a55', '#37282a'] : ['#b9834f', '#6f4a2d'];
  c.beginPath();
  c.moveTo(-32, -8); c.lineTo(32, -10); c.quadraticCurveTo(27, 8, 16, 11); c.lineTo(-18, 11); c.quadraticCurveTo(-28, 7, -32, -8); c.closePath();
  c.fillStyle = linear(c, 0, -10, 0, 11, hull[0]!, hull[1]!); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
  line(c, [-30, -2, 29, -4], 'rgba(40,20,10,.45)', 1.2);
  line(c, [-31, -8, 31, -10], '#e6c08c', 2.4);
  if (type === 'dreadhull') for (const x of [-18, -5, 8, 20]) { disc(c, x, 2, 3.2, 3.2, '#1a1218', '#d9b581', 1); if (swing > 0) disc(c, x + swing * 20, 2 - swing * 6, 4 * swing, 4 * swing, `rgba(240,240,245,${1 - swing})`); }
  line(c, [0, -9, 0, -50], '#5d3f2b', 3.2);
  const puff = Math.sin(t / 500 + seed) * 3;
  c.beginPath(); c.moveTo(2, -47); c.quadraticCurveTo(29 + puff, -34, 24, -14); c.lineTo(2, -14); c.closePath();
  c.fillStyle = linear(c, 2, -47, 26, -14, color, dark); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke();
  line(c, [5, -34, 21 + puff * 0.6, -29], 'rgba(255,255,255,.55)', 3);
  if (type !== 'ferry') {
    c.beginPath(); c.moveTo(-3, -44); c.quadraticCurveTo(-24 + puff, -30, -20, -16); c.lineTo(-3, -16); c.closePath();
    c.fillStyle = '#fbf2da'; c.fill(); c.stroke();
  }
  flag(c, 0, -48, 9, type === 'corsair' ? '#1f2330' : color, t);
  if (type === 'corsair') { disc(c, 12, -30, 4.5, 4.5, '#fbf2da', INK, 0.8); for (const x of [10.5, 13.5]) disc(c, x, -30, 1, 1.2, INK); }
  if (type === 'ferry' || type === 'skiff') for (const x of [-20, -11]) { disc(c, x, -14, 5, 5, '#f4cca2', INK, 1); poly(c, [x - 5, -16, x, -21, x + 5, -16], dark, INK, 0.8); }
}

function kite(c: Ctx, color: string, dark: string, t: number, seed: number) {
  const hover = -20 + Math.sin(t / 420 + seed) * 4;
  disc(c, 0, 9, 18, 7, 'rgba(8,16,30,.25)');
  c.translate(0, hover);
  c.rotate(Math.sin(t / 800 + seed) * 0.08);
  poly(c, [0, -38, 34, -12, 16, -9, 0, -3, -16, -9, -34, -12], linear(c, -34, -38, 34, -3, color, dark), INK, 1.5);
  poly(c, [0, -38, 34, -12, 16, -9, 0, -3], 'rgba(255,255,255,.16)');
  line(c, [0, -38, 0, -3], '#5d3f2b', 2.2);
  line(c, [-34, -12, 34, -12], '#5d3f2b', 1.6);
  line(c, [-8, -7, -5, 4], INK, 1.4);
  line(c, [8, -7, 5, 4], INK, 1.4);
  poly(c, [-7, 16, -6, 2, 6, 2, 7, 16], dark, INK, 1.2);
  disc(c, 0, -2, 7, 7, '#f4cca2', INK, 1.3);
  disc(c, -2, -2, 1.1, 1.4, INK);
  disc(c, 3, -2, 1.1, 1.4, INK);
  for (let i = 1; i < 4; i++) disc(c, -34 - i * 4, -12 + Math.sin(t / 150 + i) * 3, 2, 1.5, '#ffd766');
}
