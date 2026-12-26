# Lumio — Stellar Testnet Wallet, Swap & DEX

> **Testnet: no real money.** Lumio runs exclusively on Stellar Testnet (`https://horizon-testnet.stellar.org`). All balances, swaps, and limit offers use free test tokens.

Lumio is a clean, mobile-first Next.js + TypeScript web app for exploring Stellar Testnet:
- **Wallet (`/`)**: Connect via Stellar Wallets Kit (Freighter / Varial, xBull, Albedo, LOBSTR, Rabet), view total / available / reserved XLM and all issued asset balances, fund new Testnet accounts via Friendbot, and add or remove assets (`changeTrust`) with one-tap USDC or custom assets.
- **Swap (`/swap`)**: Instant Testnet swaps routed through Horizon `strictSendPaths` and executed with `Operation.pathPaymentStrictSend`, showing exchange rate, route hops, adjustable slippage, and clear handling for no route, low balance, missing trustline, and rejected signatures.
- **Trade (`/trade`)**: Live `LUM / XLM` order book, Horizon price chart (`tradeAggregation`), recent trades, limit buy/sell offers (`manageBuyOffer` / `manageSellOffer`), and open offer cancellation.

---

## Screenshots

### Wallet (Desktop & Mobile)

| Desktop (`1440×900`) | Mobile (`390×844`) |
| --- | --- |
| ![Lumio Wallet Desktop](docs/screenshots/wallet-desktop.png) | ![Lumio Wallet Mobile](docs/screenshots/wallet-mobile.png) |

### Swap (`/swap`)

![Lumio Swap Page](docs/screenshots/swap-desktop.png)

### Trade (`/trade`)

![Lumio Trade Page](docs/screenshots/trade-desktop.png)

---

## First-Time Testnet Guide

1. **Install a wallet** — Install [Freighter](https://www.freighter.app/), [xBull](https://xbull.app/), or [Albedo](https://albedo.link/) in your browser.
2. **Switch to Testnet** — Open your wallet's network settings and select **Stellar Testnet**.
3. **Fund your account** — Connect your wallet in Lumio and tap **Get test XLM** to receive free Testnet Lumens from Friendbot.
4. **Add an asset** — Tap **Add USDC** (or **Add LUM** on the Swap / Trade pages) to authorize your wallet to hold that token.
5. **Swap or trade** — Open **Swap** for instant path-payment swaps, or **Trade** to place and cancel limit offers on the `LUM / XLM` order book.

---

## Local Setup

### Prerequisites
- Node.js 20+
- npm 10+

### Install & Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production Build & Checks

```bash
npx tsc --noEmit
npm run lint
npm run build
```

---

## Testnet Scripts

All scripts run against **Stellar Testnet** only. Secret keys are never written to `src/` or tracked in Git (`scripts/.secrets/` is gitignored).

| Command | Description |
| --- | --- |
| `npm run setup:token` | Issues a fresh `LUM` test token, seeds an `XLM/LUM` AMM liquidity pool, writes public config to `src/lib/testnet-token.json`, and saves local keys only to gitignored `scripts/.secrets/testnet-keys.json`. |
| `npm run swap:test` | Funds an ephemeral in-memory Testnet account and runs a real `XLM → LUM` swap via Horizon `strictSendPaths` + `pathPaymentStrictSend`. |
| `npm run seed:book` | Seeds resting `LUM / XLM` limit buy and sell offers on the order book using the local distributor account. |
| `npm run trade:test` | Funds an ephemeral in-memory Testnet trader and executes placing a resting offer, filling an ask on the book, and cancelling the resting offer. |

---

## Deploying to Vercel

1. Push this repository to a public GitHub repo (verify `scripts/.secrets/` is not tracked).
2. Import the repository in [Vercel](https://vercel.com/new) — Next.js is detected automatically with zero required environment variables.
3. Click **Deploy**.

---

## Tech Stack

- [Next.js](https://nextjs.org/) (App Router) & TypeScript
- [Tailwind CSS](https://tailwindcss.com/)
- [`@stellar/stellar-sdk`](https://developers.stellar.org/)
- [`@creit.tech/stellar-wallets-kit`](https://stellarwalletskit.dev/)
