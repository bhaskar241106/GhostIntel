import type { AuthClassification } from "@/types/intel";
import type { ParsedObservation } from "./csv-parser";

export interface AggregatedAccessPoint {
  bssid: string;
  primarySsid: string | null;
  isHiddenSsid: boolean;
  observedSsids: string[];
  authClassification: AuthClassification;
  classificationReason: string;
  rawAuthModes: string[];
  deprecatedCrypto: boolean;
  deprecatedCryptoDetails: string | null;
  authChanged: boolean;
  ssidCollision: boolean;
  observationCount: number;
  peakRssi: number | null;
  weakestRssi: number | null;
  avgRssi: number | null;
  channelsObserved: number[];
  bestAccuracyMeters: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
}

/**
 * Aggregate parsed observations strictly by BSSID (never deduplicate by SSID).
 * Detects SSID collisions across distinct BSSIDs broadcasting the same non-empty SSID.
 */
export function aggregateByBssid(
  observations: ParsedObservation[]
): AggregatedAccessPoint[] {
  const byBssid = new Map<string, ParsedObservation[]>();

  for (const obs of observations) {
    const list = byBssid.get(obs.bssid) ?? [];
    list.push(obs);
    byBssid.set(obs.bssid, list);
  }

  // Track which BSSIDs broadcast each non-empty SSID
  const ssidToBssids = new Map<string, Set<string>>();
  for (const [bssid, list] of byBssid.entries()) {
    for (const obs of list) {
      if (obs.ssid) {
        const set = ssidToBssids.get(obs.ssid) ?? new Set<string>();
        set.add(bssid);
        ssidToBssids.set(obs.ssid, set);
      }
    }
  }

  const results: AggregatedAccessPoint[] = [];

  for (const [bssid, list] of byBssid.entries()) {
    // Sort chronologically if timestamps exist
    const sorted = [...list].sort((a, b) => {
      if (!a.observedAt && !b.observedAt) return 0;
      if (!a.observedAt) return 1;
      if (!b.observedAt) return -1;
      return a.observedAt.localeCompare(b.observedAt);
    });

    const ssids = Array.from(
      new Set(sorted.map((o) => o.ssid).filter((s): s is string => Boolean(s)))
    );
    const primarySsid = ssids.length > 0 ? ssids[ssids.length - 1] : null;
    const isHiddenSsid = ssids.length === 0;

    const rawAuthModes = Array.from(
      new Set(
        sorted
          .map((o) => o.rawAuthMode)
          .filter((a): a is string => Boolean(a))
      )
    );
    const distinctClassifications = new Set(sorted.map((o) => o.authClassification));
    const authChanged = distinctClassifications.size > 1;

    // Latest observation defines current classification
    const latest = sorted[sorted.length - 1];

    const deprecatedEntry = sorted.find((o) => o.deprecatedCrypto);

    const rssiValues = sorted
      .map((o) => o.rssi)
      .filter((r): r is number => r !== null);
    const peakRssi = rssiValues.length > 0 ? Math.max(...rssiValues) : null;
    const weakestRssi = rssiValues.length > 0 ? Math.min(...rssiValues) : null;
    const avgRssi =
      rssiValues.length > 0
        ? Number(
            (
              rssiValues.reduce((acc, v) => acc + v, 0) / rssiValues.length
            ).toFixed(2)
          )
        : null;

    const channelsObserved = Array.from(
      new Set(
        sorted.map((o) => o.channel).filter((c): c is number => c !== null)
      )
    ).sort((a, b) => a - b);

    const accuracies = sorted
      .filter((o) => o.hasValidGps && o.accuracyMeters !== null && o.accuracyMeters > 0)
      .map((o) => o.accuracyMeters as number);
    const bestAccuracyMeters =
      accuracies.length > 0 ? Math.min(...accuracies) : null;

    const timestamps = sorted
      .map((o) => o.observedAt)
      .filter((t): t is string => Boolean(t));
    const firstSeen = timestamps.length > 0 ? timestamps[0] : null;
    const lastSeen =
      timestamps.length > 0 ? timestamps[timestamps.length - 1] : null;

    const ssidCollision = ssids.some(
      (s) => (ssidToBssids.get(s)?.size ?? 0) > 1
    );

    results.push({
      bssid,
      primarySsid,
      isHiddenSsid,
      observedSsids: ssids,
      authClassification: latest.authClassification,
      classificationReason: latest.classificationReason,
      rawAuthModes,
      deprecatedCrypto: Boolean(deprecatedEntry),
      deprecatedCryptoDetails: deprecatedEntry?.deprecatedCryptoDetails ?? null,
      authChanged,
      ssidCollision,
      observationCount: sorted.length,
      peakRssi,
      weakestRssi,
      avgRssi,
      channelsObserved,
      bestAccuracyMeters,
      firstSeen,
      lastSeen,
    });
  }

  return results;
}
