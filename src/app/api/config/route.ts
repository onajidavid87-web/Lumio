import { NextResponse } from "next/server";

export async function GET() {
  const walletConnectProjectId = (
    process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ||
    process.env.WALLETCONNECT_PROJECT_ID ||
    ""
  ).trim();

  return NextResponse.json(
    { walletConnectProjectId },
    { headers: { "Cache-Control": "no-store" } }
  );
}
