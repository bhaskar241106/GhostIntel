"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Search, Upload, Bell, LogOut, User } from "lucide-react";
import { NAV_ITEMS } from "./nav-items";
import { ThemeToggle } from "./ThemeToggle";
import type { Survey } from "@/types/intel";
import { createClient } from "@/lib/supabase/client";

interface TopCommandBarProps {
  workspaceName: string;
  surveys: Survey[];
  selectedSurveyId: string;
  onSelectSurvey?: (surveyId: string) => void;
  userEmail: string | null;
  systemAlertsCount?: number;
  isLocalMode?: boolean;
}

export function TopCommandBar({
  workspaceName,
  surveys,
  selectedSurveyId,
  onSelectSurvey,
  userEmail,
  systemAlertsCount = 0,
  isLocalMode = false,
}: TopCommandBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [searchQuery, setSearchQuery] = React.useState("");

  const activeNav = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    router.push(`/networks?q=${encodeURIComponent(trimmed)}`);
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="h-14 border-b border-border bg-surface px-3 sm:px-5 flex items-center justify-between gap-3 sticky top-0 z-30">
      {/* Left: System Tag + Mobile Brand */}
      <div className="flex items-center gap-3 min-w-0">
        <Link
          href="/dashboard"
          className="lg:hidden font-display text-xs font-semibold tracking-[0.12em] text-text-primary shrink-0"
        >
          GHOST INTEL
        </Link>
        <div className="hidden sm:flex items-center gap-2 min-w-0">
          <span className="cad-label truncate">
            {activeNav?.sysTag ?? "SYS.00 // GHOST INTEL"}
          </span>
          <span className="text-border hidden xl:inline">/</span>
          <span className="text-[11px] font-mono text-text-muted truncate hidden xl:inline">
            {workspaceName}
          </span>
        </div>
      </div>

      {/* Center/Right Controls */}
      <div className="flex items-center gap-2">
        {/* Survey Selector */}
        <div className="hidden md:flex items-center border border-border bg-bg h-9 px-2">
          <span className="cad-label mr-2">SURVEY</span>
          <select
            value={selectedSurveyId}
            onChange={(e) => onSelectSurvey?.(e.target.value)}
            aria-label="Active survey filter"
            className="bg-transparent text-xs font-mono text-text-primary focus:outline-none pr-2 max-w-[160px]"
          >
            <option value="all" className="bg-surface text-text-primary">
              ALL SURVEYS ({surveys.length})
            </option>
            {surveys.map((s) => (
              <option key={s.id} value={s.id} className="bg-surface text-text-primary">
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search BSSID / SSID..."
              aria-label="Search BSSID or SSID"
              className="h-9 w-44 md:w-56 pl-8 pr-2.5 bg-bg border border-border text-xs font-mono text-text-primary placeholder:text-text-muted focus:outline-none focus:border-telemetry"
            />
          </div>
        </form>

        {/* CSV Upload Shortcut */}
        <Link
          href="/upload"
          className="h-9 min-w-[44px] px-3 bg-telemetry text-white hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 text-xs font-mono uppercase tracking-wider shrink-0"
          title="Ingest GhostESP CSV"
        >
          <Upload className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Ingest CSV</span>
        </Link>

        {/* System Events Indicator */}
        <Link
          href="/surveys"
          className="h-9 min-w-[44px] border border-border bg-surface hover:bg-surface-muted px-2.5 flex items-center justify-center relative"
          title="System ingestion & audit events"
          aria-label="System events"
        >
          <Bell className="w-3.5 h-3.5 text-text-secondary" />
          {systemAlertsCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-telemetry" />
          )}
        </Link>

        {/* Mobile Theme Toggle */}
        <div className="lg:hidden">
          <ThemeToggle compact />
        </div>

        {/* Account / Sign Out */}
        {!isLocalMode && (
          userEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="h-9 min-w-[44px] border border-border bg-surface hover:bg-surface-muted px-2.5 flex items-center justify-center gap-1.5 text-xs font-mono text-text-secondary hover:text-text-primary"
              title={`Signed in as ${userEmail} — Click to sign out`}
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          ) : (
            <Link
              href="/login"
              className="h-9 min-w-[44px] border border-border bg-surface hover:bg-surface-muted px-2.5 flex items-center justify-center gap-1.5 text-xs font-mono text-text-secondary hover:text-text-primary"
              title="Sign in"
              aria-label="Sign in"
            >
              <User className="w-3.5 h-3.5" />
            </Link>
          )
        )}
      </div>
    </header>
  );
}
