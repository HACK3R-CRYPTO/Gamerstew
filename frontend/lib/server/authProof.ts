import { PrivyClient } from "@privy-io/server-auth";
import { Magic } from "@magic-sdk/admin";
import { createHmac, timingSafeEqual } from "crypto";

// ─── Who does this sign-in token belong to? ──────────────────────────────────
// The one place the server reads a browser's sign-in token. Every check that
// used to call Privy on its own (score submits, missions, the gas faucet,
// friend rooms, wallet proofs) asks this instead, so every sign-in provider
// is verified here once rather than in every file.
//
// Three providers issue tokens (docs/sign-in-costs.md):
//   · "magic:<did>" — Magic DID token (new email/Google sign-ups)
//   · "wlt:<p>.<s>" — HMAC-signed wallet session (MetaMask/Rabby direct connect)
//   · anything else — Privy access token (existing players)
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
export const WALLET_PREFIX = "wlt:";
export const WALLET_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function walletSigningSecret(): string | null {
  return process.env.WALLET_AUTH_SECRET || process.env.INTERNAL_SECRET || process.env.PRIVY_APP_SECRET || null;
}

/** Issues a stateless HMAC-SHA256 bearer token after verifying a wallet signature. */
export function issueWalletToken(address: string): { token: string; exp: number } {
  const secret = walletSigningSecret();
  if (!secret) throw new Error("Missing server signing secret");
  const lower = address.toLowerCase();
  const exp = Date.now() + WALLET_TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ a: lower, exp })).toString("base64url");
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return { token: `${WALLET_PREFIX}${payload}.${sig}`, exp };
}

function walletTokenOwner(raw: string): TokenOwner | null {
  const secret = walletSigningSecret();
  if (!secret) return null;
  const dot = raw.indexOf(".");
  if (dot <= 0 || dot === raw.length - 1) return null;
  const payload = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      a?: unknown;
      exp?: unknown;
    };
    if (typeof parsed.a !== "string" || !/^0x[0-9a-f]{40}$/.test(parsed.a)) return null;
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return { userId: `wallet:${parsed.a}`, wallets: [parsed.a] };
  } catch {
    return null;
  }
}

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
  if (token.startsWith(WALLET_PREFIX)) return walletTokenOwner(token.slice(WALLET_PREFIX.length));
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
