export interface LatLon {
  lat: number;
  lon: number;
}

export interface LocalPoint2D {
  east: number;
  north: number;
}

export const PSCMR_REFERENCE = {
  name: "Potti Sriramulu Chalavadi Mallikharjuna Rao College of Engineering & Technology (PSCMR CET)",
  shortName: "PSCMR CET",
  city: "Vijayawada, Andhra Pradesh, India",
  lat: 16.523721,
  lon: 80.613615,
  bbox: {
    south: 16.5210,
    west: 80.6105,
    north: 16.5264,
    east: 80.6166,
  },
} as const;

export const OVERPASS_CAMPUS_QUERY = `[out:json][timeout:25][bbox:${PSCMR_REFERENCE.bbox.south},${PSCMR_REFERENCE.bbox.west},${PSCMR_REFERENCE.bbox.north},${PSCMR_REFERENCE.bbox.east}];
(
  way[building];
  way[highway];
  way[amenity];
  way[leisure];
  way[barrier];
  way[natural];
  way[landuse];
  way[waterway];
  relation[building];
  node[amenity];
  node[barrier];
  node[natural=tree];
);
out body geom;`;

export interface OverpassGeomNode {
  lat: number;
  lon: number;
}

export interface OverpassMember {
  type: "node" | "way" | "relation";
  ref: number;
  role: string;
  geometry?: OverpassGeomNode[];
}

export interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: OverpassGeomNode[];
  members?: OverpassMember[];
}

export interface OverpassResponse {
  version?: number;
  generator?: string;
  osm3s?: {
    timestamp_osm_base?: string;
  };
  elements: OverpassElement[];
}

export type CampusFeatureCategory =
  | "campus_boundary"
  | "campus_building"
  | "surrounding_building"
  | "road"
  | "pathway"
  | "pitch"
  | "natural"
  | "landuse"
  | "tree"
  | "gate"
  | "poi";

export type HeightSource =
  | "osm:height"
  | "osm:building:levels"
  | "estimated_default";

export interface CampusFeatureProperties {
  osmId: string;
  osmType: "node" | "way" | "relation";
  category: CampusFeatureCategory;
  name: string | null;
  tags: Record<string, string>;
  isOnCampus: boolean;
  heightMeters: number | null;
  minHeightMeters: number;
  levels: number | null;
  heightSource: HeightSource | null;
  roofShape: string | null;
  roofMaterial: string | null;
  roofColor: string | null;
  buildingMaterial: string | null;
  buildingColor: string | null;
  highwayType: string | null;
  surface: string | null;
}

export interface GeoJsonFeature {
  type: "Feature";
  id: string;
  properties: CampusFeatureProperties;
  geometry:
    | { type: "Point"; coordinates: [number, number] }
    | { type: "LineString"; coordinates: Array<[number, number]> }
    | { type: "Polygon"; coordinates: Array<Array<[number, number]>> }
    | { type: "MultiPolygon"; coordinates: Array<Array<Array<[number, number]>>> };
}

export interface CampusDataAudit {
  extractedAt: string;
  source: "overpass_live" | "overpass_snapshot";
  overpassTimestamp: string | null;
  reference: {
    lat: number;
    lon: number;
    bbox: typeof PSCMR_REFERENCE.bbox;
  };
  counts: {
    totalFeatures: number;
    campusBuildings: number;
    surroundingBuildings: number;
    roads: number;
    pathways: number;
    campusBoundaryFound: boolean;
    pitchesAndGrounds: number;
    naturalAndLanduse: number;
    gatesAndPois: number;
  };
  completeness: {
    totalBuildings: number;
    withExplicitHeight: number;
    withExplicitLevels: number;
    withRoofMetadata: number;
    withBuildingNames: number;
    withTerrainElevation: number;
  };
  missingDataNotices: string[];
}

export interface CampusGeoJsonCollection {
  type: "FeatureCollection";
  metadata: CampusDataAudit;
  features: GeoJsonFeature[];
}

