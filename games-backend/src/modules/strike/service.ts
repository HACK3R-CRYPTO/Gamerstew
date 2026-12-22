// ─── Street Strike online rooms: the rules ───────────────────────────────────
// A friend lane: one player makes a room, shares its 5-letter code, and up to
// four people bowl AT THE SAME TIME, each on their own phone, watching each
// other's cards fill in. Nobody waits for a turn, so a slow connection or a
// slow friend never freezes the game.
//
// Free and casual: no stakes, no chain. The server keeps each player's rolls
// and checks they form a legal card that only ever grows; the phones do the
// physics. Every method returns either a result or a typed failure, never
// throws for a rule the caller can break.

import { randomBytes } from 'crypto';
import { cleanName, FRAMES, readCard } from './card';
import type { ChatLine, Room, RoomStore, Throw } from './store';
import { cleanThrow, SIM_TYRES } from './sim';

export const MAX_PLAYERS = 4;
export const MAX_ROOMS = 2000;
export const ROOM_TTL_MS = 20 * 60 * 1000; // nobody has polled it for 20 minutes: gone. A live room is touched every second or so
export const AWAY_MS = 30 * 1000; // no word from a phone for this long: stop waiting for it
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L

export type FailCode = 'slow_down' | 'busy' | 'no_room' | 'started' | 'full' | 'not_host' | 'need_two' | 'not_in_room' | 'not_playing' | 'bad_card' | 'rewrite' | 'not_over' | 'say_something';
/** The same limits as the other games' rooms (rooms/service.ts): the two lobbies are one experience. */
export const CHAT_KEEP = 40;
export const CHAT_MAX = 140;
export const CHAT_GAP_MS = 700;
export interface Fail { error: FailCode; status: number }
export interface Seat { code: string; token: string; seat: number }
export interface RoomView {
  code: string;
  status: Room['status'];
  round: number;
  frames: number;
  /** the caller's seat, or -1 for a stranger */
  you: number;
  players: { name: string; host: boolean; rolls: number[]; done: boolean; away: boolean; /** every throw of this round, so another screen can replay the card */ throws: Throw[] }[];
  /** the room's public watch name */
  watchId: string;
  /** people looking on, seen in the last few seconds */
  watching: number;
  /** the last lines of talk between the players */
  chat: ChatLine[];
}
/** A room as the "live" list shows it. No code: a stranger can watch, not join. */
export interface LiveLane { watch: string; game: 'strike'; status: Room['status']; round: number; elapsed: number; players: string[]; watching: number; stake: boolean }
export const MAX_THROWS = 30;
/** Throws as a phone sent them, made safe: a known tyre, numbers inside what the game allows, never more throws than rolls. */
export function cleanThrows(raw: unknown, rolls: number): Throw[] | null {
  if (!Array.isArray(raw) || raw.length > rolls || raw.length > MAX_THROWS) return null;
  const out: Throw[] = [];
  for (const t of raw) {
    if (typeof t !== 'object' || t === null) return null;
    const r = t as Record<string, unknown>; const tyre = String(r.tyre ?? '');
    if (!Object.prototype.hasOwnProperty.call(SIM_TYRES, tyre)) return null;
    out.push({ tyre, ...cleanThrow(tyre, { x: Number(r.x), angle: Number(r.angle), speed: Number(r.speed), spin: Number(r.spin) }) });
  }
  return out;
}

const fail = (error: FailCode, status: number): Fail => ({ error, status });
export const isFail = (v: unknown): v is Fail => typeof v === 'object' && v !== null && 'error' in v;

