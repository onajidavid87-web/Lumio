# Contributing to Lumio

Thank you for your interest in contributing to **Lumio** — a non-custodial Stellar wallet, live DEX exchange, instant path-finding swap, AMM liquidity pool manager, Circle CCTP V2 multichain USDC bridge, email claim link sender, bulk/stream payout engine, and one-time stealth receive app.

We welcome contributions of all sizes, including through **Drips Wave**!

---

## Code of Conduct

All contributors and maintainers are expected to follow our [Code of Conduct](./CODE_OF_CONDUCT.md). Please read it before participating.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript (strict)
- **Styling:** Tailwind CSS v4 (Light Mode default + Dark Mode via `[data-theme]`)
- **Stellar:** `@stellar/stellar-sdk` + `@creit.tech/stellar-wallets-kit` (Freighter, Varial Mobile / WalletConnect v2, Lobstr, xBull, Albedo)
- **Multichain USDC Bridge:** Circle CCTP V2 (Stellar Soroban ↔ Base, Ethereum, Arbitrum, Solana)

---

## Local Development Setup

### Prerequisites
- **Node.js 20+** and **npm 10+**
- A Stellar wallet extension such as [Freighter](https://www.freighter.app/) switched to **Stellar Testnet**

### 1. Fork & Clone
```bash
git clone https://github.com/<your-username>/Lumio.git
cd Lumio
npm install
```

### 2. Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Optional variables:
- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` — Reown / WalletConnect v2 project ID for mobile wallet deep-linking
- `RESEND_API_KEY` — Enables automatic background email delivery for **Send to Email** (without it, Lumio uses the built-in `mailto:` & copy-link fallback)

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). Use the navbar toggle to test on **Stellar Testnet** (free test XLM via Friendbot) before touching Mainnet.

---

## How to Contribute (Drips Wave & Open Source)

1. **Find an open issue** in the [Issues tab](https://github.com/onajidavid87-web/Lumio/issues) (look for `good first issue`, `enhancement`, or `bug` labels).
2. **Comment on the issue** with a brief summary of your approach and wait to be assigned before opening a PR (to avoid duplicate work).
3. **Create a focused branch** from `main`:
   ```bash
   git checkout -b feat/short-description
   # or
   git checkout -b fix/short-description
   ```
4. **Keep changes scoped** to the issue you claimed. Avoid unrelated refactors or reformatting untouched files.
5. **Verify before opening a PR:**
   ```bash
   npx tsc --noEmit
   npm run lint
   npm run build
   ```
6. **Open a Pull Request** referencing the issue (`Closes #<issue-number>`), include before/after screenshots for UI changes (both **Light Mode** and **Dark Mode**, desktop & mobile), and describe how you tested on Stellar Testnet.

---

## Non-Negotiable Guidelines

- **Non-custodial only:** Never store, log, transmit, or hardcode user secret keys (`S...`). All user transactions must be signed through the user's connected wallet.
- **No leaked secrets:** Never commit `.env.local`, API keys, or private keys.
- **Mainnet safety:** Never leak Testnet labels, Friendbot buttons, or Testnet-only tokens into Mainnet views.
- **Theme parity:** Test every UI change in both **Light Mode (default)** and **Dark Mode**, and verify mobile responsiveness (390px+).
- **Zero lint/type errors:** PRs must pass `npx tsc --noEmit` and `npm run lint` with 0 errors.

---

## Commit Message Style

Use concise [Conventional Commits](https://www.conventionalcommits.org/):
- `feat: add per-recipient claim status to payment streams`
- `fix: handle expired claimable balance predicates`
- `docs: clarify local WalletConnect setup`
- `test: add unit tests for CSV bulk recipient parser`

---

## Questions?

Open a GitHub Issue or comment directly on the issue you are working on — maintainers respond promptly!
