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
      events/page.tsx              # /dashboard/events
      analytics/page.tsx           # /dashboard/analytics
      settings/page.tsx            # /dashboard/settings

components/
  layout/
  ui/
  wallet/

config/
  navigation.ts

features/
  sepolia/
    api.ts
    contract-lookup.tsx
    event-log-search.tsx
    network-analytics.tsx
    sepolia-overview.tsx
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
- `events`: decoded event stream and alert subscriptions.
- `analytics`: live Sepolia network metrics; indexed usage analytics can be
  added after an indexer is configured.
- `settings`: chain/RPC configuration, wallet settings, notification rules,
  explorer links, and testnet faucet links.

Real Sepolia APIs:

- `GET /api/sepolia/network`: latest block, gas price, chain ID, RPC host.
- `GET /api/sepolia/wallet/:address`: wallet balance, nonce, explorer link.
- `GET /api/sepolia/contracts/:address`: bytecode presence, bytecode size,
  balance, nonce, explorer link.
- `GET /api/sepolia/events`: logs by optional address and block range.
