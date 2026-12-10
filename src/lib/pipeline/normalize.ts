/**
 * Normalize a MAC/BSSID string into uppercase colon-separated format (AA:BB:CC:DD:EE:FF).
 * Returns null if invalid.
 */
export function normalizeBssid(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[^a-fA-F0-9]/g, "").toUpperCase();
  if (cleaned.length !== 12) return null;
  if (/^0{12}$/.test(cleaned) || /^F{12}$/.test(cleaned)) {
    // Allow broadcast/all-zero only if needed? No, 00:00:00:00:00:00 and FF:FF:FF:FF:FF:FF are invalid AP BSSIDs
    return null;
  }
  return cleaned.match(/.{2}/g)?.join(":") ?? null;
}

export function normalizeSsid(raw: string | null | undefined): {
  ssid: string | null;
  isHidden: boolean;
} {
  if (raw == null) {
    return { ssid: null, isHidden: true };
  }
  const trimmed = raw.replace(/\0/g, "").trim();
  if (
    !trimmed ||
    trimmed === "<hidden>" ||
    trimmed === "<HIDDEN>" ||
    trimmed === "(hidden)"
  ) {
    return { ssid: null, isHidden: true };
  }
  return { ssid: trimmed, isHidden: false };
}

export function parseIntegerField(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseFloatField(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseTimestampField(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Unix epoch seconds or milliseconds
  if (/^\d{10,13}$/.test(trimmed)) {
    const num = Number(trimmed);
    const ms = trimmed.length === 10 ? num * 1000 : num;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // Standard ISO or YYYY-MM-DD HH:MM:SS
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const d = new Date(normalized);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString();
  }
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

export function validateGpsCoordinates(
  lat: number | null,
  lon: number | null,
  accuracy: number | null
): {
  hasValidGps: boolean;
  warning: string | null;
} {
  if (lat === null || lon === null) {
    return { hasValidGps: false, warning: "Missing GPS coordinates" };
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return { hasValidGps: false, warning: "GPS coordinates out of WGS84 bounds" };
  }
  if (lat === 0 && lon === 0) {
    return { hasValidGps: false, warning: "Null Island (0, 0) GPS fix rejected" };
  }
  if (accuracy === null || accuracy <= 0) {
    return {
      hasValidGps: true,
      warning: "Missing or non-positive GPS accuracy (AccuracyMeters)",
    };
  }
  if (accuracy > 100) {
    return {
      hasValidGps: true,
      warning: `Low GPS accuracy (${accuracy.toFixed(1)}m > 100m)`,
    };
  }
  return { hasValidGps: true, warning: null };
}
