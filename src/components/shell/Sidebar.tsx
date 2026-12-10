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
    <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-border bg-surface min-h-screen select-none">
      {/* Brand Header */}
      <div className="h-14 px-4 border-b border-border flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 group" title="Return to Home Page">
          {/* Precision CAD Ghost Mark */}
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            className="text-text-primary shrink-0"
            aria-hidden="true"
          >
            <path
              d="M12 2.5C7.85786 2.5 4.5 5.85786 4.5 10V19.5L7.5 17.5L10 19.5L12 17.5L14 19.5L16.5 17.5L19.5 19.5V10C19.5 5.85786 16.1421 2.5 12 2.5Z"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <circle cx="12" cy="9.5" r="1.75" fill="var(--accent-telemetry)" />
          </svg>
          <div>
            <div className="font-display text-sm font-semibold tracking-[0.12em] text-text-primary leading-none">
              GHOST INTEL
            </div>
            <div className="font-mono text-[9px] tracking-[0.18em] text-text-secondary mt-1 leading-none">
              RECON WORKSTATION
            </div>
          </div>
        </Link>
      </div>

      {/* Workspace Descriptor */}
      <div className="px-4 py-3 border-b border-border bg-surface-muted/40">
        <div className="cad-label">ACTIVE WORKSPACE</div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-text-primary truncate">
            {workspaceName}
          </span>
          <span className="w-1.5 h-1.5 bg-protected shrink-0" title="Workspace Active" />
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-3 px-2 space-y-0.5 overflow-y-auto" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center gap-3 px-2.5 py-2 text-xs transition-colors border ${
                isActive
                  ? "bg-surface-muted border-border text-text-primary"
                  : "border-transparent text-text-secondary hover:text-text-primary hover:bg-surface-muted/50"
              }`}
            >
              <span
                className={`font-mono text-[10px] tabular-nums w-4 ${
                  isActive ? "text-telemetry" : "text-text-muted"
                }`}
              >
                {item.code}
              </span>
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  isActive ? "text-telemetry" : "text-text-secondary group-hover:text-text-primary"
                }`}
              />
              <span className="truncate font-medium">{item.label}</span>
              {isActive && (
                <span className="ml-auto w-1 h-3 bg-telemetry" aria-hidden="true" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer / Theme / Operator */}
      <div className="p-3 border-t border-border space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="cad-label">DISPLAY</span>
          <ThemeToggle />
        </div>
        <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="cad-label">OPERATOR</div>
            <div className="text-[11px] font-mono text-text-primary truncate mt-0.5">
              {userEmail ?? "UNAUTHENTICATED"}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
