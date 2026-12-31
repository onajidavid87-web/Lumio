<div align="center">
  <img src="./public/lumio-logo.svg" alt="Lumio Logo" width="72" height="72" />
  <h1>Lumio</h1>
  <p><strong>Stellar's 2026 Mixtape in One Non-Custodial App: Native Circle CCTP V2 Bridge, Send-to-Email Claim Links &amp; Zero-Reserve Stealth Shield</strong></p>
  <p>
    <a href="https://lumio-linka12.vercel.app/"><strong>Live Demo → lumio-linka12.vercel.app</strong></a>
    &nbsp;·&nbsp;
    <a href="https://youtu.be/dpPdOm3RAfc"><strong>▶ Watch 90s Walkthrough Video</strong></a>
  </p>
  <p>Built for <strong>Stellar Hacks: Full Orbit</strong> · Next.js 16 · TypeScript · Stellar SDK · Soroban RPC · Circle CCTP V2 · Horizon · SEP-1 / SEP-10 / SEP-24</p>
</div>

<p align="center">
  <a href="https://youtu.be/dpPdOm3RAfc">
    <img src="./docs/screenshots/wallet-desktop.png" alt="Watch Lumio 90s Live Walkthrough on YouTube" width="100%" />
  </a>
  <br />
  <em><a href="https://youtu.be/dpPdOm3RAfc">▶ Click to watch the 90-second live walkthrough on YouTube (CCTP V2 Bridge, Send-to-Email &amp; Live Shield accountMerge Sweep)</a></em>
</p>

---

## The Problem

Using Stellar's newest 2026 primitives today still feels fragmented: bridging native USDC via Circle CCTP V2 takes one tool, sending funds to a friend who doesn't have a Stellar wallet takes another, receiving privately without stranding Stellar's 1 XLM base reserve takes manual CLI ops, and swapping/trading/anchoring takes three more apps.

**Lumio** unifies Stellar's 2026 financial stack into a single fast, mobile-first, 100% non-custodial interface (Dark & Light frosted-glass themes, Mainnet & Testnet aware) where keys never leave the user's wallet.

---

## Three Signature Stellar Primitives (What Makes Lumio Different)

### 1. Native Multichain USDC Bridge via Circle CCTP V2 on Soroban (`/bridge`)
- Bridges **real 1:1 native USDC** (zero wrapped tokens, zero multisig custody) across **Stellar**, **Base**, **Ethereum**, **Arbitrum**, and **Solana**.
- Executes Stellar USDC SAC `approve` + Circle `TokenMessengerMinter.deposit_for_burn` directly via Soroban RPC (`src/lib/cctp-soroban.ts`).
- Automatically polls Circle's **Iris V2 Attestation API** (`/api/cctp/attestation`) until signed, then unlocks **1-click `MessageTransmitterV2.receiveMessage`** minting on EVM chains—plus reverse EVM → Stellar burns (`src/lib/cctp-evm.ts`).

### 2. Send-to-Email Claim Links (`/wallet` → `/claim`)
- Send XLM or issued Stellar assets directly to an **email address** without requiring the recipient to already have a wallet (`src/lib/email-claim.ts`, `/api/send-claim-email`).
- Generates a secure claim link (`/claim`) and emails the recipient so they can claim into their wallet in one tap.

### 3. Lumio Shield — Zero-Reserve Stealth Receive (`/shield`)
- Generates fresh disposable Stellar keypairs 100% client-side in-browser with portable `lumio-shield-v1:` backup notes and QR codes (`src/lib/stealth.ts`).
- Sweeps **100% of received XLM** into the user's destination wallet using Stellar's native `accountMerge` operation—leaving **zero trapped 1 XLM base reserve** behind.

---

## Full Unified Stellar Stack (All Routes)

