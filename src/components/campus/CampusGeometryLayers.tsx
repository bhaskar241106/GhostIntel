"use client";

import * as React from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import {
  wgs84ToLocalMeters,
  PSCMR_REFERENCE,
  type CampusGeoJsonCollection,
  type GeoJsonFeature,
} from "@/lib/campus/overpass-geojson";

export type CampusRenderStyle = "ARCHITECTURAL" | "BLENDER_CLAY" | "CAD_WIREFRAME";

export interface CampusLayerVisibility {
  showCampusBuildings: boolean;
  showSurroundingBuildings: boolean;
  showRoads: boolean;
  showBoundaryWall: boolean;
  showTrees: boolean;
  showLabels: boolean;
  highlightHeightSource: boolean;
}

export const DEFAULT_CAMPUS_LAYERS: CampusLayerVisibility = {
  showCampusBuildings: true,
  showSurroundingBuildings: true,
  showRoads: true,
  showBoundaryWall: true,
  showTrees: true,
  showLabels: true,
  highlightHeightSource: false,
};

function toLocalRing(
  ring: Array<[number, number]>,
  originLat: number,
  originLon: number
): THREE.Vector2[] {
  return ring.map(([lon, lat]) => {
    const pt = wgs84ToLocalMeters(lat, lon, originLat, originLon);
    return new THREE.Vector2(pt.east, pt.north);
  });
}

