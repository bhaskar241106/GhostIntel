import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  convertOverpassToCampusGeoJson,
  OVERPASS_CAMPUS_QUERY,
  type CampusGeoJsonCollection,
  type OverpassResponse,
} from "@/lib/campus/overpass-geojson";

const OVERPASS_MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

let cachedGeoJson: { data: CampusGeoJsonCollection; fetchedAt: number } | null =
  null;
const CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchLiveFromOverpass(): Promise<OverpassResponse> {
  let lastError: Error | null = null;
  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json",
          "User-Agent": "GhostIntelCampusExtractor/1.0",
        },
        body: `data=${encodeURIComponent(OVERPASS_CAMPUS_QUERY)}`,
        signal: AbortSignal.timeout(22000),
      });
      if (!res.ok) {
        lastError = new Error(`Overpass HTTP ${res.status} from ${endpoint}`);
        continue;
      }
      const json = (await res.json()) as OverpassResponse;
      if (!Array.isArray(json.elements) || json.elements.length === 0) {
        lastError = new Error(`Empty Overpass response from ${endpoint}`);
        continue;
      }
      return json;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error("All Overpass API endpoints failed.");
}

async function loadSnapshotFallback(): Promise<OverpassResponse> {
  const snapshotPath = path.join(
    process.cwd(),
    "public",
    "data",
    "pscmr-overpass.json"
  );
  const raw = await fs.readFile(snapshotPath, "utf8");
  return JSON.parse(raw) as OverpassResponse;
}

export async function GET(request: NextRequest) {
  const forceLive = request.nextUrl.searchParams.get("live") === "1";

  if (!forceLive && cachedGeoJson && Date.now() - cachedGeoJson.fetchedAt < CACHE_TTL_MS) {
    return NextResponse.json(cachedGeoJson.data);
  }

  try {
    const raw = await fetchLiveFromOverpass();
    const geojson = convertOverpassToCampusGeoJson(raw, "overpass_live");
    cachedGeoJson = { data: geojson, fetchedAt: Date.now() };
    return NextResponse.json(geojson);
  } catch (liveErr) {
    if (forceLive && request.nextUrl.searchParams.get("strict") === "1") {
      return NextResponse.json(
        {
          error:
            liveErr instanceof Error
              ? liveErr.message
              : "Live Overpass extraction failed",
        },
        { status: 502 }
      );
    }

    try {
      const snapshot = await loadSnapshotFallback();
      const geojson = convertOverpassToCampusGeoJson(snapshot, "overpass_snapshot");
      cachedGeoJson = { data: geojson, fetchedAt: Date.now() };
      return NextResponse.json(geojson);
    } catch {
      return NextResponse.json(
        { error: "Unable to extract OSM campus data from Overpass or snapshot." },
        { status: 502 }
      );
    }
  }
}
