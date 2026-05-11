# Web3 Contract Dashboard Structure

This project uses the Next.js App Router. Keep route files in `app`, reusable UI in
`components`, business modules in `features`, and chain or contract primitives in
`config`, `lib`, and `contracts`.

```txt
app/
  layout.tsx
  page.tsx                         # Redirects to /dashboard
  providers.tsx                    # Wagmi, RainbowKit, React Query
  api/
    health/route.ts
  (dashboard)/
    dashboard/
      layout.tsx                   # Dashboard shell
      page.tsx                     # /dashboard
      contracts/page.tsx           # /dashboard/contracts
      contracts/[address]/page.tsx # /dashboard/contracts/:address
      transactions/page.tsx        # /dashboard/transactions
      settings/page.tsx            # /dashboard/settings

components/
  layout/
  ui/
  wallet/

config/
  navigation.ts

features/
  contract-ops/
    api.ts
    contract-lookup.tsx
    network-overview.tsx
    wallet-transactions.tsx

contracts/
  abi/

lib/
  chains.ts
  contracts.ts
  sepolia.ts

hooks/
  use-is-client.ts
```

Page ownership:

- `dashboard`: cross-contract summary, alerts, recent activity.
- `contracts`: contract inventory, add/import flow, verification state.
- `contracts/[address]`: ABI read/write panels, decoded events, permissions.
- `transactions`: transaction queue, confirmations, failures, explorer links.
- `settings`: chain/RPC configuration, wallet settings, notification rules,
  explorer links, and testnet faucet links.

Real APIs:

- `GET /api/chains/[chainId]/network`: latest block, gas price, chain ID, RPC host.
- `GET /api/chains/[chainId]/wallet/:address`: wallet balance, nonce, explorer link.
- `GET /api/chains/[chainId]/contracts/:address`: bytecode presence, bytecode size,
  balance, nonce, explorer link.
