export type AuthClassification =
  | "OPEN"
  | "ENHANCED_OPEN"
  | "PROTECTED"
  | "UNKNOWN";

export type GhostState =
  | "IDLE"
  | "SCANNING"
  | "INGESTING"
  | "ANALYZING"
  | "ALERT"
  | "COMPLETE"
  | "EMPTY";

export type IngestionStage =
  | "uploading"
  | "validating"
  | "parsing"
  | "normalizing"
  | "deduplicating"
  | "classifying"
  | "persisting"
  | "completed"
  | "failed";

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  created_by: string;
  created_at: string;
}

export interface Survey {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  location_label: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
}

export interface ImportFileRecord {
  id: string;
  workspace_id: string;
  survey_id: string;
  scan_batch_id: string;
  filename: string;
  file_size_bytes: number;
  sha256: string;
  status: IngestionStage;
  has_wigle_preamble: boolean;
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  duplicate_rows: number;
  unique_bssids_indexed: number;
  new_bssids_count: number;
  gps_observations_count: number;
  warnings_count: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface AccessPointRecord {
  id: string;
  workspace_id: string;
  bssid: string;
  primary_ssid: string | null;
  is_hidden_ssid: boolean;
  observed_ssids: string[];
  auth_classification: AuthClassification;
  classification_reason: string;
  raw_auth_modes: string[];
  deprecated_crypto: boolean;
  deprecated_crypto_details: string | null;
  auth_changed: boolean;
  ssid_collision: boolean;
  observation_count: number;
  peak_rssi: number | null;
  weakest_rssi: number | null;
  avg_rssi: number | null;
  channels_observed: number[];
  best_accuracy_meters: number | null;
  first_seen: string | null;
  last_seen: string | null;
}

export interface ObservationRecord {
  id: string;
  workspace_id: string;
  survey_id: string;
  scan_batch_id: string;
  import_file_id: string;
  access_point_id: string;
  bssid: string;
  ssid: string | null;
  is_hidden_ssid: boolean;
  raw_auth_mode: string | null;
  auth_classification: AuthClassification;
  classification_reason: string;
  deprecated_crypto: boolean;
  observed_at: string | null;
  raw_first_seen: string | null;
  channel: number | null;
  frequency_mhz: number | null;
  rssi: number | null;
  latitude: number | null;
  longitude: number | null;
  altitude_meters: number | null;
  accuracy_meters: number | null;
  has_valid_gps: boolean;
  rcois: string | null;
  mfgr_id: string | null;
  radio_type: string | null;
  observation_fingerprint: string;
  created_at: string;
}

export interface ProcessingEventRecord {
  id: string;
  workspace_id: string;
  import_file_id: string;
  severity: "info" | "warning" | "error";
  stage: string;
  row_number: number | null;
  code: string;
  message: string;
  raw_payload: Record<string, unknown> | null;
  created_at: string;
}

export interface LabTestRecord {
  id: string;
  workspace_id: string;
  target_bssid: string;
  target_ssid: string | null;
  auth_configuration: string;
  pmf_policy: "Disabled" | "Optional" | "Required";
  pmf_evidence: string;
  client_device: string;
  baseline_connectivity: string;
  observed_outcome: string;
  reconnect_latency_ms: number | null;
  operator_notes: string | null;
  tested_at: string;
  created_at: string;
}
