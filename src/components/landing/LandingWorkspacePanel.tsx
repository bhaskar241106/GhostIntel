"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Database, Play, ShieldAlert } from "lucide-react";
import { getLocalSurveys, getLocalTelemetry } from "@/lib/local/local-store";
import { ingestGhostEspCsvLocal } from "@/lib/pipeline/ingest-service";
import { classifyAuthMode } from "@/lib/pipeline/auth-classifier";

const SAMPLE_SCAN_CSV = [
  "WigleWifi-1.4,appRelease=1.0,model=GhostESP,release=1.0,device=ESP32,display=none,board=esp32,brand=GhostESP",
  "MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type",
  "AA:11:22:33:44:01,PSCMR-Main-WiFi,[WPA2-PSK-CCMP][ESS],2026-12-10 10:01:00,6,-46,16.523721,80.613615,24,6,WIFI",
  "AA:11:22:33:44:02,Guest-Open-Hotspot,[ESS][OPEN],2026-12-10 10:02:10,1,-56,16.523550,80.613150,24,8,WIFI",
  "AA:11:22:33:44:03,Library-OWE-Public,[OWE][ESS],2026-12-10 10:03:20,11,-61,16.523880,80.613820,24,10,WIFI",
  "AA:11:22:33:44:04,PSCMR-CSE-Lab,[WPA2-PSK-CCMP][WPA3-SAE][ESS],2026-12-10 10:04:05,36,-51,16.524050,80.613550,25,5,WIFI",
  "AA:11:22:33:44:05,Canteen-Free-WiFi,[OPEN],2026-12-10 10:05:15,6,-68,16.523320,80.613780,23,12,WIFI",
  "AA:11:22:33:44:06,Lab-IoT-Legacy,[WPA-PSK-TKIP][ESS],2026-12-10 10:06:00,1,-72,16.523620,80.612650,24,9,WIFI",
  "AA:11:22:33:44:07,,[WPA2-PSK-CCMP][ESS],2026-12-10 10:06:45,11,-78,16.523900,80.612900,24,11,WIFI",
  "AA:11:22:33:44:01,PSCMR-Main-WiFi,[WPA2-PSK-CCMP][ESS],2026-12-10 10:08:00,6,-43,16.523740,80.613660,24,5,WIFI",
  "AA:11:22:33:44:08,PSCMR-Main-WiFi,[WPA2-PSK-CCMP][ESS],2026-12-10 10:09:15,11,-59,16.523420,80.613350,24,7,WIFI",
].join("\n");

const AUTH_SAMPLES = [
  "[WPA2-PSK-CCMP][ESS]",
  "[WPA3-SAE][ESS]",
  "[OWE][ESS]",
  "[OPEN][ESS]",
  "[WEP][ESS]",
  "[ESS]",
];

