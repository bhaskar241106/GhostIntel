"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import type { GhostState } from "@/types/intel";

const GhostCanvas = dynamic(
  () => import("./GhostCanvas").then((m) => m.GhostCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-bg text-[10px] font-mono text-text-muted">
        INIT GH-01...
      </div>
    ),
  }
);

interface GhostCompanionProps {
  state: GhostState;
  message: string;
  detail?: string;
  compact?: boolean;
}

const STATE_BADGE: Record<GhostState, { label: string; color: string }> = {
  IDLE: { label: "IDLE", color: "text-text-secondary" },
  SCANNING: { label: "SCANNING", color: "text-telemetry" },
  INGESTING: { label: "INGESTING", color: "text-telemetry" },
  ANALYZING: { label: "ANALYZING", color: "text-telemetry" },
  ALERT: { label: "ALERT", color: "text-exposure" },
  COMPLETE: { label: "COMPLETE", color: "text-protected" },
  EMPTY: { label: "EMPTY", color: "text-text-muted" },
};

export function GhostCompanion({
  state,
  message,
  detail,
  compact = false,
}: GhostCompanionProps) {
  const { theme } = useTheme();
  const isDark = theme !== "light";
  const badge = STATE_BADGE[state];

  return (
    <div className="border border-border bg-surface flex flex-col sm:flex-row items-stretch overflow-hidden">
      <div
        className={`${
          compact ? "w-full sm:w-32 h-28" : "w-full sm:w-44 h-40"
        } bg-bg border-b sm:border-b-0 sm:border-r border-border shrink-0 relative`}
      >
        <GhostCanvas state={state} isDark={isDark} />
        <span className="absolute top-2 left-2 font-mono text-[9px] tracking-widest text-text-muted">
          UNIT // GH-01
        </span>
      </div>
      <div className="p-4 flex-1 flex flex-col justify-between gap-2 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="cad-label">RECONNAISSANCE COMPANION</span>
          <span className={`font-mono text-[10px] tracking-widest ${badge.color}`}>
            [{badge.label}]
          </span>
        </div>
        <div>
          <p className="font-mono text-sm text-text-primary">{message}</p>
          {detail && (
            <p className="font-mono text-xs text-text-secondary mt-1">
              {detail}
            </p>
          )}
        </div>
        <div className="text-[10px] font-mono text-text-muted border-t border-border-subtle pt-2">
          STATUS REFLECTS VERIFIED WORKSPACE TELEMETRY ONLY
        </div>
      </div>
    </div>
  );
}
