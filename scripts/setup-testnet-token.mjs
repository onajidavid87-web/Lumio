#!/usr/bin/env node
/**
 * Issues a Lumio test token (LUM) on Stellar Testnet and seeds an XLM/LUM
 * constant-product Liquidity Pool so Horizon path-finding can route swaps.
 *
 * Security:
 * - Secret keys are NEVER written to src/ or any Git-tracked file.
 * - Optional local backup is written only to gitignored scripts/.secrets/.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  LiquidityPoolAsset,
  LiquidityPoolFeeV18,
  Networks,
  Operation,
  TransactionBuilder,
  getLiquidityPoolId,
} from "@stellar/stellar-sdk";

const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const TOKEN_CODE = process.env.LUMIO_TOKEN_CODE || "LUM";
const TOKEN_SUPPLY = "50000";
const POOL_XLM_AMOUNT = "2000";
const POOL_TOKEN_AMOUNT = "10000";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const publicOutputPath = path.join(projectRoot, "src/lib/testnet-token.json");
const secretDirPath = path.join(__dirname, ".secrets");
const secretOutputPath = path.join(secretDirPath, "testnet-keys.json");

const server = new Horizon.Server(HORIZON_URL);

async function fundWithFriendbot(publicKey, label) {
  console.log(`Funding ${label} (${publicKey}) via Friendbot...`);
  const res = await fetch(
    `${FRIENDBOT_URL}?addr=${encodeURIComponent(publicKey)}`
  );
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Friendbot failed for ${label}: ${res.status} ${body}`);
  }
}

async function getFee() {
  try {
    const stats = await server.feeStats();
    const p90 = Number(stats.fee_charged.p90);
    if (Number.isFinite(p90) && p90 > 0) {
      return String(Math.min(Math.max(p90, Number(BASE_FEE)), 100_000));
    }
  } catch {
    // fall back to BASE_FEE
  }
  return BASE_FEE;
}

async function main() {
  const issuer = Keypair.random();
  const distributor = Keypair.random();

  await fundWithFriendbot(issuer.publicKey(), "issuer");
  await fundWithFriendbot(distributor.publicKey(), "distributor");

  const tokenAsset = new Asset(TOKEN_CODE, issuer.publicKey());
  const nativeAsset = Asset.native();
  // Canonical ordering: native XLM is always < any issued asset
  const lpAsset = new LiquidityPoolAsset(
    nativeAsset,
    tokenAsset,
    LiquidityPoolFeeV18
  );
  const poolIdBytes = getLiquidityPoolId("constant_product", {
    assetA: nativeAsset,
    assetB: tokenAsset,
    fee: LiquidityPoolFeeV18,
  });
  const liquidityPoolId = Buffer.from(poolIdBytes).toString("hex");

  const fee = await getFee();

  // 1. Distributor trusts LUM, Issuer mints & sends LUM, Distributor trusts & deposits into XLM/LUM pool
  console.log(
    `Issuing ${TOKEN_SUPPLY} ${TOKEN_CODE} and seeding XLM/${TOKEN_CODE} liquidity pool...`
  );
  const distributorAccount = await server.loadAccount(distributor.publicKey());

  const setupTx = new TransactionBuilder(distributorAccount, {
    fee,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.changeTrust({
        asset: tokenAsset,
      })
    )
    .addOperation(
      Operation.payment({
        source: issuer.publicKey(),
        destination: distributor.publicKey(),
        asset: tokenAsset,
        amount: TOKEN_SUPPLY,
      })
    )
    .addOperation(
      Operation.changeTrust({
        asset: lpAsset,
      })
    )
    .addOperation(
      Operation.liquidityPoolDeposit({
        liquidityPoolId,
        maxAmountA: POOL_XLM_AMOUNT,
        maxAmountB: POOL_TOKEN_AMOUNT,
        minPrice: "0.01",
        maxPrice: "100",
      })
    )
    .setTimeout(60)
    .build();

  setupTx.sign(distributor, issuer);
  const result = await server.submitTransaction(setupTx);

  // Save ONLY public metadata to src/lib/testnet-token.json (safe for frontend & Git)
  const publicMetadata = {
    code: TOKEN_CODE,
    name: "Lumio Test Token",
    issuer: issuer.publicKey(),
    poolId: liquidityPoolId,
    setupTxHash: result.hash,
    network: "testnet",
    createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    publicOutputPath,
    JSON.stringify(publicMetadata, null, 2) + "\n",
    "utf8"
  );

  // Store secret keys ONLY in gitignored scripts/.secrets/ with owner-only perms
  fs.mkdirSync(secretDirPath, { recursive: true });
  fs.writeFileSync(
    secretOutputPath,
    JSON.stringify(
      {
        warning: "LOCAL TESTNET ONLY — GITIGNORED — NEVER COMMIT",
        tokenCode: TOKEN_CODE,
        issuerPublic: issuer.publicKey(),
        issuerSecret: issuer.secret(),
        distributorPublic: distributor.publicKey(),
        distributorSecret: distributor.secret(),
        liquidityPoolId,
      },
      null,
      2
    ) + "\n",
    { mode: 0o600 }
  );

  console.log("\nTest token and liquidity pool ready on Stellar Testnet!");
  console.log(`  Token:         ${TOKEN_CODE}`);
  console.log(`  Issuer:        ${issuer.publicKey()}`);
  console.log(`  Pool ID:       ${liquidityPoolId}`);
  console.log(`  Initial Pool:  ${POOL_XLM_AMOUNT} XLM / ${POOL_TOKEN_AMOUNT} ${TOKEN_CODE}`);
  console.log(`  Setup Tx Hash: ${result.hash}`);
  console.log(
    `  Explorer:      https://stellar.expert/explorer/testnet/tx/${result.hash}`
  );
  console.log(`\nPublic asset config written to: src/lib/testnet-token.json`);
  console.log(`Secret keys stored locally (gitignored) in: scripts/.secrets/testnet-keys.json`);
}

main().catch((err) => {
  console.error("Failed to set up Testnet token and liquidity:", err?.response?.data || err);
  process.exit(1);
});
