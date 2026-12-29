import { BridgeChainConfig, BridgeChainId } from "@/lib/cctp";
import { encodeRecipientToBytes32 } from "@/lib/cctp-soroban";

export const EVM_CCTP_V2_TESTNET = {
  tokenMessengerV2: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
  messageTransmitterV2: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
} as const;

export interface EvmChainRuntimeConfig {
  chainIdHex: string;
  chainName: string;
  usdcAddress: string;
  rpcUrl: string;
  explorerTxBase: string;
  nativeCurrency: { name: string; symbol: string; decimals: number };
}

export const EVM_TESTNET_CHAINS: Partial<
  Record<BridgeChainId, EvmChainRuntimeConfig>
> = {
  base: {
    chainIdHex: "0x14a34", // 84532 Base Sepolia
    chainName: "Base Sepolia",
    usdcAddress: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    rpcUrl: "https://sepolia.base.org",
    explorerTxBase: "https://sepolia.basescan.org/tx/",
    nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  },
  ethereum: {
    chainIdHex: "0xaa36a7", // 11155111 Ethereum Sepolia
    chainName: "Ethereum Sepolia",
    usdcAddress: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    rpcUrl: "https://rpc.sepolia.org",
    explorerTxBase: "https://sepolia.etherscan.io/tx/",
    nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  },
  arbitrum: {
    chainIdHex: "0x66eee", // 421614 Arbitrum Sepolia
    chainName: "Arbitrum Sepolia",
    usdcAddress: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    rpcUrl: "https://sepolia-rollup.arbitrum.io/rpc",
    explorerTxBase: "https://sepolia.arbiscan.io/tx/",
    nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  },
};

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

function getEthereumProvider(): Eip1193Provider {
  if (typeof window === "undefined") {
    throw new Error("EVM wallet is only available in the browser.");
  }
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  if (!eth) {
    throw new Error(
      "No EVM wallet detected. Install MetaMask, Rabby, or Coinbase Wallet."
    );
  }
  return eth;
}

function padHex32(hexWithout0x: string): string {
  return hexWithout0x.toLowerCase().padStart(64, "0");
}

function padUint(value: bigint | number): string {
  return BigInt(value).toString(16).padStart(64, "0");
}

function strip0x(hex: string): string {
  return hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function usdcToEvmUnits(amountUsdc: string): bigint {
  const n = Number(amountUsdc);
  if (!Number.isFinite(n) || n <= 0) {
    throw new Error("Enter a valid USDC amount greater than 0.");
  }
  return BigInt(Math.round(n * 1_000_000)); // EVM USDC has 6 decimals
}

/**
 * approve(address spender, uint256 value) -> selector 0x095ea7b3
 */
export function encodeErc20Approve(spender: string, amount: bigint): string {
  return `0x095ea7b3${padHex32(strip0x(spender))}${padUint(amount)}`;
}

/**
 * depositForBurn(uint256,uint32,bytes32,address,bytes32,uint256,uint32) -> selector 0x8e0250ee
 */
export function encodeEvmDepositForBurn(params: {
  amountUnits: bigint;
  destinationDomain: number;
  mintRecipientBytes32Hex: string;
  burnToken: string;
}): string {
  const zeroBytes32 = "0".repeat(64);
  return (
    "0x8e0250ee" +
    padUint(params.amountUnits) +
    padUint(params.destinationDomain) +
    padHex32(strip0x(params.mintRecipientBytes32Hex)) +
    padHex32(strip0x(params.burnToken)) +
    zeroBytes32 + // destinationCaller = bytes32(0) (anyone can relay/mint)
    padUint(0) + // maxFee = 0 (standard finality)
    padUint(2000) // minFinalityThreshold = 2000
  );
}

/**
 * receiveMessage(bytes message, bytes attestation) -> selector 0x57ecfd28
 */
export function encodeEvmReceiveMessage(
  messageHex: string,
  attestationHex: string
): string {
  const msgClean = strip0x(messageHex);
  const attClean = strip0x(attestationHex);

  const msgByteLen = msgClean.length / 2;
  const attByteLen = attClean.length / 2;

  const msgPadded = msgClean.padEnd(Math.ceil(msgClean.length / 64) * 64, "0");
  const attPadded = attClean.padEnd(Math.ceil(attClean.length / 64) * 64, "0");

  const offset1 = 64; // 0x40 (two 32-byte head slots)
  const offset2 = 64 + 32 + msgPadded.length / 2;

  return (
    "0x57ecfd28" +
    padUint(offset1) +
    padUint(offset2) +
    padUint(msgByteLen) +
    msgPadded +
    padUint(attByteLen) +
    attPadded
  );
}

async function ensureEvmChain(
  eth: Eip1193Provider,
  cfg: EvmChainRuntimeConfig
): Promise<void> {
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: cfg.chainIdHex }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: cfg.chainIdHex,
            chainName: cfg.chainName,
            rpcUrls: [cfg.rpcUrl],
            nativeCurrency: cfg.nativeCurrency,
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

async function waitForEvmReceipt(
  eth: Eip1193Provider,
  txHash: string
): Promise<void> {
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const receipt = (await eth.request({
      method: "eth_getTransactionReceipt",
      params: [txHash],
    })) as { status?: string } | null;
    if (receipt) {
      if (receipt.status === "0x0") {
        throw new Error("EVM transaction reverted on-chain.");
      }
      return;
    }
  }
}

