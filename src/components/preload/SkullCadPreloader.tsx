"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { RotateCcw, SkipForward, Volume2, VolumeX } from "lucide-react";
import type { PreloaderRenderMode } from "./Skull3DScene";
import { ScarySoundEngine } from "./scary-audio";

const Skull3DScene = dynamic(() => import("./Skull3DScene"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#08090B] font-mono text-xs text-text-secondary">
      INITIALIZING 3D CAD VIEWPORT...
    </div>
  ),
});

export function SkullCadPreloader() {
  const [visible, setVisible] = React.useState(true);
  const [exiting, setExiting] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [readyToEnter, setReadyToEnter] = React.useState(false);
  const [mode, setMode] = React.useState<PreloaderRenderMode>("BLENDER_CAD");
  const [soundEnabled, setSoundEnabled] = React.useState(true);
  const [replayKey, setReplayKey] = React.useState(0);

  const soundRef = React.useRef<ScarySoundEngine | null>(null);
  const pointerDownPos = React.useRef<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    soundRef.current = new ScarySoundEngine();
    return () => {
      soundRef.current?.dispose();
      soundRef.current = null;
    };
  }, []);

  // Attempt to unlock scary ambient drone cleanly on any first interaction
  React.useEffect(() => {
    if (!visible || !soundEnabled) return;
    const unlock = () => {
      soundRef.current?.tryUnlockAndStart();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [visible, soundEnabled]);

  const enterSite = React.useCallback(() => {
    if (exiting) return;
    if (soundEnabled) {
      soundRef.current?.playEnterScare();
    }
    soundRef.current?.stopDrone();
    setExiting(true);
    window.setTimeout(() => {
      setVisible(false);
    }, 520);
  }, [exiting, soundEnabled]);

  // Listen for manual replay trigger from UI controls
  React.useEffect(() => {
    const handleReplay = () => {
      setProgress(0);
      setReadyToEnter(false);
      setExiting(false);
      setVisible(true);
      setReplayKey((k) => k + 1);
      if (soundEnabled) {
        soundRef.current?.tryUnlockAndStart();
        soundRef.current?.playArrowLaunch();
      }
    };
    window.addEventListener("ghost-replay-preload", handleReplay);
    return () => {
      window.removeEventListener("ghost-replay-preload", handleReplay);
    };
  }, [soundEnabled]);

  // Press Enter, Space, or Escape to enter the web app
  React.useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        enterSite();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, enterSite]);

  const handleToggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        soundRef.current?.tryUnlockAndStart();
      } else {
        soundRef.current?.stopDrone();
      }
      return next;
    });
  };

  const handleReplayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setProgress(0);
    setReadyToEnter(false);
    setReplayKey((k) => k + 1);
    if (soundEnabled) {
      soundRef.current?.tryUnlockAndStart();
      soundRef.current?.playArrowLaunch();
    }
  };

  const handleToggleWireframe = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (soundEnabled) {
      soundRef.current?.tryUnlockAndStart();
    }
    setMode((m) => (m === "BLENDER_CAD" ? "WIREFRAME" : "BLENDER_CAD"));
  };

  const handleStagePointerDown = (e: React.PointerEvent) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
    if (soundEnabled) {
      soundRef.current?.tryUnlockAndStart();
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent) => {
    if (!pointerDownPos.current) return;
    const dx = e.clientX - pointerDownPos.current.x;
    const dy = e.clientY - pointerDownPos.current.y;
    pointerDownPos.current = null;
    // Enter cleanly on click while still allowing drag-to-orbit inspection!
    if (Math.hypot(dx, dy) <= 6) {
      enterSite();
    }
  };

  if (!visible) return null;

  const filled = Math.round((progress / 100) * 20);
  const asciiBar = `${"█".repeat(filled)}${"░".repeat(Math.max(0, 20 - filled))}`;

  return (
    <div
      role="dialog"
      aria-label="Ghost Intel 3D Boot Sequence"
      className={`fixed inset-0 z-[100] bg-[#08090B] text-[#E6E8EC] flex flex-col justify-between transition-all duration-500 ${
        exiting ? "opacity-0 scale-[1.03] pointer-events-none" : "opacity-100 scale-100"
      }`}
    >
      {/* Top Blender / CAD Viewport Chrome */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 px-4 sm:px-6 py-3 border-b border-[#1E232B] bg-[#0D1015]/90 flex flex-wrap items-center justify-between gap-3 font-mono text-[10px]"
      >
        <div className="flex items-center gap-3">
          <span className="w-2 h-2 bg-[#F05E29] animate-pulse" />
          <span className="tracking-[0.18em] text-[#F05E29] font-semibold">
            GHOST INTEL // CAD-3D BOOT LOADER
          </span>
          <span className="hidden sm:inline text-[#6B7280]">
            PERSP CAM · SHADING: {mode === "BLENDER_CAD" ? "CLAY + EDGES" : "CAD WIRE"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleSound}
            className={`h-7 px-2.5 border bg-[#12161D] uppercase inline-flex items-center gap-1.5 transition-colors ${
              soundEnabled
                ? "border-[#DC2626]/60 text-[#FCA5A5]"
                : "border-[#282E38] text-[#6B7280]"
            }`}
            title="Toggle creepy ambient audio & enter SFX"
          >
            {soundEnabled ? (
              <Volume2 className="w-3 h-3 text-[#EF4444]" />
            ) : (
              <VolumeX className="w-3 h-3" />
            )}
            <span>{soundEnabled ? "SFX ON" : "MUTED"}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleWireframe}
            className="h-7 px-2.5 border border-[#282E38] bg-[#12161D] hover:border-[#F05E29] text-[#CBD5E1] uppercase tracking-wider transition-colors"
          >
            {mode === "BLENDER_CAD" ? "Wireframe" : "Clay + Edges"}
          </button>
          <button
            type="button"
            onClick={handleReplayClick}
            className="h-7 px-2.5 border border-[#282E38] bg-[#12161D] hover:border-[#F05E29] text-[#CBD5E1] uppercase inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3 h-3 text-[#F05E29]" />
            <span>Replay</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              enterSite();
            }}
            className="h-7 px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white uppercase font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Enter</span>
            <SkipForward className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Center 3D WebGL Skull + Emerging Crimson Arrows Canvas (Click anywhere to enter!) */}
      <div
        onPointerDown={handleStagePointerDown}
        onPointerUp={handleStagePointerUp}
        className="relative flex-1 min-h-0 cursor-pointer"
      >
        <Skull3DScene
          mode={mode}
          replayKey={replayKey}
          onProgress={setProgress}
          onAnimationComplete={() => setReadyToEnter(true)}
        />

        {/* Subtle Technical CAD Reticle Overlay */}
        <div className="pointer-events-none absolute inset-4 sm:inset-8 border border-white/[0.06] flex flex-col justify-between p-3 font-mono text-[10px] text-[#6B7280]">
          <div className="flex justify-between">
            <span>AXIS: [+X, +Y, +Z]</span>
            <span>VECTORS: 3 CRIMSON RAYS</span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="hidden sm:inline">DRAG TO ORBIT · CLICK TO ENTER</span>
            <span
              className={`mx-auto px-3 py-1 border tracking-[0.16em] uppercase transition-all ${
                readyToEnter
                  ? "border-[#DC2626]/70 bg-[#DC2626]/15 text-[#FCA5A5] animate-pulse"
                  : "border-white/10 bg-black/40 text-[#9CA3AF]"
              }`}
            >
              CLICK ANYWHERE TO ENTER GHOST INTEL
            </span>
            <span className="hidden sm:inline">ENTER / ESC</span>
          </div>
        </div>
      </div>

      {/* Bottom Telemetry Progress Bar (Click also enters!) */}
      <div
        onClick={enterSite}
        className="relative z-10 px-4 sm:px-6 py-3.5 border-t border-[#1E232B] bg-[#0D1015]/95 flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <span className="text-[#EF4444] font-semibold">
            {progress < 35
              ? "LOADING MESH TOPOLOGY..."
              : progress < 98
              ? "FIRING VECTOR ARROWS..."
              : "READY // CLICK ANYWHERE TO ENTER"}
          </span>
        </div>
        <div className="flex items-center gap-3 tabular-nums text-[#E5E7EB]">
          <span className="text-[#DC2626]">[{asciiBar}]</span>
          <span className="w-9 text-right font-semibold">{progress}%</span>
        </div>
      </div>
    </div>
  );
}