function signedArea2D(pts: THREE.Vector2[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

function ensureCCW(pts: THREE.Vector2[]): THREE.Vector2[] {
  return signedArea2D(pts) < 0 ? [...pts].reverse() : pts;
}

function ensureCW(pts: THREE.Vector2[]): THREE.Vector2[] {
  return signedArea2D(pts) > 0 ? [...pts].reverse() : pts;
}

export function buildShapeFromRings(
  rings: Array<Array<[number, number]>>,
  originLat: number,
  originLon: number
): THREE.Shape | null {
  if (rings.length === 0 || rings[0].length < 3) return null;
  const outer = ensureCCW(toLocalRing(rings[0], originLat, originLon));
  const shape = new THREE.Shape(outer);
  for (let i = 1; i < rings.length; i++) {
    if (rings[i].length < 3) continue;
    const hole = ensureCW(toLocalRing(rings[i], originLat, originLon));
    shape.holes.push(new THREE.Path(hole));
  }
  return shape;
}

export function getPolygonCentroidLocal(
  rings: Array<Array<[number, number]>>,
  originLat: number,
  originLon: number
): [number, number] {
  const pts = toLocalRing(rings[0] ?? [], originLat, originLon);
  if (pts.length === 0) return [0, 0];
  let sx = 0;
  let sy = 0;
  const n =
    pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-4
      ? pts.length - 1
      : pts.length;
  for (let i = 0; i < n; i++) {
    sx += pts[i].x;
    sy += pts[i].y;
  }
  return [sx / Math.max(1, n), -sy / Math.max(1, n)];
}

function buildLineSegmentsGeoFromPolylines(
  polylines: Array<Array<[number, number, number]>>
): THREE.BufferGeometry | null {
  const positions: number[] = [];
  for (const pts of polylines) {
    for (let i = 0; i < pts.length - 1; i++) {
      positions.push(pts[i][0], pts[i][1], pts[i][2]);
      positions.push(pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
    }
  }
  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function buildDashedLineSegmentsGeo(
  pts: Array<[number, number, number]>,
  dashLen = 3,
  gapLen = 3
): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;
  const positions: number[] = [];
  let draw = true;
  let rem = dashLen;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const segLen = Math.hypot(dx, dy, dz);
    if (segLen < 1e-4) continue;

    let dist = 0;
    while (dist < segLen) {
      const step = Math.min(rem, segLen - dist);
      const t0 = dist / segLen;
      const t1 = (dist + step) / segLen;
      if (draw) {
        positions.push(
          a[0] + dx * t0,
          a[1] + dy * t0,
          a[2] + dz * t0,
          a[0] + dx * t1,
          a[1] + dy * t1,
          a[2] + dz * t1
        );
      }
      dist += step;
      rem -= step;
      if (rem <= 1e-4) {
        draw = !draw;
        rem = draw ? dashLen : gapLen;
      }
    }
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

function getHighwayWidthMeters(highway: string | null): number {
  switch (highway) {
    case "primary":
    case "secondary":
      return 10.5;
    case "tertiary":
      return 8.2;
    case "residential":
      return 5.6;
    case "service":
      return 4.0;
    case "steps":
    case "footway":
    case "path":
    case "pedestrian":
      return 2.2;
    default:
      return 4.4;
  }
}

function buildRibbonGeometry(
  pointsXZ: Array<[number, number]>,
  width: number,
  yOffset: number
): {
  meshGeo: THREE.BufferGeometry | null;
  edgeGeo: THREE.BufferGeometry | null;
} {
  if (pointsXZ.length < 2) {
    return { meshGeo: null, edgeGeo: null };
  }
  const half = width / 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const leftEdge: Array<[number, number, number]> = [];
  const rightEdge: Array<[number, number, number]> = [];

  for (let i = 0; i < pointsXZ.length; i++) {
    const [x, z] = pointsXZ[i];
    let dx = 0;
    let dz = 0;
    if (i < pointsXZ.length - 1) {
      dx += pointsXZ[i + 1][0] - x;
      dz += pointsXZ[i + 1][1] - z;
    }
    if (i > 0) {
      dx += x - pointsXZ[i - 1][0];
      dz += z - pointsXZ[i - 1][1];
    }
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;

    const lx = x + nx * half;
    const lz = z + nz * half;
    const rx = x - nx * half;
    const rz = z - nz * half;

    positions.push(lx, yOffset, lz);
    positions.push(rx, yOffset, rz);
    leftEdge.push([lx, yOffset + 0.03, lz]);
    rightEdge.push([rx, yOffset + 0.03, rz]);

    if (i < pointsXZ.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const edgeGeo = buildLineSegmentsGeoFromPolylines([leftEdge, rightEdge]);
  return { meshGeo: geo, edgeGeo };
}

function buildWallGeometry(
  ring: Array<[number, number]>,
  thickness: number,
  height: number,
  originLat: number,
  originLon: number
): THREE.BufferGeometry | null {
  const pts2D = toLocalRing(ring, originLat, originLon);
  if (pts2D.length < 2) return null;
  const half = thickness / 2;
  const positions: number[] = [];
  const indices: number[] = [];
  let vertOffset = 0;

  for (let i = 0; i < pts2D.length - 1; i++) {
    const a = pts2D[i];
    const b = pts2D[i + 1];
    const ax = a.x;
    const az = -a.y;
    const bx = b.x;
    const bz = -b.y;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const nx = (-dz / len) * half;
    const nz = (dx / len) * half;

    const corners = [
      [ax + nx, 0, az + nz],
      [ax - nx, 0, az - nz],
      [bx - nx, 0, bz - nz],
      [bx + nx, 0, bz + nz],
      [ax + nx, height, az + nz],
      [ax - nx, height, az - nz],
      [bx - nx, height, bz - nz],
      [bx + nx, height, bz + nz],
    ];
    for (const c of corners) positions.push(c[0], c[1], c[2]);

    const boxIdx = [
      0, 1, 2, 0, 2, 3,
      4, 6, 5, 4, 7, 6,
      0, 4, 5, 0, 5, 1,
      1, 5, 6, 1, 6, 2,
      2, 6, 7, 2, 7, 3,
      3, 7, 4, 3, 4, 0,
    ];
    for (const idx of boxIdx) indices.push(vertOffset + idx);
    vertOffset += 8;
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Build vertical architectural mullion/pilaster lines along every building floor facade.
 */
function buildFloorMullionLines(
  polyRings: Array<Array<[number, number]>>,
  originLat: number,
  originLon: number,
  minHeight: number,
  floorCount: number,
  floorHeight: number
): THREE.BufferGeometry | null {
  if (floorCount < 1) return null;
  const positions: number[] = [];

  for (const ring of polyRings) {
    const pts = toLocalRing(ring, originLat, originLon);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const ax = a.x;
      const az = -a.y;
      const bx = b.x;
      const bz = -b.y;
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 2.2) continue;

      // Slight outward normal offset so mullions sit cleanly on the window band
      const nx = (-(bz - az) / len) * 0.08;
      const nz = ((bx - ax) / len) * 0.08;

      const divisions = Math.max(1, Math.floor(len / 3.8));
      for (let d = 1; d < divisions; d++) {
        const t = d / divisions;
        const x = ax + (bx - ax) * t + nx;
        const z = az + (bz - az) * t + nz;
        for (let f = 0; f < floorCount; f++) {
          const yBot = minHeight + f * floorHeight + floorHeight * 0.28;
          const yTop = minHeight + f * floorHeight + floorHeight * 0.78;
          positions.push(x, yBot, z, x, yTop, z);
        }
      }
    }
  }

  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

interface BuildingGeoParts {
  bodies: THREE.BufferGeometry[];
  bodyEdges: THREE.EdgesGeometry[];
  plinths: THREE.BufferGeometry[];
  roofs: THREE.BufferGeometry[];
  roofEdges: THREE.EdgesGeometry[];
  slabs: THREE.BufferGeometry[];
  slabEdges: THREE.EdgesGeometry[];
  glassBands: THREE.BufferGeometry[];
  glassEdges: THREE.EdgesGeometry[];
  mullionLines: THREE.BufferGeometry | null;
  centerXZ: [number, number];
}

function SharpBuildingMesh({
  feature,
  originLat,
  originLon,
  renderStyle,
  isSelected,
  highlightHeightSource,
  disableInteraction,
  onSelect,
}: {
  feature: GeoJsonFeature;
  originLat: number;
  originLon: number;
  renderStyle: CampusRenderStyle;
  isSelected: boolean;
  highlightHeightSource: boolean;
  disableInteraction: boolean;
  onSelect: (f: GeoJsonFeature) => void;
}) {
  const props = feature.properties;
  const height = props.heightMeters ?? 4.0;
  const minHeight = props.minHeightMeters ?? 0;
  const extrudeDepth = Math.max(0.5, height - minHeight);
  const isCampus = props.isOnCampus;

  const polygons = React.useMemo(() => {
    if (feature.geometry.type === "Polygon") {
      return [feature.geometry.coordinates];
    }
    if (feature.geometry.type === "MultiPolygon") {
      return feature.geometry.coordinates;
    }
    return [];
  }, [feature.geometry]);

  const parts = React.useMemo<BuildingGeoParts>(() => {
    const bodies: THREE.BufferGeometry[] = [];
    const bodyEdges: THREE.EdgesGeometry[] = [];
    const plinths: THREE.BufferGeometry[] = [];
    const roofs: THREE.BufferGeometry[] = [];
    const roofEdges: THREE.EdgesGeometry[] = [];
    const slabs: THREE.BufferGeometry[] = [];
    const slabEdges: THREE.EdgesGeometry[] = [];
    const glassBands: THREE.BufferGeometry[] = [];
    const glassEdges: THREE.EdgesGeometry[] = [];
    let mullionLines: THREE.BufferGeometry | null = null;

    const floorCount =
      props.levels ?? (isCampus ? Math.max(1, Math.round(extrudeDepth / 3.2)) : 1);
    const floorHeight = extrudeDepth / floorCount;

    for (const polyRings of polygons) {
      const shape = buildShapeFromRings(polyRings, originLat, originLon);
      if (!shape) continue;

      const hasPlinth = isCampus && minHeight === 0 && extrudeDepth > 1.0;
      const bodyStartY = hasPlinth ? 0.46 : minHeight;
      const bodyDepth = Math.max(0.4, height - bodyStartY);

      const bodyGeo = new THREE.ExtrudeGeometry(shape, {
        depth: bodyDepth,
        bevelEnabled: false,
      });
      bodyGeo.rotateX(-Math.PI / 2);
      bodyGeo.translate(0, bodyStartY, 0);
      bodyGeo.computeVertexNormals();
      bodies.push(bodyGeo);
      bodyEdges.push(new THREE.EdgesGeometry(bodyGeo, 20));

      // Architectural granite plinth base on campus buildings (ends at 0.45, 1cm below bodyStartY)
      if (hasPlinth) {
        const plinthGeo = new THREE.ExtrudeGeometry(shape, {
          depth: 0.45,
          bevelEnabled: true,
          bevelThickness: 0.02,
          bevelSize: 0.16,
          bevelSegments: 1,
        });
        plinthGeo.rotateX(-Math.PI / 2);
        plinthGeo.computeVertexNormals();
        plinths.push(plinthGeo);
      }

      // Rooftops (offset cleanly above body top so zero co-planar Z-fighting)
      if (props.roofShape === "pyramidal") {
        const box = new THREE.Box3().setFromBufferAttribute(
          bodyGeo.attributes.position as THREE.BufferAttribute
        );
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const radius = Math.max(size.x, size.z) * 0.56;
        const pyrGeo = new THREE.ConeGeometry(radius, 2.6, 4);
        pyrGeo.rotateY(Math.PI / 4);
        pyrGeo.translate(center.x, height + 1.32, center.z);
        pyrGeo.computeVertexNormals();
        roofs.push(pyrGeo);
        roofEdges.push(new THREE.EdgesGeometry(pyrGeo, 15));
      } else if (isCampus) {
        // Crisp parapet coping crown cleanly above height + 0.02
        const capGeo = new THREE.ExtrudeGeometry(shape, {
          depth: 0.38,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.15,
          bevelSegments: 1,
        });
        capGeo.rotateX(-Math.PI / 2);
        capGeo.translate(0, height + 0.02, 0);
        capGeo.computeVertexNormals();
        roofs.push(capGeo);
        roofEdges.push(new THREE.EdgesGeometry(capGeo, 22));
      }

      // Distinct per-floor architectural slabs + glazed window curtain strips on campus buildings
      if (isCampus && floorCount >= 1 && extrudeDepth >= 3.0) {
        for (let f = 0; f < floorCount; f++) {
          const floorBaseY = minHeight + f * floorHeight;

          // Projecting concrete floor slab cornice at top of each floor
          if (f > 0) {
            const slabGeo = new THREE.ExtrudeGeometry(shape, {
              depth: 0.22,
              bevelEnabled: true,
              bevelThickness: 0.02,
              bevelSize: 0.16,
              bevelSegments: 1,
            });
            slabGeo.rotateX(-Math.PI / 2);
            slabGeo.translate(0, floorBaseY - 0.11, 0);
            slabGeo.computeVertexNormals();
            slabs.push(slabGeo);
            slabEdges.push(new THREE.EdgesGeometry(slabGeo, 24));
          }

          // Glazed ribbon window strip for this floor (proud by 0.08m, well clear of body & slab)
          const winY = floorBaseY + floorHeight * 0.28;
          const winH = floorHeight * 0.48;
          const glassGeo = new THREE.ExtrudeGeometry(shape, {
            depth: winH,
            bevelEnabled: true,
            bevelThickness: 0.01,
            bevelSize: 0.07,
            bevelSegments: 1,
          });
          glassGeo.rotateX(-Math.PI / 2);
          glassGeo.translate(0, winY, 0);
          glassGeo.computeVertexNormals();
          glassBands.push(glassGeo);
        }

        if (!mullionLines) {
          mullionLines = buildFloorMullionLines(
            polyRings,
            originLat,
            originLon,
            minHeight,
            floorCount,
            floorHeight
          );
        }
      }
    }

    const centerXZ: [number, number] =
      polygons.length > 0
        ? getPolygonCentroidLocal(polygons[0], originLat, originLon)
        : [0, 0];

    return {
      bodies,
      bodyEdges,
      plinths,
      roofs,
      roofEdges,
      slabs,
      slabEdges,
      glassBands,
      glassEdges,
      mullionLines,
      centerXZ,
    };
  }, [
    polygons,
    originLat,
    originLon,
    extrudeDepth,
    minHeight,
    height,
    isCampus,
    props.roofShape,
    props.levels,
  ]);

  React.useEffect(() => {
    return () => {
      parts.bodies.forEach((g) => g.dispose());
      parts.bodyEdges.forEach((g) => g.dispose());
      parts.plinths.forEach((g) => g.dispose());
      parts.roofs.forEach((g) => g.dispose());
      parts.roofEdges.forEach((g) => g.dispose());
      parts.slabs.forEach((g) => g.dispose());
      parts.slabEdges.forEach((g) => g.dispose());
      parts.glassBands.forEach((g) => g.dispose());
      parts.glassEdges.forEach((g) => g.dispose());
      parts.mullionLines?.dispose();
    };
  }, [parts]);

  const isCad = renderStyle === "CAD_WIREFRAME";
  const isClay = renderStyle === "BLENDER_CLAY";

  const wallColor = React.useMemo(() => {
    if (isSelected) return "#F05E29";
    if (highlightHeightSource) {
      if (props.heightSource === "osm:height") return "#2DD4BF";
      if (props.heightSource === "osm:building:levels") return "#3E8262";
      return isCampus ? "#D99621" : "#4A4E54";
    }
    if (isCad) return isCampus ? "#141920" : "#0D1117";
    if (isClay) return isCampus ? "#EAE6DE" : "#B8BDC6";
    if (props.buildingColor) return props.buildingColor;
    if (props.tags.amenity === "place_of_worship") return "#D9A066";
    if (isCampus) {
      return props.levels && props.levels >= 3 ? "#E2DACB" : "#D3CBB9";
    }
    return "#585F68";
  }, [isSelected, highlightHeightSource, props, isCampus, isCad, isClay]);

  const edgeColor = React.useMemo(() => {
    if (isSelected) return "#FF9B71";
    if (isCad) {
      if (props.levels && props.levels >= 3) return "#38BDF8";
      return isCampus ? "#F05E29" : "#3A4454";
    }
    if (isClay) return isCampus ? "#252930" : "#5B626E";
    return isCampus ? "#1B1F25" : "#2D323A";
  }, [isSelected, isCad, isClay, isCampus, props.levels]);

  const roofColor = React.useMemo(() => {
    if (isSelected) return "#FF8552";
    if (isCad) return "#1B222C";
    if (isClay) return isCampus ? "#D5D0C7" : "#A2A8B2";
    if (props.roofColor) return props.roofColor;
    if (props.roofShape === "pyramidal") return "#B8532F";
    return isCampus ? "#8D887E" : "#3E4248";
  }, [isSelected, isCad, isClay, props.roofColor, props.roofShape, isCampus]);

  return (
    <group>
      {parts.bodies.map((geo, idx) => (
        <group key={`b-${idx}`}>
          <mesh
            geometry={geo}
            castShadow={!isCad}
            receiveShadow={!isCad}
            onClick={
              disableInteraction
                ? undefined
                : (e) => {
                    e.stopPropagation();
                    onSelect(feature);
                  }
            }
          >
            <meshStandardMaterial
              color={wallColor}
              roughness={isClay ? 0.92 : isCampus ? 0.65 : 0.82}
              metalness={isCad ? 0.25 : 0.08}
              transparent={isCad}
              opacity={isCad ? (isCampus ? 0.78 : 0.48) : 1}
            />
          </mesh>
          <lineSegments geometry={parts.bodyEdges[idx]}>
            <lineBasicMaterial color={edgeColor} />
          </lineSegments>
        </group>
      ))}

      {!isCad &&
        parts.plinths.map((geo, idx) => (
          <mesh key={`pl-${idx}`} geometry={geo} receiveShadow>
            <meshStandardMaterial
              color={isClay ? "#C4BFB6" : "#32373E"}
              roughness={0.85}
              metalness={0.12}
            />
          </mesh>
        ))}

      {/* Floor Slab Cornices */}
      {parts.slabs.map((geo, idx) => (
        <group key={`sl-${idx}`}>
          {!isCad && (
            <mesh geometry={geo} receiveShadow>
              <meshStandardMaterial
                color={isClay ? "#D5D0C6" : "#B8B0A2"}
                roughness={0.78}
                metalness={0.08}
              />
            </mesh>
          )}
          <lineSegments geometry={parts.slabEdges[idx]}>
            <lineBasicMaterial
              color={isCad ? (isSelected ? "#FF9B71" : "#38BDF8") : "#1B1F25"}
            />
          </lineSegments>
        </group>
      ))}

      {/* Floor Glazing Curtain Bands */}
      {parts.glassBands.map((geo, idx) => (
        <group key={`gl-${idx}`}>
          {!isCad && (
            <mesh geometry={geo}>
              <meshStandardMaterial
                color={isClay ? "#9AA0A8" : "#1D2C3A"}
                roughness={isClay ? 0.85 : 0.14}
                metalness={isClay ? 0.05 : 0.78}
              />
            </mesh>
          )}
        </group>
      ))}

      {/* Vertical Architectural Window Mullions */}
      {parts.mullionLines && (
        <lineSegments geometry={parts.mullionLines}>
          <lineBasicMaterial
            color={isCad ? "#38BDF8" : isClay ? "#6E747E" : "#6F7B88"}
            transparent
            opacity={0.6}
          />
        </lineSegments>
      )}

      {/* Rooftops & Parapets */}
      {parts.roofs.map((geo, idx) => (
        <group key={`rf-${idx}`}>
          <mesh
            geometry={geo}
            castShadow={!isCad}
            receiveShadow={!isCad}
            onClick={
              disableInteraction
                ? undefined
                : (e) => {
                    e.stopPropagation();
                    onSelect(feature);
                  }
            }
          >
            <meshStandardMaterial
              color={roofColor}
              roughness={isClay ? 0.9 : 0.58}
              metalness={0.14}
              transparent={isCad}
              opacity={isCad ? 0.8 : 1}
            />
          </mesh>
          <lineSegments geometry={parts.roofEdges[idx]}>
            <lineBasicMaterial color={edgeColor} />
          </lineSegments>
        </group>
      ))}

      {isSelected && (
        <Html
          position={[parts.centerXZ[0], height + 2.5, parts.centerXZ[1]]}
          center
          distanceFactor={85}
          zIndexRange={[10, 0]}
        >
          <div className="px-2 py-1 bg-surface border border-telemetry text-[10px] font-mono text-text-primary whitespace-nowrap shadow-sm pointer-events-none">
            <div className="font-semibold">{props.name ?? props.osmId}</div>
            <div className="text-text-secondary">
              {height}m (
              {props.heightSource === "estimated_default"
                ? "est."
                : props.heightSource}
              )
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function SharpRoadMesh({
  feature,
  originLat,
  originLon,
  renderStyle,
  isSelected,
  disableInteraction,
  onSelect,
}: {
  feature: GeoJsonFeature;
  originLat: number;
  originLon: number;
  renderStyle: CampusRenderStyle;
  isSelected: boolean;
  disableInteraction: boolean;
  onSelect: (f: GeoJsonFeature) => void;
}) {
  const { meshGeo, edgeGeo, centerDashedGeo } = React.useMemo(() => {
    if (feature.geometry.type !== "LineString") {
      return { meshGeo: null, edgeGeo: null, centerDashedGeo: null };
    }
    const ptsXZ: Array<[number, number]> = feature.geometry.coordinates.map(
      ([lon, lat]) => {
        const p = wgs84ToLocalMeters(lat, lon, originLat, originLon);
        return [p.east, -p.north];
      }
    );
    const width = getHighwayWidthMeters(feature.properties.highwayType);
    const yOff = feature.properties.category === "pathway" ? 0.08 : 0.06;
    const ribbon = buildRibbonGeometry(ptsXZ, width, yOff);
    const centerGeo =
      feature.properties.highwayType === "tertiary"
        ? buildDashedLineSegmentsGeo(
            ptsXZ.map(([x, z]) => [x, yOff + 0.035, z]),
            3.2,
            3.2
          )
        : null;
    return { ...ribbon, centerDashedGeo: centerGeo };
  }, [feature, originLat, originLon]);

  React.useEffect(() => {
    return () => {
      meshGeo?.dispose();
      edgeGeo?.dispose();
      centerDashedGeo?.dispose();
    };
  }, [meshGeo, edgeGeo, centerDashedGeo]);

  if (!meshGeo) return null;

  const isPath = feature.properties.category === "pathway";
  const isTertiary = feature.properties.highwayType === "tertiary";
  const isCad = renderStyle === "CAD_WIREFRAME";
  const isClay = renderStyle === "BLENDER_CLAY";

  const color = isSelected
    ? "#F05E29"
    : isCad
    ? "#11161D"
    : isClay
    ? isPath
      ? "#C7C2B8"
      : "#9EA4AE"
    : isPath
    ? "#9B8F7E"
    : isTertiary
    ? "#262A30"
    : "#353A42";

  const kerbColor = isSelected
    ? "#F05E29"
    : isCad
    ? "#475569"
    : isClay
    ? "#6B7280"
    : "#6B7280";

  return (
    <group>
      <mesh
        geometry={meshGeo}
        receiveShadow={!isCad}
        onClick={
          disableInteraction
            ? undefined
            : (e) => {
                e.stopPropagation();
                onSelect(feature);
              }
        }
      >
        <meshStandardMaterial
          color={color}
          roughness={0.9}
          metalness={0.04}
          side={THREE.DoubleSide}
        />
      </mesh>
      {edgeGeo && (
        <lineSegments geometry={edgeGeo}>
          <lineBasicMaterial color={kerbColor} />
        </lineSegments>
      )}
      {centerDashedGeo && (
        <lineSegments geometry={centerDashedGeo}>
          <lineBasicMaterial color={isCad ? "#F59E0B" : "#D6BE72"} />
        </lineSegments>
      )}
    </group>
  );
}

function SharpCampusWallMesh({
  feature,
  originLat,
  originLon,
  renderStyle,
  isSelected,
  disableInteraction,
  onSelect,
}: {
  feature: GeoJsonFeature;
  originLat: number;
  originLon: number;
  renderStyle: CampusRenderStyle;
  isSelected: boolean;
  disableInteraction: boolean;
  onSelect: (f: GeoJsonFeature) => void;
}) {
  const { wallGeo, wallEdges, groundGeo } = React.useMemo(() => {
    if (
      feature.geometry.type !== "Polygon" ||
      feature.geometry.coordinates.length === 0
    ) {
      return { wallGeo: null, wallEdges: null, groundGeo: null };
    }
    const outerRing = feature.geometry.coordinates[0];
    const wGeo = buildWallGeometry(
      outerRing,
      0.6,
      feature.properties.heightMeters ?? 2.2,
      originLat,
      originLon
    );
    const wEdges = wGeo ? new THREE.EdgesGeometry(wGeo, 20) : null;
    const shape = buildShapeFromRings([outerRing], originLat, originLon);
    const gGeo = shape ? new THREE.ShapeGeometry(shape) : null;
    if (gGeo) {
      gGeo.rotateX(-Math.PI / 2);
      gGeo.translate(0, 0.025, 0);
    }
    return { wallGeo: wGeo, wallEdges: wEdges, groundGeo: gGeo };
  }, [feature, originLat, originLon]);

  React.useEffect(() => {
    return () => {
      wallGeo?.dispose();
      wallEdges?.dispose();
      groundGeo?.dispose();
    };
  }, [wallGeo, wallEdges, groundGeo]);

  const isCad = renderStyle === "CAD_WIREFRAME";
  const isClay = renderStyle === "BLENDER_CLAY";

  return (
    <group>
      {groundGeo && (
        <mesh geometry={groundGeo} receiveShadow={!isCad}>
          <meshStandardMaterial
            color={isCad ? "#0F1614" : isClay ? "#D8D4CA" : "#243028"}
            roughness={0.95}
          />
        </mesh>
      )}
      {wallGeo && (
        <group>
          <mesh
            geometry={wallGeo}
            castShadow={!isCad}
            receiveShadow={!isCad}
            onClick={
              disableInteraction
                ? undefined
                : (e) => {
                    e.stopPropagation();
                    onSelect(feature);
                  }
            }
          >
            <meshStandardMaterial
              color={
                isSelected
                  ? "#F05E29"
                  : isCad
                  ? "#1D262B"
                  : isClay
                  ? "#D3CEC4"
                  : "#A69D8F"
              }
              roughness={0.8}
              transparent={isCad}
              opacity={isCad ? 0.7 : 1}
            />
          </mesh>
          {wallEdges && (
            <lineSegments geometry={wallEdges}>
              <lineBasicMaterial
                color={isSelected ? "#FF9B71" : isCad ? "#3E8262" : "#282C33"}
              />
            </lineSegments>
          )}
        </group>
      )}
    </group>
  );
}

function pointInRing2D(x: number, y: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function OsmTreesGroup({
  woodFeatures,
  treeNodes,
  originLat,
  originLon,
  renderStyle,
}: {
  woodFeatures: GeoJsonFeature[];
  treeNodes: GeoJsonFeature[];
  originLat: number;
  originLon: number;
  renderStyle: CampusRenderStyle;
}) {
  const treePositions = React.useMemo(() => {
    const pts: Array<[number, number, number]> = [];

    // Explicit OSM tree nodes
    for (const f of treeNodes) {
      if (f.geometry.type !== "Point") continue;
      const [lon, lat] = f.geometry.coordinates;
      const p = wgs84ToLocalMeters(lat, lon, originLat, originLon);
      pts.push([p.east, -p.north, f.properties.heightMeters ?? 5.5]);
    }

    // Deterministic tree sampling inside real OSM natural=wood / natural=scrub polygons
    for (const f of woodFeatures) {
      if (f.geometry.type !== "Polygon" || f.geometry.coordinates.length === 0) continue;
      const ring = f.geometry.coordinates[0];
      const localPts = toLocalRing(ring, originLat, originLon).map(
        (v): [number, number] => [v.x, -v.y]
      );
      if (localPts.length < 3) continue;

      let minX = Infinity,
        maxX = -Infinity,
        minZ = Infinity,
        maxZ = -Infinity;
      for (const [x, z] of localPts) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const step = 14;
      let idx = 0;
      for (let x = minX + 4; x < maxX - 4 && pts.length < 220; x += step) {
        for (let z = minZ + 4; z < maxZ - 4 && pts.length < 220; z += step) {
          idx++;
          const jx = x + ((idx * 37) % 7) - 3;
          const jz = z + ((idx * 53) % 7) - 3;
          if (pointInRing2D(jx, jz, localPts)) {
            const h = 4.8 + ((idx * 17) % 30) * 0.1;
            pts.push([jx, jz, h]);
          }
        }
      }
    }

    return pts;
  }, [woodFeatures, treeNodes, originLat, originLon]);

  const { trunkGeo, crownGeo } = React.useMemo(() => {
    const tGeo = new THREE.CylinderGeometry(0.22, 0.35, 1.8, 6);
    tGeo.translate(0, 0.9, 0);
    const cGeo = new THREE.ConeGeometry(2.1, 3.8, 7);
    cGeo.translate(0, 3.4, 0);
    return { trunkGeo: tGeo, crownGeo: cGeo };
  }, []);

  const trunkRef = React.useRef<THREE.InstancedMesh>(null);
  const crownRef = React.useRef<THREE.InstancedMesh>(null);

  React.useEffect(() => {
    return () => {
      trunkGeo.dispose();
      crownGeo.dispose();
    };
  }, [trunkGeo, crownGeo]);

  React.useEffect(() => {
    if (!trunkRef.current || !crownRef.current || treePositions.length === 0) return;
    const dummy = new THREE.Object3D();
    treePositions.forEach(([x, z, h], idx) => {
      const scale = h / 5.5;
      dummy.position.set(x, 0, z);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkRef.current!.setMatrixAt(idx, dummy.matrix);
      crownRef.current!.setMatrixAt(idx, dummy.matrix);
    });
    trunkRef.current.instanceMatrix.needsUpdate = true;
    crownRef.current.instanceMatrix.needsUpdate = true;
  }, [treePositions]);

  if (treePositions.length === 0) return null;
  const isCad = renderStyle === "CAD_WIREFRAME";
  const isClay = renderStyle === "BLENDER_CLAY";

  return (
    <group>
      <instancedMesh
        ref={trunkRef}
        args={[trunkGeo, undefined, treePositions.length]}
        castShadow={!isCad}
      >
        <meshStandardMaterial
          color={isCad ? "#475569" : isClay ? "#B0AAA0" : "#5B4636"}
          roughness={0.9}
        />
      </instancedMesh>
      <instancedMesh
        ref={crownRef}
        args={[crownGeo, undefined, treePositions.length]}
        castShadow={!isCad}
        receiveShadow={!isCad}
      >
        <meshStandardMaterial
          color={isCad ? "#166534" : isClay ? "#C4CCC4" : "#2D5A3C"}
          roughness={0.85}
          wireframe={isCad}
        />
      </instancedMesh>
    </group>
  );
}

function SharpSurfacePolygonMesh({
  feature,
  originLat,
  originLon,
  renderStyle,
  isSelected,
  disableInteraction,
  onSelect,
}: {
  feature: GeoJsonFeature;
  originLat: number;
  originLon: number;
  renderStyle: CampusRenderStyle;
  isSelected: boolean;
  disableInteraction: boolean;
  onSelect: (f: GeoJsonFeature) => void;
}) {
  const { geometry, outlineGeo } = React.useMemo(() => {
    if (
      feature.geometry.type !== "Polygon" ||
      feature.geometry.coordinates.length === 0
    ) {
      return { geometry: null, outlineGeo: null };
    }
    const shape = buildShapeFromRings(
      feature.geometry.coordinates,
      originLat,
      originLon
    );
    if (!shape) return { geometry: null, outlineGeo: null };
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const y = feature.properties.category === "pitch" ? 0.1 : 0.03;
    geo.translate(0, y, 0);

    const pts = toLocalRing(
      feature.geometry.coordinates[0],
      originLat,
      originLon
    ).map((p): [number, number, number] => [p.x, y + 0.04, -p.y]);

    const lines: Array<Array<[number, number, number]>> = [pts];
    // Basketball court center line
    if (feature.properties.category === "pitch" && pts.length >= 4) {
      const m1: [number, number, number] = [
        (pts[0][0] + pts[1][0]) / 2,
        y + 0.04,
        (pts[0][2] + pts[1][2]) / 2,
      ];
      const m2: [number, number, number] = [
        (pts[2][0] + pts[3][0]) / 2,
        y + 0.04,
        (pts[2][2] + pts[3][2]) / 2,
      ];
      lines.push([m1, m2]);
    }
    const oGeo = buildLineSegmentsGeoFromPolylines(lines);
    return { geometry: geo, outlineGeo: oGeo };
  }, [feature, originLat, originLon]);

  React.useEffect(() => {
    return () => {
      geometry?.dispose();
      outlineGeo?.dispose();
    };
  }, [geometry, outlineGeo]);

  if (!geometry) return null;

  const isPitch = feature.properties.category === "pitch";
  const isWood = feature.properties.tags.natural === "wood";
  const isCad = renderStyle === "CAD_WIREFRAME";
  const isClay = renderStyle === "BLENDER_CLAY";

  const color = isSelected
    ? "#F05E29"
    : isCad
    ? isPitch
      ? "#142921"
      : "#111A16"
    : isClay
    ? isPitch
      ? "#B8C4BA"
      : "#C8CDC6"
    : isPitch
    ? "#2F6B4E"
    : isWood
    ? "#233C2B"
    : "#2B3036";

  return (
    <group>
      <mesh
        geometry={geometry}
        receiveShadow={!isCad}
        onClick={
          disableInteraction
            ? undefined
            : (e) => {
                e.stopPropagation();
                onSelect(feature);
              }
        }
      >
        <meshStandardMaterial color={color} roughness={0.92} />
      </mesh>
      {isPitch && outlineGeo && (
        <lineSegments geometry={outlineGeo}>
          <lineBasicMaterial color={isCad ? "#34D399" : "#E5E7EB"} />
        </lineSegments>
      )}
    </group>
  );
}

export function CampusGeometryLayers({
  geojson,
  originLat = PSCMR_REFERENCE.lat,
  originLon = PSCMR_REFERENCE.lon,
  renderStyle = "ARCHITECTURAL",
  layers = DEFAULT_CAMPUS_LAYERS,
  selectedId = null,
  disableInteraction = false,
  onSelectFeature = () => {},
}: {
  geojson: CampusGeoJsonCollection;
  originLat?: number;
  originLon?: number;
  renderStyle?: CampusRenderStyle;
  layers?: CampusLayerVisibility;
  selectedId?: string | null;
  disableInteraction?: boolean;
  onSelectFeature?: (feature: GeoJsonFeature | null) => void;
}) {
  const {
    campusBoundaryFeatures,
    campusBuildings,
    surroundingBuildings,
    roadsAndPaths,
    surfacePolygons,
    woodFeatures,
    treeNodes,
    gatesAndPois,
  } = React.useMemo(() => {
    const boundaries: GeoJsonFeature[] = [];
    const cBldgs: GeoJsonFeature[] = [];
    const sBldgs: GeoJsonFeature[] = [];
    const rds: GeoJsonFeature[] = [];
    const surfaces: GeoJsonFeature[] = [];
    const woods: GeoJsonFeature[] = [];
    const trees: GeoJsonFeature[] = [];
    const pois: GeoJsonFeature[] = [];

    for (const f of geojson.features) {
      switch (f.properties.category) {
        case "campus_boundary":
          boundaries.push(f);
          break;
        case "campus_building":
          cBldgs.push(f);
          break;
        case "surrounding_building":
          sBldgs.push(f);
          break;
        case "road":
        case "pathway":
          rds.push(f);
          break;
        case "pitch":
        case "landuse":
          surfaces.push(f);
          break;
        case "natural":
          surfaces.push(f);
          if (
            f.properties.tags.natural === "wood" ||
            f.properties.tags.natural === "scrub"
          ) {
            woods.push(f);
          }
          break;
        case "tree":
          trees.push(f);
          break;
        case "gate":
        case "poi":
          pois.push(f);
          break;
      }
    }

    return {
      campusBoundaryFeatures: boundaries,
      campusBuildings: cBldgs,
      surroundingBuildings: sBldgs,
      roadsAndPaths: rds,
      surfacePolygons: surfaces,
      woodFeatures: woods,
      treeNodes: trees,
      gatesAndPois: pois,
    };
  }, [geojson]);

  return (
    <group>
      {surfacePolygons.map((f) => (
        <SharpSurfacePolygonMesh
          key={f.id}
          feature={f}
          originLat={originLat}
          originLon={originLon}
          renderStyle={renderStyle}
          isSelected={selectedId === f.id}
          disableInteraction={disableInteraction}
          onSelect={onSelectFeature}
        />
      ))}

      {layers.showTrees && (
        <OsmTreesGroup
          woodFeatures={woodFeatures}
          treeNodes={treeNodes}
          originLat={originLat}
          originLon={originLon}
          renderStyle={renderStyle}
        />
      )}

      {layers.showRoads &&
        roadsAndPaths.map((f) => (
          <SharpRoadMesh
            key={f.id}
            feature={f}
            originLat={originLat}
            originLon={originLon}
            renderStyle={renderStyle}
            isSelected={selectedId === f.id}
            disableInteraction={disableInteraction}
            onSelect={onSelectFeature}
          />
        ))}

      {layers.showBoundaryWall &&
        campusBoundaryFeatures.map((f) => (
          <SharpCampusWallMesh
            key={f.id}
            feature={f}
            originLat={originLat}
            originLon={originLon}
            renderStyle={renderStyle}
            isSelected={selectedId === f.id}
            disableInteraction={disableInteraction}
            onSelect={onSelectFeature}
          />
        ))}

      {layers.showCampusBuildings &&
        campusBuildings.map((f) => (
          <SharpBuildingMesh
            key={f.id}
            feature={f}
            originLat={originLat}
            originLon={originLon}
            renderStyle={renderStyle}
            isSelected={selectedId === f.id}
            highlightHeightSource={layers.highlightHeightSource}
            disableInteraction={disableInteraction}
            onSelect={onSelectFeature}
          />
        ))}

      {layers.showSurroundingBuildings &&
        surroundingBuildings.map((f) => (
          <SharpBuildingMesh
            key={f.id}
            feature={f}
            originLat={originLat}
            originLon={originLon}
            renderStyle={renderStyle}
            isSelected={selectedId === f.id}
            highlightHeightSource={layers.highlightHeightSource}
            disableInteraction={disableInteraction}
            onSelect={onSelectFeature}
          />
        ))}

      {gatesAndPois.map((f) => {
        if (f.geometry.type !== "Point") return null;
        const [lon, lat] = f.geometry.coordinates;
        const pt = wgs84ToLocalMeters(lat, lon, originLat, originLon);
        const isGate = f.properties.category === "gate";
        return (
          <group key={f.id} position={[pt.east, 0, -pt.north]}>
            <mesh
              position={[0, isGate ? 1.4 : 2.5, 0]}
              onClick={
                disableInteraction
                  ? undefined
                  : (e) => {
                      e.stopPropagation();
                      onSelectFeature(f);
                    }
              }
            >
              <cylinderGeometry args={[0.7, 0.7, isGate ? 2.8 : 5, 12]} />
              <meshStandardMaterial
                color={
                  selectedId === f.id ? "#F05E29" : isGate ? "#D99621" : "#3E8262"
                }
              />
            </mesh>
            {layers.showLabels && (f.properties.name || isGate) && (
              <Html
                position={[0, isGate ? 4.2 : 13, 0]}
                center
                distanceFactor={130}
                zIndexRange={[10, 0]}
              >
                <div className="px-2 py-0.5 bg-surface border border-border text-[9px] font-mono text-text-primary whitespace-nowrap pointer-events-none">
                  {f.properties.name ?? "Campus Gate"}
                </div>
              </Html>
            )}
          </group>
        );
      })}
    </group>
  );
}
