"use client";

import { usePrivy } from "@privy-io/react-auth";

// ─── The one sign-in hook pages use ──────────────────────────────────────────
// Pages and games ask this hook who the player is and for a token the server
// can check, instead of calling Privy directly. Today it is Privy underneath,
// with exactly the shape pages already used, so nothing behaves differently.
//
// Next steps (docs/sign-in-costs.md): a Magic session for new email/Google
// players is added here, and getAccessToken returns "magic:<token>" for them.
// The server reads both through lib/server/authProof.ts. Pages do not change.
//
// Only the sign-in screen (/connect) and the wallet bridge (ActiveWalletSync)
// still talk to Privy directly, because they drive Privy's own UI.

type LinkedAccount = { type: string; walletClientType?: string };

export function useAuth() {
  const privy = usePrivy();
  const linked = (privy.user?.linkedAccounts ?? []) as LinkedAccount[];
  return {
    ready: privy.ready,
    authenticated: privy.authenticated,
    user: privy.user,
    login: privy.login,
    logout: privy.logout,
    getAccessToken: privy.getAccessToken,
    /** The wallet is one the sign-in provider holds the key to (email/Google),
     *  as opposed to MetaMask/Rabby or MiniPay. */
    isEmbeddedWallet: linked.some((a) => a.type === "wallet" && a.walletClientType === "privy"),
  };
}
