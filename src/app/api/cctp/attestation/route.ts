import { NextRequest, NextResponse } from "next/server";

/**
 * GET /api/cctp/attestation?sourceDomain=27&txHash=...&network=testnet|mainnet
 * Queries Circle's official Iris V2 Attestation API for a CCTP burn transaction.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const sourceDomain = searchParams.get("sourceDomain")?.trim() ?? "";
  const txHash = searchParams.get("txHash")?.trim() ?? "";
  const network = searchParams.get("network") === "mainnet" ? "mainnet" : "testnet";

  if (!/^\d{1,3}$/.test(sourceDomain)) {
    return NextResponse.json(
      { error: "Invalid CCTP source domain ID." },
      { status: 400 }
    );
  }
  if (!txHash || txHash.length < 32 || txHash.length > 128) {
    return NextResponse.json(
      { error: "Enter a valid burn transaction hash." },
      { status: 400 }
    );
  }

  const baseUrl =
    network === "mainnet"
      ? "https://iris-api.circle.com"
      : "https://iris-api-sandbox.circle.com";

  try {
    const res = await fetch(
      `${baseUrl}/v2/messages/${encodeURIComponent(sourceDomain)}?transactionHash=${encodeURIComponent(txHash)}`,
      {
        headers: { Accept: "application/json" },
        cache: "no-store",
      }
    );

    if (res.status === 404) {
      return NextResponse.json({ status: "not_found" });
    }

    const data = (await res.json()) as {
      messages?: Array<{
        status?: string;
        attestation?: string;
        message?: string;
        eventNonce?: string;
        cctpVersion?: number;
      }>;
      error?: string;
    };

    if (!res.ok) {
      return NextResponse.json(
        {
          error:
            data.error || `Circle Iris API responded with HTTP ${res.status}.`,
        },
        { status: res.status }
      );
    }

    const first = data.messages?.[0];
    if (!first) {
      return NextResponse.json({ status: "not_found" });
    }

    return NextResponse.json({
      status: first.status === "complete" ? "complete" : "pending",
      attestation: first.attestation,
      message: first.message,
      eventNonce: first.eventNonce,
      cctpVersion: first.cctpVersion,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not reach Circle Iris attestation API.",
      },
      { status: 502 }
    );
  }
}
