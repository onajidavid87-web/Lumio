#!/usr/bin/env node
/**
 * Runs a real end-to-end Stellar Testnet swap using Horizon strictSendPaths
 * and Operation.pathPaymentStrictSend against the issued test token pool.
 *
 * Uses an ephemeral Friendbot-funded keypair in memory (never written to disk or Git).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";

const HORIZON_URL = "https://horizon-testnet.stellar.org";
const FRIENDBOT_URL = "https://friendbot.stellar.org";
const SEND_AMOUNT_XLM = "25";
const SLIPPAGE_BPS = 100; // 1.00%

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tokenConfigPath = path.resolve(__dirname, "../src/lib/testnet-token.json");
const server = new Horizon.Server(HORIZON_URL);

function toStellarAsset(entry) {
  if (entry.asset_type === "native") return Asset.native();
  return new Asset(entry.asset_code, entry.asset_issuer);
}

async function main() {
  if (!fs.existsSync(tokenConfigPath)) {
    throw new Error(
      "Missing src/lib/testnet-token.json. Run `npm run setup:token` first."
    );
  }

  const tokenConfig = JSON.parse(fs.readFileSync(tokenConfigPath, "utf8"));
  const sendAsset = Asset.native();
  const destAsset = new Asset(tokenConfig.code, tokenConfig.issuer);

  // 1. Create and fund an ephemeral Testnet trader account in memory
  const trader = Keypair.random();
  console.log(`Funding ephemeral trader (${trader.publicKey()}) via Friendbot...`);
  const fbRes = await fetch(
    `${FRIENDBOT_URL}?addr=${encodeURIComponent(trader.publicKey())}`
  );
  if (!fbRes.ok) {
    throw new Error(`Friendbot failed: ${fbRes.status}`);
  }

  // 2. Query Horizon strictSendPaths
  console.log(
    `Finding swap route on Horizon: ${SEND_AMOUNT_XLM} XLM -> ${tokenConfig.code}...`
  );
  const pathsPage = await server
    .strictSendPaths(sendAsset, SEND_AMOUNT_XLM, [destAsset])
    .call();

  if (!pathsPage.records.length) {
    throw new Error(`No swap route found for XLM -> ${tokenConfig.code}.`);
  }

  // Pick best route (highest destination_amount)
  const bestRoute = pathsPage.records.reduce((best, cur) =>
    Number(cur.destination_amount) > Number(best.destination_amount) ? cur : best
  );

  const estimatedOut = Number(bestRoute.destination_amount);
  const destMin = (estimatedOut * (1 - SLIPPAGE_BPS / 10_000)).toFixed(7);
  const hopAssets = bestRoute.path.map(toStellarAsset);

  console.log(`  Estimated received: ${estimatedOut.toFixed(7)} ${tokenConfig.code}`);
  console.log(`  Minimum received (1% slippage): ${destMin} ${tokenConfig.code}`);
  console.log(`  Hops: ${hopAssets.length}`);

  // 3. Add trustline for destination asset and execute pathPaymentStrictSend
  const account = await server.loadAccount(trader.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.changeTrust({
        asset: destAsset,
      })
    )
    .addOperation(
      Operation.pathPaymentStrictSend({
        sendAsset,
        sendAmount: SEND_AMOUNT_XLM,
        destination: trader.publicKey(),
        destAsset,
        destMin,
        path: hopAssets,
      })
    )
    .setTimeout(60)
    .build();

  tx.sign(trader);
  const result = await server.submitTransaction(tx);

  console.log("\nReal Testnet swap confirmed!");
  console.log(`  Trader:  ${trader.publicKey()}`);
  console.log(`  Sent:    ${SEND_AMOUNT_XLM} XLM`);
  console.log(`  Asset:   ${tokenConfig.code} (${tokenConfig.issuer})`);
  console.log(`  Tx Hash: ${result.hash}`);
  console.log(
    `  Explorer: https://stellar.expert/explorer/testnet/tx/${result.hash}`
  );
}

main().catch((err) => {
  console.error("Testnet swap failed:", err?.response?.data || err);
  process.exit(1);
});
