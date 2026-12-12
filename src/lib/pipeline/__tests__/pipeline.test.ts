import { describe, expect, it } from "vitest";
import { classifyAuthMode } from "../auth-classifier";
import { parseGhostEspCsv } from "../csv-parser";
import { aggregateByBssid } from "../aggregate";
import { normalizeBssid, normalizeSsid, sanitizeDisplaySsid } from "../normalize";

describe("Conservative Auth Classification", () => {
  it("classifies [ESS] alone as UNKNOWN (never automatically OPEN)", () => {
    const res = classifyAuthMode("[ESS]");
    expect(res.classification).toBe("UNKNOWN");
    expect(res.deprecatedCrypto).toBe(false);
  });

  it("classifies blank AuthMode as UNKNOWN", () => {
    expect(classifyAuthMode("").classification).toBe("UNKNOWN");
    expect(classifyAuthMode(null).classification).toBe("UNKNOWN");
  });

  it("classifies [OWE] as ENHANCED_OPEN", () => {
    const res = classifyAuthMode("[OWE][ESS]");
    expect(res.classification).toBe("ENHANCED_OPEN");
  });

  it("classifies explicit OPEN/NONE as OPEN", () => {
    expect(classifyAuthMode("[OPEN][ESS]").classification).toBe("OPEN");
    expect(classifyAuthMode("NONE").classification).toBe("OPEN");
  });

  it("classifies WPA2/WPA3/SAE/PSK/EAP as PROTECTED", () => {
    expect(classifyAuthMode("[WPA2-PSK-CCMP][ESS]").classification).toBe(
      "PROTECTED"
    );
    expect(classifyAuthMode("[WPA3-SAE-CCMP][ESS]").classification).toBe(
      "PROTECTED"
    );
    expect(classifyAuthMode("[WPA2-EAP-CCMP]").classification).toBe(
      "PROTECTED"
    );
  });

  it("flags WEP and WPA1-only as deprecated crypto", () => {
    const wep = classifyAuthMode("[WEP][ESS]");
    expect(wep.classification).toBe("PROTECTED");
    expect(wep.deprecatedCrypto).toBe(true);

    const wpa1 = classifyAuthMode("[WPA-PSK-TKIP][ESS]");
    expect(wpa1.classification).toBe("PROTECTED");
    expect(wpa1.deprecatedCrypto).toBe(true);
  });
});

describe("BSSID Normalization & GhostESP CSV Parser", () => {
  it("normalizes valid MAC addresses and rejects invalid ones", () => {
    expect(normalizeBssid("aa-bb-cc-dd-ee-ff")).toBe("AA:BB:CC:DD:EE:FF");
    expect(normalizeBssid("112233445566")).toBe("11:22:33:44:55:66");
    expect(normalizeBssid("00:00:00:00:00:00")).toBeNull();
    expect(normalizeBssid("not-a-mac")).toBeNull();
  });

  it("parses WiGLE preamble, aliases, hidden SSIDs, and rejects malformed rows", async () => {
    const sampleCsv = [
      "WigleWifi-1.4,appRelease=GhostESP-1.0,model=ESP32",
      "MAC,SSID,AuthMode,FirstSeen,Channel,Frequency,RSSI,CurrentLatitude,CurrentLongitude,AltitudeMeters,AccuracyMeters,Type",
      "aa:bb:cc:dd:ee:01,CORP-NET,[WPA2-PSK-CCMP][ESS],2026-10-01 12:00:00,6,2437,-55,37.7749,-122.4194,15,8.5,WIFI",
      "aa:bb:cc:dd:ee:01,CORP-NET,[WPA2-PSK-CCMP][ESS],2026-10-01 12:00:00,6,2437,-55,37.7749,-122.4194,15,8.5,WIFI",
      "aa:bb:cc:dd:ee:02,,[ESS],2026-10-01 12:01:00,11,2462,-78,0,0,0,,WIFI",
      "aa:bb:cc:dd:ee:03,CORP-NET,[OPEN],2026-10-01 12:02:00,1,2412,-62,37.7750,-122.4195,15,12,WIFI",
      "INVALID_MAC,BAD_ROW,[ESS],2026-10-01 12:03:00,1,2412,-80,37.7750,-122.4195,15,10,WIFI",
    ].join("\n");

    const parsed = await parseGhostEspCsv(sampleCsv);

    expect(parsed.hasWiglePreamble).toBe(true);
    expect(parsed.totalRows).toBe(5);
    expect(parsed.duplicateRowsInFile).toBe(1);
    expect(parsed.rejectedRows.length).toBe(1);
    expect(parsed.validObservations.length).toBe(3);

    // Row with (0,0) GPS should have hasValidGps = false
    const hiddenObs = parsed.validObservations.find(
      (o) => o.bssid === "AA:BB:CC:DD:EE:02"
    );
    expect(hiddenObs?.isHiddenSsid).toBe(true);
    expect(hiddenObs?.hasValidGps).toBe(false);
    expect(hiddenObs?.authClassification).toBe("UNKNOWN");

    const aggregated = aggregateByBssid(parsed.validObservations);
    expect(aggregated.length).toBe(3);

    // SSID collision between AA:BB:CC:DD:EE:01 and AA:BB:CC:DD:EE:03 for "CORP-NET"
    const ap1 = aggregated.find((a) => a.bssid === "AA:BB:CC:DD:EE:01");
    const ap3 = aggregated.find((a) => a.bssid === "AA:BB:CC:DD:EE:03");
    expect(ap1?.ssidCollision).toBe(true);
    expect(ap3?.ssidCollision).toBe(true);
    expect(ap3?.authClassification).toBe("OPEN");
  });

  it("repairs Latin-1 UTF-8 mojibake and strips truncated fragments from SSIDs", () => {
    // UTF-8 "Café" encoded as Latin-1: "CafÃ©"
    expect(normalizeSsid("CafÃ©").ssid).toBe("Café");
    // Truncated mojibake like "Ã°ÂŸÂ«Â" -> cleaned cleanly
    expect(sanitizeDisplaySsid("Ã°ÂŸÂ«Â")).toBe("<Unreadable SSID>");
    expect(normalizeSsid("TestÃ°ÂŸ").ssid).toBe("Test");
  });
});
