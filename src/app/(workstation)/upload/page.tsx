"use client";

import * as React from "react";
import {
  Upload,
  FileCheck2,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Play,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import {
  ingestGhostEspCsv,
  ingestGhostEspCsvLocal,
  type IngestReceipt,
} from "@/lib/pipeline/ingest-service";
import { getLocalImportFiles } from "@/lib/local/local-store";
import type { ImportFileRecord, IngestionStage } from "@/types/intel";

const STAGES: IngestionStage[] = [
  "uploading",
  "validating",
  "parsing",
  "normalizing",
  "deduplicating",
  "classifying",
  "persisting",
  "completed",
];

interface FileQueueItem {
  id: string;
  file: File;
  stage: IngestionStage;
  error?: string;
  receipt?: IngestReceipt;
}

export default function UploadPage() {
  const { workspace, surveys, isSupabaseConfigured, isLocalMode, refreshWorkspace } =
    useWorkspace();
  const [isDragging, setIsDragging] = React.useState(false);
  const [surveyMode, setSurveyMode] = React.useState<"new" | "existing">("new");
  const [newSurveyName, setNewSurveyName] = React.useState("");
  const [existingSurveyId, setExistingSurveyId] = React.useState("");
  const [queue, setQueue] = React.useState<FileQueueItem[]>([]);
  const [history, setHistory] = React.useState<ImportFileRecord[]>([]);
  const [expandedReceiptId, setExpandedReceiptId] = React.useState<string | null>(
    null
  );
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const loadHistory = React.useCallback(async () => {
    if (isLocalMode) {
      const localHistory = await getLocalImportFiles();
      setHistory(localHistory.slice(0, 20));
      return;
    }
    if (!workspace) return;
    const supabase = createClient();
    if (!supabase) return;
    const { data } = await supabase
      .from("import_files")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false })
      .limit(20);
    setHistory((data as ImportFileRecord[]) ?? []);
  }, [workspace, isLocalMode]);

  React.useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const processFiles = async (files: FileList | File[]) => {
    const csvFiles = Array.from(files).filter((f) =>
      f.name.toLowerCase().endsWith(".csv")
    );
    if (csvFiles.length === 0) return;

    if (isLocalMode) {
      const stamp = Date.now();
      const items: FileQueueItem[] = csvFiles.map((file, idx) => ({
        id: `${file.name}-${file.size}-${stamp}-${idx}`,
        file,
        stage: "uploading",
      }));

      setQueue((prev) => [...items, ...prev]);

      for (const item of items) {
        try {
          const receipt = await ingestGhostEspCsvLocal({
            file: item.file,
            surveyName:
              surveyMode === "new" && newSurveyName.trim()
                ? newSurveyName.trim()
                : undefined,
            existingSurveyId:
              surveyMode === "existing" && existingSurveyId
                ? existingSurveyId
                : undefined,
            onStageChange: (stage) => {
              setQueue((prev) =>
                prev.map((q) => (q.id === item.id ? { ...q, stage } : q))
              );
            },
          });

          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, stage: "completed", receipt } : q
            )
          );
          setExpandedReceiptId(item.id);
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Ingestion failed";
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, stage: "failed", error: message } : q
            )
          );
        }
      }

      await refreshWorkspace();
      await loadHistory();
      return;
    }

    const supabase = createClient();
    if (!supabase || !workspace) {
      setQueue((prev) => [
        ...csvFiles.map((file) => ({
          id: `${file.name}-${Date.now()}`,
          file,
          stage: "failed" as IngestionStage,
          error: !isSupabaseConfigured
            ? "Supabase is not configured. Configure .env.local to persist captures."
            : "Sign in to an active workspace before ingesting telemetry.",
        })),
        ...prev,
      ]);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const stamp = Date.now();
    const items: FileQueueItem[] = csvFiles.map((file, idx) => ({
      id: `${file.name}-${file.size}-${stamp}-${idx}`,
      file,
      stage: "uploading",
    }));

    setQueue((prev) => [...items, ...prev]);

    for (const item of items) {
      try {
        const receipt = await ingestGhostEspCsv({
          supabase,
          workspaceId: workspace.id,
          userId: user.id,
          file: item.file,
          surveyName:
            surveyMode === "new" && newSurveyName.trim()
              ? newSurveyName.trim()
              : undefined,
          existingSurveyId:
            surveyMode === "existing" && existingSurveyId
              ? existingSurveyId
              : undefined,
          onStageChange: (stage) => {
            setQueue((prev) =>
              prev.map((q) => (q.id === item.id ? { ...q, stage } : q))
            );
          },
        });

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, stage: "completed", receipt } : q
          )
        );
        setExpandedReceiptId(item.id);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Ingestion failed";
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, stage: "failed", error: message } : q
          )
        );
      }
    }

    await refreshWorkspace();
    await loadHistory();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void processFiles(e.dataTransfer.files);
    }
  };

  const [sampleNotice, setSampleNotice] = React.useState<string | null>(null);

  const handleLoadSampleScan = async () => {
    setSampleNotice(null);
    const sampleCsv = [
      "WigleWifi-1.4,appRelease=1.0,model=GhostESP,release=1.0,device=ESP32,display=none,board=esp32,brand=GhostESP",
      "MAC,SSID,AuthMode,FirstSeen,Channel,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type",
      "AA:11:22:33:44:01,PSCMR-Main-WiFi,[WPA2-PSK-CCMP][ESS],2026-12-10 10:01:00,6,-46,16.523721,80.613615,24,6,WIFI",
      "AA:11:22:33:44:02,Guest-Open-Hotspot,[ESS][OPEN],2026-12-10 10:02:10,1,-56,16.523550,80.613150,24,8,WIFI",
      "AA:11:22:33:44:03,Library-OWE-Public,[OWE][ESS],2026-12-10 10:03:20,11,-61,16.523880,80.613820,24,10,WIFI",
      "AA:11:22:33:44:04,PSCMR-CSE-Lab,[WPA2-PSK-CCMP][WPA3-SAE][ESS],2026-12-10 10:04:05,36,-51,16.524050,80.613550,25,5,WIFI",
      "AA:11:22:33:44:05,Canteen-Free-WiFi,[OPEN],2026-12-10 10:05:15,6,-68,16.523320,80.613780,23,12,WIFI",
      "AA:11:22:33:44:06,Lab-IoT-Legacy,[WPA-PSK-TKIP][ESS],2026-12-10 10:06:00,1,-72,16.523620,80.612650,24,9,WIFI",
      "AA:11:22:33:44:07,,[WPA2-PSK-CCMP][ESS],2026-12-10 10:06:45,11,-78,16.523900,80.612900,24,11,WIFI",
      "AA:11:22:33:44:01,PSCMR-Main-WiFi,[WPA2-PSK-CCMP][ESS],2026-12-10 10:08:00,6,-43,16.523740,80.613660,24,5,WIFI",
      "AA:11:22:33:44:08,PSCMR-Main-WiFi,[WPA2-PSK-CCMP][ESS],2026-12-10 10:09:15,11,-59,16.523420,80.613350,24,7,WIFI",
    ].join("\n");
    const demoFile = new File([sampleCsv], "sample-campus-scan.csv", {
      type: "text/csv",
    });

    if (isLocalMode) {
      const existing = await getLocalImportFiles();
      const buffer = await demoFile.arrayBuffer();
      const hashBuf = await crypto.subtle.digest("SHA-256", buffer);
      const hashHex = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const dup = existing.find((f) => f.sha256 === hashHex);
      if (dup) {
        setSampleNotice(
          `Sample scan is already loaded (${dup.filename}). You can explore it in Dashboard, Map, or Networks.`
        );
        return;
      }
    }

    void processFiles([demoFile]);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="border border-border bg-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="cad-label">CSV SCAN UPLOAD</div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight mt-1">
            {history.length === 0 && queue.length === 0
              ? "Upload a Wi-Fi Scan CSV to Get Started"
              : "Upload More Wi-Fi Scan Files"}
          </h1>
          <p className="text-xs font-mono text-text-secondary mt-1">
            Works with GhostESP &amp; WiGLE CSV exports. Duplicate files are
            automatically skipped.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleLoadSampleScan}
            className="h-9 px-3 border border-telemetry bg-telemetry/10 text-telemetry text-xs font-mono uppercase inline-flex items-center gap-1.5 hover:bg-telemetry/20"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Load Sample Scan</span>
          </button>
          <div className="flex items-center gap-2 text-xs font-mono text-text-secondary border border-border bg-bg px-3 py-2">
            <Database className="w-3.5 h-3.5 text-telemetry" />
            <span>
              SOURCE: {isLocalMode ? "LOCAL INDEXEDDB" : "SUPABASE POSTGRESQL"}
            </span>
          </div>
        </div>
      </div>

      {sampleNotice && (
        <div className="border border-protected bg-protected/10 px-4 py-2.5 text-xs font-mono text-protected flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{sampleNotice}</span>
        </div>
      )}

      {/* Survey Assignment Bar */}
      <div className="border border-border bg-surface p-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <span className="cad-label block mb-1.5">SURVEY ASSIGNMENT</span>
          <div className="grid grid-cols-2 border border-border bg-bg">
            <button
              type="button"
              onClick={() => setSurveyMode("new")}
              className={`h-10 text-xs font-mono uppercase ${
                surveyMode === "new"
                  ? "bg-surface-muted text-text-primary border-r border-border"
                  : "text-text-secondary border-r border-border"
              }`}
            >
              New Survey
            </button>
            <button
              type="button"
              onClick={() => {
                setSurveyMode("existing");
                if (!existingSurveyId && surveys.length > 0) {
                  setExistingSurveyId(surveys[0].id);
                }
              }}
              className={`h-10 text-xs font-mono uppercase ${
                surveyMode === "existing"
                  ? "bg-surface-muted text-text-primary"
                  : "text-text-secondary"
              }`}
            >
              Existing Survey
            </button>
          </div>
        </div>

        <div className="md:col-span-2">
          {surveyMode === "new" ? (
            <>
              <label htmlFor="surveyName" className="cad-label block mb-1.5">
                NEW SURVEY IDENTIFIER (OPTIONAL — DEFAULTS TO FILENAME)
              </label>
              <input
                id="surveyName"
                type="text"
                value={newSurveyName}
                onChange={(e) => setNewSurveyName(e.target.value)}
                placeholder="e.g. SECTOR-04 PERIMETER WALK"
                className="w-full h-10 px-3 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
              />
            </>
          ) : (
            <>
              <label htmlFor="existingSurvey" className="cad-label block mb-1.5">
                TARGET SURVEY
              </label>
              <select
                id="existingSurvey"
                value={existingSurveyId}
                onChange={(e) => setExistingSurveyId(e.target.value)}
                className="w-full h-10 px-3 bg-bg border border-border text-xs font-mono text-text-primary focus:outline-none focus:border-telemetry"
              >
                <option value="">Select a survey...</option>
                {surveys.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            fileInputRef.current?.click();
          }
        }}
        className={`border-2 border-dashed p-10 sm:p-14 text-center cursor-pointer transition-colors ${
          isDragging
            ? "border-telemetry bg-telemetry/5"
            : "border-border bg-surface hover:border-text-muted"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
        <div className="w-12 h-12 mx-auto border border-border bg-bg flex items-center justify-center mb-4">
          <Upload className="w-5 h-5 text-telemetry" />
        </div>
        <div className="font-display text-base font-medium text-text-primary">
          Drop GhostESP Companion CSV files here or click to browse
        </div>
        <p className="text-xs font-mono text-text-secondary mt-2 max-w-xl mx-auto">
          Accepted columns: MAC/BSSID, SSID, AuthMode, FirstSeen/Timestamp,
          Channel, Frequency, RSSI, CurrentLatitude/Latitude,
          CurrentLongitude/Longitude, AltitudeMeters, AccuracyMeters, RCOIs,
          MfgrId, Type.
        </p>
      </div>

      {/* Active Queue & Receipts */}
      {queue.length > 0 && (
        <div className="space-y-3">
          <div className="cad-label">ACTIVE INGESTION QUEUE ({queue.length})</div>
          {queue.map((item) => {
            const isExpanded = expandedReceiptId === item.id;
            return (
              <div key={item.id} className="border border-border bg-surface p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.stage === "completed" ? (
                      <CheckCircle2 className="w-4 h-4 text-protected shrink-0" />
                    ) : item.stage === "failed" ? (
                      <XCircle className="w-4 h-4 text-exposure shrink-0" />
                    ) : (
                      <FileCheck2 className="w-4 h-4 text-telemetry shrink-0 animate-pulse" />
                    )}
                    <span className="font-mono text-xs font-medium truncate">
                      {item.file.name}
                    </span>
                    <span className="font-mono text-[11px] text-text-muted tabular-nums">
                      ({(item.file.size / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                  <span className="cad-label text-telemetry">
                    STAGE: {item.stage.toUpperCase()}
                  </span>
                </div>

                {/* Stage progress bar */}
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-1">
                  {STAGES.map((stage) => {
                    const currentIdx = STAGES.indexOf(item.stage);
                    const stageIdx = STAGES.indexOf(stage);
                    const isDone =
                      item.stage === "completed" ||
                      (currentIdx >= stageIdx && item.stage !== "failed");
                    return (
                      <div key={stage} className="space-y-1">
                        <div
                          className={`h-1 ${
                            item.stage === "failed"
                              ? "bg-exposure/50"
                              : isDone
                              ? "bg-telemetry"
                              : "bg-border"
                          }`}
                        />
                        <div className="font-mono text-[9px] text-text-muted uppercase truncate">
                          {stage}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {item.error && (
                  <div className="border border-exposure bg-exposure/10 p-3 text-xs font-mono text-exposure">
                    {item.error}
                  </div>
                )}

                {item.receipt && (
                  <div className="border-t border-border pt-3 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                      <ReceiptStat label="TOTAL ROWS" value={item.receipt.totalRows} />
                      <ReceiptStat label="VALID OBS" value={item.receipt.validObservations} />
                      <ReceiptStat label="UNIQUE BSSIDS" value={item.receipt.uniqueBssidsIndexed} />
                      <ReceiptStat label="NEW BSSIDS" value={item.receipt.newBssidsCount} accent />
                      <ReceiptStat label="GPS PLOTTED" value={item.receipt.gpsObservationsCount} />
                      <ReceiptStat label="REJECTED" value={item.receipt.invalidRowsDropped} />
                      <ReceiptStat label="DUPLICATES" value={item.receipt.duplicateObservations} />
                      <ReceiptStat label="WARNINGS" value={item.receipt.warningsCount} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-text-secondary">
                      <span>SHA-256: {item.receipt.sha256.slice(0, 24)}...</span>
                      {(item.receipt.rejectedRows.length > 0 ||
                        item.receipt.warnings.length > 0) && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReceiptId(isExpanded ? null : item.id)
                          }
                          className="flex items-center gap-1 text-telemetry hover:underline"
                        >
                          <span>
                            {isExpanded ? "Hide" : "Inspect"} Diagnostics (
                            {item.receipt.rejectedRows.length} rejected,{" "}
                            {item.receipt.warnings.length} warnings)
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="bg-bg border border-border p-3 space-y-2 max-h-60 overflow-y-auto text-xs font-mono">
                        {item.receipt.rejectedRows.map((r) => (
                          <div key={`rej-${r.rowNumber}`} className="text-exposure">
                            [ROW {r.rowNumber}] REJECTED: {r.reason}
                          </div>
                        ))}
                        {item.receipt.warnings.slice(0, 50).map((w, idx) => (
                          <div key={`warn-${idx}`} className="text-unknown flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>
                              [ROW {w.rowNumber}] {w.code}: {w.message}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Capture History */}
      <div className="border border-border bg-surface">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <span className="cad-label">PERSISTED CAPTURE HISTORY</span>
          <span className="font-mono text-[11px] text-text-muted tabular-nums">
            {history.length} FILES
          </span>
        </div>
        {history.length === 0 ? (
          <div className="p-8 text-center text-xs font-mono text-text-secondary">
            No capture files persisted in this workspace yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-border bg-bg text-text-secondary">
                  <th className="py-2.5 px-3 font-medium">FILENAME</th>
                  <th className="py-2.5 px-3 font-medium">STATUS</th>
                  <th className="py-2.5 px-3 font-medium text-right">VALID</th>
                  <th className="py-2.5 px-3 font-medium text-right">BSSIDS</th>
                  <th className="py-2.5 px-3 font-medium text-right">NEW</th>
                  <th className="py-2.5 px-3 font-medium text-right">WARNINGS</th>
                  <th className="py-2.5 px-3 font-medium">IMPORTED AT</th>
                </tr>
              </thead>
              <tbody>
                {history.map((file) => (
                  <tr
                    key={file.id}
                    className="border-b border-border-subtle hover:bg-surface-muted/40"
                  >
                    <td className="py-2.5 px-3 text-text-primary">{file.filename}</td>
                    <td className="py-2.5 px-3 uppercase">
                      <span
                        className={
                          file.status === "completed"
                            ? "text-protected"
                            : file.status === "failed"
                            ? "text-exposure"
                            : "text-telemetry"
                        }
                      >
                        {file.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {file.valid_rows}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {file.unique_bssids_indexed}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-telemetry">
                      {file.new_bssids_count}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {file.warnings_count}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary tabular-nums">
                      {new Date(file.created_at).toLocaleString()}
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

function ReceiptStat({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: number;
  accent?: boolean;
}) {
  return (
    <div className="border border-border bg-bg p-2.5">
      <div className="cad-label">{label}</div>
      <div
        className={`font-mono text-base font-semibold tabular-nums mt-0.5 ${
          accent ? "text-telemetry" : "text-text-primary"
        }`}
      >
        {value.toLocaleString()}
      </div>
    </div>
  );
}
