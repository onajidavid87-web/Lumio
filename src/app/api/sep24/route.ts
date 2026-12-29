import { NextRequest, NextResponse } from "next/server";
import { StellarToml } from "@stellar/stellar-sdk";

function isSafeDomain(domain: string): boolean {
  return /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(domain) && !domain.includes("..");
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * GET /api/sep24?domain=testanchor.stellar.org
 * Resolves SEP-1 stellar.toml and fetches SEP-24 /info for supported deposit/withdraw assets.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const domain = searchParams.get("domain")?.trim().toLowerCase() ?? "";

  if (!isSafeDomain(domain)) {
    return NextResponse.json(
      { error: "Enter a valid anchor domain (e.g. testanchor.stellar.org)." },
      { status: 400 }
    );
  }

  try {
    const toml = await StellarToml.Resolver.resolve(domain, { timeout: 6000 });
    const webAuthEndpoint = toml.WEB_AUTH_ENDPOINT
      ? String(toml.WEB_AUTH_ENDPOINT).replace(/\/+$/, "")
      : null;
    const transferServer = toml.TRANSFER_SERVER_SEP0024
      ? String(toml.TRANSFER_SERVER_SEP0024).replace(/\/+$/, "")
      : null;

    if (!transferServer || !isSafeHttpsUrl(transferServer)) {
      return NextResponse.json(
        { error: `${domain} does not advertise a SEP-24 transfer server.` },
        { status: 404 }
      );
    }

    const infoRes = await fetch(`${transferServer}/info`, {
      headers: { Accept: "application/json" },
    });
    if (!infoRes.ok) {
      return NextResponse.json(
        { error: `Anchor /info returned HTTP ${infoRes.status}.` },
        { status: 502 }
      );
    }

    const info = (await infoRes.json()) as {
      deposit?: Record<
        string,
        {
          enabled?: boolean;
          min_amount?: number;
          max_amount?: number;
          fee_fixed?: number;
          fee_percent?: number;
        }
      >;
      withdraw?: Record<
        string,
        {
          enabled?: boolean;
          min_amount?: number;
          max_amount?: number;
          fee_fixed?: number;
          fee_percent?: number;
        }
      >;
    };

    const depositAssets = Object.entries(info.deposit ?? {})
      .filter(([, cfg]) => cfg.enabled !== false)
      .map(([code, cfg]) => ({
        code,
        minAmount: cfg.min_amount ?? null,
        maxAmount: cfg.max_amount ?? null,
        feeFixed: cfg.fee_fixed ?? null,
        feePercent: cfg.fee_percent ?? null,
      }));

    const withdrawAssets = Object.entries(info.withdraw ?? {})
      .filter(([, cfg]) => cfg.enabled !== false)
      .map(([code, cfg]) => ({
        code,
        minAmount: cfg.min_amount ?? null,
        maxAmount: cfg.max_amount ?? null,
        feeFixed: cfg.fee_fixed ?? null,
        feePercent: cfg.fee_percent ?? null,
      }));

    return NextResponse.json({
      domain,
      orgName: toml.DOCUMENTATION?.ORG_NAME
        ? String(toml.DOCUMENTATION.ORG_NAME)
        : domain,
      webAuthEndpoint,
      transferServer,
      depositAssets,
      withdrawAssets,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : `Failed to resolve SEP-24 config for ${domain}.`,
      },
      { status: 502 }
    );
  }
}

/**
 * POST /api/sep24
 * Proxies SEP-10 challenge/token and SEP-24 interactive session start to avoid browser CORS blocks.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action: "challenge" | "token" | "interactive";
      webAuthEndpoint?: string;
      transferServer?: string;
      account?: string;
      signedChallengeXdr?: string;
      jwt?: string;
      flow?: "deposit" | "withdraw";
      assetCode?: string;
      amount?: string;
    };

    if (body.action === "challenge") {
      if (!body.webAuthEndpoint || !isSafeHttpsUrl(body.webAuthEndpoint) || !body.account) {
        return NextResponse.json({ error: "Missing webAuthEndpoint or account." }, { status: 400 });
      }
      const res = await fetch(
        `${body.webAuthEndpoint}?account=${encodeURIComponent(body.account)}`
      );
      const data = await res.json();
      return NextResponse.json(data, { status: res.status });
    }

    if (body.action === "token") {
      if (
        !body.webAuthEndpoint ||
        !isSafeHttpsUrl(body.webAuthEndpoint) ||
        !body.signedChallengeXdr
      ) {
        return NextResponse.json(
          { error: "Missing webAuthEndpoint or signedChallengeXdr." },
          { status: 400 }
        );
      }
      const res = await fetch(body.webAuthEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transaction: body.signedChallengeXdr }),
      });
      const data = await res.json();
      return NextResponse.json(data, { status: res.status });
    }

    if (body.action === "interactive") {
      if (
        !body.transferServer ||
        !isSafeHttpsUrl(body.transferServer) ||
        !body.jwt ||
        !body.assetCode ||
        (body.flow !== "deposit" && body.flow !== "withdraw")
      ) {
        return NextResponse.json(
          { error: "Missing SEP-24 interactive parameters." },
          { status: 400 }
        );
      }

      const payload: Record<string, string> = {
        asset_code: body.assetCode,
      };
      if (body.account) payload.account = body.account;
      if (body.amount && Number(body.amount) > 0) payload.amount = body.amount;

      const res = await fetch(
        `${body.transferServer}/transactions/${body.flow}/interactive`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${body.jwt}`,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      return NextResponse.json(data, { status: res.status });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "SEP-24 anchor request failed.",
      },
      { status: 502 }
    );
  }
}
