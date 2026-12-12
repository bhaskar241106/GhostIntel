import { sanitizeDisplaySsid } from "@/lib/pipeline/normalize";
import type {
  AccessPointRecord,
  ImportFileRecord,
  LabTestRecord,
  ObservationRecord,
  Survey,
  Workspace,
} from "@/types/intel";

export const LOCAL_WORKSPACE_ID = "local-workspace";

export const LOCAL_WORKSPACE: Workspace = {
  id: LOCAL_WORKSPACE_ID,
  name: "Local Recon Workspace",
  slug: "local-recon",
  created_by: "local-operator",
  created_at: "2026-01-01T00:00:00.000Z",
};

const DB_NAME = "ghost_intel_local";
const DB_VERSION = 1;

export type LocalStoreName =
  | "surveys"
  | "import_files"
  | "access_points"
  | "observations"
  | "lab_tests";

const STORE_NAMES: LocalStoreName[] = [
  "surveys",
  "import_files",
  "access_points",
  "observations",
  "lab_tests",
];

export function generateLocalId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `loc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB is unavailable in this environment."));
      return;
    }

    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORE_NAMES) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: "id" });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to open local IndexedDB store."));
  });
}

export async function getAllLocal<T>(storeName: LocalStoreName): Promise<T[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  const db = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () =>
      reject(req.error ?? new Error(`Failed to read ${storeName}.`));
    tx.oncomplete = () => db.close();
  });
}

export async function putManyLocal<T>(
  storeName: LocalStoreName,
  items: T[]
): Promise<void> {
  if (items.length === 0) return;
  const db = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`Failed to write ${storeName}.`));
    };
  });
}

export async function clearStoreLocal(storeName: LocalStoreName): Promise<void> {
  const db = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`Failed to clear ${storeName}.`));
    };
  });
}

export async function replaceAllLocal<T>(
  storeName: LocalStoreName,
  items: T[]
): Promise<void> {
  const db = await openLocalDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error(`Failed to replace ${storeName}.`));
    };
  });
}

export async function clearLocalWorkspace(): Promise<void> {
  await Promise.all(STORE_NAMES.map((name) => clearStoreLocal(name)));
}

export async function getLocalSurveys(): Promise<Survey[]> {
  const rows = await getAllLocal<Survey>("surveys");
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getLocalImportFiles(): Promise<ImportFileRecord[]> {
  const rows = await getAllLocal<ImportFileRecord>("import_files");
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getLocalLabTests(): Promise<LabTestRecord[]> {
  const rows = await getAllLocal<LabTestRecord>("lab_tests");
  return rows.sort((a, b) => b.tested_at.localeCompare(a.tested_at));
}

export async function getLocalTelemetry(selectedSurveyId: string): Promise<{
  accessPoints: AccessPointRecord[];
  observations: ObservationRecord[];
  importFiles: ImportFileRecord[];
}> {
  const [allObs, allImports, allAps] = await Promise.all([
    getAllLocal<ObservationRecord>("observations"),
    getAllLocal<ImportFileRecord>("import_files"),
    getAllLocal<AccessPointRecord>("access_points"),
  ]);

  const observations = (
    selectedSurveyId === "all"
      ? allObs
      : allObs.filter((o) => o.survey_id === selectedSurveyId)
  )
    .map((o) => ({
      ...o,
      ssid: o.ssid ? sanitizeDisplaySsid(o.ssid) : null,
    }))
    .sort((a, b) =>
      (b.observed_at ?? b.created_at).localeCompare(a.observed_at ?? a.created_at)
    );

  const importFiles = (
    selectedSurveyId === "all"
      ? allImports
      : allImports.filter((f) => f.survey_id === selectedSurveyId)
  ).sort((a, b) => b.created_at.localeCompare(a.created_at));

  let accessPoints = allAps;
  if (selectedSurveyId !== "all") {
    const surveyBssids = new Set(observations.map((o) => o.bssid));
    accessPoints = allAps.filter((ap) => surveyBssids.has(ap.bssid));
  }
  accessPoints = accessPoints
    .map((ap) => ({
      ...ap,
      primary_ssid: ap.primary_ssid ? sanitizeDisplaySsid(ap.primary_ssid) : null,
      observed_ssids: (ap.observed_ssids ?? []).map((s) => sanitizeDisplaySsid(s)),
    }))
    .sort((a, b) =>
      (b.last_seen ?? "").localeCompare(a.last_seen ?? "")
    );

  return { accessPoints, observations, importFiles };
}
