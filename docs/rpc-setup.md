# Sepolia RPC Setup

This project uses a Sepolia RPC endpoint to read Ethereum testnet data.

## What to Use

Use the Chainstack **Execution client HTTPS endpoint** for this app:

```bash
https://ethereum-sepolia.core.chainstack.com/<your-endpoint-id>
```

Do not use the WSS endpoint unless the app adds websocket subscriptions later.
Do not use the consensus or beacon endpoint for the current dashboard features.

## Local Configuration

Create or update `.env.local` in the project root:

```bash
SEPOLIA_RPC_URL=https://ethereum-sepolia.core.chainstack.com/<your-endpoint-id>
NEXT_PUBLIC_SEPOLIA_RPC_URL=https://ethereum-sepolia.core.chainstack.com/<your-endpoint-id>
```

Keep any existing values, such as `ETHERSCAN_API_KEY`, in the same file.

`SEPOLIA_RPC_URL` is used by the server API routes. `NEXT_PUBLIC_SEPOLIA_RPC_URL`
is used by the browser wallet provider. Both point to the same Chainstack
Sepolia HTTPS endpoint for this project.

## Run Locally

Install dependencies if needed:

```bash
npm install
```

Start the app:

```bash
npm run dev
```

Open:

```bash
http://localhost:3000
```

## Verify the RPC

Check the app UI first:

1. Open the dashboard network view.
2. Confirm the latest block and gas price load.
3. Open the wallet view and search a Sepolia wallet address.
4. Open the contracts view and search a Sepolia contract address.

You can also test the API directly:

```bash
curl http://localhost:3000/api/sepolia/network
```

A healthy response includes `chainId: 11155111`, `blockNumber`,
`gasPriceGwei`, and `rpcHost`.

## Deployment

When deploying to Vercel or another host, add the same environment variables in
the deployment platform settings:

```bash
SEPOLIA_RPC_URL=https://ethereum-sepolia.core.chainstack.com/<your-endpoint-id>
NEXT_PUBLIC_SEPOLIA_RPC_URL=https://ethereum-sepolia.core.chainstack.com/<your-endpoint-id>
```

Redeploy after saving environment variables.

## Security Notes

`.env.local` must stay local and should not be committed. This repo ignores
`.env*` files in `.gitignore`.

`NEXT_PUBLIC_SEPOLIA_RPC_URL` is visible in browser JavaScript because it starts
with `NEXT_PUBLIC_`. For production, configure endpoint protection in Chainstack
if available, such as domain allowlists, rate limits, or credential rotation.

If the RPC endpoint is leaked or abused, rotate it in Chainstack and update
`.env.local` plus deployment environment variables.
