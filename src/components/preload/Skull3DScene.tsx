"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type PreloaderRenderMode = "BLENDER_CAD" | "WIREFRAME";

interface Skull3DSceneProps {
  mode: PreloaderRenderMode;
  replayKey: number;
  onProgress?: (pct: number) => void;
  onAnimationComplete?: () => void;
}

// Exact image-to-world transform matching build_skull_glb.py (598 x 1024 -> 3.60 units tall)
const W = 598;
const H = 1024;
const SCALE = 3.6 / H;

function pxToWorld(px: number, py: number, z: number): THREE.Vector3 {
  return new THREE.Vector3((px - W * 0.5) * SCALE, (H * 0.5 - py) * SCALE, z);
}

// Pixel-verified origin & tip coordinates directly from the reference artwork
const ARROW_SPECS = [
  {
    id: "arrow-left",
    origin: pxToWorld(380, 312, 0.01),
    target: pxToWorld(85, 799, 0.14),
    delay: 0.35,
    duration: 0.65,
    shaftRadius: 0.022,
    headSize: 0.21,
  },
  {
    id: "arrow-center",
    origin: pxToWorld(390, 320, 0.04),
    target: pxToWorld(90, 1012, 0.22),
    delay: 0.5,
    duration: 0.72,
    shaftRadius: 0.025,
    headSize: 0.23,
  },
  {
    id: "arrow-right",
    origin: pxToWorld(407, 340, 0.06),
    target: pxToWorld(252, 993, 0.24),
    delay: 0.65,
    duration: 0.68,
    shaftRadius: 0.024,
    headSize: 0.225,
  },
];

function buildArrowGeometries() {
  // Clean tapered hexagonal shaft extending from y = 0 -> y = 1
  const shaftGeo = new THREE.CylinderGeometry(1.15, 0.7, 1, 6, 1);
  shaftGeo.translate(0, 0.5, 0);
  const shaftEdges = new THREE.EdgesGeometry(shaftGeo, 20);

  // Faceted broadhead delta arrowhead aligned in XY pointing along +Y
  const s = new THREE.Shape();
  s.moveTo(0, 0.68);
  s.lineTo(-0.52, -0.45);
  s.lineTo(0, -0.32);
  s.lineTo(0.52, -0.45);
  s.closePath();

  const headGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  headGeo.translate(0, 0, -0.07);
  headGeo.computeVertexNormals();
  const headEdges = new THREE.EdgesGeometry(headGeo, 18);

  return { shaftGeo, shaftEdges, headGeo, headEdges };
}

