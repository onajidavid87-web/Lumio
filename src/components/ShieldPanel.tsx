"use client";

import React, { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Droplets,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
} from "lucide-react";
import { usePrivacy } from "@/context/PrivacyContext";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { useWallet } from "@/context/WalletContext";
import { useAutoDismiss } from "@/hooks/useAutoDismiss";
import { getExplorerUrl } from "@/lib/network";
import {
  StealthBalanceStatus,
  StealthNote,
  createStealthNote,
  decodeShieldNoteString,
  encodeShieldNoteString,
  fetchStealthStatus,
  loadStealthNotes,
  saveStealthNotes,
  sweepStealthAccount,
} from "@/lib/stealth";
import {
  extractStellarErrorMessage,
  formatShortAddress,
  formatStellarAmount,
  fundWithFriendbot,
} from "@/lib/stellar";

export function ShieldPanel() {
  const { address, isConnected, network, refreshBalances } = useWallet();
  const { theme } = useTheme();
  const { toast } = useToast();
  const { mask } = usePrivacy();

  const [tab, setTab] = useState<"create" | "import">("create");
  const [label, setLabel] = useState("");
  const [notes, setNotes] = useState<StealthNote[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [statuses, setStatuses] = useState<
    Record<string, StealthBalanceStatus>
  >({});
  const [loadingStatusId, setLoadingStatusId] = useState<string | null>(null);
  const [fundingId, setFundingId] = useState<string | null>(null);
  const [sweepingId, setSweepingId] = useState<string | null>(null);
  const [sweepDest, setSweepDest] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  useAutoDismiss(panelError, () => setPanelError(null));

  // Import note tab state
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  useAutoDismiss(importError, () => setImportError(null));

  useEffect(() => {
    queueMicrotask(() => {
      const loaded = loadStealthNotes(network);
      setNotes(loaded);
      setSelectedId(loaded[0]?.id ?? null);
    });
  }, [network]);

  useEffect(() => {
    if (address && !sweepDest) {
      queueMicrotask(() => setSweepDest(address));
    }
  }, [address, sweepDest]);

  const selectedNote = notes.find((n) => n.id === selectedId) ?? notes[0] ?? null;

  useEffect(() => {
    if (!selectedNote) {
      queueMicrotask(() => setQrDataUrl(""));
      return;
    }
    let active = true;
    QRCode.toDataURL(selectedNote.publicKey, {
      width: 210,
      margin: 2,
      color: {
        dark: theme === "light" ? "#0F172A" : "#F8FAFC",
        light: theme === "light" ? "#FFFFFF" : "#0B0D14",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedNote, theme]);

  const refreshStatus = useCallback(
    async (note: StealthNote) => {
      setLoadingStatusId(note.id);
      try {
        const st = await fetchStealthStatus(note.publicKey, network);
        setStatuses((prev) => ({ ...prev, [note.id]: st }));
      } catch {
        // ignore transient errors
      } finally {
        setLoadingStatusId(null);
      }
    },
    [network]
  );

  useEffect(() => {
    if (!selectedNote) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void refreshStatus(selectedNote);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedNote, refreshStatus]);

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    const created = createStealthNote(network, label);
    const next = [created, ...notes];
    setNotes(next);
    saveStealthNotes(network, next);
    setSelectedId(created.id);
    setLabel("");
    toast("One-time stealth address generated", "success");
  };

  const handleCopy = async (id: string, text: string, msg: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(id);
    toast(msg, "success");
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleDownloadNote = (note: StealthNote) => {
    const encoded = encodeShieldNoteString(note);
    const content = [
      "Lumio Shield — One-Time Stealth Receive Note",
      "Keep this note private. Anyone with it can sweep funds sent to this address.",
      "",
      `Label: ${note.label}`,
      `Network: ${note.network}`,
      `Stealth Address: ${note.publicKey}`,
      `Shield Note: ${encoded}`,
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lumio-shield-${note.publicKey.slice(0, 8)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Shield backup note downloaded", "success");
  };

  const handleFundTestnet = async (note: StealthNote) => {
    setFundingId(note.id);
    setPanelError(null);
    try {
      await fundWithFriendbot(note.publicKey);
      await refreshStatus(note);
      toast("Funded stealth address with 10,000 test XLM", "success");
    } catch (err) {
      setPanelError(extractStellarErrorMessage(err));
    } finally {
      setFundingId(null);
    }
  };

  const handleSweep = async (note: StealthNote) => {
    const destination = (sweepDest || address || "").trim();
    if (!destination) {
      setPanelError("Connect a wallet or enter a destination G... address.");
      return;
    }

    setSweepingId(note.id);
    setPanelError(null);
    try {
      const { txHash, sweptXlm } = await sweepStealthAccount({
        secret: note.secret,
        destination,
        network,
      });
      const updated = notes.map((n) =>
        n.id === note.id ? { ...n, sweptTxHash: txHash } : n
      );
      setNotes(updated);
      saveStealthNotes(network, updated);
      await refreshStatus(note);
      if (isConnected) void refreshBalances();
      toast(
        `Swept ${formatStellarAmount(sweptXlm)} XLM to ${formatShortAddress(destination, 4, 4)}`,
        "success"
      );
    } catch (err) {
      setPanelError(extractStellarErrorMessage(err));
    } finally {
      setSweepingId(null);
    }
  };

  const handleDeleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    saveStealthNotes(network, next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? null);
    }
  };

  const handleImportNote = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    try {
      const decoded = decodeShieldNoteString(importText);
      const deduped = notes.filter((n) => n.publicKey !== decoded.publicKey);
      const next = [decoded, ...deduped];
      setNotes(next);
      saveStealthNotes(decoded.network, next);
      setSelectedId(decoded.id);
      setImportText("");
      setTab("create");
      toast("Shield note imported — ready to check & sweep", "success");
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Could not decode Shield note."
      );
    }
  };

  const selectedStatus = selectedNote ? statuses[selectedNote.id] : undefined;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-400 ring-1 ring-violet-500/30">
            <Shield className="h-3 w-3" />
            Lumio Shield
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#F8FAFC] sm:text-3xl">
          One-time stealth receive
        </h1>
        <p className="text-sm text-[#8E95A9]">
          Receive Stellar funds to a fresh disposable address so senders never
          see your main wallet, then sweep 100% of XLM with zero reserve left
          behind.
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="inline-flex rounded-full border border-white/[0.08] bg-[#0D0F16] p-1">
        <button
          type="button"
          onClick={() => setTab("create")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === "create"
              ? "bg-[#10B981] text-[#041B11]"
              : "text-[#8E95A9] hover:text-[#F8FAFC]"
          }`}
        >
          Stealth Receive
        </button>
        <button
          type="button"
          onClick={() => setTab("import")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            tab === "import"
              ? "bg-[#10B981] text-[#041B11]"
              : "text-[#8E95A9] hover:text-[#F8FAFC]"
          }`}
        >
          Import Note
        </button>
      </div>

      {tab === "create" ? (
        <section className="fintech-hero space-y-5 rounded-3xl p-5 sm:p-6">
          {/* Generator Bar */}
          <form onSubmit={handleGenerate} className="flex gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Optional label (e.g. Invoice #14)"
              className="w-full min-w-0 rounded-2xl border border-white/[0.09] bg-[#171A25] px-4 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981]/60 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2.5 text-xs font-semibold text-[#041B11] transition hover:bg-[#34D399] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              New address
            </button>
          </form>

          {panelError && (
            <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{panelError}</span>
            </div>
          )}

          {selectedNote ? (
            <div className="space-y-4">
              {/* Active Stealth Address Card */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#171A25] p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#F8FAFC]">
                      {selectedNote.label}
                    </p>
                    <p className="text-[11px] text-[#8E95A9]">
                      Disposable Stellar{" "}
                      {network === "mainnet" ? "Mainnet" : "Testnet"} address
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => refreshStatus(selectedNote)}
                    disabled={loadingStatusId === selectedNote.id}
                    aria-label="Check stealth balance"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#0D0F16] text-[#8E95A9] transition hover:text-[#F8FAFC]"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        loadingStatusId === selectedNote.id
                          ? "animate-spin text-[#10B981]"
                          : ""
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                  <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0B0D14] p-2.5">
                    {qrDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={qrDataUrl}
                        alt="Stealth address QR"
                        className="h-full w-full rounded-lg"
                      />
                    ) : (
                      <div className="h-full w-full animate-pulse rounded-lg bg-white/[0.05]" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="rounded-xl border border-white/[0.08] bg-[#0D0F16] p-3">
                      <p className="break-all font-mono text-xs leading-relaxed text-[#CBD5E1]">
                        {selectedNote.publicKey}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            `addr-${selectedNote.id}`,
                            selectedNote.publicKey,
                            "Stealth address copied"
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#0D0F16] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] transition hover:border-white/25"
                      >
                        {copiedKey === `addr-${selectedNote.id}` ? (
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#8E95A9]" />
                        )}
                        Copy address
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            `note-${selectedNote.id}`,
                            encodeShieldNoteString(selectedNote),
                            "Secret Shield note copied — store safely!"
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-400 transition hover:bg-violet-500/20"
                      >
                        {copiedKey === `note-${selectedNote.id}` ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <KeyRound className="h-3.5 w-3.5" />
                        )}
                        Copy secret note
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDownloadNote(selectedNote)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#0D0F16] px-3 py-1.5 text-xs font-semibold text-[#8E95A9] transition hover:text-[#F8FAFC]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Backup .txt
                      </button>
                    </div>

                    {/* Live Received Balance */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#0D0F16] px-3.5 py-2.5 text-xs">
                      <span className="text-[#8E95A9]">Received balance</span>
                      <span className="font-mono font-semibold text-[#F8FAFC] tabular-nums">
                        {selectedStatus?.isFunded
                          ? mask(
                              `${formatStellarAmount(selectedStatus.xlmBalance)} XLM`,
                              "•••• XLM"
                            )
                          : "Waiting for funds..."}
                      </span>
                    </div>

                    {network === "testnet" && !selectedStatus?.isFunded && (
                      <button
                        type="button"
                        onClick={() => handleFundTestnet(selectedNote)}
                        disabled={fundingId === selectedNote.id}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34D399] hover:underline disabled:opacity-50"
                      >
                        {fundingId === selectedNote.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Droplets className="h-3.5 w-3.5" />
                        )}
                        {fundingId === selectedNote.id
                          ? "Funding stealth address..."
                          : "Test receive with Friendbot (10,000 test XLM)"}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 1-Tap Sweep Section */}
              <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0D0F16] p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#F8FAFC]">
                    Sweep to destination wallet
                  </span>
                  {address && sweepDest !== address && (
                    <button
                      type="button"
                      onClick={() => setSweepDest(address)}
                      className="font-medium text-[#34D399] hover:underline"
                    >
                      Use connected wallet
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  value={sweepDest}
                  onChange={(e) => setSweepDest(e.target.value)}
                  placeholder="Destination Stellar address (G...)"
                  className="w-full rounded-xl border border-white/[0.08] bg-[#171A25] px-3.5 py-2.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981]/60 focus:outline-none"
                />

                <button
                  type="button"
                  onClick={() => handleSweep(selectedNote)}
                  disabled={
                    !selectedStatus?.isFunded ||
                    sweepingId === selectedNote.id ||
                    !sweepDest.trim()
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] px-5 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sweepingId === selectedNote.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" />
                  )}
                  {sweepingId === selectedNote.id
                    ? "Sweeping 100% of funds..."
                    : selectedStatus?.isFunded
                      ? `Sweep ${mask(formatStellarAmount(selectedStatus.xlmBalance), "••••")} XLM & close stealth address`
                      : "Waiting for incoming funds to sweep"}
                </button>

                {selectedNote.sweptTxHash && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#10B981]/25 bg-[#10B981]/10 px-3 py-2 text-xs text-[#A7F3D0]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                      Swept cleanly on-ledger
                    </span>
                    <a
                      href={`${getExplorerUrl(network)}/tx/${selectedNote.sweptTxHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#34D399] hover:underline"
                    >
                      View tx
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/[0.06] bg-[#171A25] px-4 py-8 text-center">
              <p className="text-sm font-medium text-[#F8FAFC]">
                No stealth addresses yet
              </p>
              <p className="mt-1 text-xs text-[#8E95A9]">
                Click &ldquo;New address&rdquo; above to generate a fresh
                disposable Stellar address in your browser.
              </p>
            </div>
          )}
        </section>
      ) : (
        /* Import Secret Shield Note */
        <section className="fintech-hero rounded-3xl p-5 sm:p-6">
          <h2 className="text-base font-semibold text-[#F8FAFC]">
            Import a Shield secret note
          </h2>
          <p className="mt-1 text-xs text-[#8E95A9]">
            Paste a backed-up{" "}
            <span className="font-mono">lumio-shield-v1:</span> note to inspect
            its balance and sweep funds to any Stellar address.
          </p>

          <form onSubmit={handleImportNote} className="mt-4 space-y-3">
            <div className="relative">
              <textarea
                rows={3}
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  setImportError(null);
                }}
                placeholder="lumio-shield-v1:eyJ2IjoxLC..."
                className="w-full rounded-2xl border border-white/[0.08] bg-[#171A25] p-3.5 font-mono text-xs text-[#F8FAFC] placeholder:text-[#555B6E] focus:border-[#10B981]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const t = await navigator.clipboard.readText();
                    setImportText(t.trim());
                  } catch {
                    toast("Clipboard access blocked", "error");
                  }
                }}
                className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#12141C] px-2.5 py-1 text-[11px] font-semibold text-[#CBD5E1]"
              >
                <ClipboardPaste className="h-3 w-3" />
                Paste
              </button>
            </div>

            {importError && (
              <div className="flex items-start gap-2 rounded-2xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{importError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!importText.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] px-5 py-3 text-sm font-semibold text-[#041B11] transition hover:bg-[#34D399] disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              Import stealth note
            </button>
          </form>
        </section>
      )}

      {/* Saved Stealth Addresses List */}
      {notes.length > 0 && (
        <section className="fintech-card rounded-3xl p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F8FAFC]">
              Your stealth addresses
            </h2>
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-[#8E95A9]">
              {notes.length}
            </span>
          </div>

          <div className="space-y-2">
            {notes.map((n) => {
              const isSelected = selectedNote?.id === n.id;
              return (
                <div
                  key={n.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition ${
                    isSelected
                      ? "border-[#10B981]/45 bg-[#10B981]/10"
                      : "border-white/[0.07] bg-[#171A25] hover:border-white/20"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(n.id);
                      setTab("create");
                    }}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <span className="truncate text-xs font-semibold text-[#F8FAFC]">
                        {n.label}
                      </span>
                      {n.sweptTxHash && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-500">
                          Swept
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#8E95A9]">
                      {formatShortAddress(n.publicKey, 8, 6)}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteNote(n.id)}
                    aria-label={`Remove ${n.label}`}
                    title="Remove from local vault"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-[#0D0F16] text-[#8E95A9] transition hover:border-red-500/30 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
