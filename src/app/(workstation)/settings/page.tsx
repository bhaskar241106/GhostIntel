"use client";

import * as React from "react";
import { Trash2, CheckCircle2 } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { clearLocalWorkspace } from "@/lib/local/local-store";

export default function SettingsPage() {
  const {
    workspace,
    userEmail,
    isSupabaseConfigured,
    isLocalMode,
    setSelectedSurveyId,
    refreshWorkspace,
  } = useWorkspace();

  const [confirmClear, setConfirmClear] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);
  const [clearedMsg, setClearedMsg] = React.useState<string | null>(null);

  const handleClearLocal = async () => {
    setClearing(true);
    setClearedMsg(null);
    try {
      await clearLocalWorkspace();
      setSelectedSurveyId("all");
      await refreshWorkspace();
      setConfirmClear(false);
      setClearedMsg("All local IndexedDB scans, surveys, and lab records cleared.");
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="border border-border bg-surface p-5">
        <div className="cad-label">SYSTEM SETTINGS</div>
        <h1 className="font-display text-xl font-semibold tracking-tight mt-0.5">
          Workstation &amp; Storage Configuration
        </h1>
      </div>

      <div className="border border-border bg-surface p-5 space-y-4 text-xs font-mono">
        <div className="flex items-center justify-between py-2 border-b border-border-subtle">
          <span className="text-text-secondary">WORKSPACE NAME</span>
          <span className="text-text-primary">
            {workspace?.name ?? "UNINITIALIZED"}
          </span>
        </div>
        <div className="flex items-center justify-between py-2 border-b border-border-subtle">
          <span className="text-text-secondary">STORAGE MODE</span>
          <span className="text-text-primary">
            {userEmail ?? "Local IndexedDB"}
          </span>
        </div>
        <div className="flex items-center justify-between py-2 border-b border-border-subtle">
          <span className="text-text-secondary">PERSISTENCE STATUS</span>
          <span
            className={
              isLocalMode || isSupabaseConfigured ? "text-protected" : "text-unknown"
            }
          >
            {isLocalMode
              ? "LOCAL INDEXEDDB ACTIVE"
              : isSupabaseConfigured
              ? "SUPABASE POSTGRESQL + RLS ACTIVE"
              : "SUPABASE ENV VARS MISSING"}
          </span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-text-secondary">INTERFACE THEME</span>
          <ThemeToggle />
        </div>
      </div>

      {isLocalMode && (
        <div className="border border-border bg-surface p-5 space-y-3 text-xs font-mono">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="cad-label text-exposure">LOCAL DATA MANAGEMENT</div>
              <p className="text-text-secondary mt-1">
                Reset all locally stored scan CSVs, surveys, BSSID records, and
                resilience lab entries from browser IndexedDB.
              </p>
            </div>
            {confirmClear ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-9 px-3 border border-border bg-bg text-text-secondary hover:text-text-primary uppercase"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => void handleClearLocal()}
                  className="h-9 px-3 border border-exposure bg-exposure text-white uppercase"
                >
                  {clearing ? "Clearing..." : "Confirm Reset"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="h-9 px-3.5 border border-border bg-bg text-exposure hover:border-exposure inline-flex items-center gap-2 uppercase shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Local Data</span>
              </button>
            )}
          </div>
          {clearedMsg && (
            <div className="border border-protected bg-protected/10 px-3 py-2 text-protected flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{clearedMsg}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
