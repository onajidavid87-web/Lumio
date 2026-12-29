import { NextRequest, NextResponse } from "next/server";
import { Horizon, StellarToml, StrKey } from "@stellar/stellar-sdk";
import {
  MAINNET_USDC_ISSUER,
  StellarNetworkId,
  TESTNET_USDC_ISSUER,
  getHorizonUrl,
} from "@/lib/network";
import testnetToken from "@/lib/testnet-token.json";

const CURATED_ISSUERS: Record<
  string,
  { status: "verified" | "testnet"; name: string; orgName: string }
> = {
  [`${testnetToken.code}:${testnetToken.issuer}`]: {
    status: "testnet",
    name: testnetToken.name,
    orgName: "Lumio Testnet",
  },
  [`USDC:${TESTNET_USDC_ISSUER}`]: {
    status: "verified",
    name: "USD Coin",
    orgName: "Circle (Testnet)",
  },
  [`USDC:${MAINNET_USDC_ISSUER}`]: {
    status: "verified",
    name: "USD Coin",
    orgName: "Circle",
  },
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code")?.trim() ?? "";
  const issuer = searchParams.get("issuer")?.trim() ?? "";
  const networkParam = searchParams.get("network");
  const network: StellarNetworkId =
    networkParam === "mainnet" ? "mainnet" : "testnet";

  if (!code || !/^[a-zA-Z0-9]{1,12}$/.test(code)) {
    return NextResponse.json({ error: "Invalid asset code" }, { status: 400 });
  }
  if (!StrKey.isValidEd25519PublicKey(issuer)) {
    return NextResponse.json({ error: "Invalid issuer key" }, { status: 400 });
  }

  const server = new Horizon.Server(getHorizonUrl(network));
  const curated = CURATED_ISSUERS[`${code}:${issuer}`];

  let homeDomain: string | undefined;
  let flags = {
    authRequired: false,
    authRevocable: false,
    authImmutable: false,
    authClawbackEnabled: false,
  };
  const warnings: string[] = [];

  try {
    const account = await server.loadAccount(issuer);
    homeDomain = account.home_domain || undefined;
    flags = {
      authRequired: Boolean(account.flags.auth_required),
      authRevocable: Boolean(account.flags.auth_revocable),
      authImmutable: Boolean(account.flags.auth_immutable),
      authClawbackEnabled: Boolean(account.flags.auth_clawback_enabled),
    };
  } catch {
    warnings.push("Issuer account was not found on Stellar Testnet.");
  }

  if (flags.authClawbackEnabled) {
    warnings.push("Issuer has clawback enabled and can reclaim tokens.");
  }
  if (flags.authRevocable) {
    warnings.push("Issuer can freeze or revoke balances for this asset.");
  }
  if (flags.authRequired) {
    warnings.push("Issuer requires manual authorization before holding.");
  }

  let tomlVerified = false;
  let name = curated?.name;
  let orgName = curated?.orgName;
  let description: string | undefined;
  let image: string | undefined;

  if (homeDomain) {
    try {
      const toml = await StellarToml.Resolver.resolve(homeDomain, {
        timeout: 4500,
      });

      if (toml.DOCUMENTATION?.ORG_NAME && !orgName) {
        orgName = String(toml.DOCUMENTATION.ORG_NAME);
      }

      const currencies = Array.isArray(toml.CURRENCIES) ? toml.CURRENCIES : [];
      const match = currencies.find(
        (c) => c.code === code && c.issuer === issuer
      );

      if (match) {
        tomlVerified = true;
        if (match.name) name = String(match.name);
        if (match.desc) description = String(match.desc);
        if (match.image) image = String(match.image);
      } else if (!curated) {
        warnings.push(
          `Domain ${homeDomain} does not list ${code} with this issuer in stellar.toml.`
        );
      }
    } catch {
      if (!curated) {
        warnings.push(
          `Could not verify stellar.toml at ${homeDomain}. Double-check the issuer address.`
        );
      }
    }
  } else if (!curated) {
    warnings.push(
      "Issuer has no home domain or stellar.toml. Treat as unverified."
    );
  }

  const status = tomlVerified
    ? "verified"
    : curated
      ? curated.status
      : "unverified";

  return NextResponse.json(
    {
      code,
      issuer,
      isNative: false,
      status,
      homeDomain,
      name: name ?? code,
      orgName,
      description,
      image,
      flags,
      warnings,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
