import type { AuthClassification } from "@/types/intel";
import { classifyAuthMode } from "./auth-classifier";
import { buildObservationFingerprint } from "./hash";
import {
  normalizeBssid,
  normalizeSsid,
  parseFloatField,
  parseIntegerField,
  parseTimestampField,
  validateGpsCoordinates,
} from "./normalize";

export interface ParsedObservation {
  rowNumber: number;
  bssid: string;
  ssid: string | null;
  isHiddenSsid: boolean;
  rawAuthMode: string | null;
  authClassification: AuthClassification;
  classificationReason: string;
  deprecatedCrypto: boolean;
  deprecatedCryptoDetails: string | null;
  observedAt: string | null;
  rawFirstSeen: string | null;
  channel: number | null;
  frequencyMhz: number | null;
  rssi: number | null;
  latitude: number | null;
  longitude: number | null;
  altitudeMeters: number | null;
  accuracyMeters: number | null;
  hasValidGps: boolean;
  rcois: string | null;
  mfgrId: string | null;
  radioType: string | null;
  rawRecord: Record<string, string>;
  observationFingerprint: string;
}

export interface RejectedRow {
  rowNumber: number;
  reason: string;
  rawLine: string;
}

export interface ParsingWarning {
  rowNumber: number;
  code: string;
  message: string;
}

export interface ParseCsvResult {
  hasWiglePreamble: boolean;
  preambleLine: string | null;
  headers: string[];
  totalRows: number;
  validObservations: ParsedObservation[];
  duplicateRowsInFile: number;
  rejectedRows: RejectedRow[];
  warnings: ParsingWarning[];
}

/**
 * RFC-4180 compliant single-line CSV splitter.
 */
export function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        fields.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
  }
  fields.push(current);
  return fields;
}

const COLUMN_ALIASES: Record<string, string> = {
  mac: "MAC",
  bssid: "MAC",
  ssid: "SSID",
  authmode: "AuthMode",
  auth_mode: "AuthMode",
  capabilities: "AuthMode",
  firstseen: "FirstSeen",
  first_seen: "FirstSeen",
  timestamp: "FirstSeen",
  time: "FirstSeen",
  channel: "Channel",
  frequency: "Frequency",
  freq: "Frequency",
  rssi: "RSSI",
  signal: "RSSI",
  currentlatitude: "CurrentLatitude",
  latitude: "CurrentLatitude",
  lat: "CurrentLatitude",
  currentlongitude: "CurrentLongitude",
  longitude: "CurrentLongitude",
  lon: "CurrentLongitude",
  lng: "CurrentLongitude",
  altitudemeters: "AltitudeMeters",
  altitude: "AltitudeMeters",
  accuracymeters: "AccuracyMeters",
  accuracy: "AccuracyMeters",
  rcois: "RCOIs",
  mfgrid: "MfgrId",
  type: "Type",
};

function mapHeader(rawHeader: string): string {
  const key = rawHeader.trim().toLowerCase().replace(/\s+/g, "");
  return COLUMN_ALIASES[key] ?? rawHeader.trim();
}

