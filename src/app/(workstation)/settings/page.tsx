"use client";

import * as React from "react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { ThemeToggle } from "@/components/shell/ThemeToggle";

export default function SettingsPage() {
  const { workspace, userEmail, isSupabaseConfigured, isLocalMode } =
    useWorkspace();

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="border border-border bg-surface p-5">
        <div className="cad-label">SYS.07 // SYSTEM SETTINGS</div>
        <h1 className="font-display text-xl font-semibold tracking-tight mt-0.5">
          WORKSTATION &amp; PERSISTENCE CONFIGURATION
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
          <span className="text-text-secondary">OPERATOR IDENTITY</span>
          <span className="text-text-primary">
            {userEmail ?? "UNAUTHENTICATED"}
          </span>
        </div>
        <div className="flex items-center justify-between py-2 border-b border-border-subtle">
          <span className="text-text-secondary">CANONICAL PERSISTENCE</span>
          <span
            className={
              isLocalMode || isSupabaseConfigured ? "text-protected" : "text-unknown"
            }
          >
            {isLocalMode
              ? "LOCAL INDEXEDDB (AUTH DISABLED)"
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
    </div>
  );
}
