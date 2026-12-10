"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Grid, Html, Line } from "@react-three/drei";
import { useTheme } from "next-themes";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type {
  AccessPointRecord,
  AuthClassification,
  ObservationRecord,
} from "@/types/intel";
import { buildSpatialField, type SpatialBssidNode } from "@/lib/spatial/projection";

export type CameraPreset = "ISOMETRIC" | "TOP" | "ELEVATION" | "RESET";

interface RfCadViewportProps {
  accessPoints: AccessPointRecord[];
  observations: ObservationRecord[];
  selectedBssid: string | null;
  onSelectBssid: (bssid: string) => void;
}

const POSTURE_COLORS: Record<AuthClassification, string> = {
  OPEN: "#E03A34",
  ENHANCED_OPEN: "#D99621",
  PROTECTED: "#3E8262",
  UNKNOWN: "#8A8D91",
};

function CameraRig({
  preset,
  presetTrigger,
}: {
  preset: CameraPreset;
  presetTrigger: number;
}) {
  const controlsRef = React.useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const targetPos = React.useRef(new THREE.Vector3(38, 28, 38));
  const animating = React.useRef(false);

  React.useEffect(() => {
    switch (preset) {
      case "TOP":
        targetPos.current.set(0.01, 68, 0.01);
        break;
      case "ELEVATION":
        targetPos.current.set(55, 6, 0);
        break;
      case "ISOMETRIC":
      case "RESET":
      default:
        targetPos.current.set(38, 28, 38);
        break;
    }
    animating.current = true;
  }, [preset, presetTrigger]);

  useFrame(() => {
    if (!animating.current) return;
    camera.position.lerp(targetPos.current, 0.1);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(new THREE.Vector3(0, 0, 0), 0.1);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(targetPos.current) < 0.25) {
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
      minDistance={8}
      maxDistance={180}
    />
  );
}

function InstancedBssidStructures({
  nodes,
  selectedBssid,
  onSelectBssid,
}: {
  nodes: SpatialBssidNode[];
  selectedBssid: string | null;
  onSelectBssid: (bssid: string) => void;
}) {
  const meshRef = React.useRef<THREE.InstancedMesh>(null);
  const capMeshRef = React.useRef<THREE.InstancedMesh>(null);

  // Architectural hexagonal/octagonal prism column (unit height = 1, base at y = 0)
  const columnGeo = React.useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.65, 0.85, 1, 6);
    geo.translate(0, 0.5, 0);
    return geo;
  }, []);

  const capGeo = React.useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.45, 0.65, 0.25, 6);
    geo.translate(0, 0.125, 0);
    return geo;
  }, []);

  React.useEffect(() => {
    return () => {
      columnGeo.dispose();
      capGeo.dispose();
    };
  }, [columnGeo, capGeo]);

  React.useEffect(() => {
    const mesh = meshRef.current;
    const capMesh = capMeshRef.current;
    if (!mesh || !capMesh || nodes.length === 0) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    nodes.forEach((node, idx) => {
      // Main structural column
      dummy.position.set(node.xMeters, 0, node.zMeters);
      dummy.scale.set(1, node.heightMeters, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      color.set(POSTURE_COLORS[node.ap.auth_classification]);
      if (selectedBssid === node.ap.bssid) {
        color.offsetHSL(0, 0.1, 0.18);
      }
      mesh.setColorAt(idx, color);

      // Precision top cap
      dummy.position.set(node.xMeters, node.heightMeters, node.zMeters);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      capMesh.setMatrixAt(idx, dummy.matrix);
      capMesh.setColorAt(idx, color);
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    if (capMesh.instanceColor) capMesh.instanceColor.needsUpdate = true;
  }, [nodes, selectedBssid]);

  if (nodes.length === 0) return null;

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[columnGeo, undefined, nodes.length]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          if (e.instanceId !== undefined && nodes[e.instanceId]) {
            onSelectBssid(nodes[e.instanceId].ap.bssid);
          }
        }}
      >
        <meshStandardMaterial roughness={0.55} metalness={0.3} />
      </instancedMesh>

      <instancedMesh
        ref={capMeshRef}
        args={[capGeo, undefined, nodes.length]}
        castShadow
      >
        <meshStandardMaterial roughness={0.25} metalness={0.7} />
      </instancedMesh>
    </group>
  );
}

