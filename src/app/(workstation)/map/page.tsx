"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";
import { BssidDossierDrawer } from "@/components/networks/BssidDossierDrawer";
import type { AuthClassification } from "@/types/intel";

const LeafletRfMap = dynamic(
  () => import("@/components/map/LeafletRfMap").then((m) => m.LeafletRfMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[380px] border border-border bg-bg flex items-center justify-center text-xs font-mono text-text-secondary">
        INITIALIZING 2D GEOSPATIAL LAYER...
      </div>
    ),
  }
);

const RfCadViewport = dynamic(
  () => import("@/components/cad/RfCadViewport").then((m) => m.RfCadViewport),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[380px] border border-border bg-bg flex items-center justify-center text-xs font-mono text-text-secondary">
        INITIALIZING 3D RF CAD VIEWPORT...
      </div>
    ),
  }
);

type ViewMode = "SPLIT" | "2D" | "3D";

export default function MapPage() {
  const { accessPoints, observations } = useTelemetryData();
  const [viewMode, setViewMode] = React.useState<ViewMode>("SPLIT");
  const [authFilter, setAuthFilter] = React.useState<AuthClassification | "ALL">(
    "ALL"
  );
  const [query, setQuery] = React.useState("");
  const [showUncertainty, setShowUncertainty] = React.useState(true);
  const [selectedBssid, setSelectedBssid] = React.useState<string | null>(null);

  const filteredAps = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return accessPoints.filter((ap) => {
      if (authFilter !== "ALL" && ap.auth_classification !== authFilter) {
        return false;
      }
      if (q) {
        const matchBssid = ap.bssid.toLowerCase().includes(q);
        const matchSsid = (ap.primary_ssid ?? "").toLowerCase().includes(q);
        if (!matchBssid && !matchSsid) return false;
      }
      return true;
    });
  }, [accessPoints, authFilter, query]);

  const filteredBssidSet = React.useMemo(
    () => new Set(filteredAps.map((a) => a.bssid)),
    [filteredAps]
  );

  const filteredObservations = React.useMemo(
    () => observations.filter((o) => filteredBssidSet.has(o.bssid)),
    [observations, filteredBssidSet]
  );

  const selectedAp = React.useMemo(
    () => accessPoints.find((ap) => ap.bssid === selectedBssid) ?? null,
    [accessPoints, selectedBssid]
  );

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto">
      {/* Control Bar */}
      <div className="border border-border bg-surface p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="cad-label">SYS.02 // RF SPATIAL FIELD</div>
          <h1 className="font-display text-lg font-semibold tracking-tight">
            2D GEOSPATIAL &amp; 3D RF CAD WORKSPACE
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter BSSID / SSID..."
            aria-label="Filter spatial targets"
            className="h-9 w-44 px-2.5 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
          />

          <select
            value={authFilter}
            onChange={(e) =>
              setAuthFilter(e.target.value as AuthClassification | "ALL")
            }
            aria-label="Filter by authentication"
            className="h-9 px-2.5 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
          >
            <option value="ALL">ALL AUTH ({accessPoints.length})</option>
            <option value="OPEN">OPEN</option>
            <option value="ENHANCED_OPEN">ENHANCED_OPEN</option>
            <option value="PROTECTED">PROTECTED</option>
            <option value="UNKNOWN">UNKNOWN</option>
          </select>

          <button
            type="button"
            onClick={() => setShowUncertainty((v) => !v)}
            className={`h-9 px-3 border text-[11px] font-mono uppercase ${
              showUncertainty
                ? "border-telemetry bg-telemetry/10 text-telemetry"
                : "border-border bg-bg text-text-secondary"
            }`}
          >
            GPS RINGS: {showUncertainty ? "ON" : "OFF"}
          </button>

          <div className="flex border border-border bg-bg">
            {(["SPLIT", "2D", "3D"] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`h-9 px-3 text-[11px] font-mono uppercase ${
                  viewMode === mode
                    ? "bg-surface-muted text-telemetry"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Viewports */}
      <div
        className={`grid gap-4 ${
          viewMode === "SPLIT"
            ? "grid-cols-1 xl:grid-cols-2 h-[calc(100vh-230px)] min-h-[480px]"
            : "grid-cols-1 h-[calc(100vh-230px)] min-h-[520px]"
        }`}
      >
        {(viewMode === "SPLIT" || viewMode === "2D") && (
          <LeafletRfMap
            observations={filteredObservations}
            accessPoints={filteredAps}
            selectedBssid={selectedBssid}
            onSelectBssid={setSelectedBssid}
            showUncertaintyCircles={showUncertainty}
          />
        )}

        {(viewMode === "SPLIT" || viewMode === "3D") && (
          <RfCadViewport
            accessPoints={filteredAps}
            observations={filteredObservations}
            selectedBssid={selectedBssid}
            onSelectBssid={setSelectedBssid}
          />
        )}
      </div>

      <BssidDossierDrawer
        ap={selectedAp}
        observations={observations}
        onClose={() => setSelectedBssid(null)}
      />
    </div>
  );
}