| Route | Capability | Stellar Primitive Used |
| :--- | :--- | :--- |
| `/` | Landing showcase & instant wallet entry | Product overview & quick-launch CTAs |
| `/wallet` | Non-custodial portfolio, Send-to-Email, Receive QR, Live Activity, Privacy Mode (`H`), One-Tap Claimable Balances & SEP-24 Deposit/Withdraw | Horizon REST, atomic `changeTrust` + `claimClaimableBalance`, SEP-10/SEP-24, Stellar Wallets Kit + WalletConnect |
| `/bridge` | 1:1 Native USDC cross-chain bridge + attestation auto-poller + Claim tab | Soroban RPC, USDC SAC, Circle CCTP V2 (`TokenMessengerMinter` / `MessageTransmitterV2`), Iris V2 API |
| `/claim` | Recipient claim portal for Send-to-Email links | On-chain Stellar claim flow (`src/lib/email-claim.ts`) |
| `/shield` | Disposable one-time stealth receive + 100% XLM sweep | Client-side Ed25519 keypairs + native `accountMerge` |
| `/swap` | Exact-pay & exact-receive instant swaps with price-impact & trustline guardrails | Horizon `strictSendPaths` / `strictReceivePaths` (`pathPaymentStrictSend` / `pathPaymentStrictReceive`) |
| `/markets` & `/trade` | Live pair directory, custom `CODE:ISSUER` launcher, TradingView charts, real-time SSE order book & limit/market orders | Horizon SSE order books, `manageBuyOffer`/`manageSellOffer`, SEP-1 `stellar.toml` issuer verification (`/api/asset-info`) |
| `/pools` | AMM liquidity pools with atomic LP trustline + deposit/withdraw | Stellar native AMM (`liquidityPoolDeposit` / `liquidityPoolWithdraw`) |

---

## Architecture

```text
Browser (Next.js 16 App Router + React 19 + Tailwind CSS v4 + PWA)
 ├── Stellar Wallets Kit & WalletConnect (Freighter, xBull, Albedo, LOBSTR — non-custodial signing)
 ├── Horizon REST & SSE (balances, swaps, orderbooks, AMM pools, claimable balances, accountMerge)
 ├── Soroban RPC (USDC SAC approve + Circle CCTP V2 deposit_for_burn)
 ├── EIP-1193 / Solana Providers (EVM CCTP V2 burn/mint & destination wallet auto-fill)
 └── Next.js Server API Routes (src/app/api/*)
      ├── /api/prices            → Cached live XLM/USD price & 24h change
      ├── /api/asset-info        → SEP-1 stellar.toml + Horizon issuer safety flags
      ├── /api/sep24             → SEP-10 auth + SEP-24 interactive anchor sessions
      ├── /api/cctp/attestation  → Circle Iris V2 Attestation API proxy
      ├── /api/send-claim-email  → Transactional email delivery for /claim links
      └── /api/config            → Runtime WalletConnect project configuration
```

---

## What Is Live & Real vs. Testnet-Only

| Component | Status | Notes |
| :--- | :--- | :--- |
| **Wallet, Swap, Markets, Trade, Pools, SEP-24, Shield** | **Live (Mainnet & Testnet)** | Mainnet-aware network switching with live Horizon/Soroban RPC and SEP-1 `stellar.toml` resolution |
| **Circle CCTP V2 Bridge (`/bridge`)** | **Live on Stellar Testnet ↔ EVM Sepolia** | Real on-chain Soroban `deposit_for_burn` + Circle Iris V2 attestation + `receiveMessage` mint |
| **Send-to-Email Claim Links (`/claim`)** | **Live** | End-to-end claim link creation, email delivery (when SMTP/Resend env vars are configured), and claim flow |
| **Custodial Keys / Backend Wallets** | **None** | 100% non-custodial; no private keys are stored on any server or committed to Git |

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

1. **Open `/wallet` on Testnet & Connect:** Connect Freighter (or any Stellar Wallets Kit / WalletConnect wallet) and tap **Get test XLM** (Friendbot).
2. **Test Lumio Shield (`/shield`):** Generate a one-time stealth address, click **Test receive with Friendbot**, and sweep **100% of XLM** (zero trapped 1 XLM reserve) via native `accountMerge`.
3. **Test Native USDC CCTP V2 (`/bridge`):** Switch between **Stellar**, **Base**, **Ethereum**, **Arbitrum**, and **Solana**, auto-fill your destination wallet, or inspect/claim any CCTP burn hash in **Claim**.
4. **Test Send-to-Email (`/wallet` → Send):** Send to an email address to generate a `/claim` link, then open it to verify the one-tap claim UX.
5. **Explore Swap, Trade & Pools (`/swap`, `/trade`, `/pools`):** Execute a live Horizon path-payment swap (`XLM → LUM` or `XLM → USDC`) or inspect the real-time SSE order book and TradingView chart.

---

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To verify a production build locally:

```bash
npm run build
```
