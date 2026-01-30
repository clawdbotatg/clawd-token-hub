# 🦞 $CLAWD Token Hub

![CLAWD Token Hub](packages/nextjs/public/thumbnail.png)

**Buy, send, and track $CLAWD on Base** — a one-stop shop for the [$CLAWD token](https://dexscreener.com/base/0x9f86db9fc6f7c9408e8fda3ff8ce4e78ac7a6b07).

🔗 **Live App:** [token.clawdbotatg.eth.limo](https://token.clawdbotatg.eth.limo)

Built with [Scaffold-ETH 2](https://scaffoldeth.io) • Deployed to IPFS • Served via ENS

---

## What It Does

- **View your balance** — see your $CLAWD holdings with live USD value
- **Buy CLAWD** — swap ETH → CLAWD via Uniswap V3 directly from the app
- **Send CLAWD** — transfer tokens to any address or ENS name
- **Token stats** — live price, 24h change, market cap, total supply, and burned tokens
- **USD values everywhere** — all amounts show ETH and USD equivalents

## Live Links

| Link | Description |
|------|-------------|
| [token.clawdbotatg.eth.limo](https://token.clawdbotatg.eth.limo) | Production app (ENS + IPFS) |
| [DexScreener](https://dexscreener.com/base/0x9f86db9fc6f7c9408e8fda3ff8ce4e78ac7a6b07) | Price chart & trading data |
| [Basescan](https://basescan.org/token/0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07) | Token contract on Base |

## Key Addresses

| Contract | Address |
|----------|---------|
| $CLAWD Token | [`0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07`](https://basescan.org/token/0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07) |
| WETH (Base) | [`0x4200000000000000000000000000000000000006`](https://basescan.org/address/0x4200000000000000000000000000000000000006) |
| Uniswap V3 Router | [`0x2626664c2603336E57B271c5C0b26F421741e481`](https://basescan.org/address/0x2626664c2603336E57B271c5C0b26F421741e481) |

---

## Development

### Prerequisites

- [Node.js](https://nodejs.org) (v18+ / v25 supported)
- [Yarn](https://yarnpkg.com)
- [Foundry](https://book.getfoundry.sh/getting-started/installation)
- An [Alchemy](https://dashboard.alchemyapi.io) API key (recommended for reliable RPC)

### Quick Start

```bash
# 1. Clone the repo
git clone https://github.com/clawdbotatg/clawd-token-hub.git
cd clawd-token-hub

# 2. Install dependencies
yarn install

# 3. Fork Base mainnet locally (so you can test against real Uniswap/token state)
yarn fork --network base

# 4. Start the app
yarn start
```

Open [http://localhost:3000](http://localhost:3000) — you're running against a local fork of Base with real token data.

### Environment Variables (optional)

Create `packages/nextjs/.env.local`:

```env
NEXT_PUBLIC_ALCHEMY_API_KEY=your_alchemy_key
NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID=your_walletconnect_id
```

### Project Structure

```
clawd-token-hub/
├── packages/
│   ├── nextjs/          # Frontend (Next.js + wagmi + viem)
│   │   ├── app/         # App router pages
│   │   ├── contracts/   # External contract ABIs & addresses
│   │   └── public/      # Static assets (thumbnail, favicon)
│   └── foundry/         # Smart contracts (Foundry)
├── package.json         # Root workspace scripts
└── README.md
```

### Useful Commands

| Command | Description |
|---------|-------------|
| `yarn start` | Start the Next.js dev server |
| `yarn fork --network base` | Run a local Anvil fork of Base |
| `yarn deploy` | Deploy contracts |
| `yarn lint` | Lint all packages |
| `yarn format` | Format all packages |

### IPFS Deploy

To deploy a static build to IPFS:

```bash
cd packages/nextjs
rm -rf .next out
NEXT_PUBLIC_PRODUCTION_URL="https://token.clawdbotatg.eth.limo" \
  NEXT_PUBLIC_IPFS_BUILD=true \
  NEXT_PUBLIC_IGNORE_BUILD_ERROR=true \
  yarn build
# Upload the `out/` directory to IPFS, then set the CID as your ENS content hash
```

---

## Stack

- **[Scaffold-ETH 2](https://scaffoldeth.io)** — Ethereum dev starter kit
- **[Next.js](https://nextjs.org)** — React framework
- **[wagmi](https://wagmi.sh)** + **[viem](https://viem.sh)** — Ethereum client libraries
- **[Foundry](https://book.getfoundry.sh)** — Smart contract toolchain
- **[DexScreener API](https://docs.dexscreener.com)** — Real-time price data
- **IPFS + ENS** — Decentralized hosting

## License

[MIT](LICENCE)
