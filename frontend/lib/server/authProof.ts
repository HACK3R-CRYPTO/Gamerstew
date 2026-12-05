import { PrivyClient } from "@privy-io/server-auth";
import { Magic } from "@magic-sdk/admin";

// ─── Who does this sign-in token belong to? ──────────────────────────────────
// The one place the server reads a browser's sign-in token. Every check that
// used to call Privy on its own (score submits, missions, the gas faucet,
// friend rooms, wallet proofs) asks this instead, so a second sign-in
// provider is added here once rather than in every file.
//
// Two providers issue tokens: Privy (every player so far) and Magic (new
// email/Google sign-ups, docs/sign-in-costs.md). The browser marks a Magic
// token with a "magic:" prefix; anything else is read as a Privy token.
//
// Not a 'use server' file on purpose: every export of one of those becomes an
// endpoint the browser can call, and this must stay server-internal.

export type TokenOwner = {
  /** Stable id of the account at its provider, as Privy gives it
   *  ("did:privy:…"). The gas faucet dedups on it, so its format must not change. */
  userId: string;
  /** Wallets linked to the account, lowercased, in the provider's order. */
  wallets: string[];
};

let privy: PrivyClient | null = null;
const privyClient = () =>
  (privy ??= new PrivyClient(process.env.NEXT_PUBLIC_PRIVY_APP_ID!, process.env.PRIVY_APP_SECRET!));

// Magic is off until its secret key is set. Magic.init fetches the app's
// client id once, which validate() needs to check the token was issued for
// this app and not another Magic app.
let magic: Promise<Magic> | null = null;
const magicClient = () => {
  const key = process.env.MAGIC_SECRET_KEY;
  if (!key) return null;
  return (magic ??= Magic.init(key).catch((e: unknown) => { magic = null; throw e; }));
};

export const MAGIC_PREFIX = "magic:";

async function magicOwner(didToken: string): Promise<TokenOwner | null> {
  const client = magicClient();
  if (!client) return null;
  try {
    const m = await client;
    m.token.validate(didToken); // throws on bad signature, expiry, wrong app
    return {
      userId: m.token.getIssuer(didToken), // "did:ethr:0x…"
      wallets: [m.token.getPublicAddress(didToken).toLowerCase()],
    };
  } catch {
    return null;
  }
}

async function privyOwner(token: string): Promise<TokenOwner | null> {
  try {
    const claims = await privyClient().verifyAuthToken(token);
    const user = await privyClient().getUser(claims.userId);
    const wallets = user.linkedAccounts
      .filter((a) => a.type === "wallet" && "address" in a)
      .map((a) => String((a as { address: string }).address).toLowerCase());
    return { userId: claims.userId, wallets };
  } catch {
    return null;
  }
}

export async function tokenOwner(token: string | null | undefined): Promise<TokenOwner | null> {
  if (!token) return null;
  if (token.startsWith(MAGIC_PREFIX)) return magicOwner(token.slice(MAGIC_PREFIX.length));
  return privyOwner(token);
}

/** True when the token's account has `wallet` linked (any position). */
export async function tokenOwnsWallet(token: string | null | undefined, wallet: string): Promise<boolean> {
  const owner = await tokenOwner(token);
  return !!owner && owner.wallets.includes(wallet.toLowerCase());
}

/** True when `wallet` is the account's FIRST linked wallet: the stricter rule
 *  score submits, missions and the gas faucet have always used. */
export async function tokenPrimaryWallet(token: string | null | undefined, wallet: string): Promise<boolean> {
  const owner = await tokenOwner(token);
  return !!owner && owner.wallets[0] === wallet.toLowerCase();
}
