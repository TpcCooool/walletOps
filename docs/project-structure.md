# WalletOps Console — Project Structure

This project uses the Next.js App Router. Route files live in `app`, reusable UI
in `components`, chain/provider primitives in `config` and `lib`, and client
state in `lib/store`.

The product is focused on one core surface: the **ERC20 Approval Risk Monitor**.
Everything else (Wallets watchlist, Tokens, Transactions) feeds into it.

```txt
app/
  layout.tsx
  page.tsx                         # Redirects to /dashboard
  providers.tsx                    # wagmi + RainbowKit + React Query (EVM chains)
  login/page.tsx                   # Email/password + magic-link + local admin
  auth/callback/route.ts           # Supabase magic-link callback
  (dashboard)/
    dashboard/
      layout.tsx                   # DashboardShell wrapper
      page.tsx                     # /dashboard — Overview
      approvals/page.tsx           # /dashboard/approvals — known/history scan + coverage + revoke
      wallets/page.tsx             # /dashboard/wallets — watchlist
      tokens/page.tsx              # /dashboard/tokens — ERC20 portfolio
      transactions/page.tsx        # /dashboard/transactions — recent activity
      settings/page.tsx            # /dashboard/settings — chains + RPC guardrails
  api/
    health/route.ts
    auth/local-login|logout/route.ts
    watchlist/route.ts             # Supabase / local in-memory watchlist
    watchlist/[address]/route.ts
    wallets/[address]/tokens/route.ts       # Alchemy token balances
    wallets/[address]/approvals/route.ts    # known/history candidates + current allowance
    wallets/[address]/transactions/route.ts # recent transfers

components/
  layout/dashboard-shell.tsx       # Sidebar (grouped nav) + header + mobile drawer
  wallet/                          # overview, balance, quick-transfer, connect button, etc.
  ui/                              # page-header, data-card, stat-card, empty-state

config/
  navigation.ts                    # Grouped nav: Monitor / Portfolio / System

lib/
  alchemy-token-api.ts             # Alchemy network mapping + token/allowance helpers
  approval-helpers.ts              # known spender registry, risk and error contracts
  approval-history-scanner.ts      # adaptive log chunks, retry and partial coverage
  approval-history-access.ts       # history-only auth and local/Supabase rate limits
  approval-ui.ts                   # single-wallet history target + revoke owner/chain guards
  chains.ts                        # Supported chains, explorer URLs, native symbols
  token-risk.ts                    # Spam / phishing token risk heuristics
  format.ts                        # Display formatting helpers
  api/                             # response, cors, client, server helpers
  auth/                            # allowed-emails, local-admin, local-watchlist
  store/use-wallet-store.ts        # Zustand watchlist store
  supabase/                        # SSR + browser clients, env, middleware

hooks/
  use-is-client.ts                 # Guards wagmi hooks during SSR/hydration

supabase/migrations/
  20260825194046_approval_history_rate_limit.sql
                                    # Atomic shared history rate limit for authenticated users

tests/
  api/wallets-approvals-route.test.ts # known/history Route Handler contracts
  lib/approval-ui.test.ts             # single-wallet history + revoke safety guards
```

## Page ownership

- `dashboard` (Overview): network stats + Approval Risk hero + quick actions.
- `approvals`: automatic L1 known-spender scan, explicit bounded L2 discovery,
  per-wallet coverage status, owner/chain-gated revoke, and tx tracking. History
  runs for one wallet per user action so the shared per-user limit is coherent.
- `wallets`: watchlist management and native balances.
- `tokens`: aggregated ERC20 balances across watched wallets.
- `transactions`: recent watched-wallet activity.
- `settings`: chain support, RPC providers, and security guardrails (read-only).

## Real APIs

- `GET /api/wallets/[address]/tokens?chainId=` — Alchemy ERC20 balances + metadata + spam/phishing risk scoring.
- `GET /api/wallets/[address]/approvals?chainId=&mode=known` — default current
  `allowance()` values for held tokens against the configured known-spender list.
- `GET /api/wallets/[address]/approvals?chainId=&mode=history` — authenticated,
  rate-limited bounded Approval-log discovery for current held tokens, followed by
  batched current `allowance()` confirmation and complete/partial coverage metadata.
- `GET /api/wallets/[address]/transactions?chainId=` — recent transfers.
- `GET /api/watchlist` + `POST` / `DELETE` / `PATCH /[address]` — watchlist CRUD.

The history Route Handler is still request-scoped L2. It does not persist event
checkpoints or replace the future L3 indexer/worker architecture. Local admin
rate limiting is process-local for development; authenticated Supabase users use
the migration-backed atomic RPC so multiple server instances share one limit.
