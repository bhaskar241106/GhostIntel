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
import type { GeofenceArea } from "@/lib/spatial/projection";

interface LeafletRfMapProps {
  observations: ObservationRecord[];
  accessPoints: AccessPointRecord[];
  selectedBssid: string | null;
  onSelectBssid: (bssid: string) => void;
  showUncertaintyCircles: boolean;
  showHeatmap: boolean;
  geofence: GeofenceArea | null;
  clipHeatmapToGeofence: boolean;
  isPlacingGeofence: boolean;
  onPlaceGeofence: (lat: number, lon: number) => void;
  onMoveGeofence: (lat: number, lon: number) => void;
}

const AUTH_HEX: Record<AuthClassification, string> = {
  OPEN: "#E03A34",
  ENHANCED_OPEN: "#D99621",
  PROTECTED: "#3E8262",
  UNKNOWN: "#8A8D91",
};

const AUTH_LABEL: Record<AuthClassification, string> = {
  OPEN: "Open (No Password)",
  ENHANCED_OPEN: "Enhanced Open",
  PROTECTED: "Password Protected",
  UNKNOWN: "Unknown Security",
};

/** Build a 256x4 RGBA color lookup table for RF signal heatmap rendering. */
function createHeatmapPalette(): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Uint8ClampedArray(256 * 4);
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, "rgba(16, 185, 129, 0)");
  grad.addColorStop(0.25, "rgba(45, 212, 191, 0.55)");
  grad.addColorStop(0.5, "rgba(62, 130, 98, 0.72)");
  grad.addColorStop(0.75, "rgba(217, 150, 33, 0.85)");
  grad.addColorStop(0.92, "rgba(240, 94, 41, 0.92)");
  grad.addColorStop(1.0, "rgba(224, 58, 52, 0.96)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}

export function LeafletRfMap({
  observations,
  accessPoints,
  selectedBssid,
  onSelectBssid,
  showUncertaintyCircles,
  showHeatmap,
  geofence,
  clipHeatmapToGeofence,
  isPlacingGeofence,
  onPlaceGeofence,
  onMoveGeofence,
}: LeafletRfMapProps) {
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<LType.Map | null>(null);
  const layerGroupRef = React.useRef<LType.LayerGroup | null>(null);
  const geofenceGroupRef = React.useRef<LType.LayerGroup | null>(null);
  const heatmapCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const paletteRef = React.useRef<Uint8ClampedArray | null>(null);
  const lastBoundsKeyRef = React.useRef<string>("");
  const [mapReady, setMapReady] = React.useState(false);

  const isPlacingRef = React.useRef(isPlacingGeofence);
  isPlacingRef.current = isPlacingGeofence;
  const onPlaceRef = React.useRef(onPlaceGeofence);
  onPlaceRef.current = onPlaceGeofence;
  const onMoveRef = React.useRef(onMoveGeofence);
  onMoveRef.current = onMoveGeofence;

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
        minZoom: 2,
        maxBounds: [
          [-85, -180],
          [85, 180],
        ],
        maxBoundsViscosity: 1.0,
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
        noWrap: true,
      }).addTo(map);

      // Dedicated pane between tiles (200) and overlay vectors (400) for RF heatmap
      const heatPane = map.createPane("rfHeatmap");
      heatPane.style.zIndex = "350";
      heatPane.style.pointerEvents = "none";

      const heatCanvas = document.createElement("canvas");
      heatCanvas.style.position = "absolute";
      heatCanvas.style.top = "0";
      heatCanvas.style.left = "0";
      heatCanvas.style.pointerEvents = "none";
      heatPane.appendChild(heatCanvas);
      heatmapCanvasRef.current = heatCanvas;

      const layerGroup = L.layerGroup().addTo(map);
      const geofenceGroup = L.layerGroup().addTo(map);

      map.on("click", (e: LType.LeafletMouseEvent) => {
        if (isPlacingRef.current) {
          onPlaceRef.current(e.latlng.lat, e.latlng.lng);
        }
      });

      mapRef.current = map;
      layerGroupRef.current = layerGroup;
      geofenceGroupRef.current = geofenceGroup;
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
        geofenceGroupRef.current = null;
        heatmapCanvasRef.current = null;
      }
    };
  }, []);

  // Sync Leaflet dark tile class on theme change
  React.useEffect(() => {
    if (!mapReady || !containerRef.current) return;
    containerRef.current.classList.toggle("leaflet-dark-tiles", isDark);
  }, [isDark, mapReady]);

  // Draw RF Signal Heatmap onto dedicated Leaflet pane
  React.useEffect(() => {
    const map = mapRef.current;
    const canvas = heatmapCanvasRef.current;
    if (!mapReady || !map || !canvas) return;

    let cancelled = false;

    import("leaflet").then((L) => {
      if (cancelled) return;

      const drawHeatmap = () => {
        const size = map.getSize();
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;

        if (canvas.width !== size.x || canvas.height !== size.y) {
          canvas.width = size.x;
          canvas.height = size.y;
        }

        // Keep canvas aligned with container origin inside Leaflet's transformed mapPane
        const topLeft = map.containerPointToLayerPoint([0, 0]);
        L.DomUtil.setPosition(canvas, topLeft);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (!showHeatmap || gpsObservations.length === 0) return;

        if (!paletteRef.current) {
          paletteRef.current = createHeatmapPalette();
        }
        const palette = paletteRef.current;

        // Offscreen grayscale accumulation buffer
        const alphaCanvas = document.createElement("canvas");
        alphaCanvas.width = size.x;
        alphaCanvas.height = size.y;
        const aCtx = alphaCanvas.getContext("2d");
        if (!aCtx) return;

        const zoom = map.getZoom();
        const radiusPx = Math.max(20, Math.min(54, zoom * 3));

        for (const obs of gpsObservations.slice(0, 1500)) {
          const lat = obs.latitude as number;
          const lon = obs.longitude as number;
          const pt = map.latLngToContainerPoint([lat, lon]);
          if (
            pt.x < -radiusPx ||
            pt.y < -radiusPx ||
            pt.x > size.x + radiusPx ||
            pt.y > size.y + radiusPx
          ) {
            continue;
          }

          // Weight intensity by RSSI (-100..-30 dBm -> 0.25..0.9)
          const rssi = obs.rssi ?? -80;
          const intensity = Math.max(
            0.25,
            Math.min(0.9, (rssi + 105) / 75)
          );

          const grad = aCtx.createRadialGradient(
            pt.x,
            pt.y,
            0,
            pt.x,
            pt.y,
            radiusPx
          );
          grad.addColorStop(0, `rgba(0, 0, 0, ${intensity})`);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          aCtx.fillStyle = grad;
          aCtx.beginPath();
          aCtx.arc(pt.x, pt.y, radiusPx, 0, Math.PI * 2);
          aCtx.fill();
        }

        const imgData = aCtx.getImageData(0, 0, size.x, size.y);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha === 0) continue;
          const offset = alpha * 4;
          data[i] = palette[offset];
          data[i + 1] = palette[offset + 1];
          data[i + 2] = palette[offset + 2];
          data[i + 3] = Math.min(210, palette[offset + 3]);
        }
        aCtx.putImageData(imgData, 0, 0);

        ctx.save();
        if (geofence && clipHeatmapToGeofence) {
          const centerPt = map.latLngToContainerPoint([
            geofence.lat,
            geofence.lon,
          ]);
          const bounds = L.latLng(geofence.lat, geofence.lon).toBounds(
            geofence.radiusMeters * 2
          );
          const eastPt = map.latLngToContainerPoint([
            geofence.lat,
            bounds.getEast(),
          ]);
          const pxRadius = Math.max(4, Math.abs(eastPt.x - centerPt.x));
          ctx.beginPath();
          ctx.arc(centerPt.x, centerPt.y, pxRadius, 0, Math.PI * 2);
          ctx.clip();
        }
        ctx.drawImage(alphaCanvas, 0, 0);
        ctx.restore();
      };

      drawHeatmap();
      map.on("moveend zoomend viewreset resize", drawHeatmap);

      return () => {
        map.off("moveend zoomend viewreset resize", drawHeatmap);
      };
    });

    return () => {
      cancelled = true;
    };
  }, [
    mapReady,
    showHeatmap,
    gpsObservations,
    geofence,
    clipHeatmapToGeofence,
  ]);

  // Render Geofence boundary & draggable center handle
  React.useEffect(() => {
    const map = mapRef.current;
    const fenceGroup = geofenceGroupRef.current;
    if (!mapReady || !map || !fenceGroup) return;

    import("leaflet").then((L) => {
      fenceGroup.clearLayers();
      if (!geofence) return;

      L.circle([geofence.lat, geofence.lon], {
        radius: geofence.radiusMeters,
        color: "#F05E29",
        weight: 2,
        dashArray: "6 6",
        fillColor: "#F05E29",
        fillOpacity: 0.07,
        interactive: false,
      }).addTo(fenceGroup);

      const handleIcon = L.divIcon({
        className: "geofence-center-handle",
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:#F05E29;border:2px solid #FFFFFF;box-shadow:0 0 0 2px rgba(240,94,41,0.45);cursor:grab;"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });

      const marker = L.marker([geofence.lat, geofence.lon], {
        icon: handleIcon,
        draggable: true,
      });

      marker.bindTooltip(
        `<div style="font-family:monospace;font-size:11px;">
          <strong>GEOFENCE CENTER</strong><br/>
          Radius: ${geofence.radiusMeters}m<br/>
          Drag pin to reposition
        </div>`,
        { direction: "top" }
      );

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        onMoveRef.current(pos.lat, pos.lng);
      });

      marker.addTo(fenceGroup);
    });
  }, [mapReady, geofence]);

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
            fillOpacity: 0.05,
          }).addTo(layerGroup);
        }

        const radiusPx = isSelected
          ? 7.5
          : obs.rssi !== null
          ? Math.max(4, Math.min(6.5, (obs.rssi + 110) / 10))
          : 4.5;

        const marker = L.circleMarker([lat, lon], {
          radius: radiusPx,
          color: isSelected ? "#F05E29" : color,
          weight: isSelected ? 2.5 : 1.25,
          fillColor: color,
          fillOpacity: 0.9,
        });

        marker.bindTooltip(
          `<div style="font-family:monospace;font-size:11px;line-height:1.45;">
            <strong>${obs.ssid ?? "&lt;Hidden Wi-Fi&gt;"}</strong><br/>
            MAC: ${obs.bssid}<br/>
            Security: ${AUTH_LABEL[obs.auth_classification]}<br/>
            Signal: ${obs.rssi ?? "—"} dBm<br/>
            GPS Accuracy: ${obs.accuracy_meters ? `±${obs.accuracy_meters}m` : "N/A"}<br/>
            Scans: ${ap?.observation_count ?? 1}
          </div>`,
          { direction: "top" }
        );

        marker.on("click", () => {
          if (!isPlacingRef.current) {
            onSelectBssid(obs.bssid);
          }
        });

        marker.addTo(layerGroup);
      }

      const boundsKey = `${gpsObservations.length}:${gpsObservations[0]?.id ?? ""}:${
        gpsObservations[gpsObservations.length - 1]?.id ?? ""
      }`;
      if (bounds.length > 0 && lastBoundsKeyRef.current !== boundsKey) {
        lastBoundsKeyRef.current = boundsKey;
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
    <div className="relative w-full h-full min-h-[380px] border border-border bg-bg overflow-hidden">
      <div
        ref={containerRef}
        className={`w-full h-full min-h-[380px] z-10 ${
          isDark ? "leaflet-dark-tiles" : ""
        } ${isPlacingGeofence ? "!cursor-crosshair" : ""}`}
      />

      {isPlacingGeofence && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 w-full max-w-md">
          <div className="bg-telemetry text-white px-3.5 py-2 text-center font-mono text-xs shadow-sm">
            Click anywhere on the map to set the Geofence center
          </div>
        </div>
      )}

      {!isPlacingGeofence && gpsObservations.length === 0 && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 w-full max-w-md">
          <div className="bg-surface/95 border border-border px-3.5 py-2.5 text-center backdrop-blur-sm">
            <div className="cad-label">NO GPS PINS IN CURRENT VIEW</div>
            <p className="text-[11px] font-mono text-text-secondary mt-1">
              {geofence
                ? "No Wi-Fi observations fall inside this geofence. Try increasing the radius or moving the pin."
                : "Upload a Wi-Fi scan CSV with GPS coordinates to plot signals here."}
            </p>
          </div>
        </div>
      )}

      {/* Map Disclaimer, Heatmap Scale & Security Legend */}
      <div className="absolute bottom-7 left-2 right-2 z-20 pointer-events-none flex flex-wrap items-center justify-between gap-2">
        <div className="bg-surface/95 border border-border px-2.5 py-1.5 text-[10px] font-mono text-text-secondary pointer-events-auto">
          PINS SHOW SCANNER LOCATION (APPROXIMATE)
        </div>

        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          {showHeatmap && (
            <div className="bg-surface/95 border border-border px-2.5 py-1.5 flex items-center gap-2 text-[10px] font-mono text-text-secondary">
              <span>HEAT:</span>
              <span>WEAK</span>
              <span
                className="w-16 h-2 inline-block border border-border-subtle"
                style={{
                  background:
                    "linear-gradient(90deg, #2dd4bf, #3e8262, #d99621, #f05e29, #e03a34)",
                }}
              />
              <span>STRONG</span>
            </div>
          )}

          <div className="bg-surface/95 border border-border px-2.5 py-1.5 flex flex-wrap items-center gap-3 text-[10px] font-mono">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-protected inline-block" /> Protected
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-unknown inline-block" /> Enhanced Open
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-exposure inline-block" /> Open
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-text-secondary inline-block" /> Unknown
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