// WGS84 ellipsoid constants for accurate local tangent plane conversion
const WGS84_A = 6378137.0;
const WGS84_E2 = 0.00669437999014;

/**
 * Convert WGS84 (lat, lon) into local metric coordinates (east, north in meters)
 * relative to a reference coordinate. North = +north (-Z in Three.js), East = +east (+X in Three.js).
 */
export function wgs84ToLocalMeters(
  lat: number,
  lon: number,
  refLat: number = PSCMR_REFERENCE.lat,
  refLon: number = PSCMR_REFERENCE.lon
): LocalPoint2D {
  const lat0Rad = (refLat * Math.PI) / 180;
  const sinLat0 = Math.sin(lat0Rad);
  const denom = 1 - WGS84_E2 * sinLat0 * sinLat0;
  const radiusMeridional = (WGS84_A * (1 - WGS84_E2)) / Math.pow(denom, 1.5);
  const radiusPrimeVertical = WGS84_A / Math.sqrt(denom);

  const dLatRad = ((lat - refLat) * Math.PI) / 180;
  const dLonRad = ((lon - refLon) * Math.PI) / 180;

  return {
    east: dLonRad * radiusPrimeVertical * Math.cos(lat0Rad),
    north: dLatRad * radiusMeridional,
  };
}

/**
 * Parse OSM height strings like "12", "12.5 m", "40 ft", "12m".
 */
