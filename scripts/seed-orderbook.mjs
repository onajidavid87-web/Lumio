#!/usr/bin/env node
/**
 * Seeds the LUM/XLM Stellar Testnet order book with resting limit buy and sell
 * offers so the Lumio Trade page has realistic depth on both sides.
 *
 * Security:
 * - Reads distributor secret ONLY from gitignored scripts/.secrets/testnet-keys.json.
 * - Never writes secrets to src/ or stdout.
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
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const secretPath = path.join(__dirname, ".secrets/testnet-keys.json");
const server = new Horizon.Server(HORIZON_URL);

const SELL_LADDER = [
  { amount: "150", price: "0.205" },
  { amount: "250", price: "0.212" },
  { amount: "400", price: "0.220" },
  { amount: "500", price: "0.230" },
];

const BUY_LADDER = [
  { buyAmount: "150", price: "0.195" },
  { buyAmount: "250", price: "0.188" },
  { buyAmount: "400", price: "0.180" },
  { buyAmount: "500", price: "0.172" },
];

async function main() {
  if (!fs.existsSync(secretPath)) {
    throw new Error(
      "Missing scripts/.secrets/testnet-keys.json. Run `npm run setup:token` first."
    );
  }

  const keys = JSON.parse(fs.readFileSync(secretPath, "utf8"));
  const distributor = Keypair.fromSecret(keys.distributorSecret);
  const lumAsset = new Asset(keys.tokenCode, keys.issuerPublic);
  const xlmAsset = Asset.native();

  console.log(
    `Seeding ${keys.tokenCode}/XLM order book from distributor (${distributor.publicKey()})...`
  );

  const account = await server.loadAccount(distributor.publicKey());
  const builder = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  });

  for (const ask of SELL_LADDER) {
    builder.addOperation(
      Operation.manageSellOffer({
        selling: lumAsset,
        buying: xlmAsset,
        amount: ask.amount,
        price: ask.price,
        offerId: 0,
      })
    );
  }

  for (const bid of BUY_LADDER) {
    builder.addOperation(
      Operation.manageBuyOffer({
        selling: xlmAsset,
        buying: lumAsset,
        buyAmount: bid.buyAmount,
        price: bid.price,
        offerId: 0,
      })
    );
  }

  const tx = builder.setTimeout(60).build();
  tx.sign(distributor);
  const result = await server.submitTransaction(tx);

  console.log("\nOrder book seeded on Stellar Testnet!");
  console.log(`  Pair:    ${keys.tokenCode}/XLM`);
  console.log(`  Asks:    ${SELL_LADDER.length} limit sells (0.205 - 0.230 XLM)`);
  console.log(`  Bids:    ${BUY_LADDER.length} limit buys  (0.172 - 0.195 XLM)`);
  console.log(`  Tx Hash: ${result.hash}`);
  console.log(
    `  Explorer: https://stellar.expert/explorer/testnet/tx/${result.hash}`
  );
}

main().catch((err) => {
  console.error("Failed to seed order book:", err?.response?.data || err);
  process.exit(1);
});
