"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { getLocalTelemetry } from "@/lib/local/local-store";
import type {
  AccessPointRecord,
  ImportFileRecord,
  ObservationRecord,
} from "@/types/intel";

export interface TelemetryDataset {
  accessPoints: AccessPointRecord[];
  observations: ObservationRecord[];
  importFiles: ImportFileRecord[];
  isLoading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

export function useTelemetryData(): TelemetryDataset {
  const { workspace, selectedSurveyId, isSupabaseConfigured, isLocalMode } =
    useWorkspace();
  const [accessPoints, setAccessPoints] = React.useState<AccessPointRecord[]>(
    []
  );
  const [observations, setObservations] = React.useState<ObservationRecord[]>(
    []
  );
  const [importFiles, setImportFiles] = React.useState<ImportFileRecord[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);

    if (isLocalMode) {
      try {
        const local = await getLocalTelemetry(selectedSurveyId);
        setAccessPoints(local.accessPoints);
        setObservations(local.observations);
        setImportFiles(local.importFiles);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load telemetry");
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (!isSupabaseConfigured || !workspace) {
      setAccessPoints([]);
      setObservations([]);
      setImportFiles([]);
      setIsLoading(false);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    try {
      let obsQuery = supabase
        .from("observations")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("observed_at", { ascending: false })
        .limit(5000);

      let impQuery = supabase
        .from("import_files")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (selectedSurveyId !== "all") {
        obsQuery = obsQuery.eq("survey_id", selectedSurveyId);
        impQuery = impQuery.eq("survey_id", selectedSurveyId);
      }

      const [obsRes, impRes, apRes] = await Promise.all([
        obsQuery,
        impQuery,
        supabase
          .from("access_points")
          .select("*")
          .eq("workspace_id", workspace.id)
          .order("last_seen", { ascending: false })
          .limit(3000),
      ]);

      if (obsRes.error) throw new Error(obsRes.error.message);
      if (impRes.error) throw new Error(impRes.error.message);
      if (apRes.error) throw new Error(apRes.error.message);

      const obsList = (obsRes.data as ObservationRecord[]) ?? [];
      const allAps = (apRes.data as AccessPointRecord[]) ?? [];

      let scopedAps = allAps;
      if (selectedSurveyId !== "all") {
        const surveyBssids = new Set(obsList.map((o) => o.bssid));
        scopedAps = allAps.filter((ap) => surveyBssids.has(ap.bssid));
      }

      setObservations(obsList);
      setImportFiles((impRes.data as ImportFileRecord[]) ?? []);
      setAccessPoints(scopedAps);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load telemetry");
    } finally {
      setIsLoading(false);
    }
  }, [workspace, selectedSurveyId, isSupabaseConfigured, isLocalMode]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  return {
    accessPoints,
    observations,
    importFiles,
    isLoading,
    error,
    reload,
  };
}
