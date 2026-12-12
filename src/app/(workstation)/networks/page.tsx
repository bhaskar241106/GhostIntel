"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpDown, AlertTriangle } from "lucide-react";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";
import {
  AuthBadge,
  BssidDossierDrawer,
} from "@/components/networks/BssidDossierDrawer";
import type { AccessPointRecord, AuthClassification } from "@/types/intel";

type SortKey = "bssid" | "primary_ssid" | "peak_rssi" | "observation_count" | "last_seen";

function NetworksContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const { accessPoints, observations, isLoading } = useTelemetryData();

  const [query, setQuery] = React.useState(initialQuery);
  const [authFilter, setAuthFilter] = React.useState<AuthClassification | "ALL">(
    "ALL"
  );
  const [onlyCollisions, setOnlyCollisions] = React.useState(false);
  const [onlyDeprecated, setOnlyDeprecated] = React.useState(false);
  const [sortKey, setSortKey] = React.useState<SortKey>("observation_count");
  const [sortAsc, setSortAsc] = React.useState(false);
  const [selectedAp, setSelectedAp] = React.useState<AccessPointRecord | null>(
    null
  );

  React.useEffect(() => {
    if (initialQuery) setQuery(initialQuery);
  }, [initialQuery]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = accessPoints.filter((ap) => {
      if (authFilter !== "ALL" && ap.auth_classification !== authFilter) {
        return false;
      }
      if (onlyCollisions && !ap.ssid_collision) return false;
      if (onlyDeprecated && !ap.deprecated_crypto) return false;
      if (q) {
        const bssidMatch = ap.bssid.toLowerCase().includes(q);
        const ssidMatch = (ap.primary_ssid ?? "").toLowerCase().includes(q);
        const rawMatch = (ap.raw_auth_modes ?? []).some((m) =>
          m.toLowerCase().includes(q)
        );
        if (!bssidMatch && !ssidMatch && !rawMatch) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "bssid":
          cmp = a.bssid.localeCompare(b.bssid);
          break;
        case "primary_ssid":
          cmp = (a.primary_ssid ?? "").localeCompare(b.primary_ssid ?? "");
          break;
        case "peak_rssi":
          cmp = (a.peak_rssi ?? -999) - (b.peak_rssi ?? -999);
          break;
        case "observation_count":
          cmp = a.observation_count - b.observation_count;
          break;
        case "last_seen":
          cmp = (a.last_seen ?? "").localeCompare(b.last_seen ?? "");
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [
    accessPoints,
    authFilter,
    onlyCollisions,
    onlyDeprecated,
    query,
    sortKey,
    sortAsc,
  ]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <div className="border border-border bg-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="cad-label">WI-FI NETWORKS INVENTORY</div>
          <h1 className="font-display text-xl font-semibold tracking-tight mt-0.5">
            Scanned Wi-Fi Networks ({filtered.length} of {accessPoints.length})
          </h1>
          <p className="text-xs font-mono text-text-secondary mt-0.5">
            Click any row to view full signal history, security details, and GPS fixes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Wi-Fi name, MAC, security..."
            className="h-10 w-56 px-3 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
          />

          <select
            value={authFilter}
            onChange={(e) =>
              setAuthFilter(e.target.value as AuthClassification | "ALL")
            }
            aria-label="Filter by security level"
            className="h-10 px-3 py-0 leading-normal bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
          >
            <option value="ALL">All Security Levels</option>
            <option value="OPEN">Open (No Password)</option>
            <option value="ENHANCED_OPEN">Enhanced Open</option>
            <option value="PROTECTED">Password Protected</option>
            <option value="UNKNOWN">Unknown Security</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyCollisions((v) => !v)}
            className={`h-10 px-3 border text-xs font-mono ${
              onlyCollisions
                ? "border-telemetry bg-telemetry/10 text-telemetry"
                : "border-border bg-bg text-text-secondary"
            }`}
          >
            Shared Wi-Fi Name
          </button>

          <button
            type="button"
            onClick={() => setOnlyDeprecated((v) => !v)}
            className={`h-10 px-3 border text-xs font-mono ${
              onlyDeprecated
                ? "border-unknown bg-unknown/10 text-unknown"
                : "border-border bg-bg text-text-secondary"
            }`}
          >
            Older Encryption
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="border border-border bg-surface overflow-x-auto">
        {isLoading ? (
          <div className="p-8 text-center text-xs font-mono text-text-secondary">
            LOADING BSSID INVENTORY...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-text-secondary space-y-2">
            <div>No matching Wi-Fi networks found.</div>
            {accessPoints.length === 0 && (
              <div>
                Go to <strong className="text-telemetry">Upload Scan</strong> to
                import a CSV file or load the sample scan.
              </div>
            )}
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-border bg-bg text-text-secondary">
                <th className="py-2.5 px-3 font-medium sticky left-0 bg-bg z-10 border-r border-border-subtle whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("bssid")}
                    className="flex items-center gap-1 hover:text-text-primary"
                  >
                    BSSID <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("primary_ssid")}
                    className="flex items-center gap-1 hover:text-text-primary"
                  >
                    SSID <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">SECURITY</th>
                <th className="py-2.5 px-3 font-medium hidden lg:table-cell whitespace-nowrap">RAW AUTH</th>
                <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("peak_rssi")}
                    className="inline-flex items-center gap-1 hover:text-text-primary"
                  >
                    PEAK RSSI <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort("observation_count")}
                    className="inline-flex items-center gap-1 hover:text-text-primary"
                  >
                    OBS <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium hidden md:table-cell whitespace-nowrap">CH</th>
                <th className="py-2.5 px-3 font-medium whitespace-nowrap">FLAGS</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ap) => (
                <tr
                  key={ap.id}
                  onClick={() => setSelectedAp(ap)}
                  className="border-b border-border-subtle hover:bg-surface-muted/50 cursor-pointer"
                >
                  <td className="py-2.5 px-3 font-semibold text-text-primary sticky left-0 bg-surface z-10 border-r border-border-subtle tabular-nums whitespace-nowrap">
                    {ap.bssid}
                  </td>
                  <td className="py-2.5 px-3 text-text-primary max-w-[160px] truncate" title={ap.primary_ssid ?? ""}>
                    {ap.is_hidden_ssid ? (
                      <span className="text-text-muted">&lt;HIDDEN&gt;</span>
                    ) : (
                      ap.primary_ssid ?? "—"
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <AuthBadge classification={ap.auth_classification} />
                  </td>
                  <td
                    className="py-2.5 px-3 text-text-secondary max-w-[160px] truncate hidden lg:table-cell"
                    title={ap.raw_auth_modes?.join(", ") || ""}
                  >
                    {ap.raw_auth_modes?.join(", ") || "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                    {ap.peak_rssi !== null ? `${ap.peak_rssi} dBm` : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                    {ap.observation_count}
                  </td>
                  <td className="py-2.5 px-3 tabular-nums text-text-secondary hidden md:table-cell whitespace-nowrap">
                    {ap.channels_observed?.join(", ") || "—"}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      {ap.ssid_collision && (
                        <span
                          className="px-1.5 py-0.5 border border-telemetry text-telemetry text-[9px]"
                          title="Multiple BSSIDs share this SSID"
                        >
                          COLLISION
                        </span>
                      )}
                      {ap.deprecated_crypto && (
                        <span
                          className="px-1.5 py-0.5 border border-unknown text-unknown text-[9px] inline-flex items-center gap-0.5"
                          title={ap.deprecated_crypto_details ?? "Deprecated"}
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          DEP
                        </span>
                      )}
                      {ap.auth_changed && (
                        <span className="px-1.5 py-0.5 border border-unknown text-unknown text-[9px]">
                          AUTH-SHIFT
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <BssidDossierDrawer
        ap={selectedAp}
        observations={observations}
        onClose={() => setSelectedAp(null)}
      />
    </div>
  );
}

export default function NetworksPage() {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-center text-xs font-mono text-text-secondary">
          INITIALIZING NETWORK MATRIX...
        </div>
      }
    >
      <NetworksContent />
    </React.Suspense>
  );
}
