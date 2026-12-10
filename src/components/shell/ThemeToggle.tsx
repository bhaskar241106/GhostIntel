"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div
        className="h-9 min-w-[44px] border border-border bg-surface px-2.5 flex items-center justify-center"
        aria-hidden="true"
      />
    );
  }

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="h-9 min-w-[44px] border border-border bg-surface hover:bg-surface-muted transition-colors px-2.5 flex items-center gap-2 text-xs font-mono text-text-secondary hover:text-text-primary"
      title={isDark ? "Switch to Field Dossier (Light)" : "Switch to Tactical Obsidian (Dark)"}
      aria-label="Toggle color theme"
    >
      {isDark ? (
        <>
          <Sun className="w-3.5 h-3.5 text-telemetry" />
          {!compact && <span className="hidden sm:inline">OBSIDIAN</span>}
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-telemetry" />
          {!compact && <span className="hidden sm:inline">DOSSIER</span>}
        </>
      )}
    </button>
  );
}
