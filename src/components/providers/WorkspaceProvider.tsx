"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Survey, Workspace } from "@/types/intel";

interface WorkspaceContextValue {
  workspace: Workspace | null;
  surveys: Survey[];
  selectedSurveyId: string;
  setSelectedSurveyId: (id: string) => void;
  userEmail: string | null;
  isSupabaseConfigured: boolean;
  isLoading: boolean;
  refreshWorkspace: () => Promise<void>;
}

const WorkspaceContext = React.createContext<WorkspaceContextValue>({
  workspace: null,
  surveys: [],
  selectedSurveyId: "all",
  setSelectedSurveyId: () => {},
  userEmail: null,
  isSupabaseConfigured: false,
  isLoading: true,
  refreshWorkspace: async () => {},
});

export function useWorkspace() {
  return React.useContext(WorkspaceContext);
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isConfigured } = getSupabaseEnv();
  const [workspace, setWorkspace] = React.useState<Workspace | null>(null);
  const [surveys, setSurveys] = React.useState<Survey[]>([]);
  const [selectedSurveyId, setSelectedSurveyId] = React.useState<string>("all");
  const [userEmail, setUserEmail] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const refreshWorkspace = React.useCallback(async () => {
    if (!isConfigured) {
      setIsLoading(false);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      setUserEmail(user?.email ?? null);

      if (!user) {
        setWorkspace(null);
        setSurveys([]);
        setIsLoading(false);
        return;
      }

      const { data: memberships } = await supabase
        .from("workspace_members")
        .select("workspace_id, workspaces(id, name, slug, created_by, created_at)")
        .eq("user_id", user.id)
        .limit(1);

      const wsRecord = memberships?.[0]?.workspaces as unknown as Workspace | undefined;
      if (wsRecord) {
        setWorkspace(wsRecord);
        const { data: surveyRows } = await supabase
          .from("surveys")
          .select("*")
          .eq("workspace_id", wsRecord.id)
          .order("created_at", { ascending: false });

        setSurveys((surveyRows as Survey[]) ?? []);
      }
    } finally {
      setIsLoading(false);
    }
  }, [isConfigured]);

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
        isLoading,
        refreshWorkspace,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}
