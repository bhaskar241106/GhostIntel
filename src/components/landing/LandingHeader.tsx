"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ThemeToggle } from "@/components/shell/ThemeToggle";

export function LandingHeader() {
  return (
    <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 shrink-0 group">
          <svg
            width="24"
            height="24"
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
            <div className="font-display text-sm font-semibold tracking-[0.12em] leading-none group-hover:text-telemetry transition-colors whitespace-nowrap">
              GHOST INTEL
            </div>
            <div className="font-mono text-[9px] tracking-[0.14em] text-text-secondary mt-1 leading-none whitespace-nowrap">
              WI-FI TELEMETRY WORKSTATION
            </div>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-6 text-[11px] font-mono uppercase tracking-[0.1em] text-text-secondary whitespace-nowrap">
          <Link href="/dashboard" className="hover:text-text-primary transition-colors">
            Dashboard
          </Link>
          <Link href="/upload" className="hover:text-text-primary transition-colors">
            Upload CSV
          </Link>
          <Link href="/map" className="hover:text-text-primary transition-colors">
            Map &amp; Geofence
          </Link>
          <Link href="/networks" className="hover:text-text-primary transition-colors">
            Networks
          </Link>
          <Link href="/reports" className="hover:text-text-primary transition-colors">
            Reports
          </Link>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggle compact />
          <Link
            href="/dashboard"
            className="h-10 px-4 bg-telemetry text-white font-mono text-[11px] uppercase tracking-[0.12em] inline-flex items-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap"
          >
            <span>Open App</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}
