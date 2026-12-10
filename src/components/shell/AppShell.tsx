"use client";

import * as React from "react";
import { Sidebar } from "./Sidebar";
import { TopCommandBar } from "./TopCommandBar";
import { MobileNav } from "./MobileNav";
import type { Survey } from "@/types/intel";

interface AppShellProps {
  children: React.ReactNode;
  workspaceName?: string;
  userEmail?: string | null;
  surveys?: Survey[];
  selectedSurveyId?: string;
  onSelectSurvey?: (surveyId: string) => void;
  systemAlertsCount?: number;
  isLocalMode?: boolean;
}

export function AppShell({
  children,
  workspaceName = "Primary Recon Workspace",
  userEmail = null,
  surveys = [],
  selectedSurveyId = "all",
  onSelectSurvey,
  systemAlertsCount = 0,
  isLocalMode = false,
}: AppShellProps) {
  return (
    <div className="min-h-screen flex bg-bg text-text-primary">
      <Sidebar workspaceName={workspaceName} userEmail={userEmail} />
      <div className="flex-1 flex flex-col min-w-0 pb-14 lg:pb-0">
        <TopCommandBar
          workspaceName={workspaceName}
          surveys={surveys}
          selectedSurveyId={selectedSurveyId}
          onSelectSurvey={onSelectSurvey}
          userEmail={userEmail}
          systemAlertsCount={systemAlertsCount}
          isLocalMode={isLocalMode}
        />
        <main className="flex-1 p-3 sm:p-5 lg:p-6 cad-grid-bg">{children}</main>
      </div>
      <MobileNav />
    </div>
  );
}
