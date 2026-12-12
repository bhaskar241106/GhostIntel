"use client";

import * as React from "react";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { getLocalSurveys, LOCAL_WORKSPACE } from "@/lib/local/local-store";
import type { Survey, Workspace } from "@/types/intel";

interface WorkspaceContextValue {
  workspace: Workspace | null;
  surveys: Survey[];
  selectedSurveyId: string;
  setSelectedSurveyId: (id: string) => void;
  userEmail: string | null;
  isSupabaseConfigured: boolean;
  isLocalMode: boolean;
  isLoading: boolean;
  refreshWorkspace: () => Promise<void>;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue>({
  workspace: LOCAL_WORKSPACE,
  surveys: [],
  selectedSurveyId: "all",
  setSelectedSurveyId: () => {},
  userEmail: "LOCAL OPERATOR",
  isSupabaseConfigured: false,
  isLocalMode: true,
  isLoading: true,
  refreshWorkspace: async () => {},
});

export function useWorkspace() {
  return React.useContext(WorkspaceContext);
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isConfigured } = getSupabaseEnv();
  const [workspace] = React.useState<Workspace | null>(LOCAL_WORKSPACE);
  const [surveys, setSurveys] = React.useState<Survey[]>([]);
  const [selectedSurveyId, setSelectedSurveyId] = React.useState<string>("all");
  const [userEmail] = React.useState<string | null>("Local IndexedDB");
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const refreshWorkspace = React.useCallback(async () => {
    try {
      const localSurveys = await getLocalSurveys();
      setSurveys(localSurveys);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        surveys,
        selectedSurveyId,
        setSelectedSurveyId,
        userEmail,
        isSupabaseConfigured: isConfigured,
        isLocalMode: true,
        isLoading,
        refreshWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}
