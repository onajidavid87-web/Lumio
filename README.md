<div align="center">
  <img src="./public/lumio-logo.png" alt="Lumio Logo" width="68" height="68" />
  <h1>Lumio</h1>
  <p><strong>One Non-Custodial Home for Stellar Trading, Multichain USDC, Email Claim Links, Bulk &amp; Stream Payouts, and Stealth Shield</strong></p>
  <p>
    <a href="https://lumio-linka12.vercel.app/"><strong>Live App → lumio-linka12.vercel.app</strong></a>
    &nbsp;·&nbsp;
    <a href="https://youtu.be/dpPdOm3RAfc"><strong>▶ Watch 90s Walkthrough</strong></a>
    &nbsp;·&nbsp;
    <a href="https://github.com/onajidavid87-web/Lumio/issues"><strong>Open Issues (Drips Wave)</strong></a>
  </p>
  <p>Next.js 16 · React 19 · TypeScript · Stellar SDK · Soroban RPC · Circle CCTP V2 · Horizon SSE · SEP-1 / SEP-10 / SEP-24 · WalletConnect v2</p>
</div>

<p align="center">
  <a href="https://youtu.be/dpPdOm3RAfc">
    <img src="./docs/screenshots/wallet-desktop.png" alt="Watch Lumio 90s Live Walkthrough on YouTube" width="100%" />
  </a>
  <br />
  <em><a href="https://youtu.be/dpPdOm3RAfc">▶ Click to watch the 90-second live walkthrough on YouTube</a></em>
</p>

---

## Why Lumio?

Using Stellar's full financial stack today usually means juggling five separate apps: one to bridge native USDC via Circle CCTP V2, one to send money to a friend's email, another for bulk payroll or scheduled streams, manual CLI ops for zero-reserve stealth receiving, and separate interfaces for swaps, SDEX order books, AMM pools, and fiat anchors.

**Lumio** unifies all of it into a single fast, mobile-first, **100% non-custodial** web app (Light Mode default + Dark Mode frosted-glass UI, Mainnet & Testnet aware) where private keys never leave your wallet.

---

## Core Capabilities

### 1. Native Multichain USDC Bridge — Circle CCTP V2 (`/bridge`)
- Bridges **1:1 native Circle USDC** (zero wrapped tokens, zero multisig custody) across **Stellar**, **Base**, **Ethereum**, **Arbitrum**, and **Solana**.
- Executes Stellar USDC SAC `approve` + Circle `TokenMessengerMinter.deposit_for_burn` directly via Soroban RPC (`src/lib/cctp-soroban.ts`).
- Auto-polls Circle's **Iris V2 Attestation API** (`/api/cctp/attestation`) and unlocks **1-click `MessageTransmitterV2.receiveMessage`** minting on EVM chains, plus reverse EVM → Stellar burns (`src/lib/cctp-evm.ts`) and 1-tap wallet auto-fill.

### 2. Send to Email + Multichain Claim Links (`/wallet` → `/claim`)
- Send **USDC** (or **USDT** on Ethereum, Arbitrum, and Solana — automatically filtered per selected chain) directly to any **email address** with a sender name and personal note (`src/lib/email-claim.ts`, `/api/send-claim-email`).
- Locks funds in a non-custodial one-time Stellar escrow in **1 wallet signature** and puts the ephemeral secret strictly in the `#d=...` URL fragment (never sent to server logs).
- Supports automatic branded HTML email delivery via **Resend** (`RESEND_API_KEY`) plus instant zero-backend fallback (**Open in Mail app** + **Copy claim link**).
- Recipients open `/claim`, connect **any wallet** (Stellar, EVM, or Solana) or paste an address, and claim with **zero claim fee** (plus 1-click trustline setup when needed).

### 3. Bulk Pay (Up to 100 Wallets) & Time-Locked Payment Streams (`/wallet` → Send → `Bulk / Stream`)
- **Bulk Pay (Instant Multi-Send):** Pay up to **100 Stellar wallets** in **1 single atomic transaction** (`src/lib/bulk-stream.ts`). Upload a `.csv` file or paste CSV rows in any column order (`address,amount,label`, `name,address,amount`, Excel BOM, quoted values).
- **Smart Auto-Fallback:** Checks every recipient on Horizon — if a wallet lacks a trustline or isn't funded yet, Lumio automatically sends their share as a Stellar **Claimable Balance** (or `createAccount` for `XLM ≥ 1`) so the payroll batch never fails.
- **Payment Streams (Scheduled Unlocks):** Split payouts across **2–50 intervals** on **Hourly**, **Daily**, **Weekly**, or **Monthly** schedules using Stellar's native time-locked `ClaimableBalance` predicates (works on **both Mainnet & Testnet** with zero custom smart contracts).
- **Live Payment Streams Monitor (`PaymentStreamsPanel`):** Displays every initiated stream on `/wallet` with a live unlock progress bar, next unlock countdown, on-chain Horizon status, and Explorer link.

