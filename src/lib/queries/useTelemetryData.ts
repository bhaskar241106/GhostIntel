"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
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
  const { workspace, selectedSurveyId, isSupabaseConfigured } = useWorkspace();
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

    setIsLoading(true);
    setError(null);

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

      // If filtering by survey, scope accessPoints to BSSIDs observed in that survey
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
  }, [workspace, selectedSurveyId, isSupabaseConfigured]);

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
