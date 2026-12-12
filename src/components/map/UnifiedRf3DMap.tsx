"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Grid, Html, OrbitControls, Sky } from "@react-three/drei";
import { useTheme } from "next-themes";
import { Compass, Maximize2, Minimize2 } from "lucide-react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type {
  AccessPointRecord,
  AuthClassification,
  ObservationRecord,
} from "@/types/intel";
import {
  buildSpatialField,
  haversineMeters,
  projectLatLonToMeters,
  type GeofenceArea,
  type SpatialBssidNode,
} from "@/lib/spatial/projection";
import {
  PSCMR_REFERENCE,
  wgs84ToLocalMeters,
  type CampusGeoJsonCollection,
  type GeoJsonFeature,
} from "@/lib/campus/overpass-geojson";
import {
  CampusGeometryLayers,
  getPolygonCentroidLocal,
  type CampusLayerVisibility,
  type CampusRenderStyle,
} from "@/components/campus/CampusGeometryLayers";

export type MapCameraPreset =
  | "3D_ORBIT"
  | "MAIN_BLOCK"
  | "2D_TOP"
  | "STREET"
  | "REGION_150KM"
  | "SCAN_AREA";

interface UnifiedRf3DMapProps {
  accessPoints: AccessPointRecord[];
  observations: ObservationRecord[];
  selectedBssid: string | null;
  onSelectBssid: (bssid: string) => void;
  showUncertaintyCircles: boolean;
  showHeatmap: boolean;
  geofence: GeofenceArea | null;
  clipHeatmapToGeofence: boolean;
  isPlacingGeofence: boolean;
  onPlaceGeofence: (lat: number, lon: number) => void;
  campusGeo: CampusGeoJsonCollection | null;
  campusLayers: CampusLayerVisibility;
  renderStyle: CampusRenderStyle;
  onChangeRenderStyle: (style: CampusRenderStyle) => void;
  selectedOsmFeature: GeoJsonFeature | null;
  onSelectOsmFeature: (f: GeoJsonFeature | null) => void;
  showOsmTiles: boolean;
}

const POSTURE_COLORS: Record<AuthClassification, string> = {
  OPEN: "#E03A34",
  ENHANCED_OPEN: "#D99621",
  PROTECTED: "#3E8262",
  UNKNOWN: "#8A8D91",
};

// Web Mercator slippy-tile math
function lon2tileX(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}
function lat2tileY(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
}
function tileX2lon(x: number, zoom: number): number {
  return (x / Math.pow(2, zoom)) * 360 - 180;
}
function tileY2lat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function localMetersToWgs84(
  eastMeters: number,
  northMeters: number,
  originLat: number,
  originLon: number
): { lat: number; lon: number } {
  const latRad = (originLat * Math.PI) / 180;
  const earthR = 6371000;
  const lat = originLat + (northMeters / earthR) * (180 / Math.PI);
  const lon =
    originLon +
    (eastMeters / (earthR * Math.cos(latRad))) * (180 / Math.PI);
  return { lat, lon };
}

const osmImageCache = new Map<string, HTMLImageElement>();

function OsmTilePlane({
  tx,
  ty,
  zoom,
  yElevation,
  originLat,
  originLon,
  isDark,
  glAnisotropy,
}: {
  tx: number;
  ty: number;
  zoom: number;
  yElevation: number;
  originLat: number;
  originLon: number;
  isDark: boolean;
  glAnisotropy: number;
}) {
  const [texture, setTexture] = React.useState<THREE.Texture | null>(null);

  const bounds = React.useMemo(() => {
    const lonW = tileX2lon(tx, zoom);
    const lonE = tileX2lon(tx + 1, zoom);
    const latN = tileY2lat(ty, zoom);
    const latS = tileY2lat(ty + 1, zoom);
    const nw = wgs84ToLocalMeters(latN, lonW, originLat, originLon);
    const se = wgs84ToLocalMeters(latS, lonE, originLat, originLon);
    const width = Math.abs(se.east - nw.east);
    const depth = Math.abs(nw.north - se.north);
    const cx = (nw.east + se.east) / 2;
    const cz = -((nw.north + se.north) / 2);
    return { width, depth, cx, cz };
  }, [tx, ty, zoom, originLat, originLon]);

  React.useEffect(() => {
    let cancelled = false;
    let createdTex: THREE.Texture | null = null;
    const url = `https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`;

    const buildTex = (img: HTMLImageElement) => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      if (isDark) {
        ctx.filter =
          "invert(100%) hue-rotate(180deg) brightness(86%) contrast(96%) saturate(70%)";
      }
      ctx.drawImage(img, 0, 0);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = glAnisotropy;
      tex.needsUpdate = true;
      createdTex = tex;
      setTexture(tex);
    };

    const cached = osmImageCache.get(url);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      buildTex(cached);
    } else {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        osmImageCache.set(url, img);
        buildTex(img);
      };
      img.src = url;
    }

    return () => {
      cancelled = true;
      createdTex?.dispose();
    };
  }, [tx, ty, zoom, isDark, glAnisotropy]);

  if (!texture) return null;

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[bounds.cx, yElevation, bounds.cz]}
      renderOrder={-150 + zoom}
    >
      <planeGeometry args={[bounds.width, bounds.depth]} />
      <meshBasicMaterial
        map={texture}
        toneMapped={false}
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

