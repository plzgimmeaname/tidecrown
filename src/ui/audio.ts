/** Tiny synthesised sound effects; no audio files. */
let ac: AudioContext | null = null;
export let muted = localStorage.getItem('tidecrown.muted') === '1';
export function toggleMute() {
  muted = !muted;
  localStorage.setItem('tidecrown.muted', muted ? '1' : '0');
}
const TUNES: Record<string, number[]> = {
  build: [330, 440], research: [392, 523, 659], capture: [262, 330, 392, 523], levelup: [523, 784],
  turn: [294, 392], over: [392, 494, 587, 784], attack: [140, 90], move: [260], click: [500],
};
export function play(name: keyof typeof TUNES | string) {
  const notes = TUNES[name];
  if (muted || !notes) return;
  ac ??= new AudioContext();
  if (ac.state === 'suspended') void ac.resume();
  notes.forEach((freq, i) => {
    const t = ac!.currentTime + i * 0.08;
    const o = ac!.createOscillator();
    const g = ac!.createGain();
    o.type = name === 'attack' ? 'sawtooth' : 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(ac!.destination);
    o.start(t);
    o.stop(t + 0.2);
  });
}
