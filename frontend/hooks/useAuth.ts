"use client";

import { useCallback, useEffect, useMemo } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useMagicAuth } from "@/contexts/MagicAuthContext";
import { useDirectWalletAuth } from "@/contexts/DirectWalletAuthContext";
import { setRememberedProvider, type AuthProviderKind } from "@/lib/magic";

// ─── The one sign-in hook pages use ──────────────────────────────────────────
// Pages and games ask this hook who the player is and for a token the server
// can check, instead of calling Privy, Magic, or wallet auth directly.
//
// Three providers run side-by-side (docs/sign-in-costs.md):
//   · Privy:  existing email/Google players
//   · Magic:  new email/Google sign-ups ("magic:<did>")
//   · Wallet: MetaMask/Rabby direct connect ("wlt:<payload>.<sig>")
// The server reads all three through lib/server/authProof.ts.

type LinkedAccount = { type: string; address?: string; walletClientType?: string };
export type ActiveAuthProvider = AuthProviderKind | "wallet";

export function useAuth() {
  const privy = usePrivy();
  const magic = useMagicAuth();
  const directWallet = useDirectWalletAuth();

  // Remember when a device has signed in via Privy so returning Google players
  // go straight to Privy without an extra email step.
  useEffect(() => {
    if (privy.ready && privy.authenticated) {
      setRememberedProvider("privy");
    }
  }, [privy.ready, privy.authenticated]);

  const provider: ActiveAuthProvider | null = magic.authenticated
    ? "magic"
    : directWallet.authenticated
      ? "wallet"
      : privy.authenticated
        ? "privy"
        : null;

  const ready = privy.ready && magic.ready && directWallet.ready;
  const authenticated =
    privy.authenticated || magic.authenticated || directWallet.authenticated;

  const privyLinked = (privy.user?.linkedAccounts ?? []) as LinkedAccount[];
  const isEmbeddedWallet =
    magic.authenticated ||
    (!directWallet.authenticated &&
      privyLinked.some((a) => a.type === "wallet" && a.walletClientType === "privy"));

  // Provide a compatible `user` shape for Magic / direct-wallet sessions so
  // callers that read `user?.wallet?.address` continue working cleanly.
  const user = useMemo(() => {
    if (privy.authenticated && privy.user) return privy.user;
    if (magic.authenticated && magic.address) {
      return {
        id: `magic:${magic.address.toLowerCase()}`,
        wallet: { address: magic.address },
        email: magic.email ? { address: magic.email } : undefined,
        linkedAccounts: [
          {
            type: "wallet",
            address: magic.address,
            walletClientType: "magic",
          },
        ],
      } as unknown as typeof privy.user;
    }
    if (directWallet.authenticated && directWallet.address) {
      return {
        id: `wallet:${directWallet.address.toLowerCase()}`,
        wallet: { address: directWallet.address },
        linkedAccounts: [
          {
            type: "wallet",
            address: directWallet.address,
            walletClientType: "injected",
          },
        ],
      } as unknown as typeof privy.user;
    }
    return privy.user;
  }, [
    privy.authenticated,
    privy.user,
    magic.authenticated,
    magic.address,
    magic.email,
    directWallet.authenticated,
    directWallet.address,
  ]);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (magic.authenticated) return magic.getAccessToken();
    if (directWallet.authenticated) return directWallet.getAccessToken();
    if (privy.authenticated) return privy.getAccessToken();
    return null;
  }, [magic, directWallet, privy]);

  const logout = useCallback(async () => {
    setRememberedProvider(null);
    const jobs: Promise<unknown>[] = [];
    if (magic.authenticated) jobs.push(magic.logout());
    if (directWallet.authenticated) jobs.push(directWallet.logout());
    if (privy.authenticated) jobs.push(privy.logout());
    await Promise.allSettled(jobs);
  }, [magic, directWallet, privy]);

  return {
    ready,
    authenticated,
    provider,
    user,
    login: privy.login,
    logout,
    getAccessToken,
    exportMagicWallet: magic.exportWallet,
    /** The wallet is one the sign-in provider holds the key to (email/Google
     *  via Privy or Magic), as opposed to MetaMask/Rabby or MiniPay. */
    isEmbeddedWallet,
  };
}
