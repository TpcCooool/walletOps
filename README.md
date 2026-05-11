# WalletOps Console

WalletOps Console is a multi-wallet asset and risk management dashboard built for Web3 teams. It provides a non-custodial, read-only interface to monitor wallet balances, aggregate token portfolios, track recent transactions, scan for token approval risks, and inspect smart contracts across multiple EVM chains.

This project is built with Next.js App Router, Wagmi, Viem, and Tailwind CSS.

## Key Features

- **Multi-Wallet Watchlist**: Add and track multiple EVM addresses locally (via Zustand persist) without requiring private keys or wallet connections.
- **Asset Aggregation**: View aggregated ERC20 token balances and valuations across all watched wallets.
- **Risk Scanner**: Automatically scans for ERC20 `Approval` events and cross-checks current allowances to highlight unlimited or high-risk spending permissions. Supports revoking via connected wallet.
- **Transaction History**: Unified view of recent transactions across the watchlist using Etherscan APIs.
- **Contract Ops**: Inspect contract bytecode, nonce, and balance directly from the RPC.

## Getting Started

1. Create a local environment file:

```bash
cp .env.example .env.local
```

2. Configure your environment variables:
- Add an `ETHERSCAN_API_KEY` to enable transaction history fetching.
- Set up RPC URLs (e.g., `NEXT_PUBLIC_MAINNET_RPC_URL`) for reliable chain reads.

3. Run the development server:

```bash
npm run dev
# or yarn dev / pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Project Structure

See [`docs/project-structure.md`](./docs/project-structure.md) for a detailed breakdown of the codebase architecture and route ownership.

## Tech Stack

- **Framework**: [Next.js 14](https://nextjs.org/) (App Router, Server Components, API Routes)
- **Web3**: [Wagmi](https://wagmi.sh/), [Viem](https://viem.sh/), [RainbowKit](https://www.rainbowkit.com/)
- **State Management**: [Zustand](https://github.com/pmndrs/zustand)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/), [Lucide Icons](https://lucide.dev/)
- **API Handling**: Axios (with server-side proxy support via `https-proxy-agent`)

## Future Roadmap

- Supabase Auth & DB Integration for cloud-synced watchlists
- ENS Resolution for watched addresses
- Vercel Edge Functions caching for API responses
- Broader multi-chain support (Arbitrum, Optimism, Base)
