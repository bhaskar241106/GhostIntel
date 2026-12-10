import { describe, expect, it } from "vitest";
import {
  haversineMeters,
  isPointInGeofence,
  projectLatLonToMeters,
  rssiToCadHeight,
} from "../projection";

describe("Spatial Metric Projection", () => {
  it("projects origin to (0, 0)", () => {
    const p = projectLatLonToMeters(37.7749, -122.4194, 37.7749, -122.4194);
    expect(p.xMeters).toBeCloseTo(0, 6);
    expect(p.zMeters).toBeCloseTo(0, 6);
  });

  it("maps stronger RSSI to taller CAD structures", () => {
    expect(rssiToCadHeight(-35)).toBeGreaterThan(rssiToCadHeight(-85));
    expect(rssiToCadHeight(null)).toBe(2.0);
  });

  it("computes haversine distance and geofence containment accurately", () => {
    const centerLat = 16.495;
    const centerLon = 80.5;
    expect(haversineMeters(centerLat, centerLon, centerLat, centerLon)).toBeCloseTo(0, 5);

    // ~111m per 0.001 deg latitude
    const nearDist = haversineMeters(centerLat, centerLon, centerLat + 0.001, centerLon);
    expect(nearDist).toBeGreaterThan(100);
    expect(nearDist).toBeLessThan(120);

    const fence = { lat: centerLat, lon: centerLon, radiusMeters: 150 };
    expect(isPointInGeofence(centerLat + 0.001, centerLon, fence)).toBe(true);
    expect(isPointInGeofence(centerLat + 0.005, centerLon, fence)).toBe(false);
  });
});
