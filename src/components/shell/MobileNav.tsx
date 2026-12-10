"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { NAV_ITEMS } from "./nav-items";

const PRIMARY_MOBILE_HREFS = ["/dashboard", "/upload", "/map", "/networks"];

export function MobileNav() {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const primaryItems = NAV_ITEMS.filter((item) =>
    PRIMARY_MOBILE_HREFS.includes(item.href)
  );
  const secondaryItems = NAV_ITEMS.filter(
    (item) => !PRIMARY_MOBILE_HREFS.includes(item.href)
  );

  return (
    <>
      {/* Secondary Routes Slide-up Sheet */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 flex flex-col justify-end">
          <div className="bg-surface border-t border-border p-4 space-y-2">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <span className="cad-label">SYS // ADDITIONAL MODULES</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-text-secondary hover:text-text-primary"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`min-h-[44px] px-3 flex items-center gap-3 border text-xs font-medium ${
                      isActive
                        ? "border-telemetry bg-surface-muted text-text-primary"
                        : "border-border bg-bg text-text-secondary"
                    }`}
                  >
                    <span className="font-mono text-[10px] text-telemetry">
                      {item.code}
                    </span>
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Persistent Bottom Navigation (< 768px / < lg) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-surface flex items-stretch justify-around"
        aria-label="Mobile navigation"
      >
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-mono ${
                isActive ? "text-telemetry" : "text-text-secondary"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="flex-1 min-h-[52px] flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-mono text-text-secondary"
          aria-label="More modules"
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
