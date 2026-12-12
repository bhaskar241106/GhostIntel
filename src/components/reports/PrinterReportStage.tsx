"use client";

import * as React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Printer,
  RefreshCw,
  Scissors,
  Upload,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import type { AccessPointRecord, AuthClassification } from "@/types/intel";

export type PaperStockMode = "ARCHIVAL" | "FANFOLD" | "BLUEPRINT";

export interface ReportFinding {
  severity: "alert" | "warn" | "ok";
  text: string;
}

export interface ReportSummaryPayload {
  title: string;
  generatedAt: string;
  workspaceName: string;
  surveyScope: string;
  observationCount: number;
  uniqueBssids: number;
  authDistribution: {
    OPEN: number;
    ENHANCED_OPEN: number;
    PROTECTED: number;
    UNKNOWN: number;
  };
  deprecatedCount: number;
  collisionCount: number;
  findings: ReportFinding[];
  timeRange: {
    earliest: string | null;
    latest: string | null;
  };
  gpsCoverage: {
    validGpsObservations: number;
    missingGpsObservations: number;
    meanAccuracyMeters: string | null;
  };
  importFilesCount: number;
}

interface PrinterReportStageProps {
  reportSummary: ReportSummaryPayload;
  sortedAps: AccessPointRecord[];
  reportTitle: string;
  onChangeTitle: (value: string) => void;
  isLoading: boolean;
  statusNotice: string | null;
  securityLabels: Record<AuthClassification, string>;
  onRefreshGenerate: () => void;
  onDownloadHtml: () => void;
  onDownloadMarkdown: () => void;
  onDownloadCsv: () => void;
  onDownloadJson: () => void;
  onPrintPdf: () => void;
}

