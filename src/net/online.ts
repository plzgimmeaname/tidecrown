/** Online rooms on Firestore. A game is its setup plus an append-only log of actions. */
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { collection, doc, getDoc, getFirestore, onSnapshot, runTransaction, setDoc, updateDoc } from 'firebase/firestore';
import type { Action, Climate, Difficulty, GameMode, GameSetup, MapSize, MapType, TribeId } from '../engine/types';

// Public web identifiers; access is controlled by firestore.rules.
const app = initializeApp({
  apiKey: 'AIzaSyDAj1Y6aCRrFVg68NeI3NfxJRtdG7y70c0',
  authDomain: 'tidecrown-c954e8.firebaseapp.com',
  projectId: 'tidecrown-c954e8',
  appId: '1:841289172229:web:f2e73b64d631bc3140236c',
});
const auth = getAuth(app);
const db = getFirestore(app);

export interface Seat { kind: 'open' | 'human' | 'bot'; uid: string; name: string; tribe: TribeId }
export interface RoomOptions { mode: GameMode; difficulty: Difficulty; mapSize: MapSize; mapType: MapType; climate: Climate; seed: number }
export interface Room { host: string; members: string[]; status: 'lobby' | 'playing'; options: RoomOptions; seats: Seat[] }
export interface Move { uid: string; seq: number; seat: number; actions: Action[] }

export async function signIn(): Promise<string> {
  await auth.authStateReady();
  return (auth.currentUser ?? (await signInAnonymously(auth)).user).uid;
}

const roomRef = (code: string) => doc(db, 'rooms', code);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function createRoom(options: RoomOptions, seats: Seat[]): Promise<string> {
  const uid = await signIn();
  const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => ALPHABET[n % ALPHABET.length]).join('');
  seats[0]!.uid = uid;
  const room: Room = { host: uid, members: [uid], status: 'lobby', options, seats };
  await setDoc(roomRef(code), room);
  return code;
}

/** Take the first open seat, or return quietly if already in the room. */
export async function joinRoom(code: string, name: string, tribe: TribeId): Promise<void> {
  const uid = await signIn();
  const first = await getDoc(roomRef(code));
  if (!first.exists()) throw new Error('No room has that code.');
  if ((first.data() as Room).members.includes(uid)) return;
  await runTransaction(db, async (tx) => {
    const room = (await tx.get(roomRef(code))).data() as Room;
    if (room.status !== 'lobby') throw new Error('That game has already started.');
    const seat = room.seats.find((s) => s.kind === 'open');
    if (!seat) throw new Error('That room is full.');
    Object.assign(seat, { kind: 'human', uid, name, tribe });
    tx.update(roomRef(code), { seats: room.seats, members: [...room.members, uid] });
  });
}

export const watchRoom = (code: string, onRoom: (room: Room) => void, onError: (e: Error) => void) =>
  onSnapshot(roomRef(code), (snap) => { if (snap.exists()) onRoom(snap.data() as Room); }, onError);

export async function startRoom(code: string, seats: Seat[]): Promise<void> {
  const filled = seats.map((s) => (s.kind === 'open' ? { ...s, kind: 'bot' as const, name: `${s.name} (bot)` } : s));
  await updateDoc(roomRef(code), { seats: filled, status: 'playing' });
}

export const setupFor = (room: Room): GameSetup => ({
  ...room.options,
  players: room.seats.map((s) => ({ tribe: s.tribe, name: s.name, bot: s.kind === 'bot' })),
});

/** Delivers moves strictly in sequence order. */
export function watchMoves(code: string, onMoves: (moves: Move[]) => void, onError: (e: Error) => void) {
  return onSnapshot(collection(db, 'rooms', code, 'moves'), (snap) => {
    const all = snap.docs.map((d) => d.data() as { uid: string; seq: number; seat: number; actions: string })
      .sort((a, b) => a.seq - b.seq);
    onMoves(all.map((m) => ({ ...m, actions: safeParse(m.actions) })));
  }, onError);
}

function safeParse(json: string): Action[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Append move number `seq`. Resolves false if someone else got there first. */
export async function submitMove(code: string, seq: number, seat: number, actions: Action[]): Promise<boolean> {
  const uid = await signIn();
  const ref = doc(db, 'rooms', code, 'moves', String(seq));
  return runTransaction(db, async (tx) => {
    if ((await tx.get(ref)).exists()) return false;
    tx.set(ref, { uid, seq, seat, actions: JSON.stringify(actions) });
    return true;
  });
}
