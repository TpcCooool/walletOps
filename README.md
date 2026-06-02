# WalletOps Console

**ERC20 Approval Risk Monitor + Revoke** — a non-custodial Web3 wallet operations dashboard that scans watched EVM wallets for risky token allowances and lets you revoke them on-chain with one click.

## Why This Project

ERC20 allowances are the most common wallet security blind spot. Most users grant unlimited approval to DEX routers and never revoke them. This tool makes the risk visible and actionable — without custodying keys or proxying transactions.

Built as a portfolio-grade Web3 DApp covering the full on-chain interaction loop: wallet connection → chain-side `allowance()` reads → risk scoring → `writeContract` revoke → transaction receipt confirmation.

## Core Feature: Approval Risk Monitor

- **Live `allowance(owner, spender)` reads** against configured known spenders (Uniswap Permit2, 1inch, etc.)
- **Risk scoring**: unlimited allowance / high (≥ 100k) / normal — sorted by severity
- **Revoke on-chain**: calls `approve(spender, 0)` via connected wallet through `useWriteContract`
- **Transaction tracking**: `useWaitForTransactionReceipt` — waiting signature → confirming → success / failed states
- **Multi-wallet**: scans all addresses in the watchlist simultaneously via `Promise.all`
- **Multi-chain**: a chain selector lets you scan Ethereum, Arbitrum, Optimism, BNB Chain, Base, or Polygon — without connecting or switching a wallet
- **Explorer links**: per-token Etherscan / Arbiscan / Optimistic Etherscan / BscScan / Basescan / Polygonscan links

## Supporting Features

- **Wallet Watchlist**: add any EVM address to track; backed by Supabase for cloud persistence or localStorage fallback
- **Token Portfolio**: ERC20 balances via Alchemy Token API, enriched with symbol, name, decimals, and logo
- **Transaction Activity**: recent watched-wallet transactions via Etherscan-compatible APIs
- **Quick Transfer**: send native ETH from a connected wallet (wagmi `useSendTransaction`)
- **Chain Support**: Ethereum, Arbitrum, Optimism, BNB Chain, Base, Polygon (+ Sepolia testnet) — chain-aware Alchemy RPC routing. One `ALCHEMY_API_KEY` covers server-side scans on all chains.

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 App Router, React 19, TypeScript |
| Web3 | wagmi 2, viem 2, RainbowKit |
| On-chain reads | `publicClient.readContract` (viem) via Alchemy |
| Write / revoke | `useWriteContract`, `useWaitForTransactionReceipt` (wagmi) |
| Token data | Alchemy Token API (`alchemy_getTokenBalances`) |
| Auth & storage | Supabase SSR |
| State | Zustand, TanStack Query |
| UI | Tailwind CSS 4, Lucide React |
| Testing | Vitest |

## Demo Flow

1. Log in.
2. **Add a watched wallet** (or use the Vitalik demo shortcut).
3. Open **Approvals** — the scanner runs `allowance(owner, spender)` for each token × each known spender.
4. Inspect the risk table: unlimited approvals show in red, high-risk in orange.
5. **Connect your wallet**, click **Revoke** — MetaMask prompts, tx hash appears, receipt confirms on-chain.
6. Open **Tokens** to see the current ERC20 portfolio.
7. Open **Transactions** for recent wallet activity.

## What the Approval Scanner Actually Does

```txt
For each watched wallet:
  1. getAlchemyTokenBalances(address)  → list of held ERC20 tokens
  2. For each token × each known spender:
       readContract({ functionName: 'allowance', args: [owner, spender] })
  3. Skip allowance == 0n
  4. Score remaining allowances: unlimited | high | normal
  5. Return sorted rows (unlimited first)

Revoke:
  writeContractAsync({
    address: tokenAddress,
    abi: erc20Abi,
    functionName: 'approve',
    args: [spender, BigInt(0)],
  })
```

MVP scope: current allowances for tokens with non-zero balances against a configured spender list. Not a full historical Approval event index (that would require Alchemy Transfers/Webhooks or Moralis/Covalent).

## Getting Started

```bash
npm install
cp .env.example .env.local
# fill in ALCHEMY_API_KEY and Supabase keys
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Required Environment Variables

```bash
ALCHEMY_API_KEY=              # server-side — token balances + approval reads
NEXT_PUBLIC_SUPABASE_URL=     # watchlist cloud storage
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

### Optional

```bash
ETHERSCAN_API_KEY=            # transaction history
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=
APPROVAL_KNOWN_SPENDERS=0x000000000022D473030F116dDEE9F6B43aC78BA3:Uniswap Permit2
APPROVALS_MAX_TOKENS=25
CORS_ALLOWED_ORIGINS=https://your-app.vercel.app
```

Add custom spenders: `address:Label,address:Label`

## Project Structure

```txt
app/
  (dashboard)/dashboard/
    approvals/      ← Approval scanner + revoke (core feature)
    wallets/        ← Watchlist management
    tokens/         ← ERC20 portfolio
    transactions/   ← Recent activity
    settings/       ← Provider and CORS config
  api/
    wallets/[address]/approvals/   ← allowance() reads + risk scoring
    wallets/[address]/tokens/      ← Alchemy token balances
    wallets/[address]/transactions/

components/
  wallet/           ← WalletOverview, QuickTransfer, ConnectWalletButton, ...
  layout/
  ui/

lib/
  alchemy-token-api.ts
  chains.ts
  api/
  supabase/
  store/
```

## Scripts

```bash
npm run dev       # dev server
npm run lint      # ESLint
npm run test:run  # Vitest
npm run build     # production build
```

## Deployment (Vercel)

```bash
ALCHEMY_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
CORS_ALLOWED_ORIGINS=https://your-app.vercel.app
```
