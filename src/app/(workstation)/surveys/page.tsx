"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { useTelemetryData } from "@/lib/queries/useTelemetryData";
import { deleteSurveyLocal } from "@/lib/pipeline/ingest-service";

export default function SurveysPage() {
  const {
    surveys,
    selectedSurveyId,
    setSelectedSurveyId,
    isLocalMode,
    refreshWorkspace,
  } = useWorkspace();
  const { observations, importFiles, reload } = useTelemetryData();
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const surveyStats = React.useMemo(() => {
    return surveys.map((survey) => {
      const surveyFiles = importFiles.filter((f) => f.survey_id === survey.id);
      const surveyObs = observations.filter((o) => o.survey_id === survey.id);
      const uniqueBssids = new Set(surveyObs.map((o) => o.bssid));
      const gpsCount = surveyObs.filter((o) => o.has_valid_gps).length;
      const openCount = new Set(
        surveyObs
          .filter((o) => o.auth_classification === "OPEN")
          .map((o) => o.bssid)
      ).size;

      return {
        survey,
        files: surveyFiles,
        obsCount: surveyObs.length,
        uniqueBssids: uniqueBssids.size,
        gpsCount,
        openCount,
      };
    });
  }, [surveys, importFiles, observations]);

  const handleDeleteSurvey = async (surveyId: string) => {
    setDeletingId(surveyId);
    try {
      await deleteSurveyLocal(surveyId);
      if (selectedSurveyId === surveyId) {
        setSelectedSurveyId("all");
      }
      setConfirmDeleteId(null);
      await refreshWorkspace();
      await reload();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="border border-border bg-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="cad-label">SURVEY OPERATIONS</div>
          <h1 className="font-display text-xl font-semibold tracking-tight mt-0.5">
            Scan Sessions &amp; Capture Batches
          </h1>
          <p className="text-xs font-mono text-text-secondary mt-1">
            Repeated observations across independent surveys are preserved.
            Select a survey to scope the entire workstation.
          </p>
        </div>
        {selectedSurveyId !== "all" && (
          <button
            type="button"
            onClick={() => setSelectedSurveyId("all")}
            className="h-9 px-3 border border-telemetry text-telemetry font-mono text-xs uppercase"
          >
            Clear Survey Filter
          </button>
        )}
      </div>

      {surveyStats.length === 0 ? (
        <div className="border border-border bg-surface p-8 text-center text-xs font-mono text-text-secondary">
          No surveys recorded yet. Upload a GhostESP or WiGLE CSV to initialize
          a survey session.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {surveyStats.map(
            ({ survey, files, obsCount, uniqueBssids, gpsCount, openCount }) => {
              const isSelected = selectedSurveyId === survey.id;
              const isConfirming = confirmDeleteId === survey.id;
              return (
                <div
                  key={survey.id}
                  className={`border bg-surface p-4 flex flex-col justify-between gap-4 ${
                    isSelected ? "border-telemetry" : "border-border"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="cad-label">SURVEY SESSION</div>
                        <h2 className="font-display text-base font-semibold mt-0.5 truncate">
                          {survey.name}
                        </h2>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSurveyId(isSelected ? "all" : survey.id)
                          }
                          className={`h-8 px-2.5 border text-[10px] font-mono uppercase ${
                            isSelected
                              ? "border-telemetry bg-telemetry text-white"
                              : "border-border bg-bg text-text-secondary hover:text-text-primary"
                          }`}
                        >
                          {isSelected ? "ACTIVE FILTER" : "FILTER WORKSPACE"}
                        </button>
                        {isLocalMode && (
                          isConfirming ? (
                            <button
                              type="button"
                              disabled={deletingId === survey.id}
                              onClick={() => void handleDeleteSurvey(survey.id)}
                              className="h-8 px-2.5 border border-exposure bg-exposure text-white text-[10px] font-mono uppercase"
                            >
                              {deletingId === survey.id ? "..." : "CONFIRM"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(survey.id)}
                              className="h-8 w-8 border border-border bg-bg text-text-secondary hover:text-exposure hover:border-exposure flex items-center justify-center"
                              title="Delete survey session"
                              aria-label={`Delete survey ${survey.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 mt-4">
                      <MiniStat label="OBS" value={obsCount} />
                      <MiniStat label="BSSIDS" value={uniqueBssids} />
                      <MiniStat label="GPS FIX" value={gpsCount} />
                      <MiniStat label="OPEN" value={openCount} alert={openCount > 0} />
                    </div>
                  </div>

                  <div className="border-t border-border-subtle pt-3 text-[11px] font-mono text-text-secondary space-y-1">
                    <div className="truncate" title={files.map((f) => f.filename).join(", ")}>
                      SOURCE FILES:{" "}
                      {files.length > 0
                        ? files.map((f) => f.filename).join(", ")
                        : "—"}
                    </div>
                    <div>
                      CREATED: {new Date(survey.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>
      )}
    </div>
  );
}

function MiniStat({
  label,
  value,
  alert = false,
}: {
  label: string;
  value: number;
  alert?: boolean;
}) {
  return (
    <div className="border border-border bg-bg p-2">
      <div className="cad-label">{label}</div>
      <div
        className={`font-mono text-sm font-semibold tabular-nums mt-0.5 ${
          alert ? "text-exposure" : "text-text-primary"
        }`}
      >
        {value}
      </div>
    </div>
  );
}
