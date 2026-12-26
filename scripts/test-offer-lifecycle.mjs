#!/usr/bin/env node
/**
 * End-to-end Stellar Testnet DEX lifecycle test for LUM/XLM:
 *   1. Place a resting limit buy offer (does not cross the spread)
 *   2. Fill an offer on the book (crosses the best ask)
 *   3. Cancel the open resting offer from step 1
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tokenConfigPath = path.resolve(__dirname, "../src/lib/testnet-token.json");
const server = new Horizon.Server(HORIZON_URL);

async function submitSingleOp(keypair, op) {
  const account = await server.loadAccount(keypair.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(op)
    .setTimeout(60)
    .build();
  tx.sign(keypair);
  return server.submitTransaction(tx);
}

async function main() {
  if (!fs.existsSync(tokenConfigPath)) {
    throw new Error(
      "Missing src/lib/testnet-token.json. Run `npm run setup:token` first."
    );
  }

  const tokenConfig = JSON.parse(fs.readFileSync(tokenConfigPath, "utf8"));
  const lumAsset = new Asset(tokenConfig.code, tokenConfig.issuer);
  const xlmAsset = Asset.native();

  // Fund ephemeral trader
  const trader = Keypair.random();
  console.log(`Funding ephemeral trader (${trader.publicKey()}) via Friendbot...`);
  const fbRes = await fetch(
    `${FRIENDBOT_URL}?addr=${encodeURIComponent(trader.publicKey())}`
  );
  if (!fbRes.ok) {
    throw new Error(`Friendbot failed: ${fbRes.status}`);
  }

  // Add LUM trustline first
  await submitSingleOp(trader, Operation.changeTrust({ asset: lumAsset }));

  // 1. Place a resting limit buy offer (40 LUM @ 0.196 XLM — below 0.205 best ask)
  console.log("1) Placing resting limit buy offer: 40 LUM @ 0.196 XLM...");
  const placeRes = await submitSingleOp(
    trader,
    Operation.manageBuyOffer({
      selling: xlmAsset,
      buying: lumAsset,
      buyAmount: "40",
      price: "0.196",
      offerId: 0,
    })
  );

  // Fetch the created offer ID from Horizon
  const openOffers = await server.offers().forAccount(trader.publicKey()).call();
  const restingOffer = openOffers.records[0];
  if (!restingOffer) {
    throw new Error("Expected resting offer to appear on Horizon.");
  }
  console.log(`   Placed offer #${restingOffer.id} | Tx: ${placeRes.hash}`);

  // 2. Fill an offer on the book (buy 50 LUM @ 0.210 XLM — crosses 0.205 best ask)
  console.log("2) Filling ask on order book: Buy 50 LUM @ 0.210 XLM...");
  const fillRes = await submitSingleOp(
    trader,
    Operation.manageBuyOffer({
      selling: xlmAsset,
      buying: lumAsset,
      buyAmount: "50",
      price: "0.210",
      offerId: 0,
    })
  );
  console.log(`   Filled offer | Tx: ${fillRes.hash}`);

  // 3. Cancel the open resting offer from step 1
  console.log(`3) Cancelling open offer #${restingOffer.id}...`);
  const cancelRes = await submitSingleOp(
    trader,
    Operation.manageSellOffer({
      selling: xlmAsset,
      buying: lumAsset,
      amount: "0",
      price: restingOffer.price,
      offerId: restingOffer.id,
    })
  );
  console.log(`   Cancelled offer #${restingOffer.id} | Tx: ${cancelRes.hash}`);

  console.log("\nAll 3 Testnet offer lifecycle transactions confirmed:");
  console.log(`  Place Offer Tx:  ${placeRes.hash}`);
  console.log(`  Fill Offer Tx:   ${fillRes.hash}`);
  console.log(`  Cancel Offer Tx: ${cancelRes.hash}`);
}

main().catch((err) => {
  console.error("Offer lifecycle test failed:", err?.response?.data || err);
  process.exit(1);
});