/**
 * Multi-LOD OpenStreetMap Tile Pyramid covering a ~150km+ radius around Vijayawada
 * down to zoom-18 street-level detail beneath the 3D PSCMR CET campus.
 */
function OsmRegionalPyramid({
  centerLat,
  centerLon,
  originLat,
  originLon,
  isDark,
}: {
  centerLat: number;
  centerLon: number;
  originLat: number;
  originLon: number;
  isDark: boolean;
}) {
  const { gl, camera } = useThree();
  const maxAnisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const [lodBand, setLodBand] = React.useState<"CAMPUS" | "CITY" | "METRO" | "REGION">("CAMPUS");

  useFrame(() => {
    const h = camera.position.y;
    const next: typeof lodBand =
      h > 25000 ? "REGION" : h > 4500 ? "METRO" : h > 1100 ? "CITY" : "CAMPUS";
    if (next !== lodBand) {
      setLodBand(next);
    }
  });

  const tileSpecs = React.useMemo(() => {
    const tiers =
      lodBand === "REGION"
        ? [
            { zoom: 8, radiusTiles: 1, yElevation: -0.05 }, // ~450km x 450km (>150km radius)
            { zoom: 10, radiusTiles: 1, yElevation: -0.02 }, // ~115km x 115km
          ]
        : lodBand === "METRO"
        ? [
            { zoom: 11, radiusTiles: 1, yElevation: -0.05 }, // ~58km x 58km
            { zoom: 13, radiusTiles: 2, yElevation: -0.02 }, // ~22km x 22km
          ]
        : lodBand === "CITY"
        ? [
            { zoom: 14, radiusTiles: 2, yElevation: -0.05 }, // ~12km x 12km
            { zoom: 16, radiusTiles: 2, yElevation: -0.02 }, // ~3km x 3km
          ]
        : [
            { zoom: 16, radiusTiles: 2, yElevation: -0.03 }, // ~3km x 3km surrounding streets
            { zoom: 18, radiusTiles: 2, yElevation: 0.0 }, // ~760m x 760m PSCMR CET streets
          ];

    const list: Array<{
      tx: number;
      ty: number;
      zoom: number;
      yElevation: number;
    }> = [];

    for (const tier of tiers) {
      const cx = lon2tileX(centerLon, tier.zoom);
      const cy = lat2tileY(centerLat, tier.zoom);
      const maxIdx = Math.pow(2, tier.zoom) - 1;
      for (let dx = -tier.radiusTiles; dx <= tier.radiusTiles; dx++) {
        for (let dy = -tier.radiusTiles; dy <= tier.radiusTiles; dy++) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (tx >= 0 && tx <= maxIdx && ty >= 0 && ty <= maxIdx) {
            list.push({ tx, ty, zoom: tier.zoom, yElevation: tier.yElevation });
          }
        }
      }
    }
    return list;
  }, [centerLat, centerLon, lodBand]);

  return (
    <group>
      {tileSpecs.map((t) => (
        <OsmTilePlane
          key={`${t.zoom}-${t.tx}-${t.ty}-${isDark ? "d" : "l"}`}
          tx={t.tx}
          ty={t.ty}
          zoom={t.zoom}
          yElevation={t.yElevation}
          originLat={originLat}
          originLon={originLon}
          isDark={isDark}
          glAnisotropy={maxAnisotropy}
        />
      ))}
    </group>
  );
}

