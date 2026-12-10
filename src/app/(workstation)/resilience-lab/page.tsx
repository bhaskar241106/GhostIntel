"use client";

import * as React from "react";
import { ShieldAlert, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import {
  generateLocalId,
  getLocalLabTests,
  LOCAL_WORKSPACE_ID,
  putManyLocal,
} from "@/lib/local/local-store";
import type { LabTestRecord } from "@/types/intel";

export default function ResilienceLabPage() {
  const { workspace, isSupabaseConfigured, isLocalMode } = useWorkspace();
  const [records, setRecords] = React.useState<LabTestRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [targetBssid, setTargetBssid] = React.useState("");
  const [targetSsid, setTargetSsid] = React.useState("");
  const [authConfig, setAuthConfig] = React.useState("WPA2-PSK-CCMP");
  const [pmfPolicy, setPmfPolicy] = React.useState<
    "Disabled" | "Optional" | "Required"
  >("Optional");
  const [pmfEvidence, setPmfEvidence] = React.useState("");
  const [clientDevice, setClientDevice] = React.useState("");
  const [baselineConn, setBaselineConn] = React.useState("Stable association");
  const [observedOutcome, setObservedOutcome] = React.useState("");
  const [reconnectLatency, setReconnectLatency] = React.useState("");
  const [operatorNotes, setOperatorNotes] = React.useState("");

  const loadLabTests = React.useCallback(async () => {
    if (isLocalMode) {
      setLoading(true);
      const localRows = await getLocalLabTests();
      setRecords(localRows);
      setLoading(false);
      return;
    }
    if (!workspace || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from("lab_tests")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("tested_at", { ascending: false });
    if (fetchErr) setError(fetchErr.message);
    else setRecords((data as LabTestRecord[]) ?? []);
    setLoading(false);
  }, [workspace, isSupabaseConfigured, isLocalMode]);

  React.useEffect(() => {
    void loadLabTests();
  }, [loadLabTests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isLocalMode) {
      setSubmitting(true);
      try {
        const nowIso = new Date().toISOString();
        const record: LabTestRecord = {
          id: generateLocalId(),
          workspace_id: LOCAL_WORKSPACE_ID,
          target_bssid: targetBssid.trim().toUpperCase(),
          target_ssid: targetSsid.trim() || null,
          auth_configuration: authConfig.trim(),
          pmf_policy: pmfPolicy,
          pmf_evidence: pmfEvidence.trim(),
          client_device: clientDevice.trim(),
          baseline_connectivity: baselineConn.trim(),
          observed_outcome: observedOutcome.trim(),
          reconnect_latency_ms: reconnectLatency
            ? Number.parseInt(reconnectLatency, 10)
            : null,
          operator_notes: operatorNotes.trim() || null,
          tested_at: nowIso,
          created_at: nowIso,
        };
        await putManyLocal("lab_tests", [record]);
        setTargetBssid("");
        setTargetSsid("");
        setPmfEvidence("");
        setClientDevice("");
        setObservedOutcome("");
        setReconnectLatency("");
        setOperatorNotes("");
        await loadLabTests();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save lab record.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const supabase = createClient();
    if (!supabase || !workspace) {
      setError("Active authenticated workspace required to save lab records.");
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();

    setSubmitting(true);
    try {
      const { error: insertErr } = await supabase.from("lab_tests").insert({
        workspace_id: workspace.id,
        target_bssid: targetBssid.trim().toUpperCase(),
        target_ssid: targetSsid.trim() || null,
        auth_configuration: authConfig.trim(),
        pmf_policy: pmfPolicy,
        pmf_evidence: pmfEvidence.trim(),
        client_device: clientDevice.trim(),
        baseline_connectivity: baselineConn.trim(),
        observed_outcome: observedOutcome.trim(),
        reconnect_latency_ms: reconnectLatency
          ? Number.parseInt(reconnectLatency, 10)
          : null,
        operator_notes: operatorNotes.trim() || null,
        created_by: user?.id ?? null,
      });

      if (insertErr) {
        setError(insertErr.message);
        return;
      }

      setTargetBssid("");
      setTargetSsid("");
      setPmfEvidence("");
      setClientDevice("");
      setObservedOutcome("");
      setReconnectLatency("");
      setOperatorNotes("");
      await loadLabTests();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Strict Boundary Notice */}
      <div className="border border-border bg-surface p-5 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="cad-label">SYS.05 // CONTROLLED WIRELESS RESILIENCE LAB</div>
            <h1 className="font-display text-xl font-semibold tracking-tight mt-1">
              AUTHORIZED PMF (IEEE 802.11w) RESILIENCE RECORDKEEPING
            </h1>
          </div>
          <ShieldAlert className="w-5 h-5 text-telemetry shrink-0" />
        </div>
        <p className="text-xs font-mono text-text-secondary leading-relaxed">
          ISOLATION POLICY: This module is strictly for documenting authorized
          resilience evaluations on owned equipment and consenting clients. It
          contains zero packet transmission or wireless disruption capability.
          Lab records are stored in an isolated <code className="text-text-primary">lab_tests</code>{" "}
          table and never contaminate passive wardriving intelligence metrics.
        </p>
        <div className="border border-border bg-bg p-3 text-xs font-mono text-text-secondary">
          <strong className="text-text-primary">IEEE 802.11w (PMF):</strong>{" "}
          Protected Management Frames cryptographically protect robust
          management frames (e.g. deauthentication/disassociation) after key
          negotiation. Policies: <strong>Disabled</strong> (unprotected),{" "}
          <strong>Optional</strong> (negotiated if client supports),{" "}
          <strong>Required</strong> (mandatory for association).
        </div>
      </div>

      {/* Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="border border-border bg-surface p-5 space-y-4"
      >
        <div className="cad-label">LOG AUTHORIZED LAB OBSERVATION</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field
            label="TARGET ROUTER BSSID *"
            value={targetBssid}
            onChange={setTargetBssid}
            placeholder="AA:BB:CC:DD:EE:FF"
            required
          />
          <Field
            label="TARGET SSID"
            value={targetSsid}
            onChange={setTargetSsid}
            placeholder="LAB-TEST-WLAN"
          />
          <Field
            label="AUTH CONFIGURATION *"
            value={authConfig}
            onChange={setAuthConfig}
            placeholder="WPA3-SAE / WPA2-PSK"
            required
          />
          <div>
            <label className="cad-label block mb-1.5">PMF POLICY *</label>
            <select
              value={pmfPolicy}
              onChange={(e) =>
                setPmfPolicy(
                  e.target.value as "Disabled" | "Optional" | "Required"
                )
              }
              className="w-full h-10 px-3 bg-bg border border-border text-xs font-mono text-text-primary"
            >
              <option value="Disabled">Disabled</option>
              <option value="Optional">Optional</option>
              <option value="Required">Required</option>
            </select>
          </div>
          <Field
            label="VERIFIED PMF EVIDENCE *"
            value={pmfEvidence}
            onChange={setPmfEvidence}
            placeholder="e.g. RSN Capabilities MFPC=1 MFPR=1 in assoc"
            required
          />
          <Field
            label="CONSENTING CLIENT DEVICE *"
            value={clientDevice}
            onChange={setClientDevice}
            placeholder="e.g. Lab Pixel 8 / Intel AX210"
            required
          />
          <Field
            label="BASELINE CONNECTIVITY *"
            value={baselineConn}
            onChange={setBaselineConn}
            required
          />
          <Field
            label="OBSERVED OUTCOME *"
            value={observedOutcome}
            onChange={setObservedOutcome}
            placeholder="e.g. Session maintained; unprotected frames ignored"
            required
          />
          <Field
            label="RECONNECT LATENCY (MS)"
            value={reconnectLatency}
            onChange={setReconnectLatency}
            placeholder="0"
            type="number"
          />
        </div>
        <div>
          <label className="cad-label block mb-1.5">OPERATOR NOTES</label>
          <textarea
            value={operatorNotes}
            onChange={(e) => setOperatorNotes(e.target.value)}
            rows={2}
            className="w-full p-3 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
            placeholder="Authorization ticket, testbed conditions, firmware version..."
          />
        </div>

        {error && (
          <div className="border border-exposure bg-exposure/10 p-3 text-xs font-mono text-exposure">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="h-10 px-4 bg-telemetry text-white font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{submitting ? "RECORDING..." : "RECORD LAB TEST"}</span>
        </button>
      </form>

      {/* Records Table */}
      <div className="border border-border bg-surface">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <span className="cad-label">ISOLATED LAB TEST RECORDS</span>
          <span className="font-mono text-[11px] text-text-muted">
            {records.length} ENTRIES
          </span>
        </div>
        {loading ? (
          <div className="p-6 text-center text-xs font-mono text-text-secondary">
            LOADING LAB RECORDS...
          </div>
        ) : records.length === 0 ? (
          <div className="p-6 text-center text-xs font-mono text-text-secondary">
            No resilience lab records logged in this workspace.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-border bg-bg text-text-secondary">
                  <th className="py-2.5 px-3 font-medium">BSSID</th>
                  <th className="py-2.5 px-3 font-medium">AUTH / PMF</th>
                  <th className="py-2.5 px-3 font-medium">CLIENT</th>
                  <th className="py-2.5 px-3 font-medium">PMF EVIDENCE</th>
                  <th className="py-2.5 px-3 font-medium">OUTCOME</th>
                  <th className="py-2.5 px-3 font-medium text-right">LATENCY</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id} className="border-b border-border-subtle">
                    <td className="py-2.5 px-3 text-text-primary">{r.target_bssid}</td>
                    <td className="py-2.5 px-3">
                      {r.auth_configuration} · {r.pmf_policy}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary">{r.client_device}</td>
                    <td className="py-2.5 px-3 text-text-secondary max-w-xs truncate">
                      {r.pmf_evidence}
                    </td>
                    <td className="py-2.5 px-3">{r.observed_outcome}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {r.reconnect_latency_ms !== null
                        ? `${r.reconnect_latency_ms} ms`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  required = false,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <div>
      <label className="cad-label block mb-1.5">{label}</label>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 px-3 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
      />
    </div>
  );
}
