@AGENTS.md

# Project: WalletOps Console

## What This Project Is

**Core product**: ERC20 Approval Risk Monitor + Revoke — a non-custodial Web3 DApp that scans watched wallets for risky token allowances and lets users revoke them on-chain.

This is the most technically dense part of the project. When adding features or reviewing code, treat the Approvals module as the primary surface. Everything else (Wallets watchlist, Tokens, Transactions) is supporting infrastructure that feeds into the approval workflow.

## Architecture in One Paragraph

Server-side Alchemy calls (`alchemy_getTokenBalances` → ERC20 list) feed into `publicClient.readContract({ functionName: 'allowance' })` calls for each token × spender pair. The results are risk-scored (unlimited / high / normal) and returned to the client. The client renders a table where each row has a **Revoke** button that calls `useWriteContract({ functionName: 'approve', args: [spender, 0n] })` through the connected wallet. `useWaitForTransactionReceipt` tracks the receipt.

## Key Files

| File | What it does |
|---|---|
| `app/(dashboard)/dashboard/approvals/page.tsx` | Main approval scanner UI + revoke |
| `app/api/wallets/[address]/approvals/route.ts` | Server: Alchemy token fetch + allowance reads + risk scoring |
| `lib/alchemy-token-api.ts` | Alchemy network mapping, token balance helpers |
| `lib/chains.ts` | Supported chains, explorer URLs |
| `config/navigation.ts` | Nav order — Approvals is second (after Overview) |
| `components/wallet/wallet-overview.tsx` | Overview with Approval Risk hero card |
| `lib/store/use-wallet-store.ts` | Zustand watchlist store |

## MVP Scope Boundary (Do Not Over-Promise)

The approval scanner checks **current allowances** for tokens the wallet **currently holds** against a **configured known spender list**. It does NOT:
- Discover every historical approval event ever emitted (would need Alchemy Transfers API or Moralis/Covalent)
- Scan all possible spenders on-chain (only the configured list)

The `coverageNotice` field in the API response makes this explicit. Keep it there.

## Conventions

- Server-side Alchemy key in `ALCHEMY_API_KEY` (never `NEXT_PUBLIC_`). One key covers all supported chains server-side.
- All chain-aware RPC routing goes through `lib/alchemy-token-api.ts`
- Supported EVM chains: Ethereum, Arbitrum, Optimism, BNB Chain, Base, Polygon (+ Sepolia). wagmi chains live in `app/providers.tsx`; scan-chain metadata in `lib/chains.ts`; per-chain known spenders in the approvals route.
- The Approvals page has a chain selector (`mainnetChains`) — scans run against the selected chain independent of wallet connection.
- This is an EVM-only project. Do NOT add Solana / non-EVM chains: they need a separate stack (SPL delegate model, Phantom, @solana/web3.js) that RainbowKit/wagmi/viem do not support.
- API responses use `apiError()` / `createRequestId()` from `lib/api/response.ts`
- `useIsClient()` guards any wagmi hook usage in client components
- CORS restricted by default via `lib/api/cors.ts`

## Do Not

- Put `ALCHEMY_API_KEY` in a `NEXT_PUBLIC_` variable
- Skip the `coverageNotice` in approval API responses
- Add the Contracts route to navigation without verifying the ABI panel is complete
