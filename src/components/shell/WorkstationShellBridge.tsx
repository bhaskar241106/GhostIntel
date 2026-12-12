"use client";

import * as React from "react";
import { AppShell } from "@/components/shell/AppShell";
import {
  WorkspaceProvider,
  useWorkspace,
} from "@/components/providers/WorkspaceProvider";

import { getLocalTelemetry } from "@/lib/local/local-store";

function ShellInner({ children }: { children: React.ReactNode }) {
  const {
    workspace,
    surveys,
    selectedSurveyId,
    setSelectedSurveyId,
    userEmail,
    isLocalMode,
  } = useWorkspace();

  const [alertsCount, setAlertsCount] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    getLocalTelemetry(selectedSurveyId)
      .then((res) => {
        if (!active) return;
        const count = res.accessPoints.filter(
          (ap) => ap.auth_classification === "OPEN" || ap.deprecated_crypto
        ).length;
        setAlertsCount(count);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedSurveyId, surveys]);

  return (
    <AppShell
      workspaceName={workspace?.name ?? "Local Recon Workspace"}
      userEmail={userEmail}
      surveys={surveys}
      selectedSurveyId={selectedSurveyId}
      onSelectSurvey={setSelectedSurveyId}
      systemAlertsCount={alertsCount}
      isLocalMode={isLocalMode}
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