function createHeatmapPalette(): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Uint8ClampedArray(256 * 4);
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, "rgba(45, 212, 191, 0)");
  grad.addColorStop(0.18, "rgba(45, 212, 191, 0.55)");
  grad.addColorStop(0.42, "rgba(62, 168, 108, 0.72)");
  grad.addColorStop(0.68, "rgba(234, 179, 8, 0.85)");
  grad.addColorStop(0.86, "rgba(240, 94, 41, 0.94)");
  grad.addColorStop(1.0, "rgba(224, 58, 52, 0.98)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}

function pointInRing2D(x: number, z: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const zi = ring[i][1];
    const xj = ring[j][0];
    const zj = ring[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

interface BuildingFootprintBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  ring: Array<[number, number]>;
  height: number;
}

function buildFootprintIndex(
  campusGeo: CampusGeoJsonCollection | null,
  originLat: number,
  originLon: number
): BuildingFootprintBounds[] {
  if (!campusGeo) return [];
  const list: BuildingFootprintBounds[] = [];
  for (const f of campusGeo.features) {
    if (
      f.properties.category !== "campus_building" &&
      f.properties.category !== "surrounding_building"
    ) {
      continue;
    }
    const rings =
      f.geometry.type === "Polygon"
        ? [f.geometry.coordinates[0]]
        : f.geometry.type === "MultiPolygon"
        ? f.geometry.coordinates.map((p) => p[0])
        : [];
    const h = f.properties.heightMeters ?? 4.0;
    for (const r of rings) {
      if (!r || r.length < 3) continue;
      let minX = Infinity,
        maxX = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
      const localRing: Array<[number, number]> = r.map(([lon, lat]) => {
        const pt = wgs84ToLocalMeters(lat, lon, originLat, originLon);
        const x = pt.east;
        const z = -pt.north;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
        return [x, z];
      });
      list.push({ minX, maxX, minZ, maxZ, ring: localRing, height: h });
    }
  }
  return list;
}

function getBuildingHeightAtXZ(
  x: number,
  z: number,
  footprints: BuildingFootprintBounds[]
): number {
  for (const b of footprints) {
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) continue;
    if (pointInRing2D(x, z, b.ring)) return b.height;
  }
  return 0;
}

/**
 * Neat, vivid RF heatmap surface + translucent 3D signal canopy (no ugly tall 3D poles).
 * Renders above roads/courts (y = 0.14) and only shades areas with actual signal coverage.
 */
function CleanRfHeatmapLayer({
  observations,
  originLat,
  originLon,
  geofence,
  clipToGeofence,
}: {
  observations: ObservationRecord[];
  originLat: number;
  originLon: number;
  geofence: GeofenceArea | null;
  clipToGeofence: boolean;
}) {
  const spanMeters = 520;
  const texSize = 1024;

  const { groundTexture, contourGeo, centerXZ } = React.useMemo(() => {
    const gpsObs = observations.filter(
      (o) => o.has_valid_gps && o.latitude !== null && o.longitude !== null
    );
    if (gpsObs.length === 0) {
      return {
        groundTexture: null,
        contourGeo: null,
        centerXZ: [0, 0] as [number, number],
      };
    }

    const projected = gpsObs.slice(0, 1500).map((obs) => {
      const pt = projectLatLonToMeters(
        obs.latitude as number,
        obs.longitude as number,
        originLat,
        originLon
      );
      const rssi = obs.rssi ?? -80;
      const intensity = Math.max(0.32, Math.min(0.98, (rssi + 100) / 62));
      return { x: pt.xMeters, z: pt.zMeters, norm: intensity };
    });

    // Center the heatmap texture around the observations centroid
    const cxMeters =
      projected.reduce((s, p) => s + p.x, 0) / projected.length;
    const czMeters =
      projected.reduce((s, p) => s + p.z, 0) / projected.length;

    const palette = createHeatmapPalette();
    const alphaCanvas = document.createElement("canvas");
    alphaCanvas.width = texSize;
    alphaCanvas.height = texSize;
    const aCtx = alphaCanvas.getContext("2d");
    if (!aCtx) {
      return {
        groundTexture: null,
        contourGeo: null,
        centerXZ: [cxMeters, czMeters] as [number, number],
      };
    }

    const pxPerMeter = texSize / spanMeters;
    const radiusPx = 46; // ~23m distinct AP hotspot radius

    for (const p of projected) {
      const lx = p.x - cxMeters;
      const lz = p.z - czMeters;
      const px = texSize / 2 + lx * pxPerMeter;
      const py = texSize / 2 + lz * pxPerMeter;

      if (
        px < -radiusPx ||
        py < -radiusPx ||
        px > texSize + radiusPx ||
        py > texSize + radiusPx
      ) {
        continue;
      }

      const grad = aCtx.createRadialGradient(px, py, 0, px, py, radiusPx);
      grad.addColorStop(0, `rgba(0,0,0,${p.norm})`);
      grad.addColorStop(0.4, `rgba(0,0,0,${p.norm * 0.68})`);
      grad.addColorStop(0.75, `rgba(0,0,0,${p.norm * 0.28})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(px, py, radiusPx, 0, Math.PI * 2);
      aCtx.fill();
    }

    const imgData = aCtx.getImageData(0, 0, texSize, texSize);
    const data = imgData.data;
    // Copy raw alpha field to draw crisp iso-dBm contour rings
    const alphaSnap = new Uint8Array(texSize * texSize);
    for (let p = 0; p < alphaSnap.length; p++) {
      alphaSnap[p] = data[p * 4 + 3];
    }

    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha === 0) continue;
      const offset = alpha * 4;
      data[i] = palette[offset];
      data[i + 1] = palette[offset + 1];
      data[i + 2] = palette[offset + 2];
      data[i + 3] = Math.min(235, palette[offset + 3]);
    }

    // Draw crisp iso-RSSI contour rings at intensity thresholds (85, 145, 200)
    const levels = [85, 145, 200];
    for (let y = 1; y < texSize - 1; y++) {
      for (let x = 1; x < texSize - 1; x++) {
        const idx = y * texSize + x;
        const v = alphaSnap[idx];
        if (v === 0) continue;
        const right = alphaSnap[idx + 1];
        const down = alphaSnap[idx + texSize];
        for (const lvl of levels) {
          if (
            (v >= lvl && (right < lvl || down < lvl)) ||
            (v < lvl && (right >= lvl || down >= lvl))
          ) {
            const o = idx * 4;
            data[o] = 255;
            data[o + 1] = 255;
            data[o + 2] = 255;
            data[o + 3] = 210;
            break;
          }
        }
      }
    }
    aCtx.putImageData(imgData, 0, 0);

    const outCanvas = document.createElement("canvas");
    outCanvas.width = texSize;
    outCanvas.height = texSize;
    const outCtx = outCanvas.getContext("2d");
    if (!outCtx) {
      return {
        groundTexture: null,
        contourGeo: null,
        centerXZ: [cxMeters, czMeters] as [number, number],
      };
    }

    outCtx.save();
    if (geofence && clipToGeofence) {
      const cpt = projectLatLonToMeters(
        geofence.lat,
        geofence.lon,
        originLat,
        originLon
      );
      const gx = texSize / 2 + (cpt.xMeters - cxMeters) * pxPerMeter;
      const gy = texSize / 2 + (cpt.zMeters - czMeters) * pxPerMeter;
      const rPx = geofence.radiusMeters * pxPerMeter;
      outCtx.beginPath();
      outCtx.arc(gx, gy, rPx, 0, Math.PI * 2);
      outCtx.clip();
    }
    outCtx.drawImage(alphaCanvas, 0, 0);
    outCtx.restore();

    const tex = new THREE.CanvasTexture(outCanvas);
    tex.anisotropy = 4;
    tex.needsUpdate = true;

    // Gentle translucent 3D signal elevation canopy with RGBA vertex colors
    const gridSpan = 420;
    const segs = 64;
    const cGeo = new THREE.PlaneGeometry(gridSpan, gridSpan, segs, segs);
    cGeo.rotateX(-Math.PI / 2);
    const posAttr = cGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 4);
    const sigmaSq = 2 * 16 * 16;
    const cTmp = new THREE.Color();

    const fencePt =
      geofence && clipToGeofence
        ? projectLatLonToMeters(geofence.lat, geofence.lon, originLat, originLon)
        : null;

    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const lz = posAttr.getZ(i);
      const wx = lx + cxMeters;
      const wz = lz + czMeters;

      if (
        fencePt &&
        geofence &&
        Math.hypot(wx - fencePt.xMeters, wz - fencePt.zMeters) >
          geofence.radiusMeters
      ) {
        posAttr.setY(i, 0.14);
        colors[i * 4 + 3] = 0;
        continue;
      }

      let field = 0;
      for (const p of projected) {
        const d2 = (wx - p.x) ** 2 + (wz - p.z) ** 2;
        if (d2 < 3600) {
          const w = Math.exp(-d2 / sigmaSq) * p.norm;
          if (w > field) field = w;
        }
      }

      if (field < 0.08) {
        posAttr.setY(i, 0.14);
        colors[i * 4 + 3] = 0;
        continue;
      }

      const elev = 0.24 + field * 3.8;
      posAttr.setY(i, elev);

      if (field > 0.72) cTmp.set("#EF4444");
      else if (field > 0.52) cTmp.set("#F97316");
      else if (field > 0.34) cTmp.set("#FACC15");
      else cTmp.set("#22D3EE");

      colors[i * 4] = cTmp.r;
      colors[i * 4 + 1] = cTmp.g;
      colors[i * 4 + 2] = cTmp.b;
      colors[i * 4 + 3] = Math.min(0.48, field * 0.58);
    }

    cGeo.setAttribute("color", new THREE.BufferAttribute(colors, 4));
    cGeo.computeVertexNormals();

    return {
      groundTexture: tex,
      contourGeo: cGeo,
      centerXZ: [cxMeters, czMeters] as [number, number],
    };
  }, [observations, originLat, originLon, geofence, clipToGeofence]);

  React.useEffect(() => {
    return () => {
      groundTexture?.dispose();
      contourGeo?.dispose();
    };
  }, [groundTexture, contourGeo]);

  if (!groundTexture) return null;

  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[centerXZ[0], 0.14, centerXZ[1]]}
        renderOrder={50}
      >
        <planeGeometry args={[spanMeters, spanMeters]} />
        <meshBasicMaterial map={groundTexture} transparent depthWrite={false} />
      </mesh>
      {contourGeo && (
        <mesh
          geometry={contourGeo}
          position={[centerXZ[0], 0, centerXZ[1]]}
          renderOrder={51}
        >
          <meshBasicMaterial
            vertexColors
            transparent
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Clean, low-profile AP signal beacons placed on the ground or building rooftops
 * (never buried inside buildings and no ugly tall poles).
 */
function CleanApBeacons({
  nodes,
  footprints,
  showLabels,
  selectedBssid,
  onSelectBssid,
}: {
  nodes: SpatialBssidNode[];
  footprints: BuildingFootprintBounds[];
  showLabels: boolean;
  selectedBssid: string | null;
  onSelectBssid: (bssid: string) => void;
}) {
  if (nodes.length === 0) return null;

  return (
    <group>
      {nodes.slice(0, 250).map((node) => {
        const color = POSTURE_COLORS[node.ap.auth_classification];
        const isSelected = selectedBssid === node.ap.bssid;
        const roofH = getBuildingHeightAtXZ(
          node.xMeters,
          node.zMeters,
          footprints
        );
        const yBase = roofH > 0 ? roofH + 0.55 : 0.22;

        return (
          <group
            key={node.ap.bssid}
            position={[node.xMeters, yBase, node.zMeters]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectBssid(node.ap.bssid);
            }}
          >
            {/* Outer crisp signal halo ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={55}>
              <ringGeometry
                args={[isSelected ? 3.2 : 2.1, isSelected ? 4.0 : 2.6, 32]}
              />
              <meshBasicMaterial
                color={isSelected ? "#F05E29" : color}
                transparent
                opacity={0.92}
                depthWrite={false}
              />
            </mesh>
            {/* Compact glowing beacon disc */}
            <mesh
              rotation={[-Math.PI / 2, 0, 0]}
              position={[0, 0.02, 0]}
              renderOrder={56}
            >
              <circleGeometry args={[isSelected ? 1.8 : 1.25, 24]} />
              <meshBasicMaterial color={color} depthWrite={false} />
            </mesh>
            {/* Tiny crisp jewel marker above disc */}
            <mesh position={[0, 0.95, 0]}>
              <octahedronGeometry args={[isSelected ? 1.0 : 0.65, 0]} />
              <meshStandardMaterial
                color={color}
                emissive={color}
                emissiveIntensity={0.45}
                roughness={0.2}
                metalness={0.5}
              />
            </mesh>
            {showLabels && !isSelected && (
              <Html
                position={[0, 2.3, 0]}
                center
                distanceFactor={95}
                zIndexRange={[10, 0]}
              >
                <div className="px-1.5 py-0.5 bg-surface border border-border text-[9px] font-mono text-text-primary whitespace-nowrap shadow-sm pointer-events-none">
                  <span className="font-semibold">
                    {node.ap.is_hidden_ssid
                      ? "<Hidden>"
                      : node.ap.primary_ssid ?? node.ap.bssid}
                  </span>{" "}
                  <span className="text-telemetry tabular-nums">
                    {node.ap.peak_rssi !== null ? `${node.ap.peak_rssi} dBm` : ""}
                  </span>
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}

function GeofenceRing3D({
  geofence,
  originLat,
  originLon,
}: {
  geofence: GeofenceArea;
  originLat: number;
  originLon: number;
}) {
  const { xMeters, zMeters } = projectLatLonToMeters(
    geofence.lat,
    geofence.lon,
    originLat,
    originLon
  );
  const inner = Math.max(0.5, geofence.radiusMeters - 1.1);
  return (
    <group position={[xMeters, 0, zMeters]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.17, 0]} renderOrder={54}>
        <ringGeometry args={[inner, geofence.radiusMeters, 96]} />
        <meshBasicMaterial color="#F05E29" depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.165, 0]} renderOrder={53}>
        <circleGeometry args={[geofence.radiusMeters, 96]} />
        <meshBasicMaterial color="#F05E29" transparent opacity={0.07} depthWrite={false} />
      </mesh>
    </group>
  );
}

function NorthCompass3D() {
  const arrowGeo = React.useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0.3, 8, 0, 0.3, -12], 3)
    );
    return geo;
  }, []);

  React.useEffect(() => () => arrowGeo.dispose(), [arrowGeo]);

  return (
    <group position={[-165, 0, 115]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.18, 0]}>
        <ringGeometry args={[9.5, 10.5, 48]} />
        <meshBasicMaterial color="#F05E29" />
      </mesh>
      <lineSegments geometry={arrowGeo}>
        <lineBasicMaterial color="#F05E29" />
      </lineSegments>
      <mesh position={[0, 0.4, -14]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[3, 6, 3]} />
        <meshBasicMaterial color="#F05E29" />
      </mesh>
      <Html position={[0, 2, -19]} center distanceFactor={140} zIndexRange={[10, 0]}>
        <div className="px-1.5 py-0.5 bg-surface border border-telemetry text-[10px] font-mono font-bold text-telemetry pointer-events-none">
          N
        </div>
      </Html>
    </group>
  );
}

function MapCameraRig({
  preset,
  trigger,
  targetCenterXZ,
  scanCenterXZ,
  spreadMeters,
}: {
  preset: MapCameraPreset;
  trigger: number;
  targetCenterXZ: [number, number];
  scanCenterXZ: [number, number];
  spreadMeters: number;
}) {
  const controlsRef = React.useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const targetPos = React.useRef(new THREE.Vector3(95, 115, 155));
  const targetLook = React.useRef(new THREE.Vector3(-40, 0, -10));
  const animating = React.useRef(false);

  const latestCenters = React.useRef({ targetCenterXZ, scanCenterXZ, spreadMeters });
  latestCenters.current = { targetCenterXZ, scanCenterXZ, spreadMeters };

  // Only trigger camera flight when user explicitly chooses a preset or clicks reset
  React.useEffect(() => {
    const {
      targetCenterXZ: [tx, tz],
      scanCenterXZ: [sx, sz],
      spreadMeters: sp,
    } = latestCenters.current;
    const dist = Math.max(95, sp * 1.45);
    targetLook.current.set(tx, 0, tz);

    switch (preset) {
      case "REGION_150KM":
        targetPos.current.set(0, 120000, 35000);
        targetLook.current.set(0, 0, 0);
        break;
      case "SCAN_AREA":
        targetPos.current.set(sx + 180, 210, sz + 220);
        targetLook.current.set(sx, 0, sz);
        break;
      case "2D_TOP":
        targetPos.current.set(tx, dist * 1.85, tz + 0.01);
        break;
      case "MAIN_BLOCK":
        targetPos.current.set(tx + 62, 40, tz + 68);
        targetLook.current.set(tx, 6, tz);
        break;
      case "STREET":
        targetPos.current.set(tx + 34, 10, tz + 92);
        targetLook.current.set(tx - 10, 6, tz);
        break;
      case "3D_ORBIT":
      default:
        targetPos.current.set(tx + dist * 0.85, dist * 0.78, tz + dist * 1.0);
        break;
    }
    animating.current = true;
  }, [preset, trigger]);

  useFrame(() => {
    // Dynamically scale near/far clip planes to keep standard 24-bit depth buffer crisp from 10m to 150km
    const h = Math.max(10, camera.position.y);
    const desiredNear = Math.max(1.5, h * 0.0025);
    const desiredFar = Math.max(8000, h * 4.5);
    if (
      Math.abs(camera.near - desiredNear) / camera.near > 0.25 ||
      Math.abs(camera.far - desiredFar) / camera.far > 0.25
    ) {
      camera.near = desiredNear;
      camera.far = desiredFar;
      camera.updateProjectionMatrix();
    }

    if (!animating.current) return;
    const lerpAlpha =
      camera.position.distanceTo(targetPos.current) > 2000 ? 0.36 : 0.25;
    camera.position.lerp(targetPos.current, lerpAlpha);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(targetLook.current, lerpAlpha);
      controlsRef.current.update();
    }
    if (
      camera.position.distanceTo(targetPos.current) <
      Math.max(0.5, camera.position.length() * 0.005)
    ) {
      camera.position.copy(targetPos.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(targetLook.current);
        controlsRef.current.update();
      }
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      maxPolarAngle={Math.PI / 2 - 0.03}
      minDistance={12}
      maxDistance={165000}
      onStart={() => {
        animating.current = false;
      }}
    />
  );
}

export function UnifiedRf3DMap({
  accessPoints,
  observations,
  selectedBssid,
  onSelectBssid,
  showUncertaintyCircles,
  showHeatmap,
  geofence,
  clipHeatmapToGeofence,
  isPlacingGeofence,
  onPlaceGeofence,
  campusGeo,
  campusLayers,
  renderStyle,
  onChangeRenderStyle,
  selectedOsmFeature,
  onSelectOsmFeature,
  showOsmTiles,
}: UnifiedRf3DMapProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  const [preset, setPreset] = React.useState<MapCameraPreset>("3D_ORBIT");
  const [presetTrigger, setPresetTrigger] = React.useState(0);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  React.useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    if (!wrapperRef.current) return;
    if (!document.fullscreenElement) {
      await wrapperRef.current.requestFullscreen().catch(() => {});
    } else {
      await document.exitFullscreen().catch(() => {});
    }
  };

  // Keep campus coordinate origin fixed at PSCMR CET so campus 3D geometry & nearby scans always align 1:1
  const originLat = PSCMR_REFERENCE.lat;
  const originLon = PSCMR_REFERENCE.lon;

  const footprints = React.useMemo(
    () => buildFootprintIndex(campusGeo, originLat, originLon),
    [campusGeo, originLat, originLon]
  );

  // Project all valid GPS observations & AP nodes relative to PSCMR_REFERENCE
  const { campusObs, farObs, nodesAtOrigin, farCenterXZ, hasFarObs } =
    React.useMemo(() => {
      const gps = observations.filter(
        (o) => o.has_valid_gps && o.latitude !== null && o.longitude !== null
      );
      const near: ObservationRecord[] = [];
      const far: ObservationRecord[] = [];

      for (const o of gps) {
        const d = haversineMeters(
          o.latitude as number,
          o.longitude as number,
          originLat,
          originLon
        );
        if (d <= 3000) near.push(o);
        else far.push(o);
      }

      // Project AP nodes cleanly using originLat/originLon
      const obsByBssid = new Map<string, ObservationRecord[]>();
      for (const o of gps) {
        const list = obsByBssid.get(o.bssid) ?? [];
        list.push(o);
        obsByBssid.set(o.bssid, list);
      }

      const nodes: SpatialBssidNode[] = [];
      for (const ap of accessPoints) {
        const list = obsByBssid.get(ap.bssid);
        if (!list || list.length === 0) continue;
        const best = [...list].sort((a, b) => {
          const diff = (b.rssi ?? -120) - (a.rssi ?? -120);
          if (diff !== 0) return diff;
          return (a.accuracy_meters ?? 9999) - (b.accuracy_meters ?? 9999);
        })[0];
        const pt = projectLatLonToMeters(
          best.latitude as number,
          best.longitude as number,
          originLat,
          originLon
        );
        nodes.push({
          ap,
          xMeters: pt.xMeters,
          zMeters: pt.zMeters,
          accuracyMeters: best.accuracy_meters,
          heightMeters: 1,
        });
      }

      let fx = 0;
      let fz = 0;
      if (far.length > 0) {
        for (const o of far) {
          const pt = projectLatLonToMeters(
            o.latitude as number,
            o.longitude as number,
            originLat,
            originLon
          );
          fx += pt.xMeters;
          fz += pt.zMeters;
        }
        fx /= far.length;
        fz /= far.length;
      }

      return {
        campusObs: near,
        farObs: far,
        nodesAtOrigin: nodes,
        farCenterXZ: [fx, fz] as [number, number],
        hasFarObs: far.length > 0,
      };
    }, [accessPoints, observations, originLat, originLon]);

  // Choose which observation cluster feeds the active heatmap:
  // On campus views use campusObs (if present), or on SCAN_AREA (or when only farObs exist) use farObs
  const activeHeatmapObs =
    preset === "SCAN_AREA" && farObs.length > 0
      ? farObs
      : campusObs.length > 0
      ? campusObs
      : farObs;

  const campusCenterXZ = React.useMemo<[number, number]>(() => {
    if (!campusGeo) return [0, 0];
    const boundary =
      campusGeo.features.find(
        (f) => f.properties.category === "campus_boundary" && f.properties.isOnCampus
      ) ??
      campusGeo.features.find((f) => f.properties.category === "campus_boundary");
    if (boundary && boundary.geometry.type === "Polygon") {
      return getPolygonCentroidLocal(
        boundary.geometry.coordinates,
        originLat,
        originLon
      );
    }
    return [0, 0];
  }, [campusGeo, originLat, originLon]);

  const selectedNode = React.useMemo(
    () => nodesAtOrigin.find((n) => n.ap.bssid === selectedBssid),
    [nodesAtOrigin, selectedBssid]
  );

  // Also run buildSpatialField to preserve spread estimation for camera framing
  const spatial = React.useMemo(
    () => buildSpatialField(accessPoints, campusObs.length > 0 ? campusObs : observations),
    [accessPoints, campusObs, observations]
  );

  const bgHex =
    renderStyle === "CAD_WIREFRAME"
      ? "#080B0F"
      : renderStyle === "BLENDER_CLAY"
      ? isDark
        ? "#16181D"
        : "#E4E2DC"
      : isDark
      ? "#0D1014"
      : "#E8EEF2";

  return (
    <div
      ref={wrapperRef}
      className={`relative isolate w-full h-full min-h-[540px] border border-border bg-bg overflow-hidden ${
        isPlacingGeofence ? "cursor-crosshair" : ""
      }`}
    >
      {/* Top Overlay Toolbar */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div className="flex border border-border bg-surface shadow-sm">
            {(
              [
                { id: "3D_ORBIT", label: "3D CAMPUS" },
                { id: "MAIN_BLOCK", label: "MAIN BLOCK" },
                { id: "2D_TOP", label: "2D TOP" },
                { id: "STREET", label: "STREET" },
                { id: "REGION_150KM", label: "150KM MAP" },
                ...(hasFarObs
                  ? [{ id: "SCAN_AREA" as MapCameraPreset, label: "OTHER SCAN" }]
                  : []),
              ] as Array<{ id: MapCameraPreset; label: string }>
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPreset(p.id);
                  setPresetTrigger((n) => n + 1);
                }}
                className={`h-8 px-2 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                  preset === p.id
                    ? "bg-surface-muted text-telemetry"
                    : "text-text-secondary hover:text-text-primary"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex border border-border bg-surface shadow-sm">
            {(
              [
                { id: "ARCHITECTURAL", label: "ARCH" },
                { id: "BLENDER_CLAY", label: "CLAY" },
                { id: "CAD_WIREFRAME", label: "CAD" },
              ] as Array<{ id: CampusRenderStyle; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeRenderStyle(m.id)}
                className={`h-8 px-2.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                  renderStyle === m.id
                    ? "bg-telemetry text-white"
                    : "text-text-secondary hover:text-text-primary"
                }`}
                title={`3D Shading: ${m.id}`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <div className="hidden md:flex items-center gap-1.5 bg-surface shadow-sm border border-border px-2.5 py-1.5 text-[10px] font-mono text-text-secondary">
            <Compass className="w-3.5 h-3.5 text-telemetry" />
            <span>VIJAYAWADA 150KM · NORTH = -Z</span>
          </div>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="h-8 px-2.5 border border-border bg-surface shadow-sm text-text-secondary hover:text-text-primary flex items-center gap-1.5 text-[10px] font-mono uppercase"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Map"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {isFullscreen ? "Exit" : "Fullscreen"}
            </span>
          </button>
        </div>
      </div>

      {isPlacingGeofence && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4">
          <div className="bg-telemetry text-white px-3.5 py-2 text-center font-mono text-xs shadow-sm">
            Click anywhere on the 3D map to place Geofence center
          </div>
        </div>
      )}

      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [95, 115, 155], fov: 42, near: 1.5, far: 8000 }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onPointerMissed={() => onSelectOsmFeature(null)}
      >
        <color attach="background" args={[bgHex]} />
        {!isDark && renderStyle === "ARCHITECTURAL" && (
          <Sky sunPosition={[120, 75, 50]} turbidity={3.5} rayleigh={0.75} />
        )}

        <ambientLight
          intensity={
            renderStyle === "BLENDER_CLAY" ? 0.65 : isDark ? 0.52 : 0.7
          }
        />
        <directionalLight
          position={[140, 220, 120]}
          intensity={renderStyle === "CAD_WIREFRAME" ? 0.8 : 1.55}
          castShadow={renderStyle !== "CAD_WIREFRAME"}
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-bias={-0.0005}
          shadow-normalBias={0.05}
          shadow-camera-left={-350}
          shadow-camera-right={350}
          shadow-camera-top={350}
          shadow-camera-bottom={-350}
          shadow-camera-near={10}
          shadow-camera-far={750}
        />
        <directionalLight position={[-120, 90, -140]} intensity={0.42} />
        <hemisphereLight
          args={[
            isDark ? "#94a3b8" : "#f8fafc",
            isDark ? "#1e293b" : "#cbd5e1",
            0.48,
          ]}
        />

        {/* Clickable Base Ground Datum Plane spanning 450km */}
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.22, 0]}
          renderOrder={-200}
          receiveShadow
          onClick={(e) => {
            if (isPlacingGeofence) {
              e.stopPropagation();
              const { lat, lon } = localMetersToWgs84(
                e.point.x,
                -e.point.z,
                originLat,
                originLon
              );
              onPlaceGeofence(lat, lon);
            }
          }}
        >
          <planeGeometry args={[460000, 460000]} />
          <meshStandardMaterial
            color={
              renderStyle === "CAD_WIREFRAME"
                ? "#0A0E14"
                : renderStyle === "BLENDER_CLAY"
                ? "#CCC8BE"
                : isDark
                ? "#13171C"
                : "#DDD9CF"
            }
            roughness={0.96}
            metalness={0.02}
            depthWrite={false}
          />
        </mesh>

        {/* Multi-LOD OSM Street Map Pyramid spanning 150km+ radius around Vijayawada */}
        {showOsmTiles && renderStyle !== "BLENDER_CLAY" && (
          <OsmRegionalPyramid
            centerLat={PSCMR_REFERENCE.lat}
            centerLon={PSCMR_REFERENCE.lon}
            originLat={originLat}
            originLon={originLon}
            isDark={isDark || renderStyle === "CAD_WIREFRAME"}
          />
        )}

        <Grid
          args={[1200, 1200]}
          position={[0, 0.01, 0]}
          cellSize={20}
          cellThickness={0.35}
          cellColor={
            renderStyle === "CAD_WIREFRAME"
              ? "#1A2533"
              : isDark
              ? "#232830"
              : "#CAC5B8"
          }
          sectionSize={100}
          sectionThickness={0.85}
          sectionColor={
            renderStyle === "CAD_WIREFRAME"
              ? "#29394D"
              : isDark
              ? "#333A45"
              : "#ABA596"
          }
          fadeDistance={900}
        />

        <NorthCompass3D />

        {/* Real Extruded 3D PSCMR CET Campus Model directly inside the Map */}
        {campusGeo && (
          <CampusGeometryLayers
            geojson={campusGeo}
            originLat={originLat}
            originLon={originLon}
            renderStyle={renderStyle}
            layers={campusLayers}
            selectedId={selectedOsmFeature?.id ?? null}
            disableInteraction={isPlacingGeofence}
            onSelectFeature={(f) => {
              if (!isPlacingGeofence) onSelectOsmFeature(f);
            }}
          />
        )}

        {/* Smooth Continuous RF Heatmap Surface (no ugly 3D poles) */}
        {showHeatmap && activeHeatmapObs.length > 0 && (
          <CleanRfHeatmapLayer
            observations={activeHeatmapObs}
            originLat={originLat}
            originLon={originLon}
            geofence={geofence}
            clipToGeofence={clipHeatmapToGeofence}
          />
        )}

        {/* Geofence Boundary Ring */}
        {geofence && (
          <GeofenceRing3D
            geofence={geofence}
            originLat={originLat}
            originLon={originLon}
          />
        )}

        {/* Low-profile AP Signal Beacons & GPS Accuracy Rings */}
        {nodesAtOrigin.length > 0 && (
          <>
            {showUncertaintyCircles &&
              nodesAtOrigin.slice(0, 200).map((node) => {
                if (!node.accuracyMeters || node.accuracyMeters <= 0) return null;
                const r = Math.min(node.accuracyMeters, 40);
                return (
                  <mesh
                    key={`ring-${node.ap.bssid}`}
                    rotation={[-Math.PI / 2, 0, 0]}
                    position={[node.xMeters, 0.16, node.zMeters]}
                    renderOrder={52}
                  >
                    <ringGeometry args={[Math.max(0.9, r - 0.18), r, 32]} />
                    <meshBasicMaterial
                      color={POSTURE_COLORS[node.ap.auth_classification]}
                      transparent
                      opacity={0.42}
                      depthWrite={false}
                    />
                  </mesh>
                );
              })}

            <CleanApBeacons
              nodes={nodesAtOrigin}
              footprints={footprints}
              showLabels={campusLayers.showLabels}
              selectedBssid={selectedBssid}
              onSelectBssid={onSelectBssid}
            />

            {selectedNode && (
              <group position={[selectedNode.xMeters, 0, selectedNode.zMeters]}>
                <Html
                  position={[
                    0,
                    getBuildingHeightAtXZ(
                      selectedNode.xMeters,
                      selectedNode.zMeters,
                      footprints
                    ) + 3.2,
                    0,
                  ]}
                  center
                  distanceFactor={40}
                  zIndexRange={[10, 0]}
                >
                  <div className="px-2 py-1 bg-surface border border-telemetry text-[10px] font-mono text-text-primary whitespace-nowrap shadow-sm pointer-events-none">
                    <div className="font-semibold">{selectedNode.ap.bssid}</div>
                    <div className="text-text-secondary">
                      {selectedNode.ap.is_hidden_ssid
                        ? "<HIDDEN>"
                        : selectedNode.ap.primary_ssid ?? "—"}{" "}
                      · {selectedNode.ap.peak_rssi ?? "—"} dBm
                    </div>
                  </div>
                </Html>
              </group>
            )}
          </>
        )}

        <MapCameraRig
          preset={preset}
          trigger={presetTrigger}
          targetCenterXZ={campusCenterXZ}
          scanCenterXZ={farCenterXZ}
          spreadMeters={Math.max(135, campusObs.length > 0 ? spatial.spreadMeters : 135)}
        />
      </Canvas>

      {/* Bottom Heatmap Scale & Controls Hint */}
      <div className="absolute bottom-2.5 left-3 right-3 z-20 pointer-events-none flex flex-wrap items-center justify-between gap-2">
        <div className="bg-surface border border-border px-2.5 py-1 text-[10px] font-mono text-text-secondary pointer-events-auto shadow-sm">
          ORBIT · ZOOM (STREET TO 150KM) · PAN · CLICK BUILDING OR AP BEACON
        </div>
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          {showHeatmap && (
            <div className="bg-surface border border-border px-2.5 py-1 flex items-center gap-2 text-[10px] font-mono text-text-secondary shadow-sm">
              <span>RF HEAT:</span>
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
          <div className="bg-surface border border-border px-2.5 py-1 flex items-center gap-3 text-[10px] font-mono shadow-sm">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-protected inline-block" /> Protected
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-unknown inline-block" /> Enhanced Open
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-exposure inline-block" /> Open
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
