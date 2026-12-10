import { describe, expect, it } from "vitest";
import { projectLatLonToMeters, rssiToCadHeight } from "../projection";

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
});