function SkullCadAssembly({
  mode,
  replayKey,
  onProgress,
  onAnimationComplete,
}: Skull3DSceneProps) {
  const rootRef = React.useRef<THREE.Group>(null);
  const wireOverlayRef = React.useRef<THREE.MeshBasicMaterial>(null);
  const arrowShaftRefs = React.useRef<Array<THREE.Group | null>>([]);
  const arrowHeadRefs = React.useRef<Array<THREE.Group | null>>([]);
  const arrowMatRefs = React.useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const elapsedRef = React.useRef(0);
  const completedRef = React.useRef(false);
  const lastReportedPct = React.useRef(-1);

  const [skullGeo, setSkullGeo] = React.useState<THREE.BufferGeometry | null>(null);
  const [skullTex, setSkullTex] = React.useState<THREE.Texture | null>(null);

  const arrowGeos = React.useMemo(() => buildArrowGeometries(), []);

  React.useEffect(() => {
    return () => {
      arrowGeos.shaftGeo.dispose();
      arrowGeos.shaftEdges.dispose();
      arrowGeos.headGeo.dispose();
      arrowGeos.headEdges.dispose();
    };
  }, [arrowGeos]);

  React.useEffect(() => {
    let active = true;
    const loader = new GLTFLoader();
    loader.load("/models/ghost-skull.glb", (gltf) => {
      if (!active) return;
      let foundGeo: THREE.BufferGeometry | null = null;
      let foundTex: THREE.Texture | null = null;
      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (!foundGeo && obj.geometry) {
            foundGeo = obj.geometry.clone();
          }
          const mat = obj.material as THREE.MeshStandardMaterial | undefined;
          if (!foundTex && mat?.map) {
            foundTex = mat.map;
            foundTex.anisotropy = 8;
            foundTex.needsUpdate = true;
          }
        }
      });
      setSkullGeo(foundGeo);
      setSkullTex(foundTex);
    });
    return () => {
      active = false;
    };
  }, []);

  React.useEffect(() => {
    return () => {
      skullGeo?.dispose();
      skullTex?.dispose();
    };
  }, [skullGeo, skullTex]);

  React.useEffect(() => {
    elapsedRef.current = 0;
    completedRef.current = false;
    lastReportedPct.current = -1;
  }, [replayKey]);

  const arrowTransforms = React.useMemo(() => {
    const up = new THREE.Vector3(0, 1, 0);
    return ARROW_SPECS.map((spec) => {
      const dir = spec.target.clone().sub(spec.origin);
      const totalLen = dir.length();
      const norm = dir.clone().normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(up, norm);
      return { spec, totalLen, norm, quat };
    });
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!skullGeo) return;

    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const totalIntroDuration = 2.35;
    const progress = Math.min(1, t / totalIntroDuration);
    const pct = Math.round(progress * 100);
    if (pct !== lastReportedPct.current) {
      lastReportedPct.current = pct;
      onProgress?.(pct);
    }

    if (progress >= 1 && !completedRef.current) {
      completedRef.current = true;
      onAnimationComplete?.();
    }

    // Subtle 3/4 Blender turntable sweep + interactive mouse parallax
    if (rootRef.current) {
      const targetRotY =
        -0.18 + Math.sin(t * 1.1) * 0.08 + state.pointer.x * 0.34;
      const targetRotX = 0.03 - state.pointer.y * 0.16;
      rootRef.current.rotation.y = THREE.MathUtils.lerp(
        rootRef.current.rotation.y,
        targetRotY,
        0.12
      );
      rootRef.current.rotation.x = THREE.MathUtils.lerp(
        rootRef.current.rotation.x,
        targetRotX,
        0.12
      );
      const introScale = THREE.MathUtils.smoothstep(t, 0, 0.38) * 0.14 + 0.86;
      rootRef.current.scale.setScalar(introScale);
    }

    // Subtle CAD wireframe topology shimmer during mesh lock-in
    if (wireOverlayRef.current) {
      if (mode === "WIREFRAME") {
        wireOverlayRef.current.opacity = 0.42;
      } else {
        const scanFade = Math.max(0.06, 0.32 * (1 - THREE.MathUtils.smoothstep(t, 0.2, 1.3)));
        wireOverlayRef.current.opacity = scanFade;
      }
    }

    // Extrude the 3 crimson arrows directly out from inside the zygomatic/jaw recess
    arrowTransforms.forEach(({ spec, totalLen, norm }, idx) => {
      const localT = Math.max(
        0,
        Math.min(1, (t - spec.delay) / spec.duration)
      );
      const eased = 1 - Math.pow(1 - localT, 3);
      const currentDist = eased * totalLen;
      const shaftLen = Math.max(0.02, currentDist - spec.headSize * 0.95);

      const shaft = arrowShaftRefs.current[idx];
      if (shaft) {
        shaft.visible = localT > 0.01;
        shaft.scale.set(spec.shaftRadius, shaftLen, spec.shaftRadius);
      }

      const head = arrowHeadRefs.current[idx];
      if (head) {
        head.visible = localT > 0.03;
        const headPos = spec.origin
          .clone()
          .addScaledVector(norm, Math.max(0.08, currentDist - spec.headSize * 0.68));
        head.position.copy(headPos);
        const popScale = Math.min(1, localT * 3.0) * spec.headSize;
        head.scale.set(popScale, popScale, popScale);
      }

      const headMat = arrowMatRefs.current[idx];
      if (headMat) {
        headMat.emissiveIntensity =
          localT >= 1 ? 0.55 + Math.sin(t * 3.4 + idx * 0.7) * 0.25 : 0.75;
      }
    });
  });

  const isWireOnly = mode === "WIREFRAME";

  return (
    <group>
      {/* Subtle Blender Studio Datum Floor */}
      <gridHelper
        args={[14, 28, "#F05E29", "#1E242C"]}
        position={[0, -2.02, 0]}
      />

      <group ref={rootRef}>
        {skullGeo && (
          <>
            {/* Sculpted Volumetric Blender Clay + Ink Skull */}
            <mesh geometry={skullGeo} castShadow receiveShadow>
              {isWireOnly ? (
                <meshStandardMaterial
                  color="#15181E"
                  roughness={0.75}
                  metalness={0.2}
                />
              ) : (
                <meshStandardMaterial
                  map={skullTex}
                  roughness={0.46}
                  metalness={0.14}
                />
              )}
            </mesh>

            {/* CAD / Blender Quad Retopology Wireframe Overlay */}
            <mesh geometry={skullGeo} scale={[1.002, 1.002, 1.002]}>
              <meshBasicMaterial
                ref={wireOverlayRef}
                color={isWireOnly ? "#F05E29" : "#38BDF8"}
                wireframe
                transparent
                opacity={isWireOnly ? 0.42 : 0.08}
                depthWrite={false}
              />
            </mesh>
          </>
        )}

        {/* THREE ALIGNED 3D CRIMSON CAD ARROWS EMERGING FROM JAW POCKET */}
        {arrowTransforms.map(({ spec, quat }, idx) => (
          <group key={spec.id}>
            <group
              ref={(el) => {
                arrowShaftRefs.current[idx] = el;
              }}
              position={spec.origin}
              quaternion={quat}
              visible={false}
            >
              <mesh geometry={arrowGeos.shaftGeo} castShadow>
                <meshStandardMaterial
                  color="#DC2626"
                  emissive="#991B1B"
                  emissiveIntensity={0.45}
                  roughness={0.28}
                  metalness={0.25}
                  wireframe={isWireOnly}
                />
              </mesh>
              <lineSegments geometry={arrowGeos.shaftEdges}>
                <lineBasicMaterial color={isWireOnly ? "#FCA5A5" : "#0B0C0E"} />
              </lineSegments>
            </group>

            <group
              ref={(el) => {
                arrowHeadRefs.current[idx] = el;
              }}
              quaternion={quat}
              visible={false}
            >
              <mesh geometry={arrowGeos.headGeo} castShadow>
                <meshStandardMaterial
                  ref={(el) => {
                    arrowMatRefs.current[idx] = el;
                  }}
                  color="#DC2626"
                  emissive="#B91C1C"
                  emissiveIntensity={0.55}
                  roughness={0.24}
                  metalness={0.28}
                  wireframe={isWireOnly}
                />
              </mesh>
              <lineSegments geometry={arrowGeos.headEdges}>
                <lineBasicMaterial color={isWireOnly ? "#FCA5A5" : "#0B0C0E"} />
              </lineSegments>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}

export default function Skull3DScene(props: Skull3DSceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0.25, 0.04, 6.2], fov: 42, near: 0.1, far: 100 }}
      gl={{ antialias: true, alpha: true }}
    >
      <color attach="background" args={["#08090B"]} />
      <ambientLight intensity={0.78} />
      <directionalLight
        position={[-3.5, 4.5, 6]}
        intensity={1.55}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[4.5, 1.5, 3]} intensity={0.65} color="#E2E8F0" />
      <directionalLight position={[3.5, -2.5, -4]} intensity={0.85} color="#F05E29" />

      <SkullCadAssembly {...props} />

      <OrbitControls
        enableZoom={false}
        enablePan={false}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={(Math.PI * 2) / 3}
      />
    </Canvas>
  );
}
