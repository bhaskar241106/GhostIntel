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

const WIN1252_REVERSE: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
  0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
  0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
  0x017e: 0x9e, 0x0178: 0x9f,
};

function toSingleByteArray(str: string): Uint8Array | null {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0xff) {
      bytes[i] = code;
    } else if (WIN1252_REVERSE[code] !== undefined) {
      bytes[i] = WIN1252_REVERSE[code];
    } else {
      return null;
    }
  }
  return bytes;
}

/**
 * Attempt to recover UTF-8 bytes that were misinterpreted as Latin-1/Windows-1252
 * (e.g. "CafÃ©" -> "Café", or double-encoded emoji), and strip truncated/control artifacts.
 */
export function repairUtf8Mojibake(input: string): string {
  let text = input.replace(/[\x00-\x1F\x7F]/g, "").trim();
  if (!text) return "";

  const mojibakePattern = /[\u00C2-\u00F4][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u2022\u2026\u2030\u2039\u203A\u20AC\u2122]/;

  for (let pass = 0; pass < 2; pass++) {
    if (!mojibakePattern.test(text)) break;
    const bytes = toSingleByteArray(text);
    if (!bytes) break;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      // Truncated/corrupted UTF-8 byte sequence: strip dangling mojibake fragments
      text = text
        .replace(/[\u00C2-\u00F4][\u0080-\u00FF\u0152-\u2122]*/g, "")
        .replace(/[\u0080-\u00FF]/g, "")
        .trim();
      break;
    }
  }

  return text.replace(/\uFFFD/g, "").replace(/[\u0080-\u009F]/g, "").trim();
}

export function sanitizeDisplaySsid(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = repairUtf8Mojibake(raw);
  return cleaned || "<Unreadable SSID>";
}

export function normalizeSsid(raw: string | null | undefined): {
  ssid: string | null;
  isHidden: boolean;
} {
  if (raw == null) {
    return { ssid: null, isHidden: true };
  }
  const trimmed = repairUtf8Mojibake(raw.replace(/\0/g, ""));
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