export function parseOsmHeightMeters(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  const match = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*(m|meter|meters|ft|feet|')?$/);
  if (!match) return null;
  const val = Number.parseFloat(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  if (match[2] === "ft" || match[2] === "feet" || match[2] === "'") {
    return Number((val * 0.3048).toFixed(2));
  }
  return Number(val.toFixed(2));
}

export function parseOsmLevels(raw: string | undefined): number | null {
  if (!raw) return null;
  const parsed = Number.parseFloat(raw.trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function estimateDefaultHeight(tags: Record<string, string>, isOnCampus: boolean): number {
  const b = (tags.building ?? "").toLowerCase();
  const amenity = (tags.amenity ?? "").toLowerCase();
  if (amenity === "place_of_worship" || b === "temple") return 5.2;
  if (b === "apartments" || amenity === "college" || b === "university" || b === "school") {
    return 7.0;
  }
  if (isOnCampus) return 6.4; // Conservative 2-story academic default when OSM lacks tags
  return 4.0;
}

function resolveBuildingDimensions(
  tags: Record<string, string>,
  isOnCampus: boolean
): {
  heightMeters: number;
  minHeightMeters: number;
  levels: number | null;
  heightSource: HeightSource;
} {
  const explicitHeight = parseOsmHeightMeters(tags.height);
  const explicitLevels = parseOsmLevels(tags["building:levels"]);
  const roofLevels = parseOsmLevels(tags["roof:levels"]) ?? 0;
  const minHeightMeters = parseOsmHeightMeters(tags.min_height) ?? 0;

  if (explicitHeight !== null) {
    return {
      heightMeters: explicitHeight,
      minHeightMeters,
      levels: explicitLevels,
      heightSource: "osm:height",
    };
  }

  if (explicitLevels !== null) {
    const floorHeight = tags.building === "apartments" || isOnCampus ? 3.2 : 3.0;
    return {
      heightMeters: Number(((explicitLevels + roofLevels) * floorHeight).toFixed(2)),
      minHeightMeters,
      levels: explicitLevels,
      heightSource: "osm:building:levels",
    };
  }

  return {
    heightMeters: estimateDefaultHeight(tags, isOnCampus),
    minHeightMeters,
    levels: null,
    heightSource: "estimated_default",
  };
}

function coordsEqual(a: [number, number], b: [number, number]): boolean {
  return Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
}

function closeRing(ring: Array<[number, number]>): Array<[number, number]> {
  if (ring.length < 3) return ring;
  if (!coordsEqual(ring[0], ring[ring.length - 1])) {
    return [...ring, ring[0]];
  }
  return ring;
}

/**
 * Stitch ordered or unordered Overpass way member segments into closed polygon rings.
 */
function stitchSegmentsToRings(
  segments: Array<Array<[number, number]>>
): Array<Array<[number, number]>> {
  const remaining = segments
    .filter((seg) => seg.length >= 2)
    .map((seg) => [...seg]);
  const rings: Array<Array<[number, number]>> = [];

  while (remaining.length > 0) {
    let current = remaining.shift()!;
    let progressed = true;

    while (progressed && !coordsEqual(current[0], current[current.length - 1])) {
      progressed = false;
      const tail = current[current.length - 1];
      for (let i = 0; i < remaining.length; i++) {
        const seg = remaining[i];
        if (coordsEqual(tail, seg[0])) {
          current = [...current, ...seg.slice(1)];
          remaining.splice(i, 1);
          progressed = true;
          break;
        }
        if (coordsEqual(tail, seg[seg.length - 1])) {
          const rev = [...seg].reverse();
          current = [...current, ...rev.slice(1)];
          remaining.splice(i, 1);
          progressed = true;
          break;
        }
      }
    }

    if (current.length >= 3) {
      rings.push(closeRing(current));
    }
  }

  return rings;
}

function pointInRing(lon: number, lat: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function ringCentroid(ring: Array<[number, number]>): [number, number] {
  if (ring.length === 0) return [PSCMR_REFERENCE.lon, PSCMR_REFERENCE.lat];
  const n = coordsEqual(ring[0], ring[ring.length - 1]) ? ring.length - 1 : ring.length;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += ring[i][0];
    sy += ring[i][1];
  }
  return [sx / Math.max(1, n), sy / Math.max(1, n)];
}

function isClosedWay(geom: OverpassGeomNode[]): boolean {
  if (geom.length < 4) return false;
  const first = geom[0];
  const last = geom[geom.length - 1];
  return (
    Math.abs(first.lat - last.lat) < 1e-7 && Math.abs(first.lon - last.lon) < 1e-7
  );
}

function isPathwayHighway(hw: string): boolean {
  return ["footway", "path", "pedestrian", "steps", "cycleway"].includes(hw);
}

/**
 * Convert raw Overpass API JSON response into a clean, audited GeoJSON FeatureCollection.
 */
export function convertOverpassToCampusGeoJson(
  raw: OverpassResponse,
  source: "overpass_live" | "overpass_snapshot"
): CampusGeoJsonCollection {
  const elements = raw.elements ?? [];

  // 1. Locate campus boundary polygon (amenity=college / barrier=wall around PSCMR CET)
  let campusBoundaryRing: Array<[number, number]> | null = null;
  for (const el of elements) {
    const tags = el.tags ?? {};
    if (
      el.type === "way" &&
      el.geometry &&
      el.geometry.length >= 4 &&
      tags.amenity === "college" &&
      (tags.barrier === "wall" || !tags.building)
    ) {
      const ring = closeRing(el.geometry.map((p) => [p.lon, p.lat]));
      if (pointInRing(PSCMR_REFERENCE.lon, PSCMR_REFERENCE.lat, ring)) {
        campusBoundaryRing = ring;
        break;
      }
    }
  }

  const checkOnCampus = (lon: number, lat: number, tags: Record<string, string>): boolean => {
    const addr = `${tags["addr:housenumber"] ?? ""} ${tags.name ?? ""}`.toLowerCase();
    if (addr.includes("potti sriramulu college")) return true;
    if (campusBoundaryRing) {
      return pointInRing(lon, lat, campusBoundaryRing);
    }
    return false;
  };

  const features: GeoJsonFeature[] = [];
  let campusBuildings = 0;
  let surroundingBuildings = 0;
  let roads = 0;
  let pathways = 0;
  let pitchesAndGrounds = 0;
  let naturalAndLanduse = 0;
  let gatesAndPois = 0;

  let withExplicitHeight = 0;
  let withExplicitLevels = 0;
  let withRoofMetadata = 0;
  let withBuildingNames = 0;
  let withTerrainElevation = 0;

  for (const el of elements) {
    const tags = el.tags ?? {};
    if (tags.ele) withTerrainElevation++;

    // Nodes: gates, trees & college POIs
    if (el.type === "node" && el.lat !== undefined && el.lon !== undefined) {
      const isTree = tags.natural === "tree";
      if (!tags.barrier && !tags.amenity && !isTree) continue;
      const isGate = tags.barrier === "gate";
      const onCampus = checkOnCampus(el.lon, el.lat, tags);
      gatesAndPois++;
      features.push({
        type: "Feature",
        id: `node/${el.id}`,
        properties: {
          osmId: `node/${el.id}`,
          osmType: "node",
          category: isTree ? "tree" : isGate ? "gate" : "poi",
          name: tags.name ?? tags["addr:housenumber"] ?? (isTree ? "Tree" : null),
          tags,
          isOnCampus: onCampus,
          heightMeters: isTree ? parseOsmHeightMeters(tags.height) ?? 5.5 : isGate ? 2.6 : null,
          minHeightMeters: 0,
          levels: null,
          heightSource: null,
          roofShape: null,
          roofMaterial: null,
          roofColor: null,
          buildingMaterial: null,
          buildingColor: null,
          highwayType: null,
          surface: null,
        },
        geometry: {
          type: "Point",
          coordinates: [el.lon, el.lat],
        },
      });
      continue;
    }

    // Relations: multipolygon buildings (e.g. PSCMR CET main building)
    if (el.type === "relation" && el.members && tags.building) {
      const outerSegs = el.members
        .filter((m) => m.role === "outer" && m.geometry && m.geometry.length >= 2)
        .map((m) => m.geometry!.map((p): [number, number] => [p.lon, p.lat]));
      const innerSegs = el.members
        .filter((m) => m.role === "inner" && m.geometry && m.geometry.length >= 2)
        .map((m) => m.geometry!.map((p): [number, number] => [p.lon, p.lat]));

      const outerRings = stitchSegmentsToRings(outerSegs);
      const innerRings = stitchSegmentsToRings(innerSegs);
      if (outerRings.length === 0) continue;

      const [cx, cy] = ringCentroid(outerRings[0]);
      const onCampus = checkOnCampus(cx, cy, tags);
      const dims = resolveBuildingDimensions(tags, onCampus);

      if (onCampus) campusBuildings++;
      else surroundingBuildings++;

      if (dims.heightSource === "osm:height") withExplicitHeight++;
      if (dims.levels !== null) withExplicitLevels++;
      if (tags["roof:shape"] || tags["roof:material"] || tags["roof:colour"]) {
        withRoofMetadata++;
      }
      if (tags.name || tags["addr:housenumber"]) withBuildingNames++;

      const polygonRings = [outerRings[0], ...innerRings];
      features.push({
        type: "Feature",
        id: `relation/${el.id}`,
        properties: {
          osmId: `relation/${el.id}`,
          osmType: "relation",
          category: onCampus ? "campus_building" : "surrounding_building",
          name: tags.name ?? tags["addr:housenumber"] ?? null,
          tags,
          isOnCampus: onCampus,
          heightMeters: dims.heightMeters,
          minHeightMeters: dims.minHeightMeters,
          levels: dims.levels,
          heightSource: dims.heightSource,
          roofShape: tags["roof:shape"] ?? null,
          roofMaterial: tags["roof:material"] ?? null,
          roofColor: tags["roof:colour"] ?? null,
          buildingMaterial: tags["building:material"] ?? null,
          buildingColor: tags["building:colour"] ?? null,
          highwayType: null,
          surface: null,
        },
        geometry:
          outerRings.length === 1
            ? { type: "Polygon", coordinates: polygonRings }
            : {
                type: "MultiPolygon",
                coordinates: outerRings.map((o, idx) =>
                  idx === 0 ? [o, ...innerRings] : [o]
                ),
              },
      });
      continue;
    }

    // Ways
    if (el.type === "way" && el.geometry && el.geometry.length >= 2) {
      const coords = el.geometry.map((p): [number, number] => [p.lon, p.lat]);
      const closed = isClosedWay(el.geometry);

      // Campus boundary wall
      if (
        tags.amenity === "college" &&
        (tags.barrier === "wall" || !tags.building) &&
        el.geometry.length >= 4
      ) {
        const ring = closeRing(coords);
        const onCampus = pointInRing(PSCMR_REFERENCE.lon, PSCMR_REFERENCE.lat, ring);
        features.push({
          type: "Feature",
          id: `way/${el.id}`,
          properties: {
            osmId: `way/${el.id}`,
            osmType: "way",
            category: "campus_boundary",
            name: tags.name ?? (onCampus ? "PSCMR CET Campus Perimeter" : "College Perimeter"),
            tags,
            isOnCampus: onCampus,
            heightMeters: parseOsmHeightMeters(tags.height) ?? 2.2,
            minHeightMeters: 0,
            levels: null,
            heightSource: tags.height ? "osm:height" : "estimated_default",
            roofShape: null,
            roofMaterial: null,
            roofColor: null,
            buildingMaterial: null,
            buildingColor: null,
            highwayType: null,
            surface: null,
          },
          geometry: { type: "Polygon", coordinates: [ring] },
        });
        continue;
      }

      // Buildings
      if (tags.building && el.geometry.length >= 3) {
        const ring = closeRing(coords);
        const [cx, cy] = ringCentroid(ring);
        const onCampus = checkOnCampus(cx, cy, tags);
        const dims = resolveBuildingDimensions(tags, onCampus);

        if (onCampus) campusBuildings++;
        else surroundingBuildings++;

        if (dims.heightSource === "osm:height") withExplicitHeight++;
        if (dims.levels !== null) withExplicitLevels++;
        if (tags["roof:shape"] || tags["roof:material"] || tags["roof:colour"]) {
          withRoofMetadata++;
        }
        if (tags.name || tags["addr:housenumber"]) withBuildingNames++;

        features.push({
          type: "Feature",
          id: `way/${el.id}`,
          properties: {
            osmId: `way/${el.id}`,
            osmType: "way",
            category: onCampus ? "campus_building" : "surrounding_building",
            name: tags.name ?? tags["addr:housenumber"] ?? null,
            tags,
            isOnCampus: onCampus,
            heightMeters: dims.heightMeters,
            minHeightMeters: dims.minHeightMeters,
            levels: dims.levels,
            heightSource: dims.heightSource,
            roofShape: tags["roof:shape"] ?? null,
            roofMaterial: tags["roof:material"] ?? null,
            roofColor: tags["roof:colour"] ?? null,
            buildingMaterial: tags["building:material"] ?? null,
            buildingColor: tags["building:colour"] ?? null,
            highwayType: null,
            surface: null,
          },
          geometry: { type: "Polygon", coordinates: [ring] },
        });
        continue;
      }

      // Roads & Pathways
      if (tags.highway) {
        const isPath = isPathwayHighway(tags.highway);
        if (isPath) pathways++;
        else roads++;

        const [cx, cy] = coords[Math.floor(coords.length / 2)];
        const onCampus = checkOnCampus(cx, cy, tags);

        features.push({
          type: "Feature",
          id: `way/${el.id}`,
          properties: {
            osmId: `way/${el.id}`,
            osmType: "way",
            category: isPath ? "pathway" : "road",
            name: tags.name ?? null,
            tags,
            isOnCampus: onCampus,
            heightMeters: null,
            minHeightMeters: 0,
            levels: null,
            heightSource: null,
            roofShape: null,
            roofMaterial: null,
            roofColor: null,
            buildingMaterial: null,
            buildingColor: null,
            highwayType: tags.highway,
            surface: tags.surface ?? null,
          },
          geometry: { type: "LineString", coordinates: coords },
        });
        continue;
      }

      // Sports pitches / leisure / natural / landuse polygons
      if ((tags.leisure || tags.natural || tags.landuse) && closed) {
        const ring = closeRing(coords);
        const [cx, cy] = ringCentroid(ring);
        const onCampus = checkOnCampus(cx, cy, tags);
        const category: CampusFeatureCategory = tags.leisure
          ? "pitch"
          : tags.natural
          ? "natural"
          : "landuse";

        if (category === "pitch") pitchesAndGrounds++;
        else naturalAndLanduse++;

        features.push({
          type: "Feature",
          id: `way/${el.id}`,
          properties: {
            osmId: `way/${el.id}`,
            osmType: "way",
            category,
            name: tags.name ?? (tags.sport ? `${tags.sport} court` : null),
            tags,
            isOnCampus: onCampus,
            heightMeters: null,
            minHeightMeters: 0,
            levels: null,
            heightSource: null,
            roofShape: null,
            roofMaterial: null,
            roofColor: null,
            buildingMaterial: null,
            buildingColor: null,
            highwayType: null,
            surface: tags.surface ?? null,
          },
          geometry: { type: "Polygon", coordinates: [ring] },
        });
      }
    }
  }

  const totalBuildings = campusBuildings + surroundingBuildings;
  const missingDataNotices: string[] = [];

  if (!campusBoundaryRing) {
    missingDataNotices.push(
      "Campus boundary polygon (amenity=college) was not found inside the bounding box."
    );
  }
  if (withExplicitHeight < totalBuildings) {
    missingDataNotices.push(
      `Explicit OSM 'height' tag is missing on ${totalBuildings - withExplicitHeight} of ${totalBuildings} buildings.`
    );
  }
  if (withExplicitLevels < totalBuildings) {
    missingDataNotices.push(
      `OSM 'building:levels' floor count is missing on ${totalBuildings - withExplicitLevels} of ${totalBuildings} buildings (conservative default extrusion applied where absent).`
    );
  }
  if (withRoofMetadata < totalBuildings) {
    missingDataNotices.push(
      `Roof geometry/material tags ('roof:shape', 'roof:material') are only present on ${withRoofMetadata} of ${totalBuildings} buildings (flat roof assumed elsewhere).`
    );
  }
  if (withBuildingNames < totalBuildings) {
    missingDataNotices.push(
      `Building names/labels are missing in OSM on ${totalBuildings - withBuildingNames} of ${totalBuildings} buildings.`
    );
  }
  if (withTerrainElevation === 0) {
    missingDataNotices.push(
      "Terrain elevation data ('ele' / DEM contours) is absent in OpenStreetMap for this area; geometry rests on a flat local WGS84 tangent plane (y = 0m)."
    );
  }

  return {
    type: "FeatureCollection",
    metadata: {
      extractedAt: new Date().toISOString(),
      source,
      overpassTimestamp: raw.osm3s?.timestamp_osm_base ?? null,
      reference: {
        lat: PSCMR_REFERENCE.lat,
        lon: PSCMR_REFERENCE.lon,
        bbox: PSCMR_REFERENCE.bbox,
      },
      counts: {
        totalFeatures: features.length,
        campusBuildings,
        surroundingBuildings,
        roads,
        pathways,
        campusBoundaryFound: Boolean(campusBoundaryRing),
        pitchesAndGrounds,
        naturalAndLanduse,
        gatesAndPois,
      },
      completeness: {
        totalBuildings,
        withExplicitHeight,
        withExplicitLevels,
        withRoofMetadata,
        withBuildingNames,
        withTerrainElevation,
      },
      missingDataNotices,
    },
    features,
  };
}
