import { PrivyClient } from "@privy-io/server-auth";

// ─── Who does this sign-in token belong to? ──────────────────────────────────
// The one place the server reads a browser's sign-in token. Every check that
// used to call Privy on its own (score submits, missions, the gas faucet,
// friend rooms, wallet proofs) asks this instead, so a second sign-in
// provider is added here once rather than in every file.
//
// Today only Privy issues tokens. The next steps of docs/sign-in-costs.md add
// Magic, which is told apart by a "magic:" prefix the browser adds.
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

export async function tokenOwner(token: string | null | undefined): Promise<TokenOwner | null> {
  if (!token) return null;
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
