import {
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Networks,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import {
  BridgeChainConfig,
  STELLAR_CCTP_TESTNET,
} from "@/lib/cctp";
import {
  StellarNetworkId,
  getNetworkPassphrase,
  getUsdcIssuer,
} from "@/lib/network";

export const SOROBAN_TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const SOROBAN_MAINNET_RPC_URL = "https://mainnet.sorobanrpc.com";

export function getSorobanRpcUrl(network: StellarNetworkId): string {
  return network === "mainnet"
    ? SOROBAN_MAINNET_RPC_URL
    : SOROBAN_TESTNET_RPC_URL;
}

export function getUsdcSacContractId(network: StellarNetworkId): string {
  const usdc = new Asset("USDC", getUsdcIssuer(network));
  return usdc.contractId(
    network === "mainnet" ? Networks.PUBLIC : Networks.TESTNET
  );
}

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function decodeBase58(input: string): Uint8Array {
  let num = BigInt(0);
  for (const ch of input) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error("Invalid Base58 character in Solana address.");
    }
    num = num * BigInt(58) + BigInt(idx);
  }

  const bytes: number[] = [];
  while (num > BigInt(0)) {
    bytes.push(Number(num % BigInt(256)));
    num /= BigInt(256);
  }
  bytes.reverse();

  let leadingZeros = 0;
  for (const ch of input) {
    if (ch === "1") leadingZeros++;
    else break;
  }

  const result = new Uint8Array(leadingZeros + bytes.length);
  result.set(bytes, leadingZeros);
  return result;
}

/**
 * Encodes a destination wallet address into the 32-byte format required by Circle CCTP.
 */
export function encodeRecipientToBytes32(
  chain: BridgeChainConfig,
  address: string
): Uint8Array {
  const trimmed = address.trim();

  if (chain.addressKind === "evm") {
    const hex = trimmed.replace(/^0x/i, "");
    if (!/^[a-fA-F0-9]{40}$/.test(hex)) {
      throw new Error(`Invalid ${chain.name} address.`);
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 20; i++) {
      out[12 + i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  if (chain.addressKind === "solana") {
    const decoded = decodeBase58(trimmed);
    if (decoded.length !== 32) {
      throw new Error("Solana address must decode to 32 bytes.");
    }
    return decoded;
  }

  if (!StrKey.isValidEd25519PublicKey(trimmed)) {
    throw new Error("Invalid Stellar public key.");
  }
  return new Uint8Array(StrKey.decodeEd25519PublicKey(trimmed));
}

function usdcToStroops(amountUsdc: string): bigint {
  const n = Number(amountUsdc);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error("Enter a valid USDC amount greater than 0.");
  }
  return BigInt(Math.round(n * 10_000_000));
}

/**
 * Step 1 of Stellar CCTP burn: approve Circle's TokenMessengerMinter contract
 * to spend the user's USDC via the USDC Stellar Asset Contract (SAC).
 */
export async function buildUsdcApproveXdr(params: {
  caller: string;
  amountUsdc: string;
  network: StellarNetworkId;
}): Promise<string> {
  if (params.network !== "testnet") {
    throw new Error(
      "Direct Stellar Soroban CCTP execution is currently enabled on Testnet."
    );
  }

  const server = new rpc.Server(getSorobanRpcUrl(params.network));
  const account = await server.getAccount(params.caller);
  const latest = await server.getLatestLedger();
  const expirationLedger = latest.sequence + 17_280; // ~24 hours

  const usdcSac = new Contract(getUsdcSacContractId(params.network));
  const amountStroops = usdcToStroops(params.amountUsdc);

  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: getNetworkPassphrase(params.network),
  })
    .addOperation(
      usdcSac.call(
        "approve",
        new Address(params.caller).toScVal(),
        new Address(STELLAR_CCTP_TESTNET.tokenMessengerMinter).toScVal(),
        nativeToScVal(amountStroops, { type: "i128" }),
        nativeToScVal(expirationLedger, { type: "u32" })
      )
    )
    .setTimeout(120)
    .build();

  const prepared = await server.prepareTransaction(tx);
  return prepared.toXDR();
}

/**
 * Step 2 of Stellar CCTP burn: invoke Circle's TokenMessengerMinter `deposit_for_burn`
 * on Soroban to burn native USDC and emit the cross-chain attestation message.
 */
export async function buildDepositForBurnXdr(params: {
  caller: string;
  amountUsdc: string;
  destinationChain: BridgeChainConfig;
  recipientAddress: string;
  network: StellarNetworkId;
}): Promise<string> {
  if (params.network !== "testnet") {
    throw new Error(
      "Direct Stellar Soroban CCTP execution is currently enabled on Testnet."
    );
  }

  const server = new rpc.Server(getSorobanRpcUrl(params.network));
  const account = await server.getAccount(params.caller);

  const tokenMessenger = new Contract(
    STELLAR_CCTP_TESTNET.tokenMessengerMinter
  );
  const usdcSacId = getUsdcSacContractId(params.network);
  const amountStroops = usdcToStroops(params.amountUsdc);
  const mintRecipient = encodeRecipientToBytes32(
    params.destinationChain,
    params.recipientAddress
  );
  const zeroCaller = new Uint8Array(32);

  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: getNetworkPassphrase(params.network),
  })
    .addOperation(
      tokenMessenger.call(
        "deposit_for_burn",
        new Address(params.caller).toScVal(),
        nativeToScVal(amountStroops, { type: "i128" }),
        nativeToScVal(params.destinationChain.cctpDomain, { type: "u32" }),
        xdr.ScVal.scvBytes(Buffer.from(mintRecipient)),
        new Address(usdcSacId).toScVal(),
        xdr.ScVal.scvBytes(Buffer.from(zeroCaller)),
        nativeToScVal(BigInt(0), { type: "i128" }),
        nativeToScVal(2000, { type: "u32" })
      )
    )
    .setTimeout(120)
    .build();

  const prepared = await server.prepareTransaction(tx);
  return prepared.toXDR();
}

/**
 * Submits a signed Soroban transaction XDR and polls until confirmed or failed.
 */
export async function submitSorobanXdr(
  signedXdr: string,
  network: StellarNetworkId
): Promise<{ hash: string }> {
  const server = new rpc.Server(getSorobanRpcUrl(network));
  const tx = TransactionBuilder.fromXDR(
    signedXdr,
    getNetworkPassphrase(network)
  );

  const sendRes = await server.sendTransaction(tx);
  if (sendRes.status === "ERROR") {
    throw new Error(
      `Soroban transaction rejected by RPC (${sendRes.hash || "no hash"}).`
    );
  }

  const txHash = sendRes.hash;

  // Poll up to ~40 seconds for Soroban ledger confirmation
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const statusRes = await server.getTransaction(txHash);
    if (statusRes.status === "SUCCESS") {
      return { hash: txHash };
    }
    if (statusRes.status === "FAILED") {
      throw new Error("Soroban transaction failed on ledger.");
    }
  }

  // Still pending after 40s — return hash so the user can track it
  return { hash: txHash };
}
