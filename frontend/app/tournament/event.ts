import type { ArenaProps, Entry } from "./Arena";

type Row = Omit<Entry, "mine"> & { isMe: boolean };
export type EventData = {
  phase: "draft" | "registration" | "live" | "ended";
  startsAt: string | null;
  endsAt: string | null;
  day: number;
  entrants: number;
  games: string[];
  gameplay: Row[];
  invites: Row[];
  me: null | {
    registered: boolean;
    name: string | null;
    code: string | null;
    gameplayPoints: number;
    invitePoints: number;
    gameplayRank: number | null;
    inviteRank: number | null;
    days: number[];
    gamesToday: string[];
    invited: number;
    activated: number;
    variety: number;
    returned: number;
    regular: number;
    friends?: {days:number; games:number}[];
  };
};

export function presentation(data?: EventData): ArenaProps {
  if (!data) return { phase: "draft", gameplay: [], invites: [] };
  const rows = (list: Row[]) =>
    list.map(({ rank, name, points, isMe }) => ({
      rank,
      name,
      points,
      mine: isMe,
    }));
  const { me } = data;
  return {
    phase: data.phase === "registration" ? "upcoming" : data.phase,
    startAt: data.startsAt,
    endAt: data.endsAt,
    day: data.day,
    games: data.games,
    entrants: data.entrants,
    registered: !!me?.registered,
    gameplay: rows(data.gameplay),
    invites: rows(data.invites),
    me: me?.registered
      ? {
          gameplay: {
            name: "You",
            points: me.gameplayPoints,
            rank: me.gameplayRank ?? 0,
            mine: true,
          },
          invites: {
            name: "You",
            points: me.invitePoints,
            rank: me.inviteRank ?? 0,
            mine: true,
          },
          days: me.days,
          gamesToday: me.gamesToday,
          invited: me.invited,
          friends: me.friends,
          milestones: [me.activated, me.variety, me.returned, me.regular],
        }
      : undefined,
  };
}

const KEY = "kickoff-2027-invite";
const VALID = /^[a-f0-9]{32}$/;
const TTL = 48 * 60 * 60 * 1000;

export function pendingInvite(owner:string) {
  const raw = new URLSearchParams(location.search).get("invite");
  const incoming = raw && VALID.test(raw) ? raw : null;
  try {
    // Keep attribution in this tab through sign-in. Never reuse a saved invite
    // across signed-in players or silently replace the first valid invitation.
    const stored = sessionStorage.getItem(KEY);
    if (stored) {
      const [code,expires,bound] = stored.split(":");
      if (VALID.test(code) && Number(expires)>Date.now() && (!bound || !owner || bound===owner)) {
        if(owner&&!bound)sessionStorage.setItem(KEY,[code,expires,owner].join(":"));
        return code;
      }
      forgetInvite();
      return null;
    }
    if(incoming)sessionStorage.setItem(KEY,[incoming,Date.now()+TTL,owner].join(":"));
  } catch { /* Use the explicit URL in storage-restricted browsers. */ }
  return incoming;
}
export function forgetInvite() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage is optional */
  }
  const url = new URL(location.href);
  if (url.searchParams.has("invite")) {
    url.searchParams.delete("invite");
    history.replaceState(history.state, "", url);
  }
}