### 4. Shield — Zero-Reserve Stealth Receive & Global Privacy Mode (`/shield`)
- Generates fresh disposable Stellar keypairs 100% client-side in-browser with portable `lumio-shield-v1:` backup notes and QR codes (`src/lib/stealth.ts`).
- Sweeps **100% of received XLM** into your destination wallet using Stellar's native `accountMerge` operation — leaving **zero trapped 1 XLM base reserve** behind.
- **Global Privacy Mode:** Press **`H`** anywhere (or click the eye toggle beside Total Balance) to instantly mask balances and amounts.

### 5. Live DEX Order Books, Instant Path-Finding Swaps, AMM Pools & SEP-24 Anchors
- **Instant Swaps (`/swap`):** Exact-pay (`strictSendPaths`) and exact-receive (`strictReceivePaths`) Horizon path-finding with 0% Lumio platform fee, price-impact warnings, and 1-click trustline setup.
- **Markets & Live Order Books (`/markets`, `/trade`):** Curated Mainnet & Testnet pairs plus custom `CODE:ISSUER` pair launcher, TradingView lightweight charts, real-time Horizon SSE order books, limit/market orders (`manageBuyOffer` / `manageSellOffer`), and SEP-1 `stellar.toml` issuer safety flags (`/api/asset-info`).
- **AMM Liquidity Pools (`/pools`):** Deposit and withdraw from native Stellar constant-product pools (`XLM/USDC`, `XLM/AQUA` on Mainnet) with live reserve ratios and share tracking.
- **Pending Claims & SEP-24 Anchors (`/wallet`):** Predicate-aware Claimable Balances panel (only shows currently claimable balances; hides future locked stream tranches until unlock and prevents accidental self-claim on outgoing email transfers), plus SEP-10 / SEP-24 anchor deposit/withdraw sessions (`/api/sep24`).

### 6. Polished UX, Official Assets & Multi-Wallet Support
- **Real Official Logos:** Authentic issuer logos from SEP-1 `stellar.toml` (`USDC`, `EURC`, `AQUA`, `yXLM`), TrustWallet Assets (`XLM`, `USDT`, `Base`, `Ethereum`, `Arbitrum`, `Solana`), and official wallet icons (**Freighter**, **Varial Mobile**, **WalletConnect v2**, **LOBSTR**, **xBull**, **Albedo**), plus automatic live `stellar.toml` icon resolution for any custom Stellar token.
- **Mobile WalletConnect v2 Deep-Linking:** Active-network-synced WalletConnect sessions (`stellar:pubnet` on Mainnet, `stellar:testnet` on Testnet) for seamless mobile signing.
- **Clean Feedback:** 5-second auto-dismissing error banners across the entire app (`useAutoDismiss`), focused post-send success confirmations, and strict Mainnet/Testnet isolation (zero Testnet labels or Testnet `LUM` leaks on Mainnet).

---

## Routes Overview

| Route | Capability | Stellar / Protocol Primitives |
| :--- | :--- | :--- |
| `/` | Interactive landing page with live 5-mode product preview (`Wallet`, `Swap`, `Bridge`, `Email`, `Shield`) | Direct wallet connect & feature showcase |
| `/wallet` | Portfolio, Send (`Wallet` / `Email` / `Bulk & Stream`), Receive QR, Pending Claims, Payment Streams Monitor, Live Activity, Privacy Mode (`H`), SEP-24 Anchors | Horizon REST, atomic `payment` / `createClaimableBalance` / `changeTrust` / `claimClaimableBalance`, SEP-10/SEP-24, Stellar Wallets Kit + WalletConnect v2 |
| `/claim` | Multichain recipient claim portal for Send-to-Email links | Non-custodial `#fragment` escrow claim, Stellar / EVM / Solana wallet connect |
| `/bridge` | 1:1 Native USDC cross-chain bridge + attestation auto-poller + Claim tab | Soroban RPC, USDC SAC, Circle CCTP V2 (`TokenMessengerMinter` / `MessageTransmitterV2`), Iris V2 API |
| `/shield` | Disposable one-time stealth receive + 100% XLM sweep | Client-side Ed25519 keypairs + native `accountMerge` |
| `/swap` | Exact-pay & exact-receive instant swaps | Horizon `strictSendPaths` / `strictReceivePaths` (`pathPaymentStrictSend` / `pathPaymentStrictReceive`) |
| `/markets` & `/trade` | Pair directory, custom `CODE:ISSUER` launcher, TradingView charts, real-time SSE order book & limit orders | Horizon SSE order books, `manageBuyOffer` / `manageSellOffer`, SEP-1 `stellar.toml` verification |
| `/pools` | AMM liquidity pools with atomic LP trustline + deposit/withdraw | Stellar native AMM (`liquidityPoolDeposit` / `liquidityPoolWithdraw`) |

