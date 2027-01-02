import { randomBytes } from 'node:crypto';
import type { Application, RequestHandler } from 'express';
import { isWallet } from '../../platform/validate';

const schedule = ['ladder', 'rhythm', 'strike', 'ladder', 'rhythm', 'strike', 'ladder', 'rhythm', 'strike'];
export const draft = { phase: 'draft', startsAt: null, endsAt: null, day: 0, games: schedule, entrants: 0, gameplay: [], invites: [], me: null };
type Dependencies = {
  db: { rpc(name: string, params: Record<string, unknown>): PromiseLike<{ data: unknown; error: { code?: string } | null }> } | null;
  identity: (wallet: string) => Promise<{ verified: boolean; self: boolean; root: string | null }>;
};
const errors = {
  invalid_wallet: [400, 'Invalid wallet.'],
  invalid_invite: [409, 'This invitation is not eligible. Check the link or register without an invitation.'],
  closed: [409, 'Registration is closed.'],
  mint_pending: [409, 'Your GamePass is not in the index yet. If you already have one, wait a few minutes and retry.'],
  verification_required: [403, 'Complete verification on this account before registering.'],
  unavailable: [503, 'Tournament data is temporarily unavailable. Try again shortly.'],
} as const;

function fail(code: keyof typeof errors) {
  const [status, error] = errors[code];
  return { status, body: { code, error } };
}

type Action = 'public' | 'view' | 'register';
export async function kickoff(deps: Dependencies, action: Action, input: Record<string, unknown>) {
  const wallet = action === 'public' ? null : input.wallet;
  if (action !== 'public' && (!isWallet(wallet) || /^0x0{40}$/.test(wallet))) return fail('invalid_wallet');
  const owner = typeof wallet === 'string' ? wallet.toLowerCase() : null;
  const referrer = input.referrer ?? null;
  const ok = (body: object) => ({ status: 200, body });
  // The read-only preview can ship before the migration. Database errors once
  // the function exists must never be presented as empty standings.
  if (!deps.db) return action === 'register' ? fail('unavailable') : ok(draft);
  const db = deps.db;
  try {
    const read = async () => {
      const { data, error } = await db.rpc('kickoff_view', { viewer: owner });
      if (error?.code === 'PGRST202' && action !== 'register') return draft;
      if (error || !data || typeof data !== 'object' || !('phase' in data)) throw Error('No tournament snapshot');
      return data;
    };
    const board = await read();
    if (action !== 'register' || !owner) return ok(board);
    if (board.phase !== 'registration' && board.phase !== 'live') return fail('closed');
    if ('me' in board && (board.me as {registered?: boolean} | null)?.registered) return ok(board);
    if (referrer !== null && (typeof referrer !== 'string' || !/^[a-f0-9]{32}$/.test(referrer))) return fail('invalid_invite');
    // Live contract check. A linked account may resolve to a whitelisted
    // identity while not having completed verification itself.
    const identity = await deps.identity(owner);
    if (!identity.verified || !identity.self || identity.root !== null) return fail('verification_required');
    const { data, error } = await db.rpc('kickoff_register', {
      entrant: owner, invitation: referrer, new_code: randomBytes(16).toString('hex'),
    });
    if (error) return fail('unavailable');
    if (data === 'invalid_invite' || data === 'mint_pending' || data === 'closed') return fail(data);
    if (data !== 'ok') return fail('unavailable');
    return ok(await read());
  } catch {
    return fail('unavailable');
  }
}

// Only anonymous reads share a snapshot. Never cache registrations or viewer data.
export function publicBoard(deps: Dependencies, now = Date.now) {
  type Result = Awaited<ReturnType<typeof kickoff>>;
  let snapshot: Result | undefined;
  let expires = 0;
  let pending: Promise<Result> | undefined;
  return () => {
    if (snapshot && now() < expires) return Promise.resolve(snapshot);
    if (pending) return pending;
    pending = kickoff(deps, 'public', {}).then(result => {
      if (result.status !== 200) return result;
      const safe = { status: 200, body: { ...result.body, me: null } };
      snapshot = safe;
      expires = now() + 5000;
      return safe;
    }).finally(() => { pending = undefined; });
    return pending;
  };
}

export function registerKickoffRoutes(app: Application, deps: Dependencies, gates: { secret: RequestHandler; limiter: RequestHandler }) {
  const board = publicBoard(deps);
  const handle = (action: Action): RequestHandler => async (req, res) => {
    const result = action === "public" ? await board() : await kickoff(deps, action, req.body ?? {});
    res.set('Cache-Control', 'private, no-store').status(result.status).json(result.body);
  };
  app.get('/api/kickoff', handle('public'));
  app.post('/internal/kickoff/view', gates.secret, handle('view'));
  app.post('/internal/kickoff/register', gates.secret, gates.limiter, handle('register'));
}