/**
 * Executes a 2-step CCTP V2 burn on Base Sepolia / Ethereum Sepolia / Arbitrum Sepolia:
 * 1) ERC-20 approve(TokenMessengerV2, amount)
 * 2) TokenMessengerV2.depositForBurn(...)
 */
export async function executeEvmDepositForBurn(params: {
  sourceChainId: BridgeChainId;
  destinationChain: BridgeChainConfig;
  amountUsdc: string;
  recipientAddress: string;
  onStage?: (stage: "approving" | "burning") => void;
}): Promise<{ txHash: string; explorerUrl: string }> {
  const cfg = EVM_TESTNET_CHAINS[params.sourceChainId];
  if (!cfg) {
    throw new Error(`Unsupported EVM source chain: ${params.sourceChainId}`);
  }

  const eth = getEthereumProvider();
  const accounts = (await eth.request({
    method: "eth_requestAccounts",
  })) as string[];
  const from = accounts[0];
  if (!from) throw new Error("No EVM account selected.");

  await ensureEvmChain(eth, cfg);

  const amountUnits = usdcToEvmUnits(params.amountUsdc);
  const recipientBytes = encodeRecipientToBytes32(
    params.destinationChain,
    params.recipientAddress
  );

  // Step 1: Approve TokenMessengerV2 to spend USDC
  params.onStage?.("approving");
  const approveData = encodeErc20Approve(
    EVM_CCTP_V2_TESTNET.tokenMessengerV2,
    amountUnits
  );
  const approveTxHash = (await eth.request({
    method: "eth_sendTransaction",
    params: [{ from, to: cfg.usdcAddress, data: approveData }],
  })) as string;
  await waitForEvmReceipt(eth, approveTxHash);

  // Step 2: Call depositForBurn on TokenMessengerV2
  params.onStage?.("burning");
  const burnData = encodeEvmDepositForBurn({
    amountUnits,
    destinationDomain: params.destinationChain.cctpDomain,
    mintRecipientBytes32Hex: bytesToHex(recipientBytes),
    burnToken: cfg.usdcAddress,
  });
  const burnTxHash = (await eth.request({
    method: "eth_sendTransaction",
    params: [
      {
        from,
        to: EVM_CCTP_V2_TESTNET.tokenMessengerV2,
        data: burnData,
      },
    ],
  })) as string;

  return {
    txHash: burnTxHash,
    explorerUrl: `${cfg.explorerTxBase}${burnTxHash}`,
  };
}

/**
 * Executes 1-click Circle CCTP V2 minting on Base Sepolia / Ethereum Sepolia / Arbitrum Sepolia
 * via MessageTransmitterV2.receiveMessage(message, attestation).
 */
export async function executeEvmReceiveMessage(params: {
  destinationChainId: BridgeChainId;
  messageHex: string;
  attestationHex: string;
}): Promise<{ txHash: string; explorerUrl: string }> {
  const cfg = EVM_TESTNET_CHAINS[params.destinationChainId];
  if (!cfg) {
    throw new Error(
      `1-click EVM mint is supported for Base, Ethereum, and Arbitrum.`
    );
  }

  const eth = getEthereumProvider();
  const accounts = (await eth.request({
    method: "eth_requestAccounts",
  })) as string[];
  const from = accounts[0];
  if (!from) throw new Error("No EVM account selected.");

  await ensureEvmChain(eth, cfg);

  const data = encodeEvmReceiveMessage(
    params.messageHex,
    params.attestationHex
  );
  const txHash = (await eth.request({
    method: "eth_sendTransaction",
    params: [
      {
        from,
        to: EVM_CCTP_V2_TESTNET.messageTransmitterV2,
        data,
      },
    ],
  })) as string;

  return {
    txHash,
    explorerUrl: `${cfg.explorerTxBase}${txHash}`,
  };
}
