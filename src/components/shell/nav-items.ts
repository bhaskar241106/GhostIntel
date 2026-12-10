import {
  Activity,
  Upload,
  Compass,
  Radio,
  Layers,
  ShieldAlert,
  FileText,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  code: string;
  label: string;
  shortLabel: string;
  href: string;
  icon: LucideIcon;
  sysTag: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    code: "01",
    label: "Command Center",
    shortLabel: "Command",
    href: "/dashboard",
    icon: Activity,
    sysTag: "SYS.00 // OVERVIEW",
  },
  {
    code: "02",
    label: "Capture Ingestion",
    shortLabel: "Ingest",
    href: "/upload",
    icon: Upload,
    sysTag: "SYS.01 // CAPTURE INGESTION",
  },
  {
    code: "03",
    label: "RF Spatial Field",
    shortLabel: "RF Field",
    href: "/map",
    icon: Compass,
    sysTag: "SYS.02 // RF SPATIAL FIELD",
  },
  {
    code: "04",
    label: "Network Intelligence",
    shortLabel: "Networks",
    href: "/networks",
    icon: Radio,
    sysTag: "SYS.03 // NETWORK INTELLIGENCE",
  },
  {
    code: "05",
    label: "Survey Operations",
    shortLabel: "Surveys",
    href: "/surveys",
    icon: Layers,
    sysTag: "SYS.04 // SURVEY HISTORY",
  },
  {
    code: "06",
    label: "Resilience Laboratory",
    shortLabel: "Lab",
    href: "/resilience-lab",
    icon: ShieldAlert,
    sysTag: "SYS.05 // RESILIENCE LAB",
  },
  {
    code: "07",
    label: "Intelligence Reports",
    shortLabel: "Reports",
    href: "/reports",
    icon: FileText,
    sysTag: "SYS.06 // INTELLIGENCE REPORTS",
  },
  {
    code: "08",
    label: "System Settings",
    shortLabel: "Settings",
    href: "/settings",
    icon: Settings,
    sysTag: "SYS.07 // SYSTEM CONFIG",
  },
];
