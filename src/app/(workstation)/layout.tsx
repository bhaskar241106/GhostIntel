import { WorkstationShellBridge } from "@/components/shell/WorkstationShellBridge";

export default function WorkstationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <WorkstationShellBridge>{children}</WorkstationShellBridge>;
}
