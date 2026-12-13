"use client";

import { createConnector } from "wagmi";
import { getAddress, type Address, type EIP1193Provider } from "viem";
import { CELO_CHAIN_ID, extractMagicAddress, getMagic, MAGIC_ENABLED } from "@/lib/magic";

// ─── Wagmi v3 connector backed by Magic's EIP-1193 rpcProvider ───────────────
// Connects once a Magic session is already established (via email OTP or
// Google OAuth). Exposes Magic's embedded wallet to every wagmi hook in the
// app (useAccount, useSignMessage, useSignTypedData, useWriteContract) on Celo
// mainnet (42220) so rooms, ranked runs, GamePass minting and cash-outs work
// identically to Privy's embedded wallet.

export const MAGIC_CONNECTOR_ID = "magic";

export function magicConnector() {
  return createConnector<EIP1193Provider>((config) => ({
    id: MAGIC_CONNECTOR_ID,
    name: "Magic",
    type: "magic",

    async connect({ withCapabilities } = {}) {
      const magic = getMagic();
      if (!magic) throw new Error("Magic is not configured");
      const loggedIn = await magic.user.isLoggedIn();
      if (!loggedIn) throw new Error("Not signed in to Magic");

      const accounts = await this.getAccounts();
      if (accounts.length === 0) throw new Error("No Magic wallet address available");

      const chainId = await this.getChainId();
      config.emitter.emit("connect", { accounts, chainId });

      return {
        accounts: (withCapabilities
          ? accounts.map((address) => ({ address, capabilities: {} }))
          : accounts) as never,
        chainId,
      };
    },

    async disconnect() {
      const magic = getMagic();
      if (magic) {
        try {
          if (await magic.user.isLoggedIn()) {
            await magic.user.logout();
          }
        } catch {
          // Best-effort logout
        }
      }
      config.emitter.emit("disconnect");
    },

    async getAccounts(): Promise<readonly Address[]> {
      const magic = getMagic();
      if (!magic) return [];
      try {
        const loggedIn = await magic.user.isLoggedIn();
        if (!loggedIn) return [];
        const info = await magic.user.getInfo();
        const addr = extractMagicAddress(info);
        if (!addr) return [];
        return [getAddress(addr)];
      } catch {
        return [];
      }
    },

    async getChainId(): Promise<number> {
      return CELO_CHAIN_ID;
    },

    async getProvider(): Promise<EIP1193Provider> {
      const magic = getMagic();
      if (!magic) throw new Error("Magic is not configured");
      return magic.rpcProvider as unknown as EIP1193Provider;
    },

    async isAuthorized(): Promise<boolean> {
      if (!MAGIC_ENABLED) return false;
      const magic = getMagic();
      if (!magic) return false;
      try {
        return await magic.user.isLoggedIn();
      } catch {
        return false;
      }
    },

    async switchChain({ chainId }) {
      const chain = config.chains.find((c) => c.id === chainId);
      if (!chain) throw new Error(`Unsupported chain: ${chainId}`);
      return chain;
    },

    onAccountsChanged(accounts) {
      if (accounts.length === 0) {
        config.emitter.emit("disconnect");
      } else {
        config.emitter.emit("change", {
          accounts: accounts.map((a) => getAddress(a)),
        });
      }
    },

    onChainChanged(chainId) {
      config.emitter.emit("change", { chainId: Number(chainId) });
    },

    onDisconnect() {
      config.emitter.emit("disconnect");
    },
  }));
}
