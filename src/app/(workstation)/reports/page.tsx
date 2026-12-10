"use client";

import * as React from "react";
import { Download, Printer } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";

export default function ReportsPage() {
  const { workspace, surveys, selectedSurveyId } = useWorkspace();
  const { accessPoints, observations, importFiles } = useTelemetryData();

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

    return {
      generatedAt: new Date().toISOString(),
      workspaceName: workspace?.name ?? "Primary Recon Workspace",
      surveyScope:
        selectedSurveyId === "all"
          ? `All Surveys (${surveys.length})`
          : surveys.find((s) => s.id === selectedSurveyId)?.name ?? selectedSurveyId,
      observationCount: observations.length,
      uniqueBssids: accessPoints.length,
      authDistribution: {
        OPEN: accessPoints.filter((a) => a.auth_classification === "OPEN").length,
        ENHANCED_OPEN: accessPoints.filter(
          (a) => a.auth_classification === "ENHANCED_OPEN"
        ).length,
        PROTECTED: accessPoints.filter(
          (a) => a.auth_classification === "PROTECTED"
        ).length,
        UNKNOWN: accessPoints.filter((a) => a.auth_classification === "UNKNOWN")
          .length,
      },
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
  }, [workspace, surveys, selectedSurveyId, observations, accessPoints, importFiles]);

  const downloadJson = () => {
    const payload = {
      report: reportSummary,
      accessPoints,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    triggerDownload(blob, `ghost-intel-report-${Date.now()}.json`);
  };

  const downloadCsv = () => {
    const headers = [
      "BSSID",
      "PrimarySSID",
      "HiddenSSID",
      "AuthClassification",
      "ClassificationReason",
      "RawAuthModes",
      "DeprecatedCrypto",
      "ObservationCount",
      "PeakRSSI",
      "WeakestRSSI",
      "AvgRSSI",
      "Channels",
      "BestAccuracyMeters",
      "FirstSeen",
      "LastSeen",
    ];
    const rows = accessPoints.map((ap) =>
      [
        ap.bssid,
        ap.primary_ssid ?? "",
        String(ap.is_hidden_ssid),
        ap.auth_classification,
        ap.classification_reason,
        (ap.raw_auth_modes ?? []).join("|"),
        String(ap.deprecated_crypto),
        String(ap.observation_count),
        String(ap.peak_rssi ?? ""),
        String(ap.weakest_rssi ?? ""),
        String(ap.avg_rssi ?? ""),
        (ap.channels_observed ?? []).join("|"),
        String(ap.best_accuracy_meters ?? ""),
        ap.first_seen ?? "",
        ap.last_seen ?? "",
      ]
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(",")
    );

    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    triggerDownload(blob, `ghost-intel-bssids-${Date.now()}.csv`);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="border border-border bg-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:border-none">
        <div>
          <div className="cad-label">SYS.06 // INTELLIGENCE REPORTS</div>
          <h1 className="font-display text-xl font-semibold tracking-tight mt-0.5">
            AUDIT-GRADE WIRELESS POSTURE REPORT
          </h1>
          <p className="text-xs font-mono text-text-secondary mt-1">
            Grounded exclusively in persisted workspace telemetry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={downloadCsv}
            disabled={accessPoints.length === 0}
            className="h-10 px-3 border border-border bg-bg text-xs font-mono uppercase flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-telemetry" />
            CSV
          </button>
          <button
            type="button"
            onClick={downloadJson}
            disabled={accessPoints.length === 0}
            className="h-10 px-3 border border-border bg-bg text-xs font-mono uppercase flex items-center gap-1.5 hover:bg-surface-muted disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-telemetry" />
            JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-10 px-3 bg-telemetry text-white text-xs font-mono uppercase flex items-center gap-1.5 hover:opacity-90"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF / Print
          </button>
        </div>
      </div>

      {/* Report Body */}
      <div className="border border-border bg-surface p-6 space-y-6 text-xs font-mono">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <ReportStat label="WORKSPACE" value={reportSummary.workspaceName} />
          <ReportStat label="SURVEY SCOPE" value={reportSummary.surveyScope} />
          <ReportStat
            label="OBSERVATIONS"
            value={String(reportSummary.observationCount)}
          />
          <ReportStat
            label="UNIQUE BSSIDS"
            value={String(reportSummary.uniqueBssids)}
          />
        </div>

        <div className="border-t border-border pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="cad-label mb-2">AUTHENTICATION DISTRIBUTION</div>
            <ul className="space-y-1 text-text-secondary">
              <li>OPEN: {reportSummary.authDistribution.OPEN}</li>
              <li>ENHANCED_OPEN (OWE): {reportSummary.authDistribution.ENHANCED_OPEN}</li>
              <li>PROTECTED: {reportSummary.authDistribution.PROTECTED}</li>
              <li>UNKNOWN: {reportSummary.authDistribution.UNKNOWN}</li>
            </ul>
          </div>
          <div>
            <div className="cad-label mb-2">GPS &amp; TEMPORAL COVERAGE</div>
            <ul className="space-y-1 text-text-secondary">
              <li>
                VALID GPS OBS: {reportSummary.gpsCoverage.validGpsObservations}
              </li>
              <li>
                MISSING/INVALID GPS:{" "}
                {reportSummary.gpsCoverage.missingGpsObservations}
              </li>
              <li>
                MEAN ACCURACY:{" "}
                {reportSummary.gpsCoverage.meanAccuracyMeters
                  ? `±${reportSummary.gpsCoverage.meanAccuracyMeters}m`
                  : "UNAVAILABLE"}
              </li>
              <li>
                TIME WINDOW:{" "}
                {reportSummary.timeRange.earliest
                  ? `${reportSummary.timeRange.earliest} → ${reportSummary.timeRange.latest}`
                  : "NO TIMESTAMPS"}
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-border pt-4 space-y-2 text-text-secondary leading-relaxed">
          <div className="cad-label">METHODOLOGY &amp; EVIDENTIARY BOUNDARIES</div>
          <p>
            <strong className="text-text-primary">What this data proves:</strong>{" "}
            Observed BSSIDs, advertised SSIDs, raw AuthMode capability strings,
            received signal strength (RSSI) at the scanner&apos;s receiver
            location, channel occupancy, and conservative authentication
            classifications at the recorded timestamps.
          </p>
          <p>
            <strong className="text-text-primary">
              What this data cannot prove:
            </strong>{" "}
            Exact physical router coordinates (GPS reflects receiver position
            subject to AccuracyMeters), password complexity, PMF enforcement
            state without active handshake inspection, or exploitability.{" "}
            <code>[ESS]</code> alone is classified as <code>UNKNOWN</code>.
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
  a.click();
  URL.revokeObjectURL(url);
}

function ReportStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-border bg-bg p-3">
      <div className="cad-label">{label}</div>
      <div className="text-text-primary mt-1 truncate" title={value}>
        {value}
      </div>
    </div>
  );
}
