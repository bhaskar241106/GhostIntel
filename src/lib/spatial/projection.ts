import type { AccessPointRecord, ObservationRecord } from "@/types/intel";

export interface ProjectedPoint {
  xMeters: number;
  zMeters: number;
}

export interface SpatialBssidNode {
  ap: AccessPointRecord;
  xMeters: number;
  zMeters: number;
  accuracyMeters: number | null;
  heightMeters: number;
}

export interface GeofenceArea {
  lat: number;
  lon: number;
  radiusMeters: number;
}

const EARTH_RADIUS_METERS = 6371000;

/**
 * Great-circle distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Check whether a coordinate lies inside a circular geofence area.
 */
export function isPointInGeofence(
  lat: number,
  lon: number,
  geofence: GeofenceArea
): boolean {
  return haversineMeters(lat, lon, geofence.lat, geofence.lon) <= geofence.radiusMeters;
}

/**
 * Equirectangular local metric projection centered on (originLat, originLon).
 * X = East/West meters, Z = North/South meters (negative Z = North in Three.js).
 */
export function projectLatLonToMeters(
  lat: number,
  lon: number,
  originLat: number,
  originLon: number
): ProjectedPoint {
  const latRad = (originLat * Math.PI) / 180;
  const dLat = ((lat - originLat) * Math.PI) / 180;
  const dLon = ((lon - originLon) * Math.PI) / 180;

  const xMeters = EARTH_RADIUS_METERS * dLon * Math.cos(latRad);
  const zMeters = -EARTH_RADIUS_METERS * dLat;

  return { xMeters, zMeters };
}

/**
 * Normalize peak RSSI (-100..-30 dBm) into architectural CAD structure height (1.2m..18m).
 * RSSI is strictly a signal-strength visualization, never a security score.
 */
export function rssiToCadHeight(rssi: number | null): number {
  if (rssi === null) return 2.0;
  const clamped = Math.max(-100, Math.min(-30, rssi));
  const norm = (clamped + 100) / 70; // 0..1
  return Number((1.5 + norm * 16.5).toFixed(2));
}

export function buildSpatialField(
  accessPoints: AccessPointRecord[],
  observations: ObservationRecord[]
): {
  originLat: number | null;
  originLon: number | null;
  nodes: SpatialBssidNode[];
  spreadMeters: number;
} {
  const gpsObs = observations.filter(
    (o) => o.has_valid_gps && o.latitude !== null && o.longitude !== null
  );

  if (gpsObs.length === 0) {
    return { originLat: null, originLon: null, nodes: [], spreadMeters: 30 };
  }

  const originLat =
    gpsObs.reduce((sum, o) => sum + (o.latitude as number), 0) / gpsObs.length;
  const originLon =
    gpsObs.reduce((sum, o) => sum + (o.longitude as number), 0) / gpsObs.length;

  // Group GPS observations by BSSID and pick strongest-RSSI / best-accuracy observation position
  const obsByBssid = new Map<string, ObservationRecord[]>();
  for (const o of gpsObs) {
    const list = obsByBssid.get(o.bssid) ?? [];
    list.push(o);
    obsByBssid.set(o.bssid, list);
  }

  const nodes: SpatialBssidNode[] = [];
  let maxRadius = 25;
  for (const ap of accessPoints) {
    const list = obsByBssid.get(ap.bssid);
    if (!list || list.length === 0) continue;

    // Best representative observation: highest RSSI, tie-break lowest accuracy
    const best = [...list].sort((a, b) => {
      const rssiDiff = (b.rssi ?? -120) - (a.rssi ?? -120);
      if (rssiDiff !== 0) return rssiDiff;
      return (a.accuracy_meters ?? 9999) - (b.accuracy_meters ?? 9999);
    })[0];

    const { xMeters, zMeters } = projectLatLonToMeters(
      best.latitude as number,
      best.longitude as number,
      originLat,
      originLon
    );

    const dist = Math.hypot(xMeters, zMeters);
    if (dist > maxRadius) maxRadius = dist;

    nodes.push({
      ap,
      xMeters,
      zMeters,
      accuracyMeters: best.accuracy_meters,
      heightMeters: rssiToCadHeight(ap.peak_rssi),
    });
  }

  return { originLat, originLon, nodes, spreadMeters: maxRadius };
}
