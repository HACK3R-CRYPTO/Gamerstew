import { fallback, http } from 'wagmi';
import { createConfig } from '@privy-io/wagmi';
import { celo } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';
import { magicConnector } from '@/lib/magicConnector';

const customCelo = {
  ...celo,
  rpcUrls: {
    default: { http: ['https://forno.celo.org'] },
    public: { http: ['https://forno.celo.org'] },
  },
};

// Mainnet only. The product ships against Celo mainnet (chainId 42220);
// no testnet in prod so we don't leak a dev chain into production wallets.
export const supportedChains = [customCelo] as const;

export const wagmiConfig = createConfig({
  chains: [customCelo],
  // shimDisconnect: false — MiniPay has no disconnect UX; without this
  // the wagmi shim can wedge in a stale "disconnected" state when the
  // MiniPay tab is reopened, which looks to users like the auto-connect
  // broke.
  connectors: [injected({ shimDisconnect: false }), magicConnector()],
  // Multi-RPC fallback — if Forno throttles or goes down, wagmi fails over
  // to Ankr then 1rpc then wagmi's default. One bad node no longer stalls
  // the whole app, which matters on MiniPay where users cannot refresh
  // easily.
  transports: {
    [customCelo.id]: fallback([
      http('https://forno.celo.org'),
      http('https://rpc.ankr.com/celo'),
      http('https://1rpc.io/celo'),
      http(),
    ]),
  },
  pollingInterval: 30_000,
  batch: { multicall: true },
});

// @privy-io/wagmi's internal `useSyncPrivyWallets` calls
// `config._internal.connectors.setState(privyConnectors)` whenever Privy's
// wallet list updates (including `[]` when a player signs in with Magic or
// MiniPay instead of Privy). Without this guard, Privy silently wipes our
// `magic` and `injected` connectors out of wagmi, causing `Connector not
// connected` on writeContractAsync / signMessage.
// Preserve the initial permanent connectors across every setState call.
const permanentConnectors = [...wagmiConfig.connectors];
const origSetState = wagmiConfig._internal.connectors.setState;
wagmiConfig._internal.connectors.setState = ((value) => {
  return origSetState((prev) => {
    const next = typeof value === 'function' ? value(prev) : value;
    const seen = new Set(next.map((c) => c.id));
    const preserved = permanentConnectors.filter((c) => !seen.has(c.id));
    return preserved.length > 0 ? [...next, ...preserved] : next;
  });
}) as typeof origSetState;
