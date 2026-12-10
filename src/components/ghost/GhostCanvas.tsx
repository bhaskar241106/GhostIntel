"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import type { GhostState } from "@/types/intel";

interface GhostMeshProps {
  state: GhostState;
  isDark: boolean;
}

function GhostInstrumentMesh({ state, isDark }: GhostMeshProps) {
  const groupRef = React.useRef<THREE.Group>(null);
  const sensorRef = React.useRef<THREE.Mesh>(null);
  const ringRef = React.useRef<THREE.Mesh>(null);

  // Sculptural lathe profile for the Ghost reconnaissance chassis
  const bodyGeometry = React.useMemo(() => {
    const points: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 1.05),
      new THREE.Vector2(0.22, 1.02),
      new THREE.Vector2(0.42, 0.9),
      new THREE.Vector2(0.55, 0.65),
      new THREE.Vector2(0.58, 0.3),
      new THREE.Vector2(0.56, -0.15),
      new THREE.Vector2(0.52, -0.55),
      new THREE.Vector2(0.46, -0.78),
      new THREE.Vector2(0.32, -0.82),
      new THREE.Vector2(0.18, -0.76),
      new THREE.Vector2(0.0, -0.8),
    ];
    const geo = new THREE.LatheGeometry(points, 48);
    geo.computeVertexNormals();
    return geo;
  }, []);

  React.useEffect(() => {
    return () => {
      bodyGeometry.dispose();
    };
  }, [bodyGeometry]);

  const indicatorColor = React.useMemo(() => {
    switch (state) {
      case "ALERT":
        return "#E03A34";
      case "COMPLETE":
        return "#3E8262";
      case "EMPTY":
        return "#8A8D91";
      default:
        return "#F05E29";
    }
  }, [state]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      // Subtle, physically believable idle hover
      const hoverAmp = state === "INGESTING" || state === "ANALYZING" ? 0.045 : 0.025;
      const hoverSpeed = state === "INGESTING" ? 2.4 : 1.1;
      groupRef.current.position.y = Math.sin(t * hoverSpeed) * hoverAmp;

      if (state === "SCANNING") {
        groupRef.current.rotation.y = Math.sin(t * 0.8) * 0.35;
      } else if (state === "INGESTING" || state === "ANALYZING") {
        groupRef.current.rotation.y += 0.008;
      } else {
        groupRef.current.rotation.y = THREE.MathUtils.lerp(
          groupRef.current.rotation.y,
          Math.sin(t * 0.4) * 0.12,
          0.04
        );
      }
    }

    if (sensorRef.current) {
      if (state === "SCANNING") {
        sensorRef.current.position.x = Math.sin(t * 1.8) * 0.1;
      } else {
        sensorRef.current.position.x = THREE.MathUtils.lerp(
          sensorRef.current.position.x,
          0,
          0.08
        );
      }
    }

    if (ringRef.current) {
      ringRef.current.rotation.z = t * (state === "ANALYZING" ? 0.9 : 0.25);
    }
  });

  const shellColor = isDark ? "#23262B" : "#E5E3DC";
  const visorColor = isDark ? "#0D0E10" : "#1A1C1F";
  const trimColor = isDark ? "#3A3E45" : "#B6B3AA";

  return (
    <group ref={groupRef} position={[0, 0.1, 0]}>
      {/* Main ceramic/graphite chassis */}
      <mesh geometry={bodyGeometry} castShadow receiveShadow>
        <meshStandardMaterial
          color={shellColor}
          roughness={0.42}
          metalness={0.28}
        />
      </mesh>

      {/* Smoked translucent optical visor band */}
      <mesh position={[0, 0.38, 0.04]} rotation={[0.04, 0, 0]}>
        <cylinderGeometry args={[0.565, 0.575, 0.22, 48, 1, false, -0.95, 1.9]} />
        <meshStandardMaterial
          color={visorColor}
          roughness={0.15}
          metalness={0.65}
          transparent
          opacity={0.92}
        />
      </mesh>

      {/* Precision anodized collar ring */}
      <mesh ref={ringRef} position={[0, -0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.57, 0.012, 12, 48]} />
        <meshStandardMaterial color={trimColor} roughness={0.35} metalness={0.75} />
      </mesh>

      {/* Restrained optical sensor lens */}
      <mesh ref={sensorRef} position={[0, 0.39, 0.565]}>
        <cylinderGeometry args={[0.068, 0.068, 0.03, 24]} />
        <meshStandardMaterial
          color={indicatorColor}
          emissive={indicatorColor}
          emissiveIntensity={state === "EMPTY" ? 0.15 : 0.55}
          roughness={0.2}
          metalness={0.3}
        />
      </mesh>

      {/* Secondary micro-telemetry slit */}
      <mesh position={[0, 0.21, 0.57]}>
        <boxGeometry args={[0.18, 0.016, 0.02]} />
        <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.6} />
      </mesh>
    </group>
  );
}

class GhostErrorBoundary extends React.Component<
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

export function GhostCanvas({
  state,
  isDark = true,
}: {
  state: GhostState;
  isDark?: boolean;
}) {
  const [webglSupported, setWebglSupported] = React.useState(true);

  React.useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl =
        canvas.getContext("webgl2") || canvas.getContext("webgl");
      if (!gl) setWebglSupported(false);
    } catch {
      setWebglSupported(false);
    }
  }, []);

  const fallback = (
    <div className="w-full h-full flex items-center justify-center bg-bg border border-border">
      <svg
        width="56"
        height="56"
        viewBox="0 0 24 24"
        fill="none"
        className="text-text-secondary"
        aria-label="Ghost reconnaissance unit"
      >
        <path
          d="M12 2.5C7.85786 2.5 4.5 5.85786 4.5 10V19.5L7.5 17.5L10 19.5L12 17.5L14 19.5L16.5 17.5L19.5 19.5V10C19.5 5.85786 16.1421 2.5 12 2.5Z"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <circle cx="12" cy="9.5" r="1.75" fill="var(--accent-telemetry)" />
      </svg>
    </div>
  );

  if (!webglSupported) return fallback;

  return (
    <GhostErrorBoundary fallback={fallback}>
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.45, 2.75], fov: 36 }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      >
        <ambientLight intensity={isDark ? 0.55 : 0.85} />
        <directionalLight position={[2.5, 4, 3]} intensity={1.4} castShadow />
        <directionalLight position={[-3, 1.5, -2]} intensity={0.45} />
        <hemisphereLight args={[isDark ? "#94a3b8" : "#ffffff", "#1e293b", 0.65]} />
        <GhostInstrumentMesh state={state} isDark={isDark} />
        <ContactShadows
          position={[0, -0.92, 0]}
          opacity={isDark ? 0.45 : 0.25}
          scale={3}
          blur={2.2}
          far={2}
        />
      </Canvas>
    </GhostErrorBoundary>
  );
}
