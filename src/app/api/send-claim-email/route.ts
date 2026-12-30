import { NextRequest, NextResponse } from "next/server";

interface SendClaimEmailBody {
  recipientEmail?: string;
  senderName?: string;
  amount?: string;
  assetCode?: string;
  chainLabel?: string;
  note?: string;
  claimUrl?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildClaimEmailHtml(params: {
  senderName: string;
  amount: string;
  assetCode: string;
  chainLabel: string;
  note?: string;
  claimUrl: string;
}): string {
  const safeSender = escapeHtml(params.senderName);
  const safeAmount = escapeHtml(params.amount);
  const safeAsset = escapeHtml(params.assetCode);
  const safeChain = escapeHtml(params.chainLabel);
  const safeNote = params.note ? escapeHtml(params.note) : "";
  const safeUrl = escapeHtml(params.claimUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeSender} sent you ${safeAmount} ${safeAsset}</title>
</head>
<body style="margin:0;padding:0;background-color:#eef4fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;background:#ffffff;border-radius:24px;border:1px solid #d7e5f2;overflow:hidden;box-shadow:0 16px 40px -20px rgba(15,23,42,0.16);">
          <tr>
            <td style="padding:28px 28px 18px 28px;background:linear-gradient(135deg,#e6f9f1 0%,#eef7ff 55%,#ffffff 100%);border-bottom:1px solid #e6eef7;">
              <div style="font-size:16px;font-weight:700;letter-spacing:-0.02em;color:#0f172a;">Lumio</div>
              <p style="margin:14px 0 4px 0;font-size:14px;color:#475569;">
                <strong style="color:#0f172a;">${safeSender}</strong> sent you
              </p>
              <div style="font-size:36px;font-weight:700;letter-spacing:-0.03em;color:#0f172a;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
                ${safeAmount} ${safeAsset}
              </div>
              <div style="margin-top:8px;display:inline-block;padding:4px 10px;border-radius:999px;background:#ecfdf5;border:1px solid #a7f3d0;color:#047857;font-size:12px;font-weight:600;">
                Network: ${safeChain}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 28px 28px;">
              ${
                safeNote
                  ? `<div style="margin-bottom:20px;padding:14px 16px;border-radius:14px;background:#f8fafc;border:1px solid #e2e8f0;font-size:14px;line-height:1.5;color:#334155;">
                      &ldquo;${safeNote}&rdquo;
                    </div>`
                  : ""
              }
              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#475569;">
                Open the link below on Lumio, connect any supported wallet, and claim your funds directly on-chain.
              </p>
              <a href="${safeUrl}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#10b981;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">
                Claim ${safeAmount} ${safeAsset}
              </a>
              <p style="margin:22px 0 0 0;font-size:12px;line-height:1.5;color:#64748b;">
                Keep this email private — anyone with the claim link can claim the funds.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function POST(request: NextRequest) {
  let body: SendClaimEmailBody;
  try {
    body = (await request.json()) as SendClaimEmailBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const recipientEmail = body.recipientEmail?.trim() ?? "";
  const senderName = body.senderName?.trim() || "Someone";
  const amount = body.amount?.trim() ?? "";
  const assetCode = body.assetCode?.trim() ?? "";
  const chainLabel = body.chainLabel?.trim() || "Stellar";
  const note = body.note?.trim() || undefined;
  const claimUrl = body.claimUrl?.trim() ?? "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
    return NextResponse.json(
      { error: "Enter a valid recipient email address." },
      { status: 400 }
    );
  }
  if (!amount || !assetCode || !claimUrl.startsWith("http")) {
    return NextResponse.json(
      { error: "Missing transfer amount, asset, or claim link." },
      { status: 400 }
    );
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({
      sent: false,
      reason: "manual_send",
      message:
        "Your transfer is ready. Tap below to send the email from your Mail app or copy the claim link directly.",
    });
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() || "Lumio <onboarding@resend.dev>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        subject: `${senderName} sent you ${amount} ${assetCode} on Lumio`,
        html: buildClaimEmailHtml({
          senderName,
          amount,
          assetCode,
          chainLabel,
          note,
          claimUrl,
        }),
      }),
    });

    if (!res.ok) {
      return NextResponse.json({
        sent: false,
        reason: "provider_error",
        message:
          "Your transfer is ready. Tap below to send the email from your Mail app or copy the claim link directly.",
      });
    }

    const data = (await res.json()) as { id?: string };
    return NextResponse.json({
      sent: true,
      id: data.id ?? null,
    });
  } catch {
    return NextResponse.json({
      sent: false,
      reason: "network_error",
      message:
        "Your transfer is ready. Tap below to send the email from your Mail app or copy the claim link directly.",
    });
  }
}
