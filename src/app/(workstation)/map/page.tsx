"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Building2,
  Crosshair,
  Download,
  Flame,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";
import { ingestGhostEspCsvLocal } from "@/lib/pipeline/ingest-service";
import { BssidDossierDrawer } from "@/components/networks/BssidDossierDrawer";
import {
  haversineMeters,
  isPointInGeofence,
  type GeofenceArea,
} from "@/lib/spatial/projection";
import {
  PSCMR_REFERENCE,
  type CampusGeoJsonCollection,
  type GeoJsonFeature,
} from "@/lib/campus/overpass-geojson";
import {
  DEFAULT_CAMPUS_LAYERS,
  type CampusLayerVisibility,
  type CampusRenderStyle,
} from "@/components/campus/CampusGeometryLayers";
import type { AuthClassification } from "@/types/intel";

const UnifiedRf3DMap = dynamic(
  () => import("@/components/map/UnifiedRf3DMap").then((m) => m.UnifiedRf3DMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[540px] border border-border bg-bg flex items-center justify-center text-xs font-mono text-text-secondary">
        INITIALIZING 3D CAMPUS &amp; OSM MAP...
      </div>
    ),
  }
);

export default function MapPage() {
  const { refreshWorkspace } = useWorkspace();
  const { accessPoints, observations, isLoading, reload } = useTelemetryData();
  const [loadingSample, setLoadingSample] = React.useState(false);

  const [authFilter, setAuthFilter] = React.useState<AuthClassification | "ALL">(
    "ALL"
  );
  const [query, setQuery] = React.useState("");
  const [showUncertainty, setShowUncertainty] = React.useState(true);
  const [showHeatmap, setShowHeatmap] = React.useState(true);
  const [showOsmTiles, setShowOsmTiles] = React.useState(true);
  const [geofence, setGeofence] = React.useState<GeofenceArea | null>(null);
  const [isPlacingGeofence, setIsPlacingGeofence] = React.useState(false);
  const [scopeToGeofence, setScopeToGeofence] = React.useState(true);
  const [selectedBssid, setSelectedBssid] = React.useState<string | null>(null);

  // OSM Campus 3D state
  const [campusGeo, setCampusGeo] = React.useState<CampusGeoJsonCollection | null>(
    null
  );
  const [loadingCampus, setLoadingCampus] = React.useState(true);
  const [refreshingLive, setRefreshingLive] = React.useState(false);
  const [campusError, setCampusError] = React.useState<string | null>(null);
  const [campusLayers, setCampusLayers] =
    React.useState<CampusLayerVisibility>(DEFAULT_CAMPUS_LAYERS);
  const [renderStyle, setRenderStyle] =
    React.useState<CampusRenderStyle>("ARCHITECTURAL");
  const [selectedOsmFeature, setSelectedOsmFeature] =
    React.useState<GeoJsonFeature | null>(null);
  const [showAuditPanel, setShowAuditPanel] = React.useState(false);

  const loadCampus = React.useCallback(async (forceLive = false) => {
    if (forceLive) setRefreshingLive(true);
    else setLoadingCampus(true);
    setCampusError(null);
    try {
      const url = forceLive
        ? "/api/osm/campus?live=1&strict=1"
        : "/api/osm/campus";
      const res = await fetch(url);
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
      setCampusGeo(body as CampusGeoJsonCollection);
    } catch (err) {
      setCampusError(
        err instanceof Error ? err.message : "Failed to load OSM campus model"
      );
    } finally {
      setLoadingCampus(false);
      setRefreshingLive(false);
    }
  }, []);

  React.useEffect(() => {
    void loadCampus(false);
  }, [loadCampus]);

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
    const campusObs = validGpsObs.filter(
      (o) =>
        haversineMeters(
          o.latitude as number,
          o.longitude as number,
          PSCMR_REFERENCE.lat,
          PSCMR_REFERENCE.lon
        ) <= 3000
    );
    const targetObs = campusObs.length > 0 ? campusObs : validGpsObs;
    const centerLat =
      targetObs.reduce((s, o) => s + (o.latitude as number), 0) /
      targetObs.length;
    const centerLon =
      targetObs.reduce((s, o) => s + (o.longitude as number), 0) /
      targetObs.length;

    let maxDist = 150;
    for (const o of targetObs) {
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
      radiusMeters: prev?.radiusMeters ?? 250,
    }));
    setIsPlacingGeofence(false);
    setShowHeatmap(true);
  }, []);

  const selectedAp = React.useMemo(
    () => accessPoints.find((ap) => ap.bssid === selectedBssid) ?? null,
    [accessPoints, selectedBssid]
  );

  const downloadGeoJson = () => {
    if (!campusGeo) return;
    const blob = new Blob([JSON.stringify(campusGeo, null, 2)], {
      type: "application/geo+json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pscmr-cet-campus-osm.geojson";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const toggleCampusLayer = (key: keyof CampusLayerVisibility) => {
    setCampusLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLoadCampusSample = async () => {
    setLoadingSample(true);
    try {
      const sampleCsv = [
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
      const file = new File([sampleCsv], "sample-campus-scan.csv", {
        type: "text/csv",
      });
      await ingestGhostEspCsvLocal({ file, surveyName: "sample-campus-scan" });
      await refreshWorkspace();
      await reload();
    } catch {
      await reload();
    } finally {
      setLoadingSample(false);
    }
  };

  const meta = campusGeo?.metadata;

  return (
    <div className="space-y-3 max-w-[1600px] mx-auto">
      {/* Main Control Bar */}
      <div className="border border-border bg-surface p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="cad-label text-telemetry">
              3D CAMPUS MAP &amp; RF TELEMETRY
            </span>
            {meta && (
              <span
                className={`px-1.5 py-0.5 border font-mono text-[9px] uppercase ${
                  meta.source === "overpass_live"
                    ? "border-protected text-protected bg-protected/10"
                    : "border-unknown text-unknown bg-unknown/10"
                }`}
              >
                {meta.source === "overpass_live"
                  ? "LIVE OVERPASS OSM"
                  : "OSM OVERPASS SNAPSHOT"}
              </span>
            )}
          </div>
          <h1 className="font-display text-lg sm:text-xl font-semibold tracking-tight mt-0.5">
            PSCMR CET 3D Map, Geofence &amp; Signal Heatmap
          </h1>
          <p className="text-[11px] font-mono text-text-secondary mt-0.5">
            {PSCMR_REFERENCE.city} ({PSCMR_REFERENCE.lat.toFixed(6)},{" "}
            {PSCMR_REFERENCE.lon.toFixed(6)}) · Tilt, orbit, zoom, or click any
            3D building or Wi-Fi pin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter SSID or MAC..."
            aria-label="Filter spatial targets"
            className="h-9 w-40 sm:w-48 px-2.5 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
          />

          <select
            value={authFilter}
            onChange={(e) =>
              setAuthFilter(e.target.value as AuthClassification | "ALL")
            }
            aria-label="Filter by security type"
            className="h-9 px-2.5 py-0 leading-normal bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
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
            className={`h-9 px-2.5 border text-[11px] font-mono uppercase inline-flex items-center gap-1.5 ${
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
            onClick={() => setShowOsmTiles((v) => !v)}
            className={`h-9 px-2.5 border text-[11px] font-mono uppercase ${
              showOsmTiles
                ? "border-telemetry bg-telemetry/10 text-telemetry"
                : "border-border bg-bg text-text-secondary"
            }`}
          >
            OSM Tiles: {showOsmTiles ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setShowUncertainty((v) => !v)}
            className={`h-9 px-2.5 border text-[11px] font-mono uppercase ${
              showUncertainty
                ? "border-telemetry bg-telemetry/10 text-telemetry"
                : "border-border bg-bg text-text-secondary"
            }`}
          >
            GPS Rings
          </button>
        </div>
      </div>

      {/* Geofence + OSM Layers Bar */}
      <div className="border border-border bg-surface px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="cad-label mr-1">GEOFENCE</span>

          <button
            type="button"
            onClick={() => setIsPlacingGeofence((v) => !v)}
            className={`h-8 px-3 border text-[11px] font-mono inline-flex items-center gap-1.5 ${
              isPlacingGeofence
                ? "border-telemetry bg-telemetry text-white"
                : "border-border bg-bg text-text-primary hover:border-telemetry"
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>
              {isPlacingGeofence
                ? "Click Map Ground..."
                : geofence
                ? "Move Geofence"
                : "Set Geofence"}
            </span>
          </button>

          <button
            type="button"
            onClick={fitGeofenceToData}
            disabled={validGpsObs.length === 0}
            className="h-8 px-2.5 border border-border bg-bg text-[11px] font-mono text-text-secondary hover:text-text-primary disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Fit to Scan</span>
          </button>

          {geofence && (
            <>
              <div className="flex items-center gap-2 border border-border bg-bg px-2.5 h-8">
                <label
                  htmlFor="geofenceRadius"
                  className="text-[11px] font-mono text-text-secondary whitespace-nowrap"
                >
                  <strong className="text-text-primary">
                    {geofence.radiusMeters}m
                  </strong>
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
                  className="w-24 accent-[#F05E29]"
                />
              </div>

              <button
                type="button"
                onClick={() => setScopeToGeofence((v) => !v)}
                className={`h-8 px-2.5 border text-[11px] font-mono ${
                  scopeToGeofence
                    ? "border-telemetry bg-telemetry/10 text-telemetry"
                    : "border-border bg-bg text-text-secondary"
                }`}
              >
                Inside Only: {scopeToGeofence ? "ON" : "OFF"} ({insideBssidCount})
              </button>

              <button
                type="button"
                onClick={() => {
                  setGeofence(null);
                  setIsPlacingGeofence(false);
                }}
                className="h-8 px-2 border border-border bg-bg text-[11px] font-mono text-text-secondary hover:text-exposure inline-flex items-center"
                title="Clear geofence"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="cad-label inline-flex items-center gap-1 mr-1">
            <Layers className="w-3 h-3 text-telemetry" />
            3D LAYERS
          </span>
          {(
            [
              { key: "showCampusBuildings", label: "Campus" },
              { key: "showSurroundingBuildings", label: "Context" },
              { key: "showRoads", label: "Roads" },
              { key: "showBoundaryWall", label: "Wall" },
              { key: "showTrees", label: "Trees" },
              { key: "showLabels", label: "Labels" },
              { key: "highlightHeightSource", label: "Height Tags" },
            ] as Array<{ key: keyof CampusLayerVisibility; label: string }>
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleCampusLayer(item.key)}
              className={`h-7 px-2 border text-[10px] font-mono ${
                campusLayers[item.key]
                  ? "border-telemetry bg-telemetry/10 text-telemetry"
                  : "border-border bg-bg text-text-secondary"
              }`}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => void loadCampus(true)}
            disabled={refreshingLive || loadingCampus}
            className="h-7 px-2 border border-border bg-bg text-[10px] font-mono text-text-secondary hover:text-telemetry inline-flex items-center gap-1"
            title="Re-extract live from OpenStreetMap Overpass API"
          >
            <RefreshCw
              className={`w-3 h-3 ${refreshingLive ? "animate-spin" : ""}`}
            />
            <span>Live OSM</span>
          </button>

          <button
            type="button"
            onClick={downloadGeoJson}
            disabled={!campusGeo}
            className="h-7 px-2 border border-border bg-bg text-[10px] font-mono text-text-secondary hover:text-telemetry inline-flex items-center gap-1 disabled:opacity-40"
            title="Download converted GeoJSON"
          >
            <Download className="w-3 h-3" />
            <span>GeoJSON</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAuditPanel((v) => !v)}
            className={`h-7 px-2 border text-[10px] font-mono inline-flex items-center gap-1 ${
              showAuditPanel
                ? "border-unknown bg-unknown/10 text-unknown"
                : "border-border bg-bg text-text-secondary hover:text-text-primary"
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            <span>OSM Audit</span>
          </button>
        </div>
      </div>

      {!isLoading && observations.length === 0 && (
        <div className="border border-telemetry/50 bg-telemetry/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <span className="text-text-primary">
            No Wi-Fi scan observations loaded yet — load the PSCMR CET sample
            scan or upload a GhostESP/WiGLE CSV to display the RF heatmap.
          </span>
          <button
            type="button"
            disabled={loadingSample}
            onClick={() => void handleLoadCampusSample()}
            className="h-8 px-3 bg-telemetry text-white uppercase inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 shrink-0"
          >
            <Play className="w-3 h-3" />
            <span>
              {loadingSample ? "Loading..." : "Load Campus Wi-Fi Heatmap"}
            </span>
          </button>
        </div>
      )}

      {campusError && (
        <div className="border border-exposure bg-exposure/10 px-3 py-2 text-xs font-mono text-exposure">
          OSM OVERPASS NOTICE: {campusError}
        </div>
      )}

      {/* Main Unified 3D Map + Optional Inspector Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch pb-4 lg:pb-0">
        <div
          className={`${
            selectedOsmFeature || showAuditPanel
              ? "xl:col-span-8"
              : "xl:col-span-12"
          } h-[560px] xl:h-[calc(100vh-265px)] xl:min-h-[540px]`}
        >
          <UnifiedRf3DMap
            accessPoints={visibleAps}
            observations={visibleObservations}
            selectedBssid={selectedBssid}
            onSelectBssid={setSelectedBssid}
            showUncertaintyCircles={showUncertainty}
            showHeatmap={showHeatmap}
            geofence={geofence}
            clipHeatmapToGeofence={Boolean(geofence && scopeToGeofence)}
            isPlacingGeofence={isPlacingGeofence}
            onPlaceGeofence={handlePlaceGeofence}
            campusGeo={campusGeo}
            campusLayers={campusLayers}
            renderStyle={renderStyle}
            onChangeRenderStyle={setRenderStyle}
            selectedOsmFeature={selectedOsmFeature}
            onSelectOsmFeature={setSelectedOsmFeature}
            showOsmTiles={showOsmTiles}
          />
        </div>

        {(selectedOsmFeature || showAuditPanel) && (
          <div className="xl:col-span-4 space-y-4">
            {selectedOsmFeature && (
              <div className="border border-border bg-surface p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-telemetry" />
                    <span className="cad-label text-text-primary">
                      SELECTED 3D OSM BUILDING / FEATURE
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOsmFeature(null)}
                    className="font-mono text-[10px] text-text-muted hover:text-text-primary"
                  >
                    CLOSE
                  </button>
                </div>

                <div className="space-y-2.5 text-xs font-mono">
                  <div>
                    <div className="font-semibold text-text-primary">
                      {selectedOsmFeature.properties.name ??
                        selectedOsmFeature.properties.osmId}
                    </div>
                    <div className="text-[11px] text-text-secondary">
                      {selectedOsmFeature.properties.osmId} ·{" "}
                      {selectedOsmFeature.properties.category.replace(/_/g, " ")}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="border border-border bg-bg p-2">
                      <div className="cad-label">EXTRUDED HEIGHT</div>
                      <div className="text-text-primary mt-0.5 tabular-nums">
                        {selectedOsmFeature.properties.heightMeters !== null
                          ? `${selectedOsmFeature.properties.heightMeters} m`
                          : "Ground / Flat"}
                      </div>
                    </div>
                    <div className="border border-border bg-bg p-2">
                      <div className="cad-label">HEIGHT SOURCE</div>
                      <div className="text-text-primary mt-0.5 truncate">
                        {selectedOsmFeature.properties.heightSource ?? "N/A"}
                      </div>
                    </div>
                    <div className="border border-border bg-bg p-2">
                      <div className="cad-label">OSM LEVELS</div>
                      <div className="text-text-primary mt-0.5">
                        {selectedOsmFeature.properties.levels ?? "Missing in OSM"}
                      </div>
                    </div>
                    <div className="border border-border bg-bg p-2">
                      <div className="cad-label">ROOF SHAPE</div>
                      <div className="text-text-primary mt-0.5">
                        {selectedOsmFeature.properties.roofShape ?? "Flat (default)"}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="cad-label mb-1">RAW OSM TAGS</div>
                    <div className="border border-border bg-bg p-2.5 max-h-40 overflow-y-auto space-y-1 text-[11px]">
                      {Object.entries(selectedOsmFeature.properties.tags).map(
                        ([k, v]) => (
                          <div key={k} className="flex justify-between gap-2">
                            <span className="text-text-muted">{k}</span>
                            <span className="text-text-primary text-right break-all">
                              {v}
                            </span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showAuditPanel && meta && (
              <div className="border border-border bg-surface p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="cad-label text-text-primary">
                    OSM DATA COMPLETENESS AUDIT
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAuditPanel(false)}
                    className="font-mono text-[10px] text-text-muted hover:text-text-primary"
                  >
                    HIDE
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div className="border border-border bg-bg p-2">
                    <div className="cad-label">CAMPUS BUILDINGS</div>
                    <div className="text-sm font-semibold text-telemetry mt-0.5">
                      {meta.counts.campusBuildings}
                    </div>
                  </div>
                  <div className="border border-border bg-bg p-2">
                    <div className="cad-label">CONTEXT BUILDINGS</div>
                    <div className="text-sm font-semibold mt-0.5">
                      {meta.counts.surroundingBuildings}
                    </div>
                  </div>
                  <div className="border border-border bg-bg p-2">
                    <div className="cad-label">ROADS / PATHS</div>
                    <div className="text-sm font-semibold mt-0.5">
                      {meta.counts.roads} / {meta.counts.pathways}
                    </div>
                  </div>
                  <div className="border border-border bg-bg p-2">
                    <div className="cad-label">WITH HEIGHT / LEVELS</div>
                    <div className="text-sm font-semibold mt-0.5">
                      {meta.completeness.withExplicitHeight} /{" "}
                      {meta.completeness.withExplicitLevels}
                    </div>
                  </div>
                </div>

                <ul className="space-y-1.5 text-[11px] font-mono text-text-secondary">
                  {meta.missingDataNotices.map((notice, idx) => (
                    <li
                      key={idx}
                      className="border border-border-subtle bg-bg px-2.5 py-1.5 leading-relaxed"
                    >
                      {notice}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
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
