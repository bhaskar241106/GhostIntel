"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS } from "./nav-items";
import { ThemeToggle } from "./ThemeToggle";

interface SidebarProps {
  workspaceName: string;
  userEmail: string | null;
}

export function Sidebar({ workspaceName, userEmail }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 border-r border-border bg-surface sticky top-0 h-screen select-none">
      {/* Brand Header */}
      <div className="h-14 px-4 border-b border-border flex items-center justify-between bg-surface">
        <Link href="/" className="flex items-center gap-2.5 group" title="Return to Home Page">
          <div className="w-8 h-8 border border-border bg-bg flex items-center justify-center group-hover:border-telemetry transition-colors shrink-0">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              className="text-text-primary shrink-0"
              aria-hidden="true"
            >
              <path
                d="M12 2.5C7.85786 2.5 4.5 5.85786 4.5 10V19.5L7.5 17.5L10 19.5L12 17.5L14 19.5L16.5 17.5L19.5 19.5V10C19.5 5.85786 16.1421 2.5 12 2.5Z"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <circle cx="12" cy="9.5" r="1.9" fill="var(--accent-telemetry)" />
            </svg>
          </div>
          <div>
            <div className="font-display text-sm font-semibold tracking-[0.12em] text-text-primary leading-none group-hover:text-telemetry transition-colors">
              GHOST INTEL
            </div>
            <div className="font-mono text-[9px] tracking-[0.14em] text-text-secondary mt-1 leading-none">
              RF WORKSTATION · V2
            </div>
          </div>
        </Link>
      </div>

      {/* Workspace Descriptor */}
      <div className="px-4 py-3 border-b border-border bg-surface-muted/50">
        <div className="flex items-center justify-between">
          <span className="cad-label">ACTIVE WORKSPACE</span>
          <span className="inline-flex items-center gap-1 font-mono text-[9px] text-protected uppercase tracking-wider">
            <span className="w-1.5 h-1.5 bg-protected animate-pulse" />
            ONLINE
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-text-primary truncate">
            {workspaceName}
          </span>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 px-2.5 space-y-1 overflow-y-auto" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center gap-2.5 px-2.5 py-2 text-xs transition-all border ${
                isActive
                  ? "bg-surface-muted border-border border-l-2 border-l-telemetry text-text-primary shadow-sm"
                  : "border-transparent text-text-secondary hover:text-text-primary hover:bg-surface-muted/60 hover:border-border-subtle"
              }`}
            >
              <span
                className={`font-mono text-[9px] tabular-nums w-4 shrink-0 ${
                  isActive ? "text-telemetry font-semibold" : "text-text-muted"
                }`}
              >
                {item.code}
              </span>
              <Icon
                className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                  isActive ? "text-telemetry" : "text-text-secondary group-hover:text-text-primary"
                }`}
              />
              <span className="truncate font-medium">{item.label}</span>
              {isActive && (
                <span
                  className="ml-auto w-1.5 h-1.5 bg-telemetry shrink-0"
                  aria-hidden="true"
                />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer / Theme / Storage */}
      <div className="p-3 border-t border-border space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="cad-label">THEME</span>
          <ThemeToggle />
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("ghost-replay-preload"))}
          className="w-full h-7 px-2 border border-border bg-bg hover:border-telemetry text-[10px] font-mono uppercase tracking-wider text-text-secondary hover:text-telemetry transition-colors flex items-center justify-between"
          title="Replay 3D CAD Skull & Vector Preloader"
        >
          <span>3D CAD PRELOAD</span>
          <span className="text-telemetry">REPLAY</span>
        </button>
        <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="cad-label">MODE</div>
            <div className="text-[11px] font-mono text-text-primary truncate mt-0.5">
              {userEmail ?? "Local IndexedDB"}
            </div>
          </div>
          <span className="font-mono text-[9px] text-protected uppercase tracking-wider shrink-0">
            LOCAL
          </span>
        </div>
      </div>
    </aside>
  );
}
