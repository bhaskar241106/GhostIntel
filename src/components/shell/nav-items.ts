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
    label: "Overview",
    shortLabel: "Overview",
    href: "/dashboard",
    icon: Activity,
    sysTag: "OVERVIEW // COMMAND CENTER",
  },
  {
    code: "02",
    label: "Upload Scan",
    shortLabel: "Upload",
    href: "/upload",
    icon: Upload,
    sysTag: "UPLOAD // CSV SCAN IMPORTER",
  },
  {
    code: "03",
    label: "Map & Geofence",
    shortLabel: "Map",
    href: "/map",
    icon: Compass,
    sysTag: "MAP // GEOFENCE & HEATMAP",
  },
  {
    code: "04",
    label: "Wi-Fi Networks",
    shortLabel: "Networks",
    href: "/networks",
    icon: Radio,
    sysTag: "NETWORKS // SECURITY LIST",
  },
  {
    code: "05",
    label: "Scan Sessions",
    shortLabel: "Sessions",
    href: "/surveys",
    icon: Layers,
    sysTag: "SESSIONS // SURVEY HISTORY",
  },
  {
    code: "06",
    label: "Security Lab",
    shortLabel: "Lab",
    href: "/resilience-lab",
    icon: ShieldAlert,
    sysTag: "LAB // PMF RESILIENCE NOTES",
  },
  {
    code: "07",
    label: "Reports",
    shortLabel: "Reports",
    href: "/reports",
    icon: FileText,
    sysTag: "REPORTS // EXPORT & SUMMARY",
  },
  {
    code: "08",
    label: "Settings",
    shortLabel: "Settings",
    href: "/settings",
    icon: Settings,
    sysTag: "SETTINGS // WORKSPACE CONFIG",
  },
];