export function createStrikeService(store: RoomStore, now: () => number = Date.now) {
  const find = (code: unknown) => store.get(String(code ?? '').toUpperCase());
  const lastSaid = new Map<string, number>();
  const seatOf = (room: Room, token: unknown) => (typeof token === 'string' && token.length === 32 ? room.players.findIndex((p) => p.token === token) : -1);
  const gone = (room: Room, i: number, t: number) => { const p = room.players[i]; return !p || p.left || t - p.seen >= AWAY_MS; };

  // The host is the first player who has not left, so a host walking out never
  // strands the room: the next player inherits start and rematch.
  const hostSeat = (room: Room) => room.players.findIndex((p) => !p.left);
  const WATCH_ID = /^[0-9a-f]{8}$/;
  const watchName = (room: Room) => (room.watch ??= randomBytes(4).toString('hex'));
  const byWatch = async (id: string) => (await store.all()).find((r) => r.watch === id);
  // who is looking on, by room. Kept beside the rooms and never saved.
  const WATCH_MS = 8000; const watchers = new Map<string, Map<string, number>>(); const started = new Map<string, number>();
  const watchingNow = (code: string, t: number) => { const w = watchers.get(code); if (!w) return 0; for (const [k, at] of w) if (t - at > WATCH_MS) w.delete(k); if (!w.size) watchers.delete(code); return w.size; };
  const noteWatcher = (code: string, who: string, t: number) => { if (watchers.size > 5000) watchers.clear(); let w = watchers.get(code); if (!w) { w = new Map(); watchers.set(code, w); } if (w.size < 200 || w.has(who)) w.set(who, t); };

  /** What the room looks like right now. A round is over when everyone still
   *  here has finished: a phone that went quiet does not hold the others. This is
   *  worked out fresh each time and never stored, so a player who comes back
   *  after a dropped connection can still finish their card. */
  function statusOf(room: Room): Room['status'] {
    if (room.status !== 'playing') return room.status;
    const t = now();
    return room.players.every((p, i) => p.done || gone(room, i, t)) ? 'over' : 'playing';
  }
  function view(room: Room, seat: number): RoomView {
    const t = now();
    const host = hostSeat(room);
    return {
      code: room.code,
      status: statusOf(room),
      round: room.round,
      frames: FRAMES,
      you: seat,
      // tokens are the players' keys to the room: they never leave the server
      players: room.players.map((p, i) => ({ name: p.name, host: i === host, rolls: p.rolls, done: p.done, away: gone(room, i, t), throws: p.throws ?? [] })),
      watchId: watchName(room),
      watching: watchingNow(room.code, t),
      chat: (room.chat ?? []).slice(-30),
    };
  }
  async function newCode(): Promise<string | null> {
    for (let tries = 0; tries < 50; tries++) {
      const bytes = randomBytes(5);
      let c = '';
      for (let i = 0; i < 5; i++) c += ALPHABET[bytes[i]! % ALPHABET.length];
      if (!(await store.get(c))) return c;
    }
    return null;
  }
  const newToken = () => randomBytes(16).toString('hex');

  return {
    async create(name: unknown): Promise<Seat | Fail> {
      const t = now();
      await store.sweep(t - ROOM_TTL_MS);
      if ((await store.count()) >= MAX_ROOMS) return fail('busy', 503);
      const code = await newCode();
      if (!code) return fail('busy', 503);
      const token = newToken();
      await store.put({ code, status: 'waiting', round: 0, touched: t, players: [{ name: cleanName(name), token, rolls: [], done: false, seen: t, left: false }] });
      return { code, token, seat: 0 };
    },

    async join(code: unknown, name: unknown): Promise<Seat | Fail> {
      const room = await find(code);
      if (!room) return fail('no_room', 404);
      const t = now();
      const base = cleanName(name);

      // Rejoin / reclaim seat: if a player accidentally left (p.left) or
      // disconnected (gone), let them reclaim their existing seat and rolls
      // even after the round has started.
      const reclaimIdx = room.players.findIndex(
        (p, i) => p.name.toLowerCase() === base.toLowerCase() && (p.left || gone(room, i, t)),
      );
      if (reclaimIdx >= 0) {
        const p = room.players[reclaimIdx]!;
        const token = newToken();
        p.token = token;
        p.left = false;
        p.seen = t;
        room.touched = t;
        await store.put(room);
        return { code: room.code, token, seat: reclaimIdx };
      }

      if (room.status !== 'waiting') return fail('started', 409);
      if (room.players.length >= MAX_PLAYERS) return fail('full', 409);
      const token = newToken();
      // two players with one name would be impossible to tell apart on the card
      const taken = (x: string) => room.players.some((p) => !p.left && p.name.toLowerCase() === x.toLowerCase());
      let n = base;
      for (let k = 2; taken(n); k++) n = `${Array.from(base).slice(0, 12).join('').trim()} ${k}`;
      room.players.push({ name: n, token, rolls: [], done: false, seen: t, left: false });
      room.touched = t;
      await store.put(room);
      return { code: room.code, token, seat: room.players.length - 1 };
    },

    /** A look at a room. With a seat's key it is that player's view; without one it is a
     *  spectator's. By the room's watch name the reply never carries the code. */
    async get(code: unknown, token: unknown, watcher?: unknown): Promise<RoomView | Fail> {
      if (typeof code === 'string' && WATCH_ID.test(code)) {
        const seen = await byWatch(code);
        if (!seen) return fail('no_room', 404);
        if (typeof watcher === 'string' && watcher) noteWatcher(seen.code, watcher.slice(0, 64), now());
        return { ...view(seen, -1), code: '' };
      }
      const room = await find(code);
      if (!room) return fail('no_room', 404);
      if (seatOf(room, token) < 0 && typeof watcher === 'string' && watcher) noteWatcher(room.code, watcher.slice(0, 64), now());
      const seat = seatOf(room, token);
      const me = room.players[seat];
      if (me) { me.seen = now(); room.touched = now(); }
      const v = view(room, seat);
      await store.put(room);
      return v;
    },

    async start(code: unknown, token: unknown): Promise<RoomView | Fail> {
      const room = await find(code);
      if (!room) return fail('no_room', 404);
      const seat = seatOf(room, token);
      if (seat < 0 || seat !== hostSeat(room)) return fail('not_host', 403);
      if (room.status !== 'waiting') return fail('started', 409);
      if (room.players.filter((p) => !p.left).length < 2) return fail('need_two', 409);
      room.status = 'playing';
      room.round += 1;
      room.touched = now(); started.set(room.code, now());
      await store.put(room);
      return view(room, seat);
    },

    /** The room a code or a watch name belongs to, or nothing. */
    async codeFor(by: unknown): Promise<string | null> {
      if (typeof by === 'string' && WATCH_ID.test(by)) return (await byWatch(by))?.code ?? null;
      return (await find(by))?.code ?? null;
    },

    /** Games being played right now, for the "live" list. */
    async live(): Promise<LiveLane[]> {
      const t = now(); const out: LiveLane[] = [];
      for (const room of await store.all()) {
        const here = room.players.filter((p, i) => !gone(room, i, t));
        if (statusOf(room) !== 'playing' || here.length < 2) continue;
        out.push({ watch: watchName(room), game: 'strike', status: 'playing', round: room.round, elapsed: Math.max(0, Math.round((t - (started.get(room.code) ?? t)) / 1000)), players: here.map((p) => p.name), watching: watchingNow(room.code, t), stake: false });
      }
      return out.sort((a, b) => b.watching - a.watching || a.elapsed - b.elapsed).slice(0, 20);
    },

    async roll(code: unknown, token: unknown, rolls: unknown, throws?: unknown): Promise<RoomView | Fail> {
      const room = await find(code);
      if (!room) return fail('no_room', 404);
      const seat = seatOf(room, token);
      const p = room.players[seat];
      if (!p) return fail('not_in_room', 403);
      if (room.status !== 'playing') return fail('not_playing', 409);
      const card = readCard(rolls);
      if (!card) return fail('bad_card', 400);
      const next = rolls as number[];
      // a card only ever grows: the rolls already reported cannot change
      if (next.length < p.rolls.length || p.rolls.some((v, i) => next[i] !== v)) return fail('rewrite', 409);
      p.rolls = next.slice();
      p.done = card.done;
      // the throws behind those rolls, so someone watching can replay them. Never fewer than before.
      const shots = cleanThrows(throws, next.length);
      if (shots && shots.length >= (p.throws?.length ?? 0)) p.throws = shots;
      p.seen = now();
      room.touched = now();
      const v = view(room, seat);
      await store.put(room);
      return v;
    },

    /** Say something in the lane. Players only; people watching read. */
    async say(code: unknown, token: unknown, textRaw: unknown): Promise<RoomView | Fail> {
      const room = await find(code);
      if (!room) return fail('no_room', 404);
      const seat = seatOf(room, token);
      if (seat < 0) return fail('not_in_room', 403);
      const text = Array.from(String(textRaw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, CHAT_MAX).join('');
      if (!text) return fail('say_something', 400);
      const t = now(); const key = room.players[seat]!.token;
      if (lastSaid.size > 20000) lastSaid.clear();
      if (t - (lastSaid.get(key) ?? 0) < CHAT_GAP_MS) return fail('slow_down', 429);
      lastSaid.set(key, t); room.players[seat]!.seen = t; room.touched = t;
      const chat = (room.chat ??= []);
      chat.push({ id: (chat[chat.length - 1]?.id ?? 0) + 1, seat, name: room.players[seat]!.name, text, at: t });
      if (chat.length > CHAT_KEEP) chat.splice(0, chat.length - CHAT_KEEP);
      await store.put(room);
      return view(room, seat);
    },

    async rematch(code: unknown, token: unknown): Promise<RoomView | Fail> {
      const room = await find(code);
      if (!room) return fail('no_room', 404);
      const seat = seatOf(room, token);
      if (seat < 0 || seat !== hostSeat(room)) return fail('not_host', 403);
      if (statusOf(room) !== 'over') return fail('not_over', 409);
      for (const p of room.players) { p.rolls = []; p.done = false; p.throws = []; }
      started.set(room.code, now());
      room.status = 'playing';
      room.round += 1;
      room.touched = now();
      await store.put(room);
      return view(room, seat);
    },

    async leave(code: unknown, token: unknown): Promise<{ ok: true }> {
      const room = await find(code);
      if (!room) return { ok: true };
      const seat = seatOf(room, token);
      const p = room.players[seat];
      if (p) {
        // before the game, leaving simply frees the seat (the next player becomes
        // host if it was the host); once a game exists the card stays on the board
        if (room.status === 'waiting') room.players.splice(seat, 1);
        else p.left = true;
        if (room.players.length === 0) { await store.delete(room.code); return { ok: true }; }
        if (room.players.every((q) => q.left)) await store.delete(room.code);
        else await store.put(room);
      }
      return { ok: true };
    },
  };
}
export type StrikeService = ReturnType<typeof createStrikeService>;
