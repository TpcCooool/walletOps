# WalletOps Console

WalletOps Console is a non-custodial Web3 wallet operations dashboard for tracking watched EVM wallets, reviewing token holdings, monitoring recent activity, and checking ERC20 approval risk.

The project is designed as a portfolio-ready Web3 operations tool: it does not custody private keys, it separates browser wallet interaction from server-side provider keys, and it makes the approval scanner's MVP coverage explicit instead of claiming full historical indexing.

## What It Does

- **Wallet Watchlist**: Add EVM addresses to a user watchlist and inspect native balances on the selected chain.
- **Token Portfolio**: Fetch current-chain ERC20 balances with Alchemy Token API, then enrich each token with metadata such as symbol, name, decimals, and logo.
- **Approval Risk Checks**: Check live `allowance(owner, spender)` values for held tokens against a configured known spender list, highlight unlimited or high allowances, and support revoke via connected wallet.
- **Transaction Activity**: Aggregate recent watched-wallet transactions through Etherscan-compatible APIs.
- **Wallet Actions**: Connect a wallet with RainbowKit/wagmi and send native token transfers from the connected account.
- **Operational Guardrails**: Keep Alchemy token scans server-side, restrict CORS by default, and expose RPC configuration risk in Settings.

## MVP Scope

This is a wallet operations dashboard, not a full chain indexer.

- Token balances come from `alchemy_getTokenBalances(address, "erc20")` and only include ERC20 tokens, not native ETH/BNB/POL.
- Native coin balances are read separately through wagmi/viem wallet balance reads.
- Approval checks cover current allowances for tokens the wallet currently holds against configured known spenders.
- Approval checks do not claim to discover every historical spender across all time. Full historical approval indexing would require a dedicated indexer, Alchemy Transfers/Webhooks, or a provider such as Moralis/Covalent.
- The Contracts route still exists internally, but it is hidden from the primary navigation to keep the product focused on wallet operations.

## Tech Stack

- **Framework**: Next.js 16 App Router, React 19, TypeScript
- **Web3**: wagmi, viem, RainbowKit
- **Data Providers**: Alchemy Token API, Etherscan-compatible account APIs
- **Auth & Storage**: Supabase SSR for authenticated cloud watchlists
- **State & Data Fetching**: Zustand, TanStack Query, Axios
- **UI**: Tailwind CSS, Lucide React
- **Testing**: Vitest, ESLint, TypeScript checks

## Getting Started

Install dependencies:

```bash
npm install
```

Create a local environment file:

```bash
cp .env.example .env.local
```

Configure the required environment variables:

```bash
# Server-side Alchemy key. Used by token balance and approval APIs.
ALCHEMY_API_KEY=your_alchemy_key

# Supabase auth/watchlist storage.
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

# Optional, for transaction history.
ETHERSCAN_API_KEY=your_etherscan_key

# Production: restrict external callers to your deployment origin.
CORS_ALLOWED_ORIGINS=https://your-app.vercel.app
```

Run the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Provider Configuration

One private `ALCHEMY_API_KEY` is enough for server-side token and approval APIs. The app derives URLs like:

```txt
https://eth-mainnet.g.alchemy.com/v2/<key>
https://base-mainnet.g.alchemy.com/v2/<key>
https://arb-mainnet.g.alchemy.com/v2/<key>
```

Optional per-chain overrides are available in `.env.example`, such as `ALCHEMY_MAINNET_RPC_URL` or `ALCHEMY_BASE_RPC_URL`.

Avoid putting provider keys in `NEXT_PUBLIC_*` variables unless the value is intentionally browser-exposed. If a public RPC key is used for wallet-side reads, configure provider domain allowlists, rate limits, and usage alerts.

## Approval Scanner Configuration

The approval checker uses a known spender list. Default examples include common routers such as Uniswap Permit2 and Uniswap routers.

Add custom spenders with:

```bash
APPROVAL_KNOWN_SPENDERS=0x000000000022D473030F116dDEE9F6B43aC78BA3:Uniswap Permit2
APPROVALS_MAX_TOKENS=25
```

Format:

```txt
address:Label,address:Label
```

## Scripts

```bash
npm run dev       # Start local development server
npm run lint      # Run ESLint
npm run test:run  # Run Vitest once
npm run build     # Production build
```

## Project Structure

```txt
app/
  (dashboard)/dashboard/
    wallets/       # Watchlist management and wallet balances
    tokens/        # ERC20 token portfolio
    approvals/     # Allowance risk checks and revoke actions
    transactions/  # Recent watched-wallet activity
    settings/      # Provider and deployment guardrails
  api/
    wallets/[address]/tokens/     # Alchemy token balance API
    wallets/[address]/approvals/  # Known-spender allowance checks
    watchlist/                    # Supabase-backed watchlist API

components/
  wallet/
  layout/
  ui/

lib/
  alchemy-token-api.ts  # Alchemy network mapping and token helpers
  chains.ts             # Supported chains and explorer links
  api/
  supabase/
```

See [docs/project-structure.md](./docs/project-structure.md) for a broader route breakdown.

## Demo Flow

1. Log in.
2. Add a watched wallet, or use the Vitalik Buterin demo wallet shortcut.
3. Open Tokens to inspect ERC20 balances on the selected chain.
4. Open Approvals to review current known-spender allowances and revoke risky approvals from a connected wallet.
5. Open Transactions to review recent wallet activity.

## Deployment Notes

For Vercel, configure at minimum:

```bash
ALCHEMY_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
CORS_ALLOWED_ORIGINS=https://your-app.vercel.app
```

Recommended:

```bash
ETHERSCAN_API_KEY=
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
APPROVAL_KNOWN_SPENDERS=
APPROVALS_MAX_TOKENS=25
```
