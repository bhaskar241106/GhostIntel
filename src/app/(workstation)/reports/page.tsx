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
  Upload,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";
import type { AuthClassification } from "@/types/intel";

const SECURITY_LABELS: Record<AuthClassification, string> = {
  OPEN: "Open (No Password)",
  ENHANCED_OPEN: "Enhanced Open (OWE)",
  PROTECTED: "Password Protected",
  UNKNOWN: "Unknown Security",
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function ReportsPage() {
  const { workspace, surveys, selectedSurveyId } = useWorkspace();
  const { accessPoints, observations, importFiles, isLoading } =
    useTelemetryData();

  const [reportTitle, setReportTitle] = React.useState(
    "Wi-Fi Security & Coverage Report"
  );
  const [generatedAt, setGeneratedAt] = React.useState<string | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    setGeneratedAt((prev) => prev ?? new Date().toISOString());
  }, []);

  const reportSummary = React.useMemo(() => {
    const timestamps = observations
      .map((o) => o.observed_at)
      .filter((t): t is string => Boolean(t))
      .sort();

    const validGps = observations.filter((o) => o.has_valid_gps);
    const accuracies = validGps
      .map((o) => o.accuracy_meters)
      .filter((a): a is number => a !== null && a > 0);

    const avgAccuracy =
      accuracies.length > 0
        ? (accuracies.reduce((s, a) => s + a, 0) / accuracies.length).toFixed(1)
        : null;

    const openAps = accessPoints.filter((a) => a.auth_classification === "OPEN");
    const enhancedOpenAps = accessPoints.filter(
      (a) => a.auth_classification === "ENHANCED_OPEN"
    );
    const protectedAps = accessPoints.filter(
      (a) => a.auth_classification === "PROTECTED"
    );
    const unknownAps = accessPoints.filter(
      (a) => a.auth_classification === "UNKNOWN"
    );
    const deprecatedAps = accessPoints.filter((a) => a.deprecated_crypto);
    const collisionAps = accessPoints.filter((a) => a.ssid_collision);

    const findings: Array<{ severity: "alert" | "warn" | "ok"; text: string }> =
      [];
    if (accessPoints.length > 0) {
      if (openAps.length > 0) {
        findings.push({
          severity: "alert",
          text: `${openAps.length} open Wi-Fi network${
            openAps.length > 1 ? "s" : ""
          } detected without password protection. Traffic on open networks can be read by nearby devices.`,
        });
      } else {
        findings.push({
          severity: "ok",
          text: "No completely unencrypted (Open) Wi-Fi networks were detected in this scan.",
        });
      }

      if (deprecatedAps.length > 0) {
        findings.push({
          severity: "warn",
          text: `${deprecatedAps.length} network${
            deprecatedAps.length > 1 ? "s use" : " uses"
          } older encryption (such as WEP or TKIP) that should be upgraded to WPA2/WPA3.`,
        });
      }

      if (collisionAps.length > 0) {
        findings.push({
          severity: "warn",
          text: `${collisionAps.length} access point${
            collisionAps.length > 1 ? "s share" : " shares"
          } the same Wi-Fi name (SSID) across multiple hardware addresses — common for mesh systems, or worth checking for lookalike hotspots.`,
        });
      }

      if (validGps.length === 0) {
        findings.push({
          severity: "warn",
          text: "No valid GPS coordinates were recorded in this dataset, so map pinning is unavailable for these records.",
        });
      }
    }

    return {
      title: reportTitle.trim() || "Wi-Fi Security & Coverage Report",
      generatedAt: generatedAt ?? "",
      workspaceName: workspace?.name ?? "Local Recon Workspace",
      surveyScope:
        selectedSurveyId === "all"
          ? `All Surveys (${surveys.length})`
          : surveys.find((s) => s.id === selectedSurveyId)?.name ??
            selectedSurveyId,
      observationCount: observations.length,
      uniqueBssids: accessPoints.length,
      authDistribution: {
        OPEN: openAps.length,
        ENHANCED_OPEN: enhancedOpenAps.length,
        PROTECTED: protectedAps.length,
        UNKNOWN: unknownAps.length,
      },
      deprecatedCount: deprecatedAps.length,
      collisionCount: collisionAps.length,
      findings,
      timeRange: {
        earliest: timestamps[0] ?? null,
        latest: timestamps[timestamps.length - 1] ?? null,
      },
      gpsCoverage: {
        validGpsObservations: validGps.length,
        missingGpsObservations: observations.length - validGps.length,
        meanAccuracyMeters: avgAccuracy,
      },
      importFilesCount: importFiles.length,
    };
  }, [
    workspace,
    surveys,
    selectedSurveyId,
    observations,
    accessPoints,
    importFiles,
    reportTitle,
    generatedAt,
  ]);

  const sortedAps = React.useMemo(
    () =>
      [...accessPoints].sort((a, b) => {
        const rank = (c: AuthClassification) =>
          c === "OPEN" ? 0 : c === "ENHANCED_OPEN" ? 1 : c === "UNKNOWN" ? 2 : 3;
        const diff = rank(a.auth_classification) - rank(b.auth_classification);
        return diff !== 0 ? diff : b.observation_count - a.observation_count;
      }),
    [accessPoints]
  );

  const handleGenerateReport = () => {
    const now = new Date().toISOString();
    setGeneratedAt(now);
    setStatusNotice(
      accessPoints.length > 0
        ? `Report generated (${accessPoints.length} networks, ${observations.length} scans). Choose any download format below.`
        : "Report refreshed — upload a Wi-Fi scan CSV first to populate network findings."
    );
  };

  const downloadJson = () => {
    const payload = {
      report: reportSummary,
      accessPoints: sortedAps,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    triggerDownload(blob, `ghost-intel-report-${Date.now()}.json`);
    setStatusNotice("Downloaded JSON report.");
  };

  const downloadCsv = () => {
    const headers = [
      "WiFi_Name_SSID",
      "Hardware_MAC_BSSID",
      "Security_Status",
      "Explanation",
      "RawAuthModes",
      "OutdatedSecurity",
      "Scans",
      "PeakSignal_dBm",
      "WeakestSignal_dBm",
      "AvgSignal_dBm",
      "Channels",
      "BestGPSAccuracy_m",
      "FirstSeen",
      "LastSeen",
    ];
    const rows = sortedAps.map((ap) =>
      [
        ap.is_hidden_ssid ? "<Hidden Network>" : ap.primary_ssid ?? "",
        ap.bssid,
        SECURITY_LABELS[ap.auth_classification],
        ap.classification_reason,
        (ap.raw_auth_modes ?? []).join(" | "),
        ap.deprecated_crypto ? "Yes" : "No",
        String(ap.observation_count),
        String(ap.peak_rssi ?? ""),
        String(ap.weakest_rssi ?? ""),
        String(ap.avg_rssi ?? ""),
        (ap.channels_observed ?? []).join(" | "),
        String(ap.best_accuracy_meters ?? ""),
        ap.first_seen ?? "",
        ap.last_seen ?? "",
      ]
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    triggerDownload(blob, `ghost-intel-networks-${Date.now()}.csv`);
    setStatusNotice("Downloaded CSV spreadsheet.");
  };

  const downloadMarkdown = () => {
    const lines: string[] = [
      `# ${reportSummary.title}`,
      "",
      `- **Generated:** ${
        reportSummary.generatedAt
          ? new Date(reportSummary.generatedAt).toLocaleString()
          : new Date().toLocaleString()
      }`,
      `- **Workspace:** ${reportSummary.workspaceName}`,
      `- **Survey Scope:** ${reportSummary.surveyScope}`,
      `- **Total Scans:** ${reportSummary.observationCount}`,
      `- **Unique Wi-Fi Networks:** ${reportSummary.uniqueBssids}`,
      "",
      "## Security Breakdown",
      `- **Password Protected:** ${reportSummary.authDistribution.PROTECTED}`,
      `- **Enhanced Open (OWE):** ${reportSummary.authDistribution.ENHANCED_OPEN}`,
      `- **Open (No Password):** ${reportSummary.authDistribution.OPEN}`,
      `- **Unknown Security:** ${reportSummary.authDistribution.UNKNOWN}`,
      "",
      "## Key Findings",
      ...reportSummary.findings.map((f) => `- ${f.text}`),
      "",
      "## Network Inventory",
      "| Wi-Fi Name (SSID) | MAC Address (BSSID) | Security | Peak Signal | Scans | Channels |",
      "|---|---|---|---|---|---|",
      ...sortedAps.map((ap) => {
        const esc = (v: string) => v.replace(/\|/g, "\\|");
        const ssid = esc(ap.is_hidden_ssid ? "<Hidden>" : ap.primary_ssid ?? "—");
        const auth = esc(SECURITY_LABELS[ap.auth_classification]);
        const chans = esc(ap.channels_observed?.join(", ") || "—");
        return `| ${ssid} | ${ap.bssid} | ${auth} | ${
          ap.peak_rssi !== null ? `${ap.peak_rssi} dBm` : "—"
        } | ${ap.observation_count} | ${chans} |`;
      }),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    triggerDownload(blob, `ghost-intel-report-${Date.now()}.md`);
    setStatusNotice("Downloaded Markdown (.md) report.");
  };

  const downloadHtml = () => {
    const tableRows = sortedAps
      .map(
        (ap) => `<tr>
          <td>${escapeHtml(
            ap.is_hidden_ssid ? "<Hidden>" : ap.primary_ssid ?? "—"
          )}</td>
          <td><code>${escapeHtml(ap.bssid)}</code></td>
          <td>${escapeHtml(SECURITY_LABELS[ap.auth_classification])}</td>
          <td>${ap.peak_rssi !== null ? `${ap.peak_rssi} dBm` : "—"}</td>
          <td>${ap.observation_count}</td>
          <td>${escapeHtml(ap.channels_observed?.join(", ") || "—")}</td>
        </tr>`
      )
      .join("");

    const findingsList = reportSummary.findings
      .map((f) => `<li>${escapeHtml(f.text)}</li>`)
      .join("");

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(reportSummary.title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #121314; background: #f8f7f4; margin: 0; padding: 32px; }
    .container { max-width: 960px; margin: 0 auto; background: #ffffff; border: 1px solid #dcdad2; padding: 32px; }
    h1 { margin: 0 0 8px; font-size: 24px; }
    .meta { color: #5a5c60; font-size: 13px; margin-bottom: 24px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
    .card { border: 1px solid #dcdad2; padding: 12px; background: #f3f2ed; }
    .card .lbl { font-size: 11px; color: #5a5c60; text-transform: uppercase; letter-spacing: 0.08em; }
    .card .val { font-size: 20px; font-weight: 600; margin-top: 4px; }
    h2 { font-size: 16px; margin: 24px 0 10px; border-bottom: 1px solid #e6e4dc; padding-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e6e4dc; }
    th { background: #f3f2ed; font-size: 11px; text-transform: uppercase; }
    ul { line-height: 1.6; padding-left: 20px; }
  </style>
</head>
<body>
  <div class="container">
    <h1>${escapeHtml(reportSummary.title)}</h1>
    <div class="meta">Generated ${escapeHtml(
      reportSummary.generatedAt
        ? new Date(reportSummary.generatedAt).toLocaleString()
        : new Date().toLocaleString()
    )} · Workspace: ${escapeHtml(
      reportSummary.workspaceName
    )} · Scope: ${escapeHtml(reportSummary.surveyScope)}</div>
    <div class="grid">
      <div class="card"><div class="lbl">Networks</div><div class="val">${
        reportSummary.uniqueBssids
      }</div></div>
      <div class="card"><div class="lbl">Total Scans</div><div class="val">${
        reportSummary.observationCount
      }</div></div>
      <div class="card"><div class="lbl">Protected</div><div class="val">${
        reportSummary.authDistribution.PROTECTED
      }</div></div>
      <div class="card"><div class="lbl">Open (No Password)</div><div class="val">${
        reportSummary.authDistribution.OPEN
      }</div></div>
    </div>
    <h2>Key Findings</h2>
    <ul>${findingsList || "<li>No findings recorded.</li>"}</ul>
    <h2>Scanned Networks (${sortedAps.length})</h2>
    <table>
      <thead>
        <tr><th>Wi-Fi Name</th><th>MAC Address</th><th>Security</th><th>Peak Signal</th><th>Scans</th><th>Channels</th></tr>
      </thead>
      <tbody>${tableRows}</tbody>
    </table>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    triggerDownload(blob, `ghost-intel-report-${Date.now()}.html`);
    setStatusNotice("Downloaded standalone HTML report.");
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header & Controls */}
      <div className="border border-border bg-surface p-5 space-y-4 print:border-none">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="cad-label text-telemetry">WI-FI SECURITY &amp; COVERAGE REPORTS</div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight mt-0.5">
              Generate &amp; Export Scan Reports
            </h1>
            <p className="text-xs font-mono text-text-secondary mt-1">
              Creates a clear, shareable summary from your uploaded Wi-Fi scan
              data.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerateReport}
            className="h-10 px-4 bg-telemetry text-white text-xs font-mono uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 active:translate-y-[0.5px] transition-all shrink-0 print:hidden"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Generate Report</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end print:hidden">
          <div className="md:col-span-5">
            <label htmlFor="reportTitle" className="cad-label block mb-1">
              REPORT TITLE
            </label>
            <input
              id="reportTitle"
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="w-full h-9 px-3 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
            />
          </div>

          <div className="md:col-span-7 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadHtml}
              disabled={accessPoints.length === 0}
              className="h-9 px-3 border border-border bg-bg text-xs font-mono uppercase inline-flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-40"
            >
              <FileCode2 className="w-3.5 h-3.5 text-telemetry" />
              HTML
            </button>
            <button
              type="button"
              onClick={downloadMarkdown}
              disabled={accessPoints.length === 0}
              className="h-9 px-3 border border-border bg-bg text-xs font-mono uppercase inline-flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-40"
            >
              <FileText className="w-3.5 h-3.5 text-telemetry" />
              Markdown
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              disabled={accessPoints.length === 0}
              className="h-9 px-3 border border-border bg-bg text-xs font-mono uppercase inline-flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-telemetry" />
              CSV
            </button>
            <button
              type="button"
              onClick={downloadJson}
              disabled={accessPoints.length === 0}
              className="h-9 px-3 border border-border bg-bg text-xs font-mono uppercase inline-flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5 text-telemetry" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={accessPoints.length === 0}
              className="h-9 px-3 border border-border bg-bg text-xs font-mono uppercase inline-flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-40"
            >
              <Printer className="w-3.5 h-3.5 text-telemetry" />
              Print / PDF
            </button>
          </div>
        </div>

        {statusNotice && (
          <div className="border border-protected bg-protected/10 px-3 py-2 text-xs font-mono text-protected flex items-center gap-2 print:hidden">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}
      </div>

      {/* Empty State */}
      {!isLoading && accessPoints.length === 0 && (
        <div className="border border-border bg-surface p-8 text-center space-y-3">
          <div className="cad-label">NO SCAN DATA TO REPORT YET</div>
          <p className="text-xs font-mono text-text-secondary max-w-md mx-auto">
            Upload a Wi-Fi scan CSV (or load the built-in demo scan) to generate
            network security findings and downloadable reports.
          </p>
          <Link
            href="/upload"
            className="h-9 px-4 bg-telemetry text-white text-xs font-mono uppercase inline-flex items-center gap-2 hover:opacity-90"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Go to Upload Page</span>
          </Link>
        </div>
      )}

      {/* Report Preview Document */}
      <div className="border border-border bg-surface p-6 space-y-6 text-xs font-mono">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-text-primary">
              {reportSummary.title}
            </h2>
            <div className="text-[11px] text-text-secondary mt-0.5">
              {reportSummary.generatedAt
                ? `Generated ${new Date(reportSummary.generatedAt).toLocaleString()}`
                : "Preparing report..."}
            </div>
          </div>
          <span className="text-[11px] text-text-muted">
            {reportSummary.importFilesCount} file
            {reportSummary.importFilesCount === 1 ? "" : "s"} included
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <ReportStat label="WORKSPACE" value={reportSummary.workspaceName} />
          <ReportStat label="SURVEY SCOPE" value={reportSummary.surveyScope} />
          <ReportStat
            label="TOTAL SCANS"
            value={String(reportSummary.observationCount)}
          />
          <ReportStat
            label="WI-FI NETWORKS"
            value={String(reportSummary.uniqueBssids)}
          />
        </div>

        <div className="border-t border-border pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="cad-label mb-2">SECURITY BREAKDOWN</div>
            <ul className="space-y-1.5 text-text-secondary">
              <li className="flex justify-between">
                <span>Password Protected (WPA2/WPA3):</span>
                <strong className="text-protected">
                  {reportSummary.authDistribution.PROTECTED}
                </strong>
              </li>
              <li className="flex justify-between">
                <span>Enhanced Open (OWE):</span>
                <strong className="text-unknown">
                  {reportSummary.authDistribution.ENHANCED_OPEN}
                </strong>
              </li>
              <li className="flex justify-between">
                <span>Open (No Password):</span>
                <strong className="text-exposure">
                  {reportSummary.authDistribution.OPEN}
                </strong>
              </li>
              <li className="flex justify-between">
                <span>Unknown Security:</span>
                <strong className="text-text-primary">
                  {reportSummary.authDistribution.UNKNOWN}
                </strong>
              </li>
            </ul>
          </div>
          <div>
            <div className="cad-label mb-2">GPS &amp; TIME COVERAGE</div>
            <ul className="space-y-1.5 text-text-secondary">
              <li className="flex justify-between">
                <span>Scans with GPS coordinates:</span>
                <strong className="text-text-primary">
                  {reportSummary.gpsCoverage.validGpsObservations}
                </strong>
              </li>
              <li className="flex justify-between">
                <span>Scans missing GPS:</span>
                <strong className="text-text-primary">
                  {reportSummary.gpsCoverage.missingGpsObservations}
                </strong>
              </li>
              <li className="flex justify-between">
                <span>Average GPS accuracy:</span>
                <strong className="text-text-primary">
                  {reportSummary.gpsCoverage.meanAccuracyMeters
                    ? `±${reportSummary.gpsCoverage.meanAccuracyMeters}m`
                    : "Unavailable"}
                </strong>
              </li>
              <li className="flex flex-col sm:flex-row sm:justify-between gap-1 sm:gap-3">
                <span className="whitespace-nowrap shrink-0">Scan window:</span>
                <strong className="text-text-primary sm:text-right">
                  {reportSummary.timeRange.earliest
                    ? `${new Date(
                        reportSummary.timeRange.earliest
                      ).toLocaleString()} → ${new Date(
                        reportSummary.timeRange.latest!
                      ).toLocaleString()}`
                    : "No timestamps"}
                </strong>
              </li>
            </ul>
          </div>
        </div>

        {/* Key Findings */}
        {reportSummary.findings.length > 0 && (
          <div className="border-t border-border pt-4 space-y-2">
            <div className="cad-label">PLAIN-ENGLISH SUMMARY &amp; FINDINGS</div>
            <div className="space-y-2">
              {reportSummary.findings.map((f, idx) => (
                <div
                  key={idx}
                  className={`border p-2.5 ${
                    f.severity === "alert"
                      ? "border-exposure bg-exposure/10 text-exposure"
                      : f.severity === "warn"
                      ? "border-unknown bg-unknown/10 text-unknown"
                      : "border-protected bg-protected/10 text-protected"
                  }`}
                >
                  {f.text}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Scanned Networks Preview Table */}
        {sortedAps.length > 0 && (
          <div className="border-t border-border pt-4 space-y-2">
            <div className="cad-label">
              SCANNED WI-FI NETWORKS ({sortedAps.length})
            </div>
            <div className="overflow-x-auto border border-border">
              <table className="w-full text-left border-collapse text-xs font-mono">
                <thead>
                  <tr className="border-b border-border bg-bg text-text-secondary">
                    <th className="py-2 px-3 font-medium">WI-FI NAME (SSID)</th>
                    <th className="py-2 px-3 font-medium">MAC (BSSID)</th>
                    <th className="py-2 px-3 font-medium">SECURITY</th>
                    <th className="py-2 px-3 font-medium text-right">
                      PEAK SIGNAL
                    </th>
                    <th className="py-2 px-3 font-medium text-right">SCANS</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAps.slice(0, 100).map((ap) => (
                    <tr
                      key={ap.id}
                      className="border-b border-border-subtle last:border-b-0"
                    >
                      <td className="py-2 px-3 text-text-primary">
                        {ap.is_hidden_ssid
                          ? "<Hidden>"
                          : ap.primary_ssid ?? "—"}
                      </td>
                      <td className="py-2 px-3 text-text-secondary tabular-nums">
                        {ap.bssid}
                      </td>
                      <td className="py-2 px-3">
                        {SECURITY_LABELS[ap.auth_classification]}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {ap.peak_rssi !== null ? `${ap.peak_rssi} dBm` : "—"}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums">
                        {ap.observation_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="border-t border-border pt-4 space-y-2 text-text-secondary leading-relaxed">
          <div className="cad-label">HOW TO READ THIS REPORT</div>
          <p>
            <strong className="text-text-primary">What this report shows:</strong>{" "}
            Nearby Wi-Fi network names, router MAC addresses, advertised
            security modes, signal strength at the scanner&apos;s location, and
            channel usage recorded during your scan.
          </p>
          <p>
            <strong className="text-text-primary">Important note:</strong>{" "}
            GPS coordinates reflect where the scanner stood when detecting a
            signal, not the exact physical location inside a building. Networks
            labeled <code>Unknown Security</code> only advertised basic beacon
            info without full encryption details.
          </p>
        </div>
      </div>
    </div>
  );
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ReportStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-border bg-bg p-3">
      <div className="cad-label">{label}</div>
      <div className="text-text-primary mt-1 truncate font-semibold" title={value}>
        {value}
      </div>
    </div>
  );
}
