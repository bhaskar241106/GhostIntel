"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Flame, Crosshair, RotateCcw, Trash2 } from "lucide-react";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";
import { BssidDossierDrawer } from "@/components/networks/BssidDossierDrawer";
import {
  haversineMeters,
  isPointInGeofence,
  type GeofenceArea,
} from "@/lib/spatial/projection";
import type { AuthClassification } from "@/types/intel";

const LeafletRfMap = dynamic(
  () => import("@/components/map/LeafletRfMap").then((m) => m.LeafletRfMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[380px] border border-border bg-bg flex items-center justify-center text-xs font-mono text-text-secondary">
        LOADING 2D STREET MAP...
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
        LOADING 3D SIGNAL VIEW...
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
  const [showHeatmap, setShowHeatmap] = React.useState(true);
  const [geofence, setGeofence] = React.useState<GeofenceArea | null>(null);
  const [isPlacingGeofence, setIsPlacingGeofence] = React.useState(false);
  const [scopeToGeofence, setScopeToGeofence] = React.useState(true);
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

  const baseObservations = React.useMemo(
    () => observations.filter((o) => filteredBssidSet.has(o.bssid)),
    [observations, filteredBssidSet]
  );

  const insideGeofenceObservations = React.useMemo(() => {
    if (!geofence) return baseObservations;
    return baseObservations.filter(
      (o) =>
        o.has_valid_gps &&
        o.latitude !== null &&
        o.longitude !== null &&
        isPointInGeofence(o.latitude, o.longitude, geofence)
    );
  }, [baseObservations, geofence]);

  const visibleObservations = React.useMemo(() => {
    if (geofence && scopeToGeofence) {
      return insideGeofenceObservations;
    }
    return baseObservations;
  }, [geofence, scopeToGeofence, insideGeofenceObservations, baseObservations]);

  const visibleAps = React.useMemo(() => {
    if (!geofence || !scopeToGeofence) return filteredAps;
    const inFenceBssids = new Set(visibleObservations.map((o) => o.bssid));
    return filteredAps.filter((ap) => inFenceBssids.has(ap.bssid));
  }, [filteredAps, geofence, scopeToGeofence, visibleObservations]);

  const insideBssidCount = React.useMemo(
    () => new Set(insideGeofenceObservations.map((o) => o.bssid)).size,
    [insideGeofenceObservations]
  );

  const validGpsObs = React.useMemo(
    () =>
      baseObservations.filter(
        (o) => o.has_valid_gps && o.latitude !== null && o.longitude !== null
      ),
    [baseObservations]
  );

  const fitGeofenceToData = () => {
    if (validGpsObs.length === 0) return;
    const centerLat =
      validGpsObs.reduce((s, o) => s + (o.latitude as number), 0) /
      validGpsObs.length;
    const centerLon =
      validGpsObs.reduce((s, o) => s + (o.longitude as number), 0) /
      validGpsObs.length;

    let maxDist = 150;
    for (const o of validGpsObs) {
      const d = haversineMeters(
        centerLat,
        centerLon,
        o.latitude as number,
        o.longitude as number
      );
      if (d > maxDist) maxDist = d;
    }
    const roundedRadius = Math.min(
      2000,
      Math.max(100, Math.ceil((maxDist + 50) / 25) * 25)
    );
    setGeofence({
      lat: centerLat,
      lon: centerLon,
      radiusMeters: roundedRadius,
    });
    setIsPlacingGeofence(false);
  };

  const handlePlaceGeofence = React.useCallback((lat: number, lon: number) => {
    setGeofence((prev) => ({
      lat,
      lon,
      radiusMeters: prev?.radiusMeters ?? 300,
    }));
    setIsPlacingGeofence(false);
    setShowHeatmap(true);
  }, []);

  const handleMoveGeofence = React.useCallback((lat: number, lon: number) => {
    setGeofence((prev) =>
      prev ? { ...prev, lat, lon } : { lat, lon, radiusMeters: 300 }
    );
  }, []);

  const selectedAp = React.useMemo(
    () => accessPoints.find((ap) => ap.bssid === selectedBssid) ?? null,
    [accessPoints, selectedBssid]
  );

  return (
    <div className="space-y-3 max-w-[1600px] mx-auto">
      {/* Main Control Bar */}
      <div className="border border-border bg-surface p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="cad-label">INTERACTIVE MAP &amp; SIGNAL HEATMAP</div>
          <h1 className="font-display text-lg font-semibold tracking-tight">
            Wi-Fi Coverage Map, Geofence &amp; 3D Signal View
          </h1>
          <p className="text-[11px] font-mono text-text-secondary mt-0.5">
            Click any pin to inspect network details, toggle the signal heatmap,
            or set a geofence zone.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by Wi-Fi name or MAC..."
            aria-label="Filter spatial targets"
            className="h-9 w-48 px-2.5 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
          />

          <select
            value={authFilter}
            onChange={(e) =>
              setAuthFilter(e.target.value as AuthClassification | "ALL")
            }
            aria-label="Filter by security type"
            className="h-9 px-2.5 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
          >
            <option value="ALL">All Security ({accessPoints.length})</option>
            <option value="OPEN">Open (No Password)</option>
            <option value="ENHANCED_OPEN">Enhanced Open</option>
            <option value="PROTECTED">Password Protected</option>
            <option value="UNKNOWN">Unknown Security</option>
          </select>

          <button
            type="button"
            onClick={() => setShowHeatmap((v) => !v)}
            className={`h-9 px-3 border text-[11px] font-mono uppercase inline-flex items-center gap-1.5 ${
              showHeatmap
                ? "border-telemetry bg-telemetry/15 text-telemetry"
                : "border-border bg-bg text-text-secondary"
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Heatmap: {showHeatmap ? "ON" : "OFF"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowUncertainty((v) => !v)}
            className={`h-9 px-3 border text-[11px] font-mono uppercase ${
              showUncertainty
                ? "border-telemetry bg-telemetry/10 text-telemetry"
                : "border-border bg-bg text-text-secondary"
            }`}
          >
            GPS Rings: {showUncertainty ? "ON" : "OFF"}
          </button>

          <div className="flex border border-border bg-bg">
            {(
              [
                { id: "SPLIT", label: "SPLIT" },
                { id: "2D", label: "2D MAP" },
                { id: "3D", label: "3D VIEW" },
              ] as Array<{ id: ViewMode; label: string }>
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`h-9 px-3 text-[11px] font-mono uppercase ${
                  viewMode === mode.id
                    ? "bg-surface-muted text-telemetry"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Geofence Bar */}
      <div className="border border-border bg-surface px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="cad-label mr-1">GEOFENCE AREA</span>

          <button
            type="button"
            onClick={() => {
              setIsPlacingGeofence((v) => !v);
              if (viewMode === "3D") setViewMode("SPLIT");
            }}
            className={`h-8 px-3 border text-[11px] font-mono inline-flex items-center gap-1.5 ${
              isPlacingGeofence
                ? "border-telemetry bg-telemetry text-white"
                : "border-border bg-bg text-text-primary hover:border-telemetry"
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>
              {isPlacingGeofence
                ? "Click Map to Place..."
                : geofence
                ? "Move Geofence Pin"
                : "Set Geofence on Map"}
            </span>
          </button>

          <button
            type="button"
            onClick={fitGeofenceToData}
            disabled={validGpsObs.length === 0}
            className="h-8 px-3 border border-border bg-bg text-[11px] font-mono text-text-secondary hover:text-text-primary disabled:opacity-40 inline-flex items-center gap-1.5"
            title="Automatically place a geofence around your uploaded scan points"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Fit to Scan Area</span>
          </button>

          {geofence && (
            <>
              <div className="flex items-center gap-2 border border-border bg-bg px-2.5 h-8">
                <label
                  htmlFor="geofenceRadius"
                  className="text-[11px] font-mono text-text-secondary whitespace-nowrap"
                >
                  Radius: <strong className="text-text-primary">{geofence.radiusMeters}m</strong>
                </label>
                <input
                  id="geofenceRadius"
                  type="range"
                  min={25}
                  max={2000}
                  step={25}
                  value={geofence.radiusMeters}
                  onChange={(e) =>
                    setGeofence((prev) =>
                      prev
                        ? { ...prev, radiusMeters: Number(e.target.value) }
                        : null
                    )
                  }
                  className="w-24 sm:w-32 accent-[#F05E29]"
                />
              </div>

              <div className="hidden sm:flex items-center gap-1">
                {[100, 250, 500, 1000].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      setGeofence((prev) =>
                        prev ? { ...prev, radiusMeters: r } : null
                      )
                    }
                    className={`h-8 px-2 border text-[10px] font-mono ${
                      geofence.radiusMeters === r
                        ? "border-telemetry text-telemetry bg-telemetry/10"
                        : "border-border bg-bg text-text-secondary hover:text-text-primary"
                    }`}
                  >
                    {r}m
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {geofence ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono text-text-secondary">
              Inside zone:{" "}
              <strong className="text-telemetry">{insideBssidCount}</strong>{" "}
              networks ({insideGeofenceObservations.length} scans)
            </span>

            <button
              type="button"
              onClick={() => setScopeToGeofence((v) => !v)}
              className={`h-8 px-2.5 border text-[11px] font-mono ${
                scopeToGeofence
                  ? "border-telemetry bg-telemetry/10 text-telemetry"
                  : "border-border bg-bg text-text-secondary"
              }`}
              title="Clip the heatmap and filter networks to inside the geofence circle"
            >
              Inside Zone Only: {scopeToGeofence ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={() => {
                setGeofence(null);
                setIsPlacingGeofence(false);
              }}
              className="h-8 px-2.5 border border-border bg-bg text-[11px] font-mono text-text-secondary hover:text-exposure inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-mono text-text-muted">
            Tip: Set a geofence to focus your signal heatmap on a specific building or block.
          </span>
        )}
      </div>

      {/* Viewports */}
      <div
        className={`grid gap-4 ${
          viewMode === "SPLIT"
            ? "grid-cols-1 xl:grid-cols-2 min-h-[780px] xl:h-[calc(100vh-280px)] xl:min-h-[480px]"
            : "grid-cols-1 h-[calc(100vh-280px)] min-h-[520px]"
        }`}
      >
        {(viewMode === "SPLIT" || viewMode === "2D") && (
          <LeafletRfMap
            observations={visibleObservations}
            accessPoints={visibleAps}
            selectedBssid={selectedBssid}
            onSelectBssid={setSelectedBssid}
            showUncertaintyCircles={showUncertainty}
            showHeatmap={showHeatmap}
            geofence={geofence}
            clipHeatmapToGeofence={Boolean(geofence && scopeToGeofence)}
            isPlacingGeofence={isPlacingGeofence}
            onPlaceGeofence={handlePlaceGeofence}
            onMoveGeofence={handleMoveGeofence}
          />
        )}

        {(viewMode === "SPLIT" || viewMode === "3D") && (
          <RfCadViewport
            accessPoints={visibleAps}
            observations={visibleObservations}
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