export async function parseGhostEspCsv(csvText: string): Promise<ParseCsvResult> {
  const rawLines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n");

  const nonEmptyLines = rawLines
    .map((text, idx) => ({ text, lineNumber: idx + 1 }))
    .filter((entry) => entry.text.trim().length > 0);

  if (nonEmptyLines.length === 0) {
    throw new Error("CSV file is empty.");
  }

  let cursor = 0;
  let hasWiglePreamble = false;
  let preambleLine: string | null = null;

  // Detect optional WiGLE metadata preamble line (e.g. WigleWifi-1.4,appRelease=...)
  if (/^WigleWifi-/i.test(nonEmptyLines[0].text.trim())) {
    hasWiglePreamble = true;
    preambleLine = nonEmptyLines[0].text.trim();
    cursor = 1;
  }

  if (cursor >= nonEmptyLines.length) {
    throw new Error("CSV contains metadata preamble but no header row.");
  }

  const headerFields = splitCsvLine(nonEmptyLines[cursor].text).map(mapHeader);
  cursor++;

  const hasMacColumn = headerFields.includes("MAC");
  if (!hasMacColumn) {
    throw new Error(
      `Invalid CSV header: missing required MAC or BSSID column. Found columns: ${headerFields.join(", ")}`
    );
  }

  const validObservations: ParsedObservation[] = [];
  const rejectedRows: RejectedRow[] = [];
  const warnings: ParsingWarning[] = [];
  const seenFingerprints = new Set<string>();
  let duplicateRowsInFile = 0;
  let totalRows = 0;

  for (let i = cursor; i < nonEmptyLines.length; i++) {
    const { text, lineNumber } = nonEmptyLines[i];
    totalRows++;

    const values = splitCsvLine(text);
    if (values.length === 1 && values[0].trim() === "") {
      continue;
    }

    const rawRecord: Record<string, string> = {};
    for (let colIdx = 0; colIdx < headerFields.length; colIdx++) {
      rawRecord[headerFields[colIdx]] = values[colIdx] ?? "";
    }

    const bssid = normalizeBssid(rawRecord["MAC"]);
    if (!bssid) {
      rejectedRows.push({
        rowNumber: lineNumber,
        reason: `Invalid or missing MAC/BSSID: "${rawRecord["MAC"] ?? ""}"`,
        rawLine: text,
      });
      continue;
    }

    const { ssid, isHidden } = normalizeSsid(rawRecord["SSID"]);
    const rawAuthMode = rawRecord["AuthMode"]?.trim() || null;
    const authResult = classifyAuthMode(rawAuthMode);

    if (authResult.deprecatedCrypto && authResult.deprecatedCryptoDetails) {
      warnings.push({
        rowNumber: lineNumber,
        code: "DEPRECATED_CRYPTO",
        message: `${bssid}: ${authResult.deprecatedCryptoDetails}`,
      });
    }

    const rawFirstSeen = rawRecord["FirstSeen"]?.trim() || null;
    const observedAt = parseTimestampField(rawFirstSeen);
    if (rawFirstSeen && !observedAt) {
      warnings.push({
        rowNumber: lineNumber,
        code: "INVALID_TIMESTAMP",
        message: `${bssid}: Could not parse FirstSeen timestamp "${rawFirstSeen}"`,
      });
    }

    const channel = parseIntegerField(rawRecord["Channel"]);
    const frequencyMhz = parseIntegerField(rawRecord["Frequency"]);
    const rssi = parseIntegerField(rawRecord["RSSI"]);

    if (rssi !== null && (rssi > 0 || rssi < -125)) {
      warnings.push({
        rowNumber: lineNumber,
        code: "ANOMALOUS_RSSI",
        message: `${bssid}: RSSI ${rssi} dBm outside typical [-125, 0] range`,
      });
    }

    const latitude = parseFloatField(rawRecord["CurrentLatitude"]);
    const longitude = parseFloatField(rawRecord["CurrentLongitude"]);
    const altitudeMeters = parseFloatField(rawRecord["AltitudeMeters"]);
    const accuracyMeters = parseFloatField(rawRecord["AccuracyMeters"]);

    const gpsCheck = validateGpsCoordinates(latitude, longitude, accuracyMeters);
    if (gpsCheck.warning) {
      warnings.push({
        rowNumber: lineNumber,
        code: gpsCheck.hasValidGps ? "GPS_ACCURACY_WARNING" : "INVALID_GPS",
        message: `${bssid}: ${gpsCheck.warning}`,
      });
    }

    const observationFingerprint = await buildObservationFingerprint({
      bssid,
      observedAt,
      rawFirstSeen,
      channel,
      rssi,
      latitude: gpsCheck.hasValidGps ? latitude : null,
      longitude: gpsCheck.hasValidGps ? longitude : null,
      rawAuthMode,
    });

    if (seenFingerprints.has(observationFingerprint)) {
      duplicateRowsInFile++;
      continue;
    }
    seenFingerprints.add(observationFingerprint);

    validObservations.push({
      rowNumber: lineNumber,
      bssid,
      ssid,
      isHiddenSsid: isHidden,
      rawAuthMode,
      authClassification: authResult.classification,
      classificationReason: authResult.reason,
      deprecatedCrypto: authResult.deprecatedCrypto,
      deprecatedCryptoDetails: authResult.deprecatedCryptoDetails,
      observedAt,
      rawFirstSeen,
      channel,
      frequencyMhz,
      rssi,
      latitude: gpsCheck.hasValidGps ? latitude : null,
      longitude: gpsCheck.hasValidGps ? longitude : null,
      altitudeMeters: gpsCheck.hasValidGps ? altitudeMeters : null,
      accuracyMeters: gpsCheck.hasValidGps ? accuracyMeters : null,
      hasValidGps: gpsCheck.hasValidGps,
      rcois: rawRecord["RCOIs"]?.trim() || null,
      mfgrId: rawRecord["MfgrId"]?.trim() || null,
      radioType: rawRecord["Type"]?.trim() || null,
      rawRecord,
      observationFingerprint,
    });
  }

  return {
    hasWiglePreamble,
    preambleLine,
    headers: headerFields,
    totalRows,
    validObservations,
    duplicateRowsInFile,
    rejectedRows,
    warnings,
  };
}
