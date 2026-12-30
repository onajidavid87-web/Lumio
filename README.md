<div align="center">
  <img src="./public/lumio-logo.svg" alt="Lumio Logo" width="72" height="72" />
  <h1>Lumio</h1>
  <p><strong>Non-custodial Stellar Exchange, Swap, Multichain USDC Bridge &amp; Privacy Shield</strong></p>
  <p>
    <a href="https://lumio-linka12.vercel.app/"><strong>Live App → lumio-linka12.vercel.app</strong></a>
    &nbsp;·&nbsp;
    <a href="https://lumio-linka12.vercel.app/demo"><strong>Interactive 24s HTML Demo → /demo</strong></a>
  </p>
  <p>Built with Next.js 16, TypeScript, Tailwind CSS v4, Stellar SDK, Horizon, Soroban RPC, SEP-24 &amp; Circle CCTP V2.</p>
</div>

---

## Why Lumio?

Most Stellar apps split everyday crypto workflows across separate tools—one app for balances, another for DEX trading, another for AMM pools, another for anchors, and another for bridging. **Lumio** unifies the entire Stellar financial stack into one fast, mobile-first, 100% non-custodial interface with both **Dark** and **Light** frosted-glass themes.

---

## Key Features

### 1. Wallet & Portfolio (`/`)
- **Multi-Wallet Support:** Connect Freighter, xBull, Albedo, LOBSTR, and more via `@creit.tech/stellar-wallets-kit`.
- **Live Portfolio Valuation & Allocation:** Real-time USD valuation via `/api/prices`, color-coded asset allocation bar (`XLM`, `USDC`, `LUM`), per-asset USD values, and available vs. reserved XLM breakdown.
- **One-Tap Stellar Claimable Balances:** Automatically detects incoming Claimable Balances and bundles `changeTrust` + `claimClaimableBalance` into a **single atomic signature**.
- **Deposit & Withdraw (SEP-24 Anchors):** Dedicated Deposit and Withdraw flows with SEP-10 wallet authentication and min/max limit validation (`/api/sep24`).
- **Send, Receive QR & Live Activity:** Send XLM or issued tokens with optional memo, display theme-aware QR codes, and browse real-time Horizon operation history with Stellar Expert links.
- **Privacy Mode:** Click the eye toggle beside **Total balance** (or press `H`) to mask all balances and amounts across the app.

### 2. Instant Swap (`/swap`)
- **Horizon Path-Finding:** Supports both exact-pay (`strictSendPaths` → `pathPaymentStrictSend`) and exact-receive (`strictReceivePaths` → `pathPaymentStrictReceive`).
- **Safety Guardrails:** Live price-impact warnings, adjustable slippage tolerance, and inline missing-trustline detection with 1-click fix.

### 3. Multichain Native USDC Bridge (`/bridge`)
- **Circle CCTP V2 (Non-Custodial):** Bridge real 1:1 native USDC across **Stellar**, **Base**, **Solana**, **Ethereum**, and **Arbitrum**.
- **Soroban Execution:** Runs Stellar USDC SAC `approve` + Circle `TokenMessengerMinter.deposit_for_burn` directly via Soroban RPC (`https://soroban-testnet.stellar.org`).
- **Live Auto-Polling & 1-Click EVM Mint:** Automatically polls Circle Iris V2 (`/api/cctp/attestation`) until signed, then unlocks 1-click `MessageTransmitterV2.receiveMessage` minting on Base Sepolia, Ethereum Sepolia, and Arbitrum Sepolia—plus reverse EVM → Stellar burns.
- **Saved Receivers & Wallet Auto-Fill:** Inline `Paste`, saved receiver chips, and one-tap destination wallet auto-fill (MetaMask/Coinbase/Phantom).

