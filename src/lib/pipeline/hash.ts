/**
 * Compute SHA-256 hex digest using the Web Crypto API (works in Browser & Node 20+/Edge).
 */
export async function sha256Hex(input: string | ArrayBuffer): Promise<string> {
  const data =
    typeof input === "string"
      ? new TextEncoder().encode(input)
      : new Uint8Array(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildObservationFingerprint(parts: {
  bssid: string;
  observedAt: string | null;
  rawFirstSeen: string | null;
  channel: number | null;
  rssi: number | null;
  latitude: number | null;
  longitude: number | null;
  rawAuthMode: string | null;
}): Promise<string> {
  const canonical = [
    parts.bssid,
    parts.observedAt ?? parts.rawFirstSeen ?? "",
    parts.channel ?? "",
    parts.rssi ?? "",
    parts.latitude !== null ? parts.latitude.toFixed(7) : "",
    parts.longitude !== null ? parts.longitude.toFixed(7) : "",
    (parts.rawAuthMode ?? "").trim(),
  ].join("|");

  return sha256Hex(canonical);
}
