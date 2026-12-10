import type { SupabaseClient } from "@supabase/supabase-js";
import type { IngestionStage } from "@/types/intel";
import { parseGhostEspCsv, type ParseCsvResult } from "./csv-parser";
import { sha256Hex } from "./hash";
import { aggregateByBssid } from "./aggregate";

export interface IngestReceipt {
  importFileId: string;
  surveyId: string;
  surveyName: string;
  filename: string;
  sha256: string;
  hasWiglePreamble: boolean;
  totalRows: number;
  validObservations: number;
  uniqueBssidsIndexed: number;
  newBssidsCount: number;
  gpsObservationsCount: number;
  invalidRowsDropped: number;
  duplicateObservations: number;
  warningsCount: number;
  rejectedRows: ParseCsvResult["rejectedRows"];
  warnings: ParseCsvResult["warnings"];
}

export interface IngestOptions {
  supabase: SupabaseClient;
  workspaceId: string;
  userId: string;
  file: File;
  surveyName?: string;
  existingSurveyId?: string;
  onStageChange?: (stage: IngestionStage) => void;
}

export async function ingestGhostEspCsv({
  supabase,
  workspaceId,
  userId,
  file,
  surveyName,
  existingSurveyId,
  onStageChange,
}: IngestOptions): Promise<IngestReceipt> {
  const reportStage = (stage: IngestionStage) => onStageChange?.(stage);

  reportStage("uploading");
  const buffer = await file.arrayBuffer();
  const sha256 = await sha256Hex(buffer);

  reportStage("validating");
  const { data: existingFile, error: dupCheckErr } = await supabase
    .from("import_files")
    .select("id, filename, created_at")
    .eq("workspace_id", workspaceId)
    .eq("sha256", sha256)
    .maybeSingle();

  if (dupCheckErr) {
    throw new Error(`Idempotency check failed: ${dupCheckErr.message}`);
  }
  if (existingFile) {
    throw new Error(
      `Duplicate file blocked (SHA-256 match): "${existingFile.filename}" was already imported into this workspace.`
    );
  }

  reportStage("parsing");
  const text = new TextDecoder("utf-8").decode(buffer);

  reportStage("normalizing");
  const parsed = await parseGhostEspCsv(text);

  if (parsed.validObservations.length === 0) {
    throw new Error(
      `No valid observations found in "${file.name}". ${parsed.rejectedRows.length} rows rejected.`
    );
  }

  reportStage("deduplicating");
  reportStage("classifying");
  const aggregatedAps = aggregateByBssid(parsed.validObservations);

  reportStage("persisting");

  // 1. Resolve or create survey
  let surveyId = existingSurveyId ?? "";
  let resolvedSurveyName =
    surveyName?.trim() || file.name.replace(/\.csv$/i, "");

  if (!surveyId) {
    const timestamps = parsed.validObservations
      .map((o) => o.observedAt)
      .filter((t): t is string => Boolean(t))
      .sort();

    const { data: createdSurvey, error: surveyErr } = await supabase
      .from("surveys")
      .insert({
        workspace_id: workspaceId,
        name: resolvedSurveyName,
        started_at: timestamps[0] ?? null,
        ended_at: timestamps[timestamps.length - 1] ?? null,
        created_by: userId,
      })
      .select("id, name")
      .single();

    if (surveyErr || !createdSurvey) {
      throw new Error(`Failed to create survey: ${surveyErr?.message}`);
    }
    surveyId = createdSurvey.id;
    resolvedSurveyName = createdSurvey.name;
  } else {
    const { data: foundSurvey } = await supabase
      .from("surveys")
      .select("name")
      .eq("id", surveyId)
      .single();
    if (foundSurvey?.name) resolvedSurveyName = foundSurvey.name;
  }

  // 2. Create scan batch
  const { data: batch, error: batchErr } = await supabase
    .from("scan_batches")
    .insert({
      workspace_id: workspaceId,
      survey_id: surveyId,
      label: file.name,
      device_source: "GhostESP Companion",
      created_by: userId,
    })
    .select("id")
    .single();

  if (batchErr || !batch) {
    throw new Error(`Failed to create scan batch: ${batchErr?.message}`);
  }

  const gpsObservationsCount = parsed.validObservations.filter(
    (o) => o.hasValidGps
  ).length;

  // 3. Create import_files record
  const { data: importRecord, error: importErr } = await supabase
    .from("import_files")
    .insert({
      workspace_id: workspaceId,
      survey_id: surveyId,
      scan_batch_id: batch.id,
      filename: file.name,
      file_size_bytes: file.size,
      sha256,
      status: "persisting",
      has_wigle_preamble: parsed.hasWiglePreamble,
      total_rows: parsed.totalRows,
      valid_rows: parsed.validObservations.length,
      invalid_rows: parsed.rejectedRows.length,
      duplicate_rows: parsed.duplicateRowsInFile,
      unique_bssids_indexed: aggregatedAps.length,
      gps_observations_count: gpsObservationsCount,
      warnings_count: parsed.warnings.length,
      uploaded_by: userId,
    })
    .select("id")
    .single();

  if (importErr || !importRecord) {
    throw new Error(`Failed to create import record: ${importErr?.message}`);
  }

  try {
    // 4. Fetch existing access_points for these BSSIDs to merge stats accurately
    const bssids = aggregatedAps.map((ap) => ap.bssid);
    const { data: existingAps } = await supabase
      .from("access_points")
      .select("*")
      .eq("workspace_id", workspaceId)
      .in("bssid", bssids);

    const existingMap = new Map(
      (existingAps ?? []).map((ap) => [ap.bssid as string, ap])
    );

    let newBssidsCount = 0;
    const apUpserts = aggregatedAps.map((ap) => {
      const prev = existingMap.get(ap.bssid);
      if (!prev) {
        newBssidsCount++;
        return {
          workspace_id: workspaceId,
          bssid: ap.bssid,
          primary_ssid: ap.primarySsid,
          is_hidden_ssid: ap.isHiddenSsid,
          observed_ssids: ap.observedSsids,
          auth_classification: ap.authClassification,
          classification_reason: ap.classificationReason,
          raw_auth_modes: ap.rawAuthModes,
          deprecated_crypto: ap.deprecatedCrypto,
          deprecated_crypto_details: ap.deprecatedCryptoDetails,
          auth_changed: ap.authChanged,
          ssid_collision: ap.ssidCollision,
          observation_count: ap.observationCount,
          peak_rssi: ap.peakRssi,
          weakest_rssi: ap.weakestRssi,
          avg_rssi: ap.avgRssi,
          channels_observed: ap.channelsObserved,
          best_accuracy_meters: ap.bestAccuracyMeters,
          first_seen: ap.firstSeen,
          last_seen: ap.lastSeen,
        };
      }

      const mergedSsids = Array.from(
        new Set([...(prev.observed_ssids ?? []), ...ap.observedSsids])
      );
      const mergedAuthModes = Array.from(
        new Set([...(prev.raw_auth_modes ?? []), ...ap.rawAuthModes])
      );
      const mergedChannels = Array.from(
        new Set([...(prev.channels_observed ?? []), ...ap.channelsObserved])
      ).sort((a, b) => a - b);

      const totalCount = (prev.observation_count ?? 0) + ap.observationCount;
      const peakRssi =
        prev.peak_rssi !== null && ap.peakRssi !== null
          ? Math.max(prev.peak_rssi, ap.peakRssi)
          : prev.peak_rssi ?? ap.peakRssi;
      const weakestRssi =
        prev.weakest_rssi !== null && ap.weakestRssi !== null
          ? Math.min(prev.weakest_rssi, ap.weakestRssi)
          : prev.weakest_rssi ?? ap.weakestRssi;

      let avgRssi = ap.avgRssi;
      if (prev.avg_rssi !== null && ap.avgRssi !== null && totalCount > 0) {
        avgRssi = Number(
          (
            (Number(prev.avg_rssi) * (prev.observation_count ?? 0) +
              ap.avgRssi * ap.observationCount) /
            totalCount
          ).toFixed(2)
        );
      } else {
        avgRssi = prev.avg_rssi ?? ap.avgRssi;
      }

      const bestAccuracy =
        prev.best_accuracy_meters !== null && ap.bestAccuracyMeters !== null
          ? Math.min(Number(prev.best_accuracy_meters), ap.bestAccuracyMeters)
          : prev.best_accuracy_meters ?? ap.bestAccuracyMeters;

      const firstSeen =
        prev.first_seen && ap.firstSeen
          ? prev.first_seen < ap.firstSeen
            ? prev.first_seen
            : ap.firstSeen
          : prev.first_seen ?? ap.firstSeen;
      const lastSeen =
        prev.last_seen && ap.lastSeen
          ? prev.last_seen > ap.lastSeen
            ? prev.last_seen
            : ap.lastSeen
          : prev.last_seen ?? ap.lastSeen;

      const authChanged =
        Boolean(prev.auth_changed) ||
        ap.authChanged ||
        prev.auth_classification !== ap.authClassification;

      return {
        workspace_id: workspaceId,
        bssid: ap.bssid,
        primary_ssid: ap.primarySsid ?? prev.primary_ssid,
        is_hidden_ssid: mergedSsids.length === 0,
        observed_ssids: mergedSsids,
        auth_classification: ap.authClassification,
        classification_reason: ap.classificationReason,
        raw_auth_modes: mergedAuthModes,
        deprecated_crypto: Boolean(prev.deprecated_crypto) || ap.deprecatedCrypto,
        deprecated_crypto_details:
          ap.deprecatedCryptoDetails ?? prev.deprecated_crypto_details,
        auth_changed: authChanged,
        ssid_collision: Boolean(prev.ssid_collision) || ap.ssidCollision,
        observation_count: totalCount,
        peak_rssi: peakRssi,
        weakest_rssi: weakestRssi,
        avg_rssi: avgRssi,
        channels_observed: mergedChannels,
        best_accuracy_meters: bestAccuracy,
        first_seen: firstSeen,
        last_seen: lastSeen,
        updated_at: new Date().toISOString(),
      };
    });

    const { data: upsertedAps, error: apErr } = await supabase
      .from("access_points")
      .upsert(apUpserts, { onConflict: "workspace_id,bssid" })
      .select("id, bssid");

    if (apErr || !upsertedAps) {
      throw new Error(`Failed to upsert access points: ${apErr?.message}`);
    }

    const apIdByBssid = new Map(
      upsertedAps.map((row) => [row.bssid as string, row.id as string])
    );

    // 5. Insert observations in chunks of 500
    const obsRows = parsed.validObservations.map((o) => ({
      workspace_id: workspaceId,
      survey_id: surveyId,
      scan_batch_id: batch.id,
      import_file_id: importRecord.id,
      access_point_id: apIdByBssid.get(o.bssid)!,
      bssid: o.bssid,
      ssid: o.ssid,
      is_hidden_ssid: o.isHiddenSsid,
      raw_auth_mode: o.rawAuthMode,
      auth_classification: o.authClassification,
      classification_reason: o.classificationReason,
      deprecated_crypto: o.deprecatedCrypto,
      observed_at: o.observedAt,
      raw_first_seen: o.rawFirstSeen,
      channel: o.channel,
      frequency_mhz: o.frequencyMhz,
      rssi: o.rssi,
      latitude: o.latitude,
      longitude: o.longitude,
      altitude_meters: o.altitudeMeters,
      accuracy_meters: o.accuracyMeters,
      has_valid_gps: o.hasValidGps,
      rcois: o.rcois,
      mfgr_id: o.mfgrId,
      radio_type: o.radioType,
      raw_record: o.rawRecord,
      observation_fingerprint: o.observationFingerprint,
    }));

    for (let i = 0; i < obsRows.length; i += 500) {
      const chunk = obsRows.slice(i, i + 500);
      const { error: obsErr } = await supabase
        .from("observations")
        .upsert(chunk, {
          onConflict: "workspace_id,survey_id,observation_fingerprint",
          ignoreDuplicates: true,
        });
      if (obsErr) {
        throw new Error(`Failed to persist observations: ${obsErr.message}`);
      }
    }

    // 6. Persist processing_events (warnings + rejected rows)
    const eventRows = [
      ...parsed.rejectedRows.slice(0, 200).map((r) => ({
        workspace_id: workspaceId,
        import_file_id: importRecord.id,
        severity: "error" as const,
        stage: "normalizing",
        row_number: r.rowNumber,
        code: "REJECTED_ROW",
        message: r.reason,
        raw_payload: { rawLine: r.rawLine },
      })),
      ...parsed.warnings.slice(0, 200).map((w) => ({
        workspace_id: workspaceId,
        import_file_id: importRecord.id,
        severity: "warning" as const,
        stage: "classifying",
        row_number: w.rowNumber,
        code: w.code,
        message: w.message,
        raw_payload: null,
      })),
    ];

    if (eventRows.length > 0) {
      await supabase.from("processing_events").insert(eventRows);
    }

    // 7. Finalize import_files record
    await supabase
      .from("import_files")
      .update({
        status: "completed",
        new_bssids_count: newBssidsCount,
        completed_at: new Date().toISOString(),
      })
      .eq("id", importRecord.id);

    reportStage("completed");

    return {
      importFileId: importRecord.id,
      surveyId,
      surveyName: resolvedSurveyName,
      filename: file.name,
      sha256,
      hasWiglePreamble: parsed.hasWiglePreamble,
      totalRows: parsed.totalRows,
      validObservations: parsed.validObservations.length,
      uniqueBssidsIndexed: aggregatedAps.length,
      newBssidsCount,
      gpsObservationsCount,
      invalidRowsDropped: parsed.rejectedRows.length,
      duplicateObservations: parsed.duplicateRowsInFile,
      warningsCount: parsed.warnings.length,
      rejectedRows: parsed.rejectedRows,
      warnings: parsed.warnings,
    };
  } catch (err) {
    reportStage("failed");
    const message = err instanceof Error ? err.message : "Unknown persistence error";
    await supabase
      .from("import_files")
      .update({ status: "failed", error_message: message })
      .eq("id", importRecord.id);
    throw err;
  }
}