### 4. Pro DEX Terminal (`/trade`, `/trade/[pair]`, `/markets`)
- **Markets Directory:** Multi-pair directory + custom `CODE:ISSUER` pair launcher with server-side SEP-1 `stellar.toml` and Horizon issuer flag verification (`/api/asset-info`).
- **Live Order Book & Charts:** 3-column trading terminal with TradingView Lightweight Charts (Candles/Line + Volume), real-time Horizon SSE order book & trade streaming, Limit + Market orders, and Open Offers management.

### 5. AMM Liquidity Pools (`/pools`)
- Live Stellar AMM pool stats (`XLM/LUM` & `XLM/USDC`), atomic LP trustline + `liquidityPoolDeposit`, and `liquidityPoolWithdraw`.

### 6. Lumio Shield — One-Time Stealth Receive (`/shield`)
- Generates fresh disposable Stellar keypairs 100% client-side in-browser with portable `lumio-shield-v1:` backup notes and QR codes.
- Sweeps **100% of received XLM** (zero trapped 1 XLM base reserve) into your destination wallet using Stellar's native `accountMerge`.

---

## Architecture

```text
Browser (Next.js App Router + React 19 + PWA)
 ├── Stellar Wallets Kit (non-custodial signing — keys never leave wallet)
 ├── Horizon REST & SSE (balances, orderbooks, trades, swaps, pools, claimable balances)
 ├── Soroban RPC (USDC SAC approve + Circle CCTP V2 deposit_for_burn)
 ├── EIP-1193 / Solana Providers (EVM CCTP V2 burn/mint & destination wallet auto-fill)
 └── Next.js Server API Routes (src/app/api/*)
      ├── /api/prices            → Cached live XLM/USD price & 24h change
      ├── /api/asset-info        → SEP-1 stellar.toml + Horizon issuer safety flags
      ├── /api/sep24             → SEP-10 auth + SEP-24 interactive anchor sessions
      └── /api/cctp/attestation  → Circle Iris V2 Attestation API proxy
```

---

## Verified Stellar Testnet Contracts & On-Chain Proof

| Component | Testnet Identifier |
| :--- | :--- |
| **Testnet Token (`LUM`) Issuer** | `GDPFCX2L5MQZK6DNX3F2FFOYKAKSPYCCPLSCUKROBP364RKXWKP537J4` |
| **AMM Pool (`XLM/LUM`)** | `5689bebea02ae8862e9943d4207c8237cd596198bdd81e2f9bd8f9ce330852c2` |
| **Stellar USDC SAC** | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| **Circle CCTP `TokenMessengerMinter`** | `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP` (Domain `27`) |
| **Circle CCTP `MessageTransmitter`** | `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY` |
| **Verified Testnet Swap Tx** | [`c5adb5be...05bc`](https://stellar.expert/explorer/testnet/tx/c5adb5beb232271ab033a32ba0b369b0dc38e778dd73e056e3690a791a5205bc) |

---

## 60-Second Judge Testing Guide

1. **Connect Wallet:** Open Lumio on **Testnet** and connect Freighter (or any Stellar Wallets Kit wallet).
2. **Fund & Explore Wallet (`/`):** Tap **Get test XLM** (Friendbot), view live USD valuation & allocation bar, toggle the **Eye** privacy icon, or test **Deposit / Withdraw / Send / Receive**.
3. **Swap (`/swap`):** Swap `XLM → LUM` or `XLM → USDC` via live Horizon path-finding.
4. **Trade (`/trade` & `/markets`):** Inspect the live TradingView candlestick chart, real-time order book, and place/cancel a limit order.
5. **Bridge (`/bridge`):** Switch between **Stellar**, **Base**, **Solana**, **Ethereum**, and **Arbitrum**, test destination wallet auto-fill, or check any CCTP burn hash in **Claim**.
6. **Lumio Shield (`/shield`):** Generate a one-time stealth address, click **Test receive with Friendbot**, and **Sweep 100% of XLM** into your wallet in one click.

---

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No secret keys are ever stored in the frontend or committed to Git.
