"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import "leaflet/dist/leaflet.css";
import type LType from "leaflet";
import type {
  AccessPointRecord,
  AuthClassification,
  ObservationRecord,
} from "@/types/intel";

interface LeafletRfMapProps {
  observations: ObservationRecord[];
  accessPoints: AccessPointRecord[];
  selectedBssid: string | null;
  onSelectBssid: (bssid: string) => void;
  showUncertaintyCircles: boolean;
}

const AUTH_HEX: Record<AuthClassification, string> = {
  OPEN: "#E03A34",
  ENHANCED_OPEN: "#D99621",
  PROTECTED: "#3E8262",
  UNKNOWN: "#8A8D91",
};

export function LeafletRfMap({
  observations,
  accessPoints,
  selectedBssid,
  onSelectBssid,
  showUncertaintyCircles,
}: LeafletRfMapProps) {
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<LType.Map | null>(null);
  const layerGroupRef = React.useRef<LType.LayerGroup | null>(null);
  const tileLayerRef = React.useRef<LType.TileLayer | null>(null);
  const [mapReady, setMapReady] = React.useState(false);

  const apMap = React.useMemo(
    () => new Map(accessPoints.map((ap) => [ap.bssid, ap])),
    [accessPoints]
  );

  const gpsObservations = React.useMemo(
    () =>
      observations.filter(
        (o) => o.has_valid_gps && o.latitude !== null && o.longitude !== null
      ),
    [observations]
  );

  // Initialize Leaflet map once on mount
  React.useEffect(() => {
    let mounted = true;
    if (!containerRef.current || mapRef.current) return;

    import("leaflet").then((L) => {
      if (!mounted || !containerRef.current) return;
      const map = L.map(containerRef.current, {
        center: [20, 0],
        zoom: 2,
        zoomControl: true,
        attributionControl: true,
      });

      const layerGroup = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = layerGroup;

      const tileUrl = isDark
        ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

      tileLayerRef.current = L.tileLayer(tileUrl, {
        attribution: "&copy; OpenStreetMap &copy; CARTO",
        maxZoom: 20,
      }).addTo(map);

      setMapReady(true);
    });

    const resizeObserver = new ResizeObserver(() => {
      mapRef.current?.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      mounted = false;
      resizeObserver.disconnect();
      setMapReady(false);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
        tileLayerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap tile layer on theme change
  React.useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    import("leaflet").then((L) => {
      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
      }
      const tileUrl = isDark
        ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        : "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

      tileLayerRef.current = L.tileLayer(tileUrl, {
        attribution: "&copy; OpenStreetMap &copy; CARTO",
        maxZoom: 20,
      }).addTo(map);
    });
  }, [isDark, mapReady]);

  // Render markers & GPS uncertainty circles
  React.useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!mapReady || !map || !layerGroup) return;

    import("leaflet").then((L) => {
      layerGroup.clearLayers();

      if (gpsObservations.length === 0) return;

      const bounds: LType.LatLngExpression[] = [];

      for (const obs of gpsObservations.slice(0, 1500)) {
        const lat = obs.latitude as number;
        const lon = obs.longitude as number;
        bounds.push([lat, lon]);

        const color = AUTH_HEX[obs.auth_classification];
        const isSelected = selectedBssid === obs.bssid;
        const ap = apMap.get(obs.bssid);

        if (
          showUncertaintyCircles &&
          obs.accuracy_meters !== null &&
          obs.accuracy_meters > 0
        ) {
          L.circle([lat, lon], {
            radius: obs.accuracy_meters,
            color,
            weight: isSelected ? 1.5 : 0.75,
            opacity: 0.45,
            fillColor: color,
            fillOpacity: 0.06,
          }).addTo(layerGroup);
        }

        const radiusPx = isSelected
          ? 7
          : obs.rssi !== null
          ? Math.max(3.5, Math.min(6.5, (obs.rssi + 110) / 10))
          : 4;

        const marker = L.circleMarker([lat, lon], {
          radius: radiusPx,
          color: isSelected ? "#F05E29" : color,
          weight: isSelected ? 2.5 : 1.25,
          fillColor: color,
          fillOpacity: 0.85,
        });

        marker.bindTooltip(
          `<div style="font-family:monospace;font-size:11px;">
            <strong>${obs.bssid}</strong><br/>
            SSID: ${obs.ssid ?? "&lt;HIDDEN&gt;"}<br/>
            AUTH: ${obs.auth_classification}<br/>
            RSSI: ${obs.rssi ?? "—"} dBm<br/>
            RECEIVER POS: ${lat.toFixed(5)}, ${lon.toFixed(5)}<br/>
            ACCURACY: ${obs.accuracy_meters ? `±${obs.accuracy_meters}m` : "N/A"}<br/>
            OBS COUNT: ${ap?.observation_count ?? 1}
          </div>`,
          { direction: "top" }
        );

        marker.on("click", () => {
          onSelectBssid(obs.bssid);
        });

        marker.addTo(layerGroup);
      }

      if (bounds.length > 0) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36], maxZoom: 17 });
      }
    });
  }, [
    mapReady,
    gpsObservations,
    selectedBssid,
    showUncertaintyCircles,
    apMap,
    onSelectBssid,
  ]);

  return (
    <div className="relative w-full h-full min-h-[380px] border border-border bg-bg">
      <div ref={containerRef} className="w-full h-full min-h-[380px] z-10" />

      {gpsObservations.length === 0 && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/85 pointer-events-none p-6 text-center">
          <div>
            <div className="cad-label">2D GEOSPATIAL MAP // NO GPS TELEMETRY</div>
            <p className="text-xs font-mono text-text-secondary mt-2 max-w-sm">
              No valid GPS coordinates in the active filter. Observations
              represent receiver position, not confirmed router coordinates.
            </p>
          </div>
        </div>
      )}

      {/* Map Disclaimer & Legend */}
      <div className="absolute bottom-2 left-2 right-2 z-20 pointer-events-none flex flex-wrap items-center justify-between gap-2">
        <div className="bg-surface/95 border border-border px-2.5 py-1.5 text-[10px] font-mono text-text-secondary pointer-events-auto">
          RECEIVER OBSERVATION POSITION (NOT EXACT AP LOCATION)
        </div>
        <div className="bg-surface/95 border border-border px-2.5 py-1.5 flex items-center gap-3 text-[10px] font-mono pointer-events-auto">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 bg-protected inline-block" /> PROTECTED
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 bg-unknown inline-block" /> ENH. OPEN
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 bg-exposure inline-block" /> OPEN
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 bg-text-secondary inline-block" /> UNKNOWN
          </span>
        </div>
      </div>
    </div>
  );
}
