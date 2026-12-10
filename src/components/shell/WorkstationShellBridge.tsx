"use client";

import * as React from "react";
import { AppShell } from "@/components/shell/AppShell";
import {
  WorkspaceProvider,
  useWorkspace,
} from "@/components/providers/WorkspaceProvider";

function ShellInner({ children }: { children: React.ReactNode }) {
  const { workspace, surveys, selectedSurveyId, setSelectedSurveyId, userEmail } =
    useWorkspace();

  return (
    <AppShell
      workspaceName={workspace?.name ?? "Primary Recon Workspace"}
      userEmail={userEmail}
      surveys={surveys}
      selectedSurveyId={selectedSurveyId}
      onSelectSurvey={setSelectedSurveyId}
    >
      {children}
    </AppShell>
  );
}

export function WorkstationShellBridge({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceProvider>
      <ShellInner>{children}</ShellInner>
    </WorkspaceProvider>
  );
}
