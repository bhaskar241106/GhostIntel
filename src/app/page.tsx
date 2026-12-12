import Link from "next/link";
import { ArrowRight, Compass, FileText, Radio, ShieldCheck, Upload } from "lucide-react";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingWorkspacePanel } from "@/components/landing/LandingWorkspacePanel";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Import GhostESP or WiGLE CSV",
    description:
      "Drop raw scan CSVs straight from your ESP32 or mobile scanner. Deduplication, BSSID normalization, and GPS validation happen automatically in your browser.",
    href: "/upload",
    cta: "Upload CSV",
  },
  {
    step: "02",
    title: "Explore Street Map, Heatmap & Geofence",
    description:
      "Plot GPS-tagged observations on a 2D street map with RSSI signal heatmaps, drop a circular geofence (25m–2000m), and inspect 3D signal towers side by side.",
    href: "/map",
    cta: "Open Map",
  },
  {
    step: "03",
    title: "Audit Networks & Export Reports",
    description:
      "Filter by security level, detect shared-SSID collisions or deprecated WEP/WPA1 configurations, and export clean HTML, Markdown, CSV, JSON, or Print PDF reports.",
    href: "/reports",
    cta: "Open Reports",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-bg text-text-primary flex flex-col">
      <LandingHeader />

      <main className="flex-1 cad-grid-bg">
        {/* Hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-6 space-y-6 lg:pt-2">
              <div className="inline-flex items-center gap-2 border border-border bg-surface px-3 py-1.5 text-[11px] font-mono text-text-secondary">
                <Radio className="w-3.5 h-3.5 text-telemetry" />
                <span>LOCAL-FIRST WI-FI RECONNAISSANCE WORKSTATION</span>
              </div>

              <h1
                className="font-display font-semibold tracking-tight text-text-primary leading-[1.02]"
                style={{ fontSize: "clamp(2.25rem, 4.8vw, 4rem)" }}
              >
                Map, classify, and audit{" "}
                <span className="text-telemetry">Wi-Fi scan captures</span>.
              </h1>

              <p className="text-sm sm:text-base text-text-secondary leading-relaxed max-w-xl">
                Ghost Intel converts GhostESP and WiGLE wardriving CSV files into
                interactive street maps, signal heatmaps, geofence zones, and
                shareable security reports—stored locally in IndexedDB with no
                account or cloud upload required.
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
                  className="h-11 px-5 border border-border bg-surface text-text-primary font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:border-telemetry transition-colors"
                >
                  <Compass className="w-4 h-4 text-telemetry" />
                  <span>Map &amp; Geofence</span>
                </Link>
                <Link
                  href="/dashboard"
                  className="h-11 px-4 border border-border bg-bg text-text-secondary font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:text-text-primary transition-colors"
                >
                  <span>Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-3 border border-border bg-surface divide-x divide-border">
                <div className="p-3">
                  <div className="cad-label">STORAGE</div>
                  <div className="font-mono text-xs font-medium text-text-primary mt-1">
                    Local IndexedDB
                  </div>
                </div>
                <div className="p-3">
                  <div className="cad-label">FORMATS</div>
                  <div className="font-mono text-xs font-medium text-text-primary mt-1">
                    GhostESP / WiGLE
                  </div>
                </div>
                <div className="p-3">
                  <div className="cad-label">EXPORTS</div>
                  <div className="font-mono text-xs font-medium text-text-primary mt-1">
                    HTML · MD · CSV · JSON
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <LandingWorkspacePanel />
            </div>
          </div>
        </section>

        {/* Capabilities & Workflow */}
        <section className="border-t border-border bg-surface">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-border">
              <div>
                <div className="cad-label">WORKFLOW</div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight mt-1">
                  From raw CSV capture to structured audit
                </h2>
              </div>
              <Link
                href="/networks"
                className="font-mono text-xs uppercase tracking-wider text-telemetry hover:underline inline-flex items-center gap-1.5 shrink-0"
              >
                <span>Browse Network Inventory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 border border-border divide-y md:divide-y-0 md:divide-x divide-border">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="bg-bg p-6 flex flex-col justify-between gap-6"
                >
                  <div>
                    <div className="font-mono text-xs text-telemetry font-semibold">
                      STEP {item.step}
                    </div>
                    <h3 className="font-display text-lg font-semibold mt-2">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-text-secondary leading-relaxed mt-2">
                      {item.description}
                    </p>
                  </div>

                  <Link
                    href={item.href}
                    className="inline-flex items-center justify-between border border-border bg-surface px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider text-text-primary hover:border-telemetry hover:text-telemetry transition-colors"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <FeatureNote
                icon={ShieldCheck}
                title="Conservative Auth Classification"
                text="Separates WPA2/WPA3 Protected, OWE Enhanced Open, explicit Open, and ambiguous capability-only tags without false alarms."
              />
              <FeatureNote
                icon={Compass}
                title="2D Geofence + 3D Signal View"
                text="Filter heatmaps and BSSID towers to any 25m–2000m circle on the map, with GPS accuracy rings and receiver-position disclaimers."
              />
              <FeatureNote
                icon={FileText}
                title="Authorized Resilience Lab"
                text="Dedicated isolated logbook for IEEE 802.11w (PMF) verification records—kept completely separate from passive wardriving stats."
              />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-[11px] font-mono text-text-muted">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 bg-telemetry inline-block" aria-hidden="true" />
            <span>GHOST INTEL // WI-FI TELEMETRY WORKSTATION</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/dashboard" className="hover:text-text-primary transition-colors">
              Dashboard
            </Link>
            <Link href="/upload" className="hover:text-text-primary transition-colors">
              Upload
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
          </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureNote({
  icon: Icon,
  title,
  text,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  text: string;
}) {
  return (
    <div className="border border-border bg-bg p-4 space-y-1.5">
      <div className="flex items-center gap-2 font-display text-sm font-semibold text-text-primary">
        <Icon className="w-4 h-4 text-telemetry shrink-0" />
        <span>{title}</span>
      </div>
      <p className="text-xs text-text-secondary leading-relaxed">{text}</p>
    </div>
  );
}
