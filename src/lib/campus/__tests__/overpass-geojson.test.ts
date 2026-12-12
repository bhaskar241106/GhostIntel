import { describe, expect, it } from "vitest";
import {
  convertOverpassToCampusGeoJson,
  parseOsmHeightMeters,
  PSCMR_REFERENCE,
  wgs84ToLocalMeters,
  type OverpassResponse,
} from "../overpass-geojson";

describe("WGS84 to Local Metric Conversion & OSM Overpass GeoJSON", () => {
  it("converts reference coordinates to (0,0) and preserves north/east signs", () => {
    const origin = wgs84ToLocalMeters(PSCMR_REFERENCE.lat, PSCMR_REFERENCE.lon);
    expect(origin.east).toBeCloseTo(0, 6);
    expect(origin.north).toBeCloseTo(0, 6);

    const northPt = wgs84ToLocalMeters(
      PSCMR_REFERENCE.lat + 0.001,
      PSCMR_REFERENCE.lon
    );
    expect(northPt.north).toBeGreaterThan(105);
    expect(northPt.north).toBeLessThan(115);
    expect(Math.abs(northPt.east)).toBeLessThan(0.01);

    const eastPt = wgs84ToLocalMeters(
      PSCMR_REFERENCE.lat,
      PSCMR_REFERENCE.lon + 0.001
    );
    expect(eastPt.east).toBeGreaterThan(100);
    expect(eastPt.east).toBeLessThan(115);
    expect(Math.abs(eastPt.north)).toBeLessThan(0.01);
  });

  it("parses explicit OSM height strings in meters and feet", () => {
    expect(parseOsmHeightMeters("12")).toBe(12);
    expect(parseOsmHeightMeters("14.5 m")).toBe(14.5);
    expect(parseOsmHeightMeters("10 ft")).toBeCloseTo(3.05, 2);
    expect(parseOsmHeightMeters("invalid")).toBeNull();
  });

  it("converts Overpass boundary, multipolygon building, and roads into audited GeoJSON", () => {
    const sampleOverpass: OverpassResponse = {
      osm3s: { timestamp_osm_base: "2026-12-11T00:00:00Z" },
      elements: [
        {
          type: "way",
          id: 1,
          tags: { amenity: "college", barrier: "wall" },
          geometry: [
            { lat: 16.523, lon: 80.612 },
            { lat: 16.523, lon: 80.6145 },
            { lat: 16.5245, lon: 80.6145 },
            { lat: 16.5245, lon: 80.612 },
            { lat: 16.523, lon: 80.612 },
          ],
        },
        {
          type: "relation",
          id: 2,
          tags: {
            building: "apartments",
            "building:levels": "4",
            "addr:housenumber": "potti sriramulu college of engneering",
          },
          members: [
            {
              type: "way",
              ref: 21,
              role: "outer",
              geometry: [
                { lat: 16.5235, lon: 80.6132 },
                { lat: 16.5235, lon: 80.6139 },
                { lat: 16.524, lon: 80.6139 },
                { lat: 16.524, lon: 80.6132 },
                { lat: 16.5235, lon: 80.6132 },
              ],
            },
            {
              type: "way",
              ref: 22,
              role: "inner",
              geometry: [
                { lat: 16.52365, lon: 80.6134 },
                { lat: 16.52365, lon: 80.6137 },
                { lat: 16.52385, lon: 80.6137 },
                { lat: 16.52385, lon: 80.6134 },
                { lat: 16.52365, lon: 80.6134 },
              ],
            },
          ],
        },
        {
          type: "way",
          id: 3,
          tags: { building: "yes" },
          geometry: [
            { lat: 16.525, lon: 80.615 },
            { lat: 16.525, lon: 80.6152 },
            { lat: 16.5252, lon: 80.6152 },
            { lat: 16.5252, lon: 80.615 },
            { lat: 16.525, lon: 80.615 },
          ],
        },
        {
          type: "way",
          id: 4,
          tags: { highway: "tertiary", name: "Potti Sriramulu College Road" },
          geometry: [
            { lat: 16.523, lon: 80.612 },
            { lat: 16.523, lon: 80.6145 },
          ],
        },
      ],
    };

    const geo = convertOverpassToCampusGeoJson(sampleOverpass, "overpass_live");
    expect(geo.metadata.counts.campusBoundaryFound).toBe(true);
    expect(geo.metadata.counts.campusBuildings).toBe(1);
    expect(geo.metadata.counts.surroundingBuildings).toBe(1);
    expect(geo.metadata.counts.roads).toBe(1);
    expect(geo.metadata.completeness.withExplicitLevels).toBe(1);
    expect(geo.metadata.completeness.withExplicitHeight).toBe(0);
    expect(geo.metadata.missingDataNotices.length).toBeGreaterThan(0);

    const mainBlock = geo.features.find((f) => f.id === "relation/2");
    expect(mainBlock?.properties.heightSource).toBe("osm:building:levels");
    expect(mainBlock?.properties.heightMeters).toBeCloseTo(12.8, 1);
    expect(mainBlock?.geometry.type).toBe("Polygon");
    if (mainBlock?.geometry.type === "Polygon") {
      expect(mainBlock.geometry.coordinates.length).toBe(2); // outer + inner hole
    }
  });
});
