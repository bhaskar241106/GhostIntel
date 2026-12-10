import Link from "next/link";
import {
  ArrowRight,
  Compass,
  FileText,
  Layers,
  MapPin,
  Radio,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { ThemeToggle } from "@/components/shell/ThemeToggle";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Upload Your Scan File",
    description:
      "Drop a GhostESP or WiGLE CSV file—or load the built-in sample dataset in one click. Everything stays locally in your browser.",
    href: "/upload",
    cta: "Upload CSV",
  },
  {
    step: "02",
    title: "Map & Set a Geofence",
    description:
      "See every Wi-Fi signal on a dark or light street map, turn on the signal heatmap, and draw a geofence radius around any area.",
    href: "/map",
    cta: "Open Map",
  },
  {
    step: "03",
    title: "Generate Your Report",
    description:
      "Spot open/unencrypted networks at a glance and export a clear HTML, Markdown, CSV, JSON, or printable PDF security report.",
    href: "/reports",
    cta: "View Reports",
  },
];

const CAPABILITIES = [
  {
    icon: MapPin,
    title: "Geofenced Signal Heatmaps",
    description:
      "Click anywhere on the map to place a circular geofence, adjust the radius from 25m to 2000m, and filter heatmaps and network counts to that exact zone.",
    href: "/map",
  },
  {
    icon: Compass,
    title: "2D Map & 3D Signal Towers",
    description:
      "Switch smoothly between a street map, a 3D signal-strength view, or a split screen to see where signals are strongest.",
    href: "/map",
  },
  {
    icon: Radio,
    title: "Clear Security Ratings",
    description:
      "Every Wi-Fi router is grouped in plain English: Password Protected, Enhanced Open, Open (No Password), or Unknown—never guessing.",
    href: "/networks",
  },
  {
    icon: FileText,
    title: "Instant Shareable Reports",
    description:
      "Generate clean summary reports with risk highlights and per-network findings, ready to download as HTML, Markdown, CSV, JSON, or PDF.",
    href: "/reports",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-text-primary flex flex-col">
      {/* Top Header */}
      <header className="border-b border-border bg-surface/95 sticky top-0 z-30 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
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
              <div className="font-display text-sm font-semibold tracking-[0.14em] leading-none">
                GHOST INTEL
              </div>
              <div className="font-mono text-[9px] tracking-[0.16em] text-text-secondary mt-1 leading-none">
                WI-FI MAP &amp; SECURITY WORKSTATION
              </div>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-mono text-text-secondary">
            <Link href="/dashboard" className="hover:text-text-primary transition-colors">
              Dashboard
            </Link>
            <Link href="/upload" className="hover:text-text-primary transition-colors">
              Upload Scan
            </Link>
            <Link href="/map" className="hover:text-text-primary transition-colors">
              Map &amp; Geofence
            </Link>
            <Link href="/reports" className="hover:text-text-primary transition-colors">
              Reports
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link
              href="/dashboard"
              className="h-10 px-4 bg-telemetry text-white font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
            >
              <span>Open App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 cad-grid-bg">
        {/* Hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-14 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 border border-border bg-surface px-3 py-1.5 text-[11px] font-mono text-text-secondary">
                <span className="w-2 h-2 bg-protected inline-block" />
                <span>NO LOGIN REQUIRED · LOCAL BROWSER WORKSPACE</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.08]">
                Understand your local Wi-Fi landscape with{" "}
                <span className="text-telemetry">maps, heatmaps &amp; clear reports</span>.
              </h1>

              <p className="text-sm sm:text-base text-text-secondary leading-relaxed max-w-2xl">
                Ghost Intel turns raw GhostESP or WiGLE wireless scan CSVs into an
                easy-to-read visual workspace. Spot unprotected Wi-Fi networks, draw a
                custom geofence area for signal heatmaps, inspect 3D signal coverage,
                and export clean reports in seconds.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/upload"
                  className="h-11 px-5 bg-telemetry text-white font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Scan CSV</span>
                </Link>
                <Link
                  href="/map"
                  className="h-11 px-5 border border-border bg-surface text-text-primary font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:bg-surface-muted transition-colors"
                >
                  <Compass className="w-4 h-4 text-telemetry" />
                  <span>Open Map &amp; Geofence</span>
                </Link>
                <Link
                  href="/dashboard"
                  className="h-11 px-5 border border-border bg-bg text-text-secondary font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:text-text-primary transition-colors"
                >
                  <span>Go to Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>

            {/* Tactical Summary Card */}
            <div className="lg:col-span-5">
              <div className="border border-border bg-surface p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <div>
                    <div className="cad-label">LIVE WORKSTATION OVERVIEW</div>
                    <div className="font-display text-base font-semibold mt-0.5">
                      Built for Everyone — Zero Jargon
                    </div>
                  </div>
                  <ShieldCheck className="w-5 h-5 text-telemetry" />
                </div>

                <div className="space-y-2.5 text-xs font-mono">
                  <div className="border border-border bg-bg p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 bg-protected inline-block" />
                      <div>
                        <div className="text-text-primary font-medium">Password Protected</div>
                        <div className="text-[11px] text-text-secondary">
                          Secured with WPA2 / WPA3 encryption
                        </div>
                      </div>
                    </div>
                    <span className="text-protected">SAFE</span>
                  </div>

                  <div className="border border-border bg-bg p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 bg-unknown inline-block" />
                      <div>
                        <div className="text-text-primary font-medium">Enhanced Open</div>
                        <div className="text-[11px] text-text-secondary">
                          Public Wi-Fi with OWE encryption
                        </div>
                      </div>
                    </div>
                    <span className="text-unknown">PUBLIC</span>
                  </div>

                  <div className="border border-border bg-bg p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 bg-exposure inline-block" />
                      <div>
                        <div className="text-text-primary font-medium">Open (No Password)</div>
                        <div className="text-[11px] text-text-secondary">
                          Unencrypted network traffic
                        </div>
                      </div>
                    </div>
                    <span className="text-exposure">REVIEW</span>
                  </div>
                </div>

                <div className="border border-border-subtle bg-surface-muted/40 p-3 flex items-center justify-between text-[11px] font-mono text-text-secondary">
                  <span className="flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-telemetry" />
                    Geofence Radius &amp; Heatmap Ready
                  </span>
                  <Link href="/reports" className="text-telemetry hover:underline">
                    Reports →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Flow */}
        <section className="border-t border-b border-border bg-surface">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
            <div className="mb-8">
              <div className="cad-label">HOW IT WORKS</div>
              <h2 className="font-display text-2xl font-semibold tracking-tight mt-1">
                From raw scan CSV to clear insights in 3 steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="border border-border bg-bg p-5 flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="font-mono text-xs text-telemetry tracking-widest">
                      STEP {item.step}
                    </div>
                    <h3 className="font-display text-lg font-semibold mt-1.5">
                      {item.title}
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed mt-2">
                      {item.description}
                    </p>
                  </div>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1.5 text-xs font-mono text-telemetry hover:underline uppercase tracking-wider"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="mb-8">
            <div className="cad-label">WORKSTATION MODULES</div>
            <h2 className="font-display text-2xl font-semibold tracking-tight mt-1">
              Everything you need to explore &amp; document wireless coverage
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              return (
                <Link
                  key={cap.title}
                  href={cap.href}
                  className="border border-border bg-surface p-5 hover:border-telemetry transition-colors flex flex-col justify-between gap-4 group"
                >
                  <div>
                    <div className="w-9 h-9 border border-border bg-bg flex items-center justify-center mb-4">
                      <Icon className="w-4 h-4 text-telemetry" />
                    </div>
                    <h3 className="font-display text-base font-semibold group-hover:text-telemetry transition-colors">
                      {cap.title}
                    </h3>
                    <p className="text-xs text-text-secondary leading-relaxed mt-2">
                      {cap.description}
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-text-muted group-hover:text-telemetry uppercase tracking-wider">
                    Open Module →
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-surface py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-text-muted">
          <span>GHOST INTEL // GEOSPATIAL WI-FI INTELLIGENCE WORKSTATION</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/dashboard" className="hover:text-text-primary">
              Dashboard
            </Link>
            <Link href="/upload" className="hover:text-text-primary">
              Upload
            </Link>
            <Link href="/map" className="hover:text-text-primary">
              Map &amp; Geofence
            </Link>
            <Link href="/networks" className="hover:text-text-primary">
              Networks
            </Link>
            <Link href="/reports" className="hover:text-text-primary">
              Reports
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
