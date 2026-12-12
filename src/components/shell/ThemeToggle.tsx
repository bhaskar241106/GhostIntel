"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div
        className="h-9 min-w-[44px] border border-border bg-surface px-2.5 flex items-center justify-center shrink-0"
        aria-hidden="true"
      />
    );
  }

  const isDark = resolvedTheme !== "light";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="h-9 min-w-[44px] border border-border bg-surface hover:bg-surface-muted transition-colors px-2.5 flex items-center justify-center gap-2 text-xs font-mono text-text-secondary hover:text-text-primary shrink-0 whitespace-nowrap"
      title={isDark ? "Switch to Light Theme" : "Switch to Dark Theme"}
      aria-label="Toggle color theme"
    >
      {isDark ? (
        <>
          <Sun className="w-3.5 h-3.5 text-telemetry shrink-0" />
          {!compact && <span className="hidden sm:inline">Light</span>}
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-telemetry shrink-0" />
          {!compact && <span className="hidden sm:inline">Dark</span>}
        </>
      )}
    </button>
  );
}