function ReceiverOriginReticle({ isDark }: { isDark: boolean }) {
  const ringColor = isDark ? "#F05E29" : "#E0531F";
  const crossPointsX = React.useMemo(
    () => [new THREE.Vector3(-2.5, 0.03, 0), new THREE.Vector3(2.5, 0.03, 0)],
    []
  );
  const crossPointsZ = React.useMemo(
    () => [new THREE.Vector3(0, 0.03, -2.5), new THREE.Vector3(0, 0.03, 2.5)],
    []
  );

  return (
    <group position={[0, 0, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[1.4, 1.55, 48]} />
        <meshBasicMaterial color={ringColor} />
      </mesh>
      <Line points={crossPointsX} color={ringColor} lineWidth={1.2} />
      <Line points={crossPointsZ} color={ringColor} lineWidth={1.2} />
      <Html position={[0, 1.3, 0]} center distanceFactor={35}>
        <div className="px-1.5 py-0.5 bg-surface/90 border border-border text-[9px] font-mono text-telemetry whitespace-nowrap pointer-events-none">
          0.00m, 0.00m
        </div>
      </Html>
    </group>
  );
}

function SelectedHighlight({ node }: { node: SpatialBssidNode | undefined }) {
  if (!node) return null;
  return (
    <group position={[node.xMeters, 0, node.zMeters]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <ringGeometry args={[1.25, 1.5, 32]} />
        <meshBasicMaterial color="#F05E29" />
      </mesh>
      <Html position={[0, node.heightMeters + 1.4, 0]} center distanceFactor={32}>
        <div className="px-2 py-1 bg-surface border border-telemetry text-[10px] font-mono text-text-primary whitespace-nowrap shadow-sm pointer-events-none">
          <div className="font-semibold">{node.ap.bssid}</div>
          <div className="text-text-secondary">
            {node.ap.is_hidden_ssid ? "<HIDDEN>" : node.ap.primary_ssid ?? "—"} ·{" "}
            {node.ap.peak_rssi ?? "—"} dBm
          </div>
        </div>
      </Html>
    </group>
  );
}

class CadErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function RfCadViewport({
  accessPoints,
  observations,
  selectedBssid,
  onSelectBssid,
}: RfCadViewportProps) {
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const [preset, setPreset] = React.useState<CameraPreset>("ISOMETRIC");
  const [presetTrigger, setPresetTrigger] = React.useState(0);
  const [webglOk, setWebglOk] = React.useState(true);

  React.useEffect(() => {
    try {
      const c = document.createElement("canvas");
      if (!c.getContext("webgl2") && !c.getContext("webgl")) {
        setWebglOk(false);
      }
    } catch {
      setWebglOk(false);
    }
  }, []);

  const spatial = React.useMemo(
    () => buildSpatialField(accessPoints, observations),
    [accessPoints, observations]
  );

  const selectedNode = React.useMemo(
    () => spatial.nodes.find((n) => n.ap.bssid === selectedBssid),
    [spatial.nodes, selectedBssid]
  );

  const triggerCamera = (next: CameraPreset) => {
    setPreset(next);
    setPresetTrigger((n) => n + 1);
  };

  const fallback2D = (
    <div className="w-full h-full min-h-[380px] border border-border bg-bg p-6 flex flex-col items-center justify-center text-center">
      <div className="cad-label">3D RF CAD // WEBGL UNAVAILABLE (2D FALLBACK)</div>
      <p className="text-xs font-mono text-text-secondary mt-2 max-w-md">
        WebGL context could not be initialized on this device. Use the 2D
        Leaflet map or Network Intelligence table to inspect all{" "}
        {spatial.nodes.length} spatial BSSID records.
      </p>
    </div>
  );

  if (!webglOk) return fallback2D;

  return (
    <div className="relative w-full h-full min-h-[380px] border border-border bg-bg overflow-hidden">
      {/* Top Overlay Bar: Camera Controls + Spatial Telemetry */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1 pointer-events-auto">
          {(["ISOMETRIC", "TOP", "ELEVATION", "RESET"] as CameraPreset[]).map(
            (mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => triggerCamera(mode)}
                className={`h-8 px-2.5 border text-[10px] font-mono uppercase tracking-wider transition-colors ${
                  preset === mode
                    ? "border-telemetry bg-surface text-telemetry"
                    : "border-border bg-surface/90 text-text-secondary hover:text-text-primary"
                }`}
              >
                {mode === "TOP" ? "TOP ORTHO" : mode}
              </button>
            )
          )}
        </div>

        <div className="bg-surface/90 border border-border px-2.5 py-1.5 text-[10px] font-mono text-text-secondary pointer-events-auto">
          {spatial.nodes.length > 0
            ? `3D SIGNAL VIEW // ${spatial.nodes.length} NETWORKS`
            : "0.00m, 0.00m // AWAITING GPS TELEMETRY"}
        </div>
      </div>

      <CadErrorBoundary fallback={fallback2D}>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [38, 28, 38], fov: 42, near: 0.5, far: 600 }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
        >
          <color attach="background" args={[isDark ? "#0B0C0D" : "#F3F2ED"]} />
          <ambientLight intensity={isDark ? 0.55 : 0.85} />
          <directionalLight
            position={[35, 60, 25]}
            intensity={1.35}
            castShadow
            shadow-mapSize-width={1024}
            shadow-mapSize-height={1024}
          />

          {/* Ground Survey Plane */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
            <planeGeometry args={[300, 300]} />
            <meshStandardMaterial
              color={isDark ? "#101214" : "#EAE8E0"}
              roughness={0.92}
              metalness={0.05}
            />
          </mesh>

          <Grid
            args={[200, 200]}
            cellSize={5}
            cellThickness={0.5}
            cellColor={isDark ? "#24272B" : "#DCDAD2"}
            sectionSize={25}
            sectionThickness={1}
            sectionColor={isDark ? "#34383E" : "#BDBAB0"}
            fadeDistance={140}
            infiniteGrid
          />

          <ReceiverOriginReticle isDark={isDark} />

          {/* GPS Uncertainty Rings on Ground Plane */}
          {spatial.nodes.slice(0, 200).map((node) => {
            if (!node.accuracyMeters || node.accuracyMeters <= 0) return null;
            const r = Math.min(node.accuracyMeters, 40);
            return (
              <mesh
                key={`ring-${node.ap.bssid}`}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[node.xMeters, 0.015, node.zMeters]}
              >
                <ringGeometry args={[Math.max(0.9, r - 0.18), r, 32]} />
                <meshBasicMaterial
                  color={POSTURE_COLORS[node.ap.auth_classification]}
                  transparent
                  opacity={0.28}
                />
              </mesh>
            );
          })}

          <InstancedBssidStructures
            nodes={spatial.nodes}
            selectedBssid={selectedBssid}
            onSelectBssid={onSelectBssid}
          />

          <SelectedHighlight node={selectedNode} />
          <CameraRig preset={preset} presetTrigger={presetTrigger} />
        </Canvas>
      </CadErrorBoundary>

      {/* Footer Note */}
      <div className="absolute bottom-2 left-2 z-20 bg-surface/90 border border-border px-2.5 py-1 text-[10px] font-mono text-text-secondary">
        HEIGHT = NORMALIZED PEAK RSSI (SIGNAL STRENGTH ONLY)
      </div>
    </div>
  );
}
