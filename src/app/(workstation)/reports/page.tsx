"use client";

import * as React from "react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";
import { PrinterReportStage } from "@/components/reports/PrinterReportStage";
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
    <PrinterReportStage
      reportSummary={reportSummary}
      sortedAps={sortedAps}
      reportTitle={reportTitle}
      onChangeTitle={setReportTitle}
      isLoading={isLoading}
      statusNotice={statusNotice}
      securityLabels={SECURITY_LABELS}
      onRefreshGenerate={handleGenerateReport}
      onDownloadHtml={downloadHtml}
      onDownloadMarkdown={downloadMarkdown}
      onDownloadCsv={downloadCsv}
      onDownloadJson={downloadJson}
      onPrintPdf={() => window.print()}
    />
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
