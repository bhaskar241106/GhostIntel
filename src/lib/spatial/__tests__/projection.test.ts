import { describe, expect, it } from "vitest";
import {
  buildSpatialField,
  haversineMeters,
  isPointInGeofence,
  projectLatLonToMeters,
  rssiToCadHeight,
} from "../projection";
import type { AccessPointRecord, ObservationRecord } from "@/types/intel";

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

  it("computes spatial spread radius for 3D camera framing", () => {
    const empty = buildSpatialField([], []);
    expect(empty.spreadMeters).toBe(30);
    expect(empty.nodes.length).toBe(0);

    const ap: AccessPointRecord = {
      id: "ap1",
      workspace_id: "w1",
      bssid: "AA:BB:CC:DD:EE:01",
      primary_ssid: "TestNet",
      is_hidden_ssid: false,
      observed_ssids: ["TestNet"],
      auth_classification: "PROTECTED",
      classification_reason: "WPA2",
      raw_auth_modes: ["[WPA2]"],
      deprecated_crypto: false,
      deprecated_crypto_details: null,
      auth_changed: false,
      ssid_collision: false,
      observation_count: 1,
      peak_rssi: -50,
      weakest_rssi: -50,
      avg_rssi: -50,
      channels_observed: [6],
      best_accuracy_meters: 5,
      first_seen: null,
      last_seen: null,
    };
    const obs: ObservationRecord = {
      id: "o1",
      workspace_id: "w1",
      survey_id: "s1",
      scan_batch_id: "b1",
      import_file_id: "f1",
      access_point_id: "ap1",
      bssid: "AA:BB:CC:DD:EE:01",
      ssid: "TestNet",
      is_hidden_ssid: false,
      raw_auth_mode: "[WPA2]",
      auth_classification: "PROTECTED",
      classification_reason: "WPA2",
      deprecated_crypto: false,
      observed_at: null,
      raw_first_seen: null,
      channel: 6,
      frequency_mhz: 2437,
      rssi: -50,
      latitude: 16.495,
      longitude: 80.5,
      altitude_meters: 10,
      accuracy_meters: 5,
      has_valid_gps: true,
      rcois: null,
      mfgr_id: null,
      radio_type: "WIFI",
      observation_fingerprint: "fp1",
      created_at: "2026-12-10T00:00:00Z",
    };

    const field = buildSpatialField([ap], [obs]);
    expect(field.nodes.length).toBe(1);
    expect(field.spreadMeters).toBeGreaterThanOrEqual(25);
  });
});