export function LandingWorkspacePanel() {
  const [stats, setStats] = React.useState<{
    scans: number;
    bssids: number;
    openCount: number;
    surveys: number;
  } | null>(null);
  const [loadingSample, setLoadingSample] = React.useState(false);
  const [sampleNotice, setSampleNotice] = React.useState<string | null>(null);
  const [authInput, setAuthInput] = React.useState("[ESS]");

  const refreshStats = React.useCallback(async () => {
    try {
      const [telemetry, surveys] = await Promise.all([
        getLocalTelemetry("all"),
        getLocalSurveys(),
      ]);
      const openCount = telemetry.accessPoints.filter(
        (ap) => ap.auth_classification === "OPEN"
      ).length;
      setStats({
        scans: telemetry.observations.length,
        bssids: telemetry.accessPoints.length,
        openCount,
        surveys: surveys.length,
      });
    } catch {
      setStats({ scans: 0, bssids: 0, openCount: 0, surveys: 0 });
    }
  }, []);

  React.useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setSampleNotice(null);
    try {
      const file = new File([SAMPLE_SCAN_CSV], "sample-campus-scan.csv", {
        type: "text/csv",
      });
      await ingestGhostEspCsvLocal({
        file,
        surveyName: "Sample Campus Walk",
      });
      setSampleNotice("Sample scan loaded into local IndexedDB.");
      await refreshStats();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not load sample";
      if (msg.includes("Duplicate file")) {
        setSampleNotice("Sample scan is already in your local workspace.");
      } else {
        setSampleNotice(msg);
      }
    } finally {
      setLoadingSample(false);
    }
  };

  const classification = React.useMemo(
    () => classifyAuthMode(authInput),
    [authInput]
  );

  const badgeTone =
    classification.classification === "OPEN"
      ? "border-exposure/50 bg-exposure/10 text-exposure"
      : classification.classification === "ENHANCED_OPEN"
      ? "border-unknown/50 bg-unknown/10 text-unknown"
      : classification.classification === "PROTECTED"
      ? "border-protected/50 bg-protected/10 text-protected"
      : "border-border bg-bg text-text-secondary";

  return (
    <div className="space-y-4">
      {/* Real Local Workspace Status Card */}
      <div className="border border-border bg-surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-telemetry" />
            <span className="cad-label text-text-primary">
              LOCAL INDEXEDDB WORKSPACE
            </span>
          </div>
          <span className="font-mono text-[10px] text-protected uppercase">
            Browser Storage Active
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatCell label="SCANS" value={stats ? String(stats.scans) : "—"} />
          <StatCell label="ROUTERS" value={stats ? String(stats.bssids) : "—"} accent />
          <StatCell
            label="OPEN WI-FI"
            value={stats ? String(stats.openCount) : "—"}
            danger={Boolean(stats && stats.openCount > 0)}
          />
          <StatCell label="SURVEYS" value={stats ? String(stats.surveys) : "—"} />
        </div>

        {sampleNotice && (
          <div className="border border-border bg-bg px-3 py-2 text-xs font-mono text-text-secondary flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-protected shrink-0" />
            <span>{sampleNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {stats && stats.scans > 0 ? (
            <Link
              href="/map"
              className="h-9 px-3.5 bg-bg border border-border hover:border-telemetry text-xs font-mono text-text-primary inline-flex items-center gap-2 transition-colors"
            >
              <span>Inspect {stats.bssids} Networks on Map</span>
              <ArrowRight className="w-3.5 h-3.5 text-telemetry" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={loadingSample}
              className="h-9 px-3.5 border border-telemetry bg-telemetry/10 text-telemetry hover:bg-telemetry/20 text-xs font-mono inline-flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{loadingSample ? "Loading..." : "Load Sample Scan"}</span>
            </button>
          )}
          <Link
            href="/upload"
            className="text-xs font-mono text-text-secondary hover:text-telemetry transition-colors"
          >
            Import CSV →
          </Link>
        </div>
      </div>

      {/* Live AuthMode Classifier Sandbox */}
      <div className="border border-border bg-surface p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-telemetry" />
            <span className="cad-label text-text-primary">
              AUTHMODE CLASSIFIER TESTER
            </span>
          </div>
          <span className="font-mono text-[10px] text-text-muted">
            LIVE ENGINE
          </span>
        </div>

        <p className="text-xs text-text-secondary leading-relaxed">
          Test how raw WiGLE or GhostESP capability strings are classified.
          Ambiguous tags like <code className="font-mono text-text-primary">[ESS]</code> are
          never guessed as Open.
        </p>

        <div className="flex flex-wrap gap-1.5">
          {AUTH_SAMPLES.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setAuthInput(tag)}
              className={`px-2 py-1 border font-mono text-[10px] transition-colors ${
                authInput === tag
                  ? "border-telemetry bg-telemetry/10 text-telemetry"
                  : "border-border bg-bg text-text-secondary hover:text-text-primary"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={authInput}
          onChange={(e) => setAuthInput(e.target.value)}
          placeholder="Enter AuthMode string, e.g. [WPA2-PSK-CCMP][ESS]"
          aria-label="Test AuthMode string"
          className="w-full h-9 px-3 bg-bg border border-border font-mono text-xs text-text-primary focus:outline-none focus:border-telemetry"
        />

        <div className="border border-border bg-bg p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`px-2 py-0.5 border font-mono text-[10px] uppercase ${badgeTone}`}>
              {classification.classification}
            </span>
            {classification.deprecatedCrypto && (
              <span className="font-mono text-[10px] text-unknown uppercase">
                Deprecated Crypto
              </span>
            )}
          </div>
          <p className="font-mono text-[11px] text-text-secondary leading-relaxed">
            {classification.reason}
          </p>
        </div>
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  accent = false,
  danger = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
  danger?: boolean;
}) {
  return (
    <div className="border border-border bg-bg p-2.5">
      <div className="cad-label">{label}</div>
      <div
        className={`font-mono text-lg font-semibold tabular-nums mt-1 ${
          danger ? "text-exposure" : accent ? "text-telemetry" : "text-text-primary"
        }`}
      >
        {value}
      </div>
    </div>
  );
}