---

## Architecture

```text
Browser (Next.js 16 App Router + React 19 + Tailwind CSS v4 + PWA)
 ├── Stellar Wallets Kit + WalletConnect v2 (Freighter, Varial Mobile, LOBSTR, xBull, Albedo)
 ├── Horizon REST & SSE (balances, swaps, orderbooks, AMM pools, bulk/stream payouts, claimable balances, accountMerge)
 ├── Soroban RPC (USDC SAC approve + Circle CCTP V2 deposit_for_burn)
 ├── EIP-1193 / Solana Providers (EVM CCTP V2 burn/mint & multichain claim/bridge wallet connect)
 └── Next.js Server API Routes (src/app/api/*)
      ├── /api/prices            → Cached live XLM/USD price & 24h change
      ├── /api/asset-info        → SEP-1 stellar.toml + Horizon issuer safety flags & live token logos
      ├── /api/sep24             → SEP-10 auth + SEP-24 interactive anchor sessions
      ├── /api/cctp/attestation  → Circle Iris V2 Attestation API proxy
      ├── /api/send-claim-email  → Branded HTML email delivery for /claim links (Resend + mailto fallback)
      └── /api/config            → Runtime WalletConnect project configuration
```

---

## Verified Mainnet & Testnet Assets / Contracts

### Stellar Mainnet (Live)
| Asset / Pool | Verified Mainnet Identifier |
| :--- | :--- |
| **USDC (Circle)** | `GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` |
| **AQUA (Aquarius)** | `GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA` |
| **yXLM (Ultra Stellar)** | `GARDNV3Q7YGT4AKSDF25LT32YSCCW4EV22Y2TV3I2PU2MMXJTEDL5T55` |
| **EURC (Circle)** | `GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2` |
| **AMM Pool (`XLM/USDC`)** | `a468d41d8e9b8f3c7209651608b74b7db7ac9952dcae0cdf24871d1d9c7b0088` |
| **AMM Pool (`XLM/AQUA`)** | `59fa1dc57433dcfbd2db7319d26cb3da1f28f2d8095a3ec36ad4ef9cadb0013e` |

### Stellar Testnet & Circle CCTP V2
| Component | Testnet Identifier |
| :--- | :--- |
| **Stellar USDC SAC** | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| **Circle CCTP `TokenMessengerMinter`** | `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP` (Domain `27`) |
| **Circle CCTP `MessageTransmitter`** | `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY` |
| **Testnet Token (`LUM`) Issuer** | `GDPFCX2L5MQZK6DNX3F2FFOYKAKSPYCCPLSCUKROBP364RKXWKP537J4` |
| **AMM Pool (`XLM/LUM`)** | `5689bebea02ae8862e9943d4207c8237cd596198bdd81e2f9bd8f9ce330852c2` |
| **Verified Testnet Swap Tx** | [`c5adb5be...05bc`](https://stellar.expert/explorer/testnet/tx/c5adb5beb232271ab033a32ba0b369b0dc38e778dd73e056e3690a791a5205bc) |

---

## Local Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Optional environment variables in `.env.local`:
- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` — Reown / WalletConnect v2 project ID for mobile wallet deep-linking
- `RESEND_API_KEY` — Enables automatic background emails for **Send to Email** (optional; works via `mailto:` + copy-link without it)

Verify before opening a PR:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

---

## Security, CI & Contributing (Drips Wave)

Every pull request is automatically checked by three GitHub Actions workflows:
- **CI (`.github/workflows/ci.yml`):** TypeScript check, ESLint, and full Next.js 16 production build.
- **Security Guard (`.github/workflows/security.yml`):** Scans for leaked Stellar secret keys / private keys / API tokens, blocks unsafe execution/XSS patterns, blocks suspicious npm lifecycle scripts, and runs GitHub Dependency Review on PRs.
- **CodeQL (`.github/workflows/codeql.yml`):** Automated JavaScript/TypeScript static security analysis.

We welcome open-source contributions (including via **Drips Wave**):
- Read our [Contributing Guidelines](./CONTRIBUTING.md) and [Code of Conduct](./CODE_OF_CONDUCT.md)
- Browse [Open Issues](https://github.com/onajidavid87-web/Lumio/issues)
- Licensed under the [MIT License](./LICENSE)
