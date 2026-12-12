"use client";

import * as React from "react";
import Link from "next/link";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  Cell,
} from "recharts";
import { ArrowUpRight, AlertTriangle, Compass, Radio, Upload } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";

export default function DashboardPage() {
  const { surveys, isSupabaseConfigured, isLocalMode } = useWorkspace();
  const { accessPoints, observations, importFiles, isLoading, error } =
    useTelemetryData();

  const metrics = React.useMemo(() => {
    const uniqueSsids = new Set(
      accessPoints
        .flatMap((ap) => ap.observed_ssids ?? [])
        .filter((s) => Boolean(s))
    );

    const openAps = accessPoints.filter(
      (ap) => ap.auth_classification === "OPEN"
    ).length;
    const protectedAps = accessPoints.filter(
      (ap) => ap.auth_classification === "PROTECTED"
    ).length;
    const enhancedOpenAps = accessPoints.filter(
      (ap) => ap.auth_classification === "ENHANCED_OPEN"
    ).length;
    const unknownAps = accessPoints.filter(
      (ap) => ap.auth_classification === "UNKNOWN"
    ).length;

    const validGpsObs = observations.filter((o) => o.has_valid_gps);
    const missingAccuracyObs = observations.filter(
      (o) => !o.has_valid_gps || o.accuracy_meters === null || o.accuracy_meters <= 0
    );

    let band24 = 0;
    let band56 = 0;
    for (const ap of accessPoints) {
      const chs = ap.channels_observed ?? [];
      if (chs.some((c) => c >= 1 && c <= 14)) band24++;
      if (chs.some((c) => c > 14)) band56++;
    }

    return {
      totalObservations: observations.length,
      uniqueBssids: accessPoints.length,
      uniqueSsids: uniqueSsids.size,
      surveysCount: surveys.length,
      openAps,
      protectedAps,
      enhancedOpenAps,
      unknownAps,
      validGpsCount: validGpsObs.length,
      missingAccuracyCount: missingAccuracyObs.length,
      band24,
      band56,
    };
  }, [accessPoints, observations, surveys]);

  const flaggedAps = React.useMemo(
    () =>
      accessPoints
        .filter((ap) => ap.auth_classification === "OPEN" || ap.deprecated_crypto)
        .slice(0, 4),
    [accessPoints]
  );

  const authChartData = React.useMemo(
    () => [
      { name: "Protected", count: metrics.protectedAps, color: "var(--status-protected)" },
      { name: "Enhanced Open", count: metrics.enhancedOpenAps, color: "var(--status-unknown)" },
      { name: "Open", count: metrics.openAps, color: "var(--status-exposure)" },
      { name: "Unknown", count: metrics.unknownAps, color: "var(--text-secondary)" },
    ],
    [metrics]
  );

  const rssiBuckets = React.useMemo(() => {
    const buckets = [
      { range: "> -50", count: 0 },
      { range: "-65..-50", count: 0 },
      { range: "-80..-66", count: 0 },
      { range: "< -80", count: 0 },
    ];
    for (const ap of accessPoints) {
      if (ap.peak_rssi === null) continue;
      if (ap.peak_rssi > -50) buckets[0].count++;
      else if (ap.peak_rssi >= -65) buckets[1].count++;
      else if (ap.peak_rssi >= -80) buckets[2].count++;
      else buckets[3].count++;
    }
    return buckets;
  }, [accessPoints]);

  const timelineData = React.useMemo(() => {
    const byHour = new Map<string, number>();
    for (const obs of observations) {
      if (!obs.observed_at) continue;
      const d = new Date(obs.observed_at);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.toISOString().slice(0, 13)}:00`;
      byHour.set(key, (byHour.get(key) ?? 0) + 1);
    }
    return Array.from(byHour.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-24)
      .map(([time, count]) => ({ time: time.slice(5, 16), count }));
  }, [observations]);

  const highlights = React.useMemo(() => {
    const items: Array<{
      code: string;
      severity: "info" | "warning" | "alert";
      text: string;
    }> = [];

    const collisions = accessPoints.filter((ap) => ap.ssid_collision);
    if (collisions.length > 0) {
      const n = collisions.length;
      items.push({
        code: "SSID_COLLISION",
        severity: "info",
        text: `${n} ${n === 1 ? "BSSID shares" : "BSSIDs share"} an SSID with at least one other BSSID in this workspace.`,
      });
    }

    const authChanges = accessPoints.filter((ap) => ap.auth_changed);
    if (authChanges.length > 0) {
      const n = authChanges.length;
      items.push({
        code: "AUTH_SHIFT",
        severity: "warning",
        text: `${n} ${n === 1 ? "BSSID" : "BSSIDs"} exhibited authentication mode changes across observations.`,
      });
    }

    const deprecated = accessPoints.filter((ap) => ap.deprecated_crypto);
    if (deprecated.length > 0) {
      const n = deprecated.length;
      items.push({
        code: "DEPRECATED_CRYPTO",
        severity: "warning",
        text: `${n} ${n === 1 ? "BSSID" : "BSSIDs"} advertised deprecated WEP or WPA1-era configurations.`,
      });
    }

    if (metrics.openAps > 0) {
      const n = metrics.openAps;
      items.push({
        code: "EXPLICIT_OPEN",
        severity: "alert",
        text: `${n} ${n === 1 ? "BSSID" : "BSSIDs"} explicitly advertised unauthenticated OPEN access.`,
      });
    }

    if (metrics.missingAccuracyCount > 0) {
      const n = metrics.missingAccuracyCount;
      items.push({
        code: "GPS_QUALITY",
        severity: "warning",
        text: `${n} ${n === 1 ? "observation row lacks" : "observation rows lack"} valid GPS coordinates or AccuracyMeters.`,
      });
    }

    return items;
  }, [accessPoints, metrics]);

  const lastCompletedImport = importFiles.find((f) => f.status === "completed");

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* A. Workspace Overview & Band/Risk Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 border border-border border-l-2 border-l-telemetry bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-sm">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="cad-label text-telemetry">WI-FI WORKSPACE OVERVIEW</div>
              <span className="font-mono text-[10px] text-text-muted tabular-nums">
                {metrics.uniqueBssids} ROUTERS INDEXED
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight mt-1.5">
              Ghost Intel Dashboard
            </h1>
            <p className="text-xs font-mono text-text-secondary mt-2">
              {!isLocalMode && !isSupabaseConfigured
                ? "Supabase backend unconfigured."
                : lastCompletedImport
                ? `Latest Scan: ${lastCompletedImport.filename} (${new Date(
                    lastCompletedImport.completed_at ?? lastCompletedImport.created_at
                  ).toLocaleString()})`
                : "No scans uploaded yet — upload a CSV file or load the sample scan to begin."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/upload"
              className="h-10 px-4 bg-telemetry text-white font-mono text-xs uppercase tracking-wider flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Scan CSV</span>
            </Link>
            <Link
              href="/map"
              className="h-10 px-4 border border-border bg-bg text-text-primary font-mono text-xs uppercase tracking-wider flex items-center gap-2 hover:border-telemetry hover:bg-surface-muted transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-telemetry" />
              <span>Open Map &amp; Geofence</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5 border border-border bg-surface p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <Radio className="w-3.5 h-3.5 text-telemetry" />
              <span className="cad-label text-text-primary">SPECTRUM &amp; PRIORITY ALERTS</span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] text-text-secondary tabular-nums">
              <span>2.4 GHz: <strong className="text-text-primary">{metrics.band24}</strong></span>
              <span>5/6 GHz: <strong className="text-text-primary">{metrics.band56}</strong></span>
            </div>
          </div>

          {isLoading ? (
            <div className="text-xs font-mono text-text-secondary py-3">
              Loading workspace telemetry...
            </div>
          ) : flaggedAps.length > 0 ? (
            <div className="space-y-1.5">
              {flaggedAps.map((ap) => (
                <Link
                  key={ap.id}
                  href={`/networks?q=${encodeURIComponent(ap.bssid)}`}
                  className="flex items-center justify-between gap-2 border border-border bg-bg px-2.5 py-1.5 text-xs font-mono hover:border-telemetry transition-colors"
                >
                  <span className="truncate text-text-primary">
                    {ap.is_hidden_ssid ? "<Hidden>" : ap.primary_ssid ?? ap.bssid}
                  </span>
                  <span
                    className={`shrink-0 text-[10px] uppercase ${
                      ap.auth_classification === "OPEN" ? "text-exposure" : "text-unknown"
                    }`}
                  >
                    {ap.auth_classification === "OPEN" ? "OPEN" : "DEPRECATED"} · {ap.peak_rssi ?? "—"} dBm
                  </span>
                </Link>
              ))}
            </div>
          ) : observations.length > 0 ? (
            <div className="text-xs font-mono text-protected py-2">
              No unencrypted OPEN or deprecated WEP/WPA1 networks flagged in this scope.
            </div>
          ) : (
            <div className="text-xs font-mono text-text-secondary py-2">
              Upload a GhostESP or WiGLE CSV to analyze channel usage and open-network risks.
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] font-mono text-text-muted border-t border-border-subtle pt-2">
            <span>{observations.length} observation records</span>
            <Link href="/networks" className="text-telemetry hover:underline">
              Inspect all →
            </Link>
          </div>
        </div>
      </div>

      {error && (
        <div className="border border-exposure bg-exposure/10 p-3 text-xs font-mono text-exposure">
          TELEMETRY QUERY ERROR: {error}
        </div>
      )}

      {/* B. Live Intelligence Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        <MetricTile
          label="TOTAL SCANS"
          unit="recorded readings"
          value={metrics.totalObservations}
        />
        <MetricTile
          label="ROUTERS (MAC)"
          unit="unique BSSIDs"
          value={metrics.uniqueBssids}
          highlight
        />
        <MetricTile
          label="WI-FI NAMES"
          unit="unique SSIDs"
          value={metrics.uniqueSsids}
        />
        <MetricTile
          label="SESSIONS"
          unit="scan surveys"
          value={metrics.surveysCount}
        />
        <MetricTile
          label="OPEN WI-FI"
          unit="no password"
          value={metrics.openAps}
          tone="exposure"
        />
        <MetricTile
          label="PROTECTED"
          unit="WPA2 / WPA3"
          value={metrics.protectedAps}
          tone="protected"
        />
        <MetricTile
          label="ENHANCED OPEN"
          unit="OWE public"
          value={metrics.enhancedOpenAps}
          tone="unknown"
        />
        <MetricTile
          label="UNKNOWN"
          unit="unclear security"
          value={metrics.unknownAps}
          tone="muted"
        />
      </div>

      {/* C. Intelligence Visualizations */}
      {observations.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Auth Posture Distribution */}
          <div className="border border-border bg-surface p-4">
            <div className="cad-label mb-3">
              AUTHENTICATION POSTURE (UNIQUE BSSIDS)
            </div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={authChartData} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <XAxis type="number" tick={{ fontSize: 10, fill: "var(--text-secondary)" }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={95}
                    tick={{ fontSize: 10, fill: "var(--text-secondary)" }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-structural)",
                      fontSize: "11px",
                      fontFamily: "var(--font-jetbrains-mono)",
                    }}
                  />
                  <Bar dataKey="count" barSize={18}>
                    {authChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Observation Timeline */}
          <div className="border border-border bg-surface p-4">
            <div className="cad-label mb-3">OBSERVATION TIMELINE (HOURLY)</div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="time" tick={{ fontSize: 9, fill: "var(--text-secondary)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-secondary)" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-structural)",
                      fontSize: "11px",
                      fontFamily: "var(--font-jetbrains-mono)",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="var(--accent-telemetry)"
                    fill="var(--accent-telemetry)"
                    fillOpacity={0.18}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Peak RSSI Distribution */}
          <div className="border border-border bg-surface p-4">
            <div className="cad-label mb-3">PEAK RSSI DISTRIBUTION (dBm)</div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rssiBuckets}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="range" tick={{ fontSize: 10, fill: "var(--text-secondary)" }} />
                  <YAxis tick={{ fontSize: 10, fill: "var(--text-secondary)" }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-structural)",
                      fontSize: "11px",
                      fontFamily: "var(--font-jetbrains-mono)",
                    }}
                  />
                  <Bar dataKey="count" fill="var(--accent-telemetry)" barSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      ) : (
        <div className="border border-border bg-surface p-8 text-center">
          <div className="cad-label">TELEMETRY VISUALIZATIONS</div>
          <p className="text-xs font-mono text-text-secondary mt-2">
            No observation records in workspace. Upload a GhostESP CSV to render
            authentication posture, RSSI distribution, and temporal charts.
          </p>
        </div>
      )}

      {/* D & F. Geographic Preview + Intelligence Highlights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 border border-border bg-surface p-4 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="cad-label">GPS COVERAGE SUMMARY</span>
              <Link
                href="/map"
                className="text-xs font-mono text-telemetry flex items-center gap-1 hover:underline"
              >
                <span>OPEN MAP</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="border border-border bg-bg p-3">
                <div className="cad-label">GPS PLOTTED OBS</div>
                <div className="font-mono text-lg font-semibold tabular-nums mt-1">
                  {metrics.validGpsCount}
                </div>
              </div>
              <div className="border border-border bg-bg p-3">
                <div className="cad-label">LOW / MISSING GPS</div>
                <div className="font-mono text-lg font-semibold tabular-nums mt-1 text-unknown">
                  {metrics.missingAccuracyCount}
                </div>
              </div>
            </div>
          </div>
          <p className="text-[11px] font-mono text-text-muted leading-relaxed">
            NOTE: Coordinates represent the scanner&apos;s receiver observation
            position, not the confirmed physical location of the access point.
          </p>
        </div>

        <div className="lg:col-span-7 border border-border bg-surface p-4">
          <div className="cad-label mb-3">COMPUTED FINDINGS</div>
          {highlights.length === 0 ? (
            <div className="text-xs font-mono text-text-secondary py-4">
              No findings computed yet. Highlights appear strictly from verified
              imported records.
            </div>
          ) : (
            <div className="space-y-2">
              {highlights.map((h) => (
                <div
                  key={h.code}
                  className="border border-border bg-bg px-3 py-2.5 flex items-start gap-2.5 text-xs font-mono"
                >
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      h.severity === "alert"
                        ? "text-exposure"
                        : h.severity === "warning"
                        ? "text-unknown"
                        : "text-telemetry"
                    }`}
                  />
                  <div>
                    <span className="text-text-muted mr-2">[{h.code}]</span>
                    <span className="text-text-primary">{h.text}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* E. Recent Capture Activity */}
      <div className="border border-border bg-surface">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <span className="cad-label">RECENT CAPTURE ACTIVITY</span>
          <Link
            href="/surveys"
            className="text-xs font-mono text-telemetry hover:underline"
          >
            VIEW ALL SURVEYS
          </Link>
        </div>
        {importFiles.length === 0 ? (
          <div className="p-6 text-center text-xs font-mono text-text-secondary">
            No captures recorded in this workspace.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-border bg-bg text-text-secondary">
                  <th className="py-2 px-3 font-medium">FILENAME</th>
                  <th className="py-2 px-3 font-medium">STATUS</th>
                  <th className="py-2 px-3 font-medium text-right">PARSED</th>
                  <th className="py-2 px-3 font-medium text-right">NEW BSSIDS</th>
                  <th className="py-2 px-3 font-medium text-right">WARNINGS</th>
                  <th className="py-2 px-3 font-medium">IMPORTED</th>
                </tr>
              </thead>
              <tbody>
                {importFiles.slice(0, 8).map((f) => (
                  <tr
                    key={f.id}
                    className="border-b border-border-subtle hover:bg-surface-muted/40"
                  >
                    <td className="py-2 px-3 text-text-primary">{f.filename}</td>
                    <td className="py-2 px-3 uppercase">{f.status}</td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {f.valid_rows}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-telemetry">
                      {f.new_bssids_count}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">
                      {f.warnings_count}
                    </td>
                    <td className="py-2 px-3 text-text-secondary tabular-nums">
                      {new Date(f.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricTile({
  label,
  unit,
  value,
  highlight = false,
  tone,
}: {
  label: string;
  unit: string;
  value: number;
  highlight?: boolean;
  tone?: "exposure" | "protected" | "unknown" | "muted";
}) {
  const valueColor = highlight
    ? "text-telemetry"
    : tone === "exposure"
    ? "text-exposure"
    : tone === "protected"
    ? "text-protected"
    : tone === "unknown"
    ? "text-unknown"
    : tone === "muted"
    ? "text-text-secondary"
    : "text-text-primary";

  return (
    <div className="border border-border bg-surface p-3 flex flex-col justify-between">
      <div className="cad-label">{label}</div>
      <div className={`font-mono text-xl font-semibold tabular-nums mt-1.5 ${valueColor}`}>
        {value.toLocaleString()}
      </div>
      <div className="font-mono text-[10px] text-text-muted mt-1 truncate">
        {unit}
      </div>
    </div>
  );
}
