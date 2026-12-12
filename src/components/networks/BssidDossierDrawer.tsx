
"use client";

import * as React from "react";
import { X, AlertTriangle, ShieldCheck, ShieldAlert, HelpCircle } from "lucide-react";
import type {
  AccessPointRecord,
  AuthClassification,
  ObservationRecord,
} from "@/types/intel";

interface BssidDossierDrawerProps {
  ap: AccessPointRecord | null;
  observations: ObservationRecord[];
  onClose: () => void;
}

export function AuthBadge({
  classification,
}: {
  classification: AuthClassification;
}) {
  const styles: Record<AuthClassification, string> = {
    OPEN: "border-exposure text-exposure bg-exposure/10",
    ENHANCED_OPEN: "border-unknown text-unknown bg-unknown/10",
    PROTECTED: "border-protected text-protected bg-protected/10",
    UNKNOWN: "border-border text-text-secondary bg-surface-muted",
  };
  const labels: Record<AuthClassification, string> = {
    OPEN: "Open (No Password)",
    ENHANCED_OPEN: "Enhanced Open",
    PROTECTED: "Protected",
    UNKNOWN: "Unknown",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[10px] font-mono uppercase tracking-wider whitespace-nowrap shrink-0 ${styles[classification]}`}
      title={labels[classification]}
    >
      {classification === "OPEN" && <ShieldAlert className="w-3 h-3 shrink-0" />}
      {classification === "PROTECTED" && <ShieldCheck className="w-3 h-3 shrink-0" />}
      {classification === "UNKNOWN" && <HelpCircle className="w-3 h-3 shrink-0" />}
      {labels[classification]}
    </span>
  );
}

export function BssidDossierDrawer({
  ap,
  observations,
  onClose,
}: BssidDossierDrawerProps) {
  if (!ap) return null;

  const apObservations = observations
    .filter((o) => o.bssid === ap.bssid)
    .sort((a, b) =>
      (b.observed_at ?? "").localeCompare(a.observed_at ?? "")
    );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex justify-end items-end md:items-stretch"
      onClick={onClose}
    >
      <aside
        className="w-full md:w-[460px] max-h-[85vh] md:max-h-full bg-surface border-t md:border-t-0 md:border-l border-border flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        aria-label={`BSSID Dossier ${ap.bssid}`}
      >
        {/* Header */}
        <div className="p-4 border-b border-border flex items-start justify-between gap-3">
          <div>
            <div className="cad-label">BSSID TARGET DOSSIER</div>
            <h2 className="font-mono text-lg font-semibold text-text-primary mt-1 tabular-nums">
              {ap.bssid}
            </h2>
            <div className="text-xs font-mono text-text-secondary mt-0.5">
              {ap.is_hidden_ssid
                ? "<HIDDEN SSID>"
                : ap.primary_ssid ?? "<UNSPECIFIED>"}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] border border-border bg-bg flex items-center justify-center text-text-secondary hover:text-text-primary"
            aria-label="Close dossier"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs font-mono">
          {/* Posture & Rationale */}
          <div className="border border-border bg-bg p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="cad-label">CLASSIFICATION</span>
              <AuthBadge classification={ap.auth_classification} />
            </div>
            <p className="text-text-secondary leading-relaxed">
              {ap.classification_reason}
            </p>
            <div className="pt-1 text-[11px] text-text-muted">
              RAW AUTH MODES:{" "}
              {ap.raw_auth_modes?.length
                ? ap.raw_auth_modes.join(" | ")
                : "NONE"}
            </div>
          </div>

          {/* Flags */}
          {(ap.deprecated_crypto || ap.auth_changed || ap.ssid_collision) && (
            <div className="space-y-1.5">
              {ap.deprecated_crypto && (
                <div className="border border-unknown bg-unknown/10 p-2.5 text-unknown flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {ap.deprecated_crypto_details ?? "Deprecated cryptography observed."}
                  </span>
                </div>
              )}
              {ap.auth_changed && (
                <div className="border border-unknown bg-unknown/10 p-2.5 text-unknown flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Authentication posture changed across recorded observations.
                  </span>
                </div>
              )}
              {ap.ssid_collision && (
                <div className="border border-telemetry bg-telemetry/10 p-2.5 text-telemetry flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    SSID collision: multiple distinct BSSIDs broadcast this SSID.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Telemetry Stats */}
          <div className="grid grid-cols-2 gap-2">
            <StatBox label="OBSERVATIONS" value={String(ap.observation_count)} />
            <StatBox
              label="PEAK / AVG / WEAK RSSI"
              value={`${ap.peak_rssi ?? "—"} / ${ap.avg_rssi ?? "—"} / ${ap.weakest_rssi ?? "—"
                } dBm`}
            />
            <StatBox
              label="CHANNELS"
              value={
                ap.channels_observed?.length
                  ? ap.channels_observed.join(", ")
                  : "—"
              }
            />
            <StatBox
              label="BEST GPS ACCURACY"
              value={
                ap.best_accuracy_meters !== null
                  ? `±${ap.best_accuracy_meters}m`
                  : "UNAVAILABLE"
              }
            />
            <StatBox
              label="FIRST SEEN"
              value={
                ap.first_seen
                  ? new Date(ap.first_seen).toLocaleString()
                  : "—"
              }
            />
            <StatBox
              label="LAST SEEN"
              value={
                ap.last_seen
                  ? new Date(ap.last_seen).toLocaleString()
                  : "—"
              }
            />
          </div>

          {/* Observation History Timeline */}
          <div>
            <div className="cad-label mb-2">
              OBSERVATION HISTORY ({apObservations.length})
            </div>
            <div className="border border-border divide-y divide-border-subtle max-h-64 overflow-y-auto">
              {apObservations.map((obs) => (
                <div key={obs.id} className="p-2.5 bg-bg space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-text-primary">
                      {obs.observed_at
                        ? new Date(obs.observed_at).toLocaleString()
                        : obs.raw_first_seen ?? "NO TIMESTAMP"}
                    </span>
                    <span className="text-telemetry tabular-nums">
                      {obs.rssi !== null ? `${obs.rssi} dBm` : "—"} · CH{" "}
                      {obs.channel ?? "—"}
                    </span>
                  </div>
                  <div className="text-[10px] text-text-secondary flex items-center justify-between">
                    <span>{obs.raw_auth_mode ?? "BLANK AUTH"}</span>
                    <span>
                      {obs.has_valid_gps && obs.latitude !== null
                        ? `${obs.latitude.toFixed(5)}, ${obs.longitude?.toFixed(
                          5
                        )} (±${obs.accuracy_meters ?? "?"}m)`
                        : "NO GPS FIX"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-border bg-bg p-2.5">
      <div className="cad-label">{label}</div>
      <div className="text-text-primary mt-1 tabular-nums truncate" title={value}>
        {value}
      </div>
    </div>
  );
}
