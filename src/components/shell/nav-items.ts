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
    sysTag: "OVERVIEW",
  },
  {
    code: "02",
    label: "Upload Scan",
    shortLabel: "Upload",
    href: "/upload",
    icon: Upload,
    sysTag: "UPLOAD CSV",
  },
  {
    code: "03",
    label: "Map & Geofence",
    shortLabel: "Map",
    href: "/map",
    icon: Compass,
    sysTag: "3D CAMPUS MAP & GEOFENCE",
  },
  {
    code: "04",
    label: "Wi-Fi Networks",
    shortLabel: "Networks",
    href: "/networks",
    icon: Radio,
    sysTag: "WI-FI NETWORKS",
  },
  {
    code: "05",
    label: "Scan Sessions",
    shortLabel: "Sessions",
    href: "/surveys",
    icon: Layers,
    sysTag: "SCAN SESSIONS",
  },
  {
    code: "06",
    label: "Security Lab",
    shortLabel: "Lab",
    href: "/resilience-lab",
    icon: ShieldAlert,
    sysTag: "PMF RESILIENCE LAB",
  },
  {
    code: "07",
    label: "Reports",
    shortLabel: "Reports",
    href: "/reports",
    icon: FileText,
    sysTag: "REPORTS & EXPORT",
  },
  {
    code: "08",
    label: "Settings",
    shortLabel: "Settings",
    href: "/settings",
    icon: Settings,
    sysTag: "SETTINGS",
  },
];
