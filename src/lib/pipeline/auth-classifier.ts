import type { AuthClassification } from "@/types/intel";

export interface ClassificationResult {
  classification: AuthClassification;
  reason: string;
  deprecatedCrypto: boolean;
  deprecatedCryptoDetails: string | null;
}

/**
 * Conservative Wi-Fi authentication classifier.
 *
 * Precedence rule:
 * - [ESS] alone is UNKNOWN (never automatically OPEN).
 * - OWE -> ENHANCED_OPEN.
 * - Explicit WPA/WPA2/WPA3/RSN/SAE/PSK/EAP/WEP -> PROTECTED.
 * - Explicit OPEN/OPN/NONE (without protected/OWE tokens) -> OPEN.
 * - Blank, malformed, ambiguous, or unrecognized -> UNKNOWN.
 */
export function classifyAuthMode(rawAuthMode: string | null | undefined): ClassificationResult {
  const raw = (rawAuthMode ?? "").trim();
  if (!raw) {
    return {
      classification: "UNKNOWN",
      reason: "AuthMode field is blank; passive telemetry lacks authentication evidence.",
      deprecatedCrypto: false,
      deprecatedCryptoDetails: null,
    };
  }

  const upper = raw.toUpperCase();

  // Extract bracketed tokens like [WPA2-PSK-CCMP][ESS] or split on delimiters
  const bracketTokens = Array.from(upper.matchAll(/\[([^\]]+)\]/g)).map((m) => m[1].trim());
  const flatTokens = upper
    .replace(/\[|\]/g, " ")
    .split(/[\s,;/|+_-]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const allTokens = new Set([...bracketTokens, ...flatTokens]);

  // Check deprecated cryptography first
  const hasWep = allTokens.has("WEP");
  const hasWpa1Only =
    (allTokens.has("WPA") || bracketTokens.some((t) => /^WPA-/.test(t))) &&
    !allTokens.has("WPA2") &&
    !allTokens.has("WPA3") &&
    !allTokens.has("RSN") &&
    !allTokens.has("SAE");

  const deprecatedCrypto = hasWep || hasWpa1Only;
  const deprecatedCryptoDetails = hasWep
    ? "WEP (deprecated, cryptographically broken)"
    : hasWpa1Only
    ? "WPA1/TKIP-era configuration (deprecated)"
    : null;

  // 1. Protected tokens
  const protectedMarkers = [
    "WPA3",
    "WPA2",
    "WPA",
    "RSN",
    "SAE",
    "PSK",
    "EAP",
    "WEP",
    "FT",
    "SUITEB",
    "CCMP",
    "TKIP",
  ];
  const matchedProtected = protectedMarkers.filter(
    (marker) => allTokens.has(marker) || bracketTokens.some((bt) => bt.includes(marker))
  );

  // 2. Enhanced Open (OWE)
  const hasOwe = allTokens.has("OWE") || bracketTokens.some((bt) => bt.includes("OWE"));

  if (hasOwe && matchedProtected.length === 0) {
    return {
      classification: "ENHANCED_OPEN",
      reason: `Opportunistic Wireless Encryption (OWE) detected in "${raw}".`,
      deprecatedCrypto: false,
      deprecatedCryptoDetails: null,
    };
  }

  if (matchedProtected.length > 0) {
    return {
      classification: "PROTECTED",
      reason: `Explicit protection indicators (${matchedProtected.join(", ")}) in "${raw}".`,
      deprecatedCrypto,
      deprecatedCryptoDetails,
    };
  }

  // 3. Explicitly OPEN
  const openMarkers = ["OPEN", "OPN", "NONE", "UNENCRYPTED"];
  const matchedOpen = openMarkers.filter((m) => allTokens.has(m));
  if (matchedOpen.length > 0) {
    return {
      classification: "OPEN",
      reason: `Explicit unauthenticated indicator (${matchedOpen.join(", ")}) in "${raw}".`,
      deprecatedCrypto: false,
      deprecatedCryptoDetails: null,
    };
  }

  // 4. [ESS] / [IBSS] / capability-only flags without explicit open or protected markers
  const capabilityOnly = ["ESS", "IBSS", "WPS", "BLE", "BT"];
  const onlyCapabilities =
    bracketTokens.length > 0 &&
    bracketTokens.every((t) => capabilityOnly.includes(t));

  if (onlyCapabilities) {
    return {
      classification: "UNKNOWN",
      reason: `Capability-only flag "${raw}" (e.g. [ESS]) does not confirm open authentication.`,
      deprecatedCrypto: false,
      deprecatedCryptoDetails: null,
    };
  }

  return {
    classification: "UNKNOWN",
    reason: `Unrecognized or ambiguous AuthMode "${raw}"; classified conservatively as UNKNOWN.`,
    deprecatedCrypto: false,
    deprecatedCryptoDetails: null,
  };
}