function playStepperTick(
  audioCtxRef: React.MutableRefObject<AudioContext | null>,
  isStamp = false
) {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new Ctor();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (isStamp) {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else {
      osc.type = "square";
      osc.frequency.setValueAtTime(420 + Math.random() * 140, now);
      gain.gain.setValueAtTime(0.015, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.02);
    }
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export function PrinterReportStage({
  reportSummary,
  sortedAps,
  reportTitle,
  onChangeTitle,
  isLoading,
  statusNotice,
  securityLabels,
  onRefreshGenerate,
  onDownloadHtml,
  onDownloadMarkdown,
  onDownloadCsv,
  onDownloadJson,
  onPrintPdf,
}: PrinterReportStageProps) {
  const [paperStock, setPaperStock] = React.useState<PaperStockMode>("ARCHIVAL");
  const [fastFeed, setFastFeed] = React.useState(false);
  const [soundEnabled, setSoundEnabled] = React.useState(false);
  const [printProgress, setPrintProgress] = React.useState(1); // 0..1
  const [isPrinting, setIsPrinting] = React.useState(false);
  const [stampReady, setStampReady] = React.useState(false);
  const [isTorn, setIsTorn] = React.useState(false);
  const [measuredHeight, setMeasuredHeight] = React.useState(1200);

  const paperInnerRef = React.useRef<HTMLDivElement>(null);
  const timerRef = React.useRef<number | null>(null);
  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const initialPlayedRef = React.useRef(false);

  // Measure sheet height cleanly when data or paper style updates
  React.useLayoutEffect(() => {
    if (paperInnerRef.current) {
      setMeasuredHeight(Math.max(420, paperInnerRef.current.scrollHeight));
    }
  }, [sortedAps.length, reportSummary.findings.length, paperStock, reportTitle]);

  const stopFeedTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      stopFeedTimer();
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [stopFeedTimer]);

  const startFeedAnimation = React.useCallback(
    (allowSound: boolean) => {
      stopFeedTimer();
      setIsTorn(false);
      setStampReady(false);
      setPrintProgress(0.02);
      setIsPrinting(true);

      const durationMs = fastFeed ? 1150 : 3200;
      const tickMs = fastFeed ? 35 : 65; // Stepped mechanical stepper ticks
      const startedAt = performance.now();

      timerRef.current = window.setInterval(() => {
        const elapsed = performance.now() - startedAt;
        const linear = Math.min(1, elapsed / durationMs);
        // Subtle ease-out mechanical stepper curve
        const eased = 1 - Math.pow(1 - linear, 1.35);
        setPrintProgress(eased);

        if (allowSound && linear < 1) {
          playStepperTick(audioCtxRef, false);
        }

        if (linear >= 1) {
          stopFeedTimer();
          setPrintProgress(1);
          setIsPrinting(false);
          setStampReady(true);
          if (allowSound) {
            playStepperTick(audioCtxRef, true);
          }
        }
      }, tickMs);
    },
    [fastFeed, stopFeedTimer]
  );

  // Trigger one crisp initial print ejection once telemetry finishes loading
  React.useEffect(() => {
    if (!isLoading && !initialPlayedRef.current) {
      initialPlayedRef.current = true;
      startFeedAnimation(false);
    }
  }, [isLoading, startFeedAnimation]);

  const handleTriggerPrint = () => {
    onRefreshGenerate();
    startFeedAnimation(soundEnabled);
  };

  const handleTearSheet = () => {
    if (isPrinting) return;
    setIsTorn((prev) => !prev);
    if (soundEnabled) {
      playStepperTick(audioCtxRef, true);
    }
  };

  const rssiBuckets = React.useMemo(() => {
    const counts = [
      { label: "> -50 dBm", sub: "Close / Strong", count: 0, color: "#E0531F" },
      { label: "-65..-50", sub: "Optimal Floor", count: 0, color: "#2B5B44" },
      { label: "-80..-66", sub: "Peripheral", count: 0, color: "#B87B14" },
      { label: "< -80 dBm", sub: "Edge / Weak", count: 0, color: "#64748B" },
    ];
    for (const ap of sortedAps) {
      if (ap.peak_rssi === null) continue;
      if (ap.peak_rssi > -50) counts[0].count++;
      else if (ap.peak_rssi >= -65) counts[1].count++;
      else if (ap.peak_rssi >= -80) counts[2].count++;
      else counts[3].count++;
    }
    const maxCount = Math.max(1, ...counts.map((c) => c.count));
    return counts.map((c) => ({
      ...c,
      pct: Math.round((c.count / maxCount) * 100),
    }));
  }, [sortedAps]);

  const totalSecurityCount = Math.max(1, reportSummary.uniqueBssids);
  const progressPct = Math.round(printProgress * 100);
  const filledBlocks = Math.round((progressPct / 100) * 14);
  const lcdProgressBar = `${"█".repeat(filledBlocks)}${"░".repeat(
    Math.max(0, 14 - filledBlocks)
  )}`;

  const totalGpsCount =
    reportSummary.gpsCoverage.validGpsObservations +
    reportSummary.gpsCoverage.missingGpsObservations;
  const gpsPct =
    totalGpsCount > 0
      ? Math.round(
          (reportSummary.gpsCoverage.validGpsObservations / totalGpsCount) * 100
        )
      : 0;

  // Deterministic serial barcode widths from report metrics
  const barcodeBars = React.useMemo(() => {
    const seed =
      reportSummary.uniqueBssids * 17 +
      reportSummary.observationCount * 7 +
      reportSummary.importFilesCount * 31;
    return Array.from({ length: 34 }, (_, idx) => {
      const h = ((seed + idx * 13) % 3) + 1;
      return h;
    });
  }, [
    reportSummary.uniqueBssids,
    reportSummary.observationCount,
    reportSummary.importFilesCount,
  ]);

  const isBlueprint = paperStock === "BLUEPRINT";
  const isFanfold = paperStock === "FANFOLD";

  const sheetSurfaceClass = isBlueprint
    ? "blueprint-grid text-[#E2F1FF] border-[#1D4E89]"
    : isFanfold
    ? "bg-[#FFFFFF] fanfold-greenbar text-[#121417] border-[#D4D6CE]"
    : "bg-[#FCFBF7] text-[#141619] border-[#DCD7CA]";

  const sheetMutedText = isBlueprint ? "text-[#93C5FD]" : "text-[#5A5E66]";
  const sheetRuleBorder = isBlueprint
    ? "border-[#1E4F86]"
    : "border-[#DCD8CD]";
  const sheetCardBg = isBlueprint
    ? "bg-[#081F37]/80 border-[#1E4F86]"
    : "bg-[#F3F1EA] border-[#DCD8CD]";

  const lcdStatusLine = isPrinting
    ? `PRINTING LINE ${Math.max(
        1,
        Math.round(printProgress * (sortedAps.length + 36))
      )}/${sortedAps.length + 36}`
    : isTorn
    ? "SHEET DETACHED // READY TO REPRINT"
    : sortedAps.length === 0
    ? "STANDBY // UPLOAD SCAN TO PRINT"
    : "COMPLETE // EJECTED TO TRAY";

  return (
    <div className="space-y-0 max-w-5xl mx-auto">
      {/* ============================================================
          HARDWARE PLOTTER CHASSIS (Hidden during actual OS print)
         ============================================================ */}
      <section
        aria-label="Ghost Plotter Hardware Control Deck"
        className="no-print relative z-20 rounded-t-md border border-[#2C313A] bg-[#171A20] text-[#E6E8EC] shadow-[0_18px_40px_rgba(0,0,0,0.35)]"
      >
        {/* Top Industrial Lid & Ventilation Louvers */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-[#252A33] bg-gradient-to-b from-[#232730] to-[#1A1D24] flex flex-wrap items-center justify-between gap-3 rounded-t-md">
          <div className="flex items-center gap-3">
            {/* Corner Screw + Unit Tag */}
            <div className="w-2.5 h-2.5 rounded-full bg-[#3A404D] border border-[#12151A] shadow-inner" />
            <div>
              <div className="font-mono text-[10px] tracking-[0.18em] text-[#F05E29] uppercase font-semibold">
                GHOST-PLOTTER MK.IV // FIELD AUDIT PRINTER
              </div>
              <div className="font-mono text-[10px] text-[#8E95A2]">
                300 DPI CONTINUOUS LASER-THERMAL UNIT · PSCMR TELEMETRY BAY
              </div>
            </div>
          </div>

          {/* Hardware LED Bank + Cooling Louvers */}
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3 font-mono text-[9px] tracking-widest text-[#9AA1AE]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                PWR
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    sortedAps.length > 0
                      ? "bg-amber-400 shadow-[0_0_6px_#fbbf24]"
                      : "bg-[#383E4A]"
                  }`}
                />
                DATA
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isPrinting
                      ? "bg-[#F05E29] shadow-[0_0_8px_#F05E29] animate-ping"
                      : "bg-[#383E4A]"
                  }`}
                />
                FEED
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    !isPrinting && printProgress >= 1
                      ? "bg-emerald-400 shadow-[0_0_6px_#34d399]"
                      : "bg-[#383E4A]"
                  }`}
                />
                RDY
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, idx) => (
                <span
                  key={idx}
                  className="w-1 h-4 bg-[#0D1014] border-r border-white/10 rounded-full"
                />
              ))}
            </div>
          </div>
        </div>

        {/* Main Front Panel: LCD Display + Mechanical Controls + Export Bay */}
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Backlit Dot-Matrix LCD Screen */}
          <div className="lg:col-span-5 border-2 border-[#2A303A] bg-[#0B1712] p-3.5 rounded-sm shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)] flex flex-col justify-between gap-2 font-mono">
            <div className="flex items-center justify-between text-[10px] text-[#34D399]/80">
              <span>LCD // {paperStock} STOCK</span>
              <span className="tabular-nums">
                {reportSummary.uniqueBssids} APs · {reportSummary.observationCount}{" "}
                SCANS
              </span>
            </div>
            <div className="text-xs sm:text-sm font-semibold text-[#6EE7B7] tracking-wide truncate">
              {lcdStatusLine}
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#34D399] tabular-nums pt-1 border-t border-[#1D3A2D]">
              <span>[{lcdProgressBar}]</span>
              <span>{progressPct}%</span>
            </div>
          </div>

          {/* Physical Actuator Buttons & Paper Media Switches */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-7">
                <label
                  htmlFor="reportTitle"
                  className="block font-mono text-[9px] tracking-[0.14em] uppercase text-[#9AA1AE] mb-1"
                >
                  AUDIT SHEET HEADER TITLE
                </label>
                <input
                  id="reportTitle"
                  type="text"
                  value={reportTitle}
                  onChange={(e) => onChangeTitle(e.target.value)}
                  className="w-full h-9 px-3 bg-[#0E1116] border border-[#2F3642] text-xs font-mono text-[#F3F4F6] focus:outline-none focus:border-[#F05E29]"
                />
              </div>

              <div className="sm:col-span-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerPrint}
                  className="flex-1 h-9 px-3.5 bg-[#F05E29] hover:bg-[#e15320] active:translate-y-[1px] text-white font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-2 shadow-[0_2px_0_#9a3412] transition-all"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isPrinting ? "animate-spin" : ""}`}
                  />
                  <span>
                    {isPrinting
                      ? "Printing..."
                      : printProgress >= 1
                      ? "Reprint Sheet"
                      : "Print Sheet"}
                  </span>
                </button>
              </div>
            </div>

            {/* Paper Stock, Speed, Sound, Tear Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#252A33]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[9px] uppercase tracking-wider text-[#8E95A2] mr-1">
                  PAPER:
                </span>
                {(
                  [
                    { id: "ARCHIVAL", label: "Archival A4" },
                    { id: "FANFOLD", label: "Fanfold Matrix" },
                    { id: "BLUEPRINT", label: "Blueprint" },
                  ] as Array<{ id: PaperStockMode; label: string }>
                ).map((stock) => (
                  <button
                    key={stock.id}
                    type="button"
                    onClick={() => setPaperStock(stock.id)}
                    className={`h-7 px-2 border font-mono text-[10px] uppercase transition-colors ${
                      paperStock === stock.id
                        ? "border-[#F05E29] bg-[#F05E29]/15 text-[#FF8A5C]"
                        : "border-[#2D333E] bg-[#111419] text-[#9AA1AE] hover:text-white"
                    }`}
                  >
                    {stock.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFastFeed((v) => !v)}
                  className={`h-7 px-2 border font-mono text-[10px] uppercase inline-flex items-center gap-1 transition-colors ${
                    fastFeed
                      ? "border-amber-400/60 bg-amber-400/15 text-amber-300"
                      : "border-[#2D333E] bg-[#111419] text-[#9AA1AE] hover:text-white"
                  }`}
                  title="Toggle paper feed speed"
                >
                  <Zap className="w-3 h-3" />
                  <span>{fastFeed ? "Turbo" : "1x Feed"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className={`h-7 px-2 border font-mono text-[10px] uppercase inline-flex items-center gap-1 transition-colors ${
                    soundEnabled
                      ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-300"
                      : "border-[#2D333E] bg-[#111419] text-[#9AA1AE] hover:text-white"
                  }`}
                  title="Toggle mechanical stepper clicks during printing"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3 h-3" />
                  ) : (
                    <VolumeX className="w-3 h-3" />
                  )}
                  <span>SFX</span>
                </button>

                <button
                  type="button"
                  onClick={handleTearSheet}
                  disabled={isPrinting}
                  className={`h-7 px-2.5 border font-mono text-[10px] uppercase inline-flex items-center gap-1 transition-colors disabled:opacity-40 ${
                    isTorn
                      ? "border-[#F05E29] bg-[#F05E29]/20 text-[#FF8A5C]"
                      : "border-[#2D333E] bg-[#111419] text-[#D1D5DB] hover:border-[#F05E29]"
                  }`}
                  title="Tear off printed sheet from tractor rollers"
                >
                  <Scissors className="w-3 h-3" />
                  <span>{isTorn ? "Re-Feed" : "Tear Off"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Export Format Bar */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-[#252A33] bg-[#12151A] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[9px] uppercase tracking-wider text-[#8E95A2] mr-1">
              EXPORT BAY:
            </span>
            <button
              type="button"
              onClick={onDownloadHtml}
              disabled={sortedAps.length === 0}
              className="h-7 px-2.5 border border-[#2D333E] bg-[#1A1E25] text-[10px] font-mono uppercase inline-flex items-center gap-1.5 text-[#E5E7EB] hover:border-[#F05E29] disabled:opacity-40"
            >
              <FileCode2 className="w-3 h-3 text-[#F05E29]" />
              HTML
            </button>
            <button
              type="button"
              onClick={onDownloadMarkdown}
              disabled={sortedAps.length === 0}
              className="h-7 px-2.5 border border-[#2D333E] bg-[#1A1E25] text-[10px] font-mono uppercase inline-flex items-center gap-1.5 text-[#E5E7EB] hover:border-[#F05E29] disabled:opacity-40"
            >
              <FileText className="w-3 h-3 text-[#F05E29]" />
              Markdown
            </button>
            <button
              type="button"
              onClick={onDownloadCsv}
              disabled={sortedAps.length === 0}
              className="h-7 px-2.5 border border-[#2D333E] bg-[#1A1E25] text-[10px] font-mono uppercase inline-flex items-center gap-1.5 text-[#E5E7EB] hover:border-[#F05E29] disabled:opacity-40"
            >
              <Download className="w-3 h-3 text-[#F05E29]" />
              CSV
            </button>
            <button
              type="button"
              onClick={onDownloadJson}
              disabled={sortedAps.length === 0}
              className="h-7 px-2.5 border border-[#2D333E] bg-[#1A1E25] text-[10px] font-mono uppercase inline-flex items-center gap-1.5 text-[#E5E7EB] hover:border-[#F05E29] disabled:opacity-40"
            >
              <Download className="w-3 h-3 text-[#F05E29]" />
              JSON
            </button>
            <button
              type="button"
              onClick={onPrintPdf}
              disabled={sortedAps.length === 0}
              className="h-7 px-2.5 border border-[#F05E29]/60 bg-[#F05E29]/15 text-[10px] font-mono uppercase inline-flex items-center gap-1.5 text-[#FF9B75] hover:bg-[#F05E29]/25 disabled:opacity-40"
            >
              <Printer className="w-3 h-3" />
              Print / Save PDF
            </button>
          </div>

          {statusNotice && (
            <div className="inline-flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span>{statusNotice}</span>
            </div>
          )}
        </div>

        {/* RECESSED PAPER EXIT SLOT WITH ROLLERS & MOVING PRINT HEAD */}
        <div className="relative h-8 bg-[#090B0E] border-t border-black flex items-center px-4 sm:px-8 overflow-hidden shadow-[inset_0_8px_14px_rgba(0,0,0,0.95)]">
          {/* Left & Right Rubber Feed Rollers */}
          <div
            className={`w-8 h-3.5 rounded-sm bg-[#272B33] border border-white/10 shrink-0 ${
              isPrinting ? "printer-roller-active" : ""
            }`}
          />
          {/* Paper Chute Opening */}
          <div className="relative flex-1 mx-3 h-3 bg-[#030406] border-y border-white/10 overflow-hidden">
            {isPrinting && (
              <div className="w-full h-full relative">
                <div className="printer-head-sweep w-14 h-full bg-gradient-to-r from-transparent via-[#F05E29] to-transparent shadow-[0_0_12px_#F05E29]" />
              </div>
            )}
          </div>
          <div
            className={`w-8 h-3.5 rounded-sm bg-[#272B33] border border-white/10 shrink-0 ${
              isPrinting ? "printer-roller-active" : ""
            }`}
          />
          {/* Steel Paper Bail Lip */}
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#2D333E] via-[#6B7280] to-[#2D333E] opacity-70" />
        </div>
      </section>

      {/* ============================================================
          EJECTING PHYSICAL PAPER BAY
         ============================================================ */}
      <div
        className={`relative px-2 sm:px-8 transition-transform duration-500 ${
          isTorn ? "translate-y-7 pt-2" : "translate-y-0"
        }`}
      >
        {/* Top drop-shadow from printer slot lip onto paper */}
        {!isTorn && (
          <div
            aria-hidden="true"
            className="no-print pointer-events-none h-5 bg-gradient-to-b from-black/55 to-transparent -mb-5 relative z-10 mx-1"
          />
        )}

        {/* Clipped feed aperture revealing the emerging sheet */}
        <div
          style={
            isPrinting
              ? {
                  maxHeight: `${Math.max(
                    36,
                    Math.round(measuredHeight * printProgress)
                  )}px`,
                }
              : undefined
          }
          className={`relative transition-[max-height] duration-75 ease-linear ${
            isPrinting ? "overflow-hidden" : "overflow-visible"
          }`}
        >
          {/* Active Thermal Scan-Line on the Bottom Edge While Printing */}
          {isPrinting && (
            <div
              aria-hidden="true"
              className="no-print pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1 bg-gradient-to-r from-[#F05E29]/30 via-[#F05E29] to-[#F05E29]/30 shadow-[0_0_12px_#F05E29]"
            />
          )}

          {/* ACTUAL PAPER SHEET */}
          <article
            ref={paperInnerRef}
            className={`printer-paper-sheet relative border-x border-b shadow-[0_24px_48px_rgba(0,0,0,0.28)] ${sheetSurfaceClass} ${
              isTorn ? "paper-tear-edge border-t" : ""
            }`}
          >
            {/* Optional Left/Right Tractor-Feed Sprocket Strips for FANFOLD mode */}
            {isFanfold && (
              <>
                <div
                  aria-hidden="true"
                  className="no-print pointer-events-none absolute top-0 bottom-0 left-0 w-6 border-r border-dashed border-[#CBD5E1] bg-[#F8FAFC] fanfold-perforations"
                />
                <div
                  aria-hidden="true"
                  className="no-print pointer-events-none absolute top-0 bottom-0 right-0 w-6 border-l border-dashed border-[#CBD5E1] bg-[#F8FAFC] fanfold-perforations"
                />
              </>
            )}

            <div
              className={`p-5 sm:p-8 space-y-6 font-mono text-xs ${
                isFanfold ? "sm:px-11 px-8" : ""
              }`}
            >
              {/* Sheet Header + Barcode + Rubber Audit Stamp */}
              <div
                className={`relative flex flex-col md:flex-row md:items-start justify-between gap-4 border-b-2 pb-5 ${sheetRuleBorder}`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] tracking-[0.16em] uppercase">
                    <span className="px-1.5 py-0.5 bg-[#F05E29] text-white font-semibold">
                      PSCMR CET // RF DOSSIER
                    </span>
                    <span className={sheetMutedText}>
                      REF: 16.5237°N, 80.6136°E
                    </span>
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight pt-1">
                    {reportSummary.title}
                  </h1>
                  <div className={`text-[11px] ${sheetMutedText}`}>
                    {reportSummary.generatedAt
                      ? `PRINTED ${new Date(
                          reportSummary.generatedAt
                        ).toLocaleString()}`
                      : "PREPARING DOSSIER..."}{" "}
                    · {reportSummary.importFilesCount} SOURCE FILE
                    {reportSummary.importFilesCount === 1 ? "" : "S"}
                  </div>
                </div>

                {/* Barcode Strip + Certified Ink Stamp */}
                <div className="flex items-start gap-4 shrink-0">
                  <div className="space-y-1 text-right">
                    <div
                      className="flex items-end justify-end gap-[2px] h-8"
                      aria-hidden="true"
                    >
                      {barcodeBars.map((w, idx) => (
                        <span
                          key={idx}
                          style={{ width: `${w}px` }}
                          className={`h-full ${
                            idx % 2 === 0
                              ? isBlueprint
                                ? "bg-[#E2F1FF]"
                                : "bg-[#141619]"
                              : "bg-transparent"
                          }`}
                        />
                      ))}
                    </div>
                    <div
                      className={`text-[9px] tracking-[0.2em] ${sheetMutedText}`}
                    >
                      GH-{String(reportSummary.uniqueBssids).padStart(3, "0")}-
                      {String(reportSummary.observationCount).padStart(4, "0")}
                    </div>
                  </div>
                </div>

                {/* Certified Stamp Slams In After Ejection Completes */}
                {stampReady && sortedAps.length > 0 && (
                  <div
                    className={`printer-stamp-slam pointer-events-none select-none hidden sm:flex flex-col items-center justify-center px-3 py-1.5 border-2 rounded-sm md:absolute md:right-48 md:top-1 ${
                      isBlueprint
                        ? "border-cyan-300 text-cyan-200 bg-[#0B2642]/60"
                        : "border-[#B82824] text-[#B82824] bg-[#FCFBF7]/80"
                    }`}
                  >
                    <span className="text-[9px] font-bold tracking-[0.2em] uppercase">
                      VERIFIED AUDIT
                    </span>
                    <span className="text-[8px] tracking-widest uppercase">
                      {reportSummary.authDistribution.OPEN > 0
                        ? `${reportSummary.authDistribution.OPEN} OPEN EXPOSURES`
                        : "CLEAN POSTURE"}
                    </span>
                  </div>
                )}
              </div>

              {/* Empty State Notice Inside Paper */}
              {!isLoading && sortedAps.length === 0 && (
                <div className={`border p-6 text-center space-y-3 ${sheetCardBg}`}>
                  <div className="text-[11px] uppercase tracking-widest font-semibold">
                    NO WI-FI SCAN DATA QUEUED FOR THIS REPORT
                  </div>
                  <p className={`max-w-md mx-auto ${sheetMutedText}`}>
                    Upload a GhostESP or WiGLE CSV scan (or load the campus scan
                    on the 3D Map) to populate this printable security dossier.
                  </p>
                  <Link
                    href="/upload"
                    className="no-print h-9 px-4 bg-[#F05E29] text-white text-xs uppercase inline-flex items-center gap-2 hover:opacity-90"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Go to Upload Page</span>
                  </Link>
                </div>
              )}

              {/* Executive KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`border p-3 ${sheetCardBg}`}>
                  <div className={`text-[9px] tracking-[0.14em] ${sheetMutedText}`}>
                    WORKSPACE
                  </div>
                  <div className="font-semibold truncate mt-1">
                    {reportSummary.workspaceName}
                  </div>
                </div>
                <div className={`border p-3 ${sheetCardBg}`}>
                  <div className={`text-[9px] tracking-[0.14em] ${sheetMutedText}`}>
                    SURVEY SCOPE
                  </div>
                  <div className="font-semibold truncate mt-1">
                    {reportSummary.surveyScope}
                  </div>
                </div>
                <div className={`border p-3 ${sheetCardBg}`}>
                  <div className={`text-[9px] tracking-[0.14em] ${sheetMutedText}`}>
                    TOTAL SCANS
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-0.5">
                    {reportSummary.observationCount}
                  </div>
                </div>
                <div className={`border p-3 ${sheetCardBg}`}>
                  <div className={`text-[9px] tracking-[0.14em] ${sheetMutedText}`}>
                    UNIQUE NETWORKS
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-0.5 text-[#F05E29]">
                    {reportSummary.uniqueBssids}
                  </div>
                </div>
              </div>

              {/* Embedded Visual Security Bar + RSSI Signal Histogram */}
              <div
                className={`border-t pt-5 grid grid-cols-1 md:grid-cols-2 gap-6 ${sheetRuleBorder}`}
              >
                {/* Security Mix Bar */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-[0.14em] uppercase">
                      SECURITY POSTURE MIX
                    </span>
                    <span className={`text-[10px] ${sheetMutedText}`}>
                      GPS LOCK: {gpsPct}%
                    </span>
                  </div>

                  <div className="h-3.5 w-full flex overflow-hidden border border-current/20">
                    {reportSummary.authDistribution.PROTECTED > 0 && (
                      <div
                        style={{
                          width: `${
                            (reportSummary.authDistribution.PROTECTED /
                              totalSecurityCount) *
                            100
                          }%`,
                        }}
                        className="bg-[#2B5B44]"
                        title={`Protected: ${reportSummary.authDistribution.PROTECTED}`}
                      />
                    )}
                    {reportSummary.authDistribution.ENHANCED_OPEN > 0 && (
                      <div
                        style={{
                          width: `${
                            (reportSummary.authDistribution.ENHANCED_OPEN /
                              totalSecurityCount) *
                            100
                          }%`,
                        }}
                        className="bg-[#B87B14]"
                        title={`OWE: ${reportSummary.authDistribution.ENHANCED_OPEN}`}
                      />
                    )}
                    {reportSummary.authDistribution.OPEN > 0 && (
                      <div
                        style={{
                          width: `${
                            (reportSummary.authDistribution.OPEN /
                              totalSecurityCount) *
                            100
                          }%`,
                        }}
                        className="bg-[#B82824]"
                        title={`Open: ${reportSummary.authDistribution.OPEN}`}
                      />
                    )}
                    {reportSummary.authDistribution.UNKNOWN > 0 && (
                      <div
                        style={{
                          width: `${
                            (reportSummary.authDistribution.UNKNOWN /
                              totalSecurityCount) *
                            100
                          }%`,
                        }}
                        className="bg-[#64748B]"
                        title={`Unknown: ${reportSummary.authDistribution.UNKNOWN}`}
                      />
                    )}
                  </div>

                  <ul className="space-y-1.5 text-[11px]">
                    <li className="flex justify-between">
                      <span className={sheetMutedText}>
                        Password Protected (WPA2/WPA3)
                      </span>
                      <strong className="tabular-nums">
                        {reportSummary.authDistribution.PROTECTED}
                      </strong>
                    </li>
                    <li className="flex justify-between">
                      <span className={sheetMutedText}>Enhanced Open (OWE)</span>
                      <strong className="tabular-nums">
                        {reportSummary.authDistribution.ENHANCED_OPEN}
                      </strong>
                    </li>
                    <li className="flex justify-between">
                      <span className={sheetMutedText}>
                        Open (No Password)
                      </span>
                      <strong className="tabular-nums text-[#E03A34]">
                        {reportSummary.authDistribution.OPEN}
                      </strong>
                    </li>
                    <li className="flex justify-between">
                      <span className={sheetMutedText}>
                        Average GPS Accuracy
                      </span>
                      <strong className="tabular-nums">
                        {reportSummary.gpsCoverage.meanAccuracyMeters
                          ? `±${reportSummary.gpsCoverage.meanAccuracyMeters}m`
                          : "Unavailable"}
                      </strong>
                    </li>
                  </ul>
                </div>

                {/* Signal Strength Distribution */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-[0.14em] uppercase">
                      PEAK RSSI SIGNAL HISTOGRAM
                    </span>
                    <span className={`text-[10px] ${sheetMutedText}`}>
                      {reportSummary.gpsCoverage.validGpsObservations} GPS ROWS
                    </span>
                  </div>

                  <div className="space-y-2">
                    {rssiBuckets.map((bucket) => (
                      <div key={bucket.label} className="space-y-0.5">
                        <div className="flex justify-between text-[10px]">
                          <span>
                            {bucket.label}{" "}
                            <span className={sheetMutedText}>
                              ({bucket.sub})
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums">
                            {bucket.count}
                          </span>
                        </div>
                        <div className="h-2 w-full bg-current/10 overflow-hidden">
                          <div
                            style={{
                              width: `${bucket.count > 0 ? Math.max(6, bucket.pct) : 0}%`,
                              backgroundColor: bucket.color,
                            }}
                            className="h-full transition-all duration-300"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Plain-English Findings */}
              {reportSummary.findings.length > 0 && (
                <div className={`border-t pt-4 space-y-2 ${sheetRuleBorder}`}>
                  <div className="text-[10px] font-bold tracking-[0.14em] uppercase">
                    AUDIT FINDINGS &amp; RISK TELEMETRY
                  </div>
                  <div className="space-y-2">
                    {reportSummary.findings.map((f, idx) => (
                      <div
                        key={idx}
                        className={`border p-2.5 text-[11px] ${
                          f.severity === "alert"
                            ? isBlueprint
                              ? "border-rose-400/70 bg-rose-500/15 text-rose-200"
                              : "border-[#B82824]/60 bg-[#B82824]/10 text-[#991B1B]"
                            : f.severity === "warn"
                            ? isBlueprint
                              ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                              : "border-[#B87B14]/60 bg-[#B87B14]/10 text-[#854D0E]"
                            : isBlueprint
                            ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-200"
                            : "border-[#2B5B44]/60 bg-[#2B5B44]/10 text-[#14532D]"
                        }`}
                      >
                        {f.text}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Scanned Networks Ledger Table */}
              {sortedAps.length > 0 && (
                <div className={`border-t pt-4 space-y-2 ${sheetRuleBorder}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-[0.14em] uppercase">
                      SCANNED WI-FI NETWORK LEDGER ({sortedAps.length})
                    </span>
                    <span className={`text-[10px] ${sheetMutedText}`}>
                      SORTED BY EXPOSURE PRIORITY
                    </span>
                  </div>

                  <div className={`overflow-x-auto border ${sheetRuleBorder}`}>
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr
                          className={`border-b ${sheetRuleBorder} ${
                            isBlueprint
                              ? "bg-[#081F37]"
                              : "bg-[#EFECE3] text-[#3F4247]"
                          }`}
                        >
                          <th className="py-2 px-3 font-semibold">
                            WI-FI NAME (SSID)
                          </th>
                          <th className="py-2 px-3 font-semibold">
                            MAC (BSSID)
                          </th>
                          <th className="py-2 px-3 font-semibold">SECURITY</th>
                          <th className="py-2 px-3 font-semibold text-right">
                            PEAK dBm
                          </th>
                          <th className="py-2 px-3 font-semibold text-right">
                            SCANS
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedAps.slice(0, 100).map((ap) => (
                          <tr
                            key={ap.id}
                            className={`border-b last:border-b-0 ${sheetRuleBorder}`}
                          >
                            <td className="py-1.5 px-3 font-medium">
                              {ap.is_hidden_ssid
                                ? "<Hidden>"
                                : ap.primary_ssid ?? "—"}
                            </td>
                            <td
                              className={`py-1.5 px-3 tabular-nums ${sheetMutedText}`}
                            >
                              {ap.bssid}
                            </td>
                            <td className="py-1.5 px-3">
                              <span
                                className={
                                  ap.auth_classification === "OPEN"
                                    ? isBlueprint
                                      ? "text-rose-300 font-semibold"
                                      : "text-[#DC2626] font-semibold"
                                    : ap.auth_classification === "ENHANCED_OPEN"
                                    ? isBlueprint
                                      ? "text-amber-300"
                                      : "text-[#D97706]"
                                    : ""
                                }
                              >
                                {securityLabels[ap.auth_classification]}
                              </span>
                            </td>
                            <td className="py-1.5 px-3 text-right tabular-nums">
                              {ap.peak_rssi !== null
                                ? `${ap.peak_rssi} dBm`
                                : "—"}
                            </td>
                            <td className="py-1.5 px-3 text-right tabular-nums">
                              {ap.observation_count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Sheet Footer & End-of-Sheet Tear Cut Line */}
              <div
                className={`border-t pt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] ${sheetRuleBorder} ${sheetMutedText}`}
              >
                <span>
                  GHOST INTEL FIELD AUDIT · GPS REFLECTS RECEIVER POSITION
                </span>
                <span>END OF SHEET // 01</span>
              </div>
            </div>
          </article>
        </div>

        {/* Bottom Physical Paper Deck Shadow */}
        <div
          aria-hidden="true"
          className="no-print h-3 mx-3 bg-gradient-to-b from-black/20 to-transparent"
        />
      </div>
    </div>
  );
}
