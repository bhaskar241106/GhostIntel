-- GHOST INTEL — Canonical PostgreSQL Schema & Row Level Security
-- Target: Supabase PostgreSQL

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  callsign text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. WORKSPACES
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. WORKSPACE MEMBERS
create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'analyst', 'viewer')) default 'owner',
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

-- 4. SURVEYS
create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text,
  location_label text,
  started_at timestamptz,
  ended_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. SCAN BATCHES
create table if not exists public.scan_batches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  survey_id uuid not null references public.surveys(id) on delete cascade,
  label text not null,
  device_source text not null default 'GhostESP Companion',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. IMPORT FILES (SHA-256 idempotency per workspace)
create table if not exists public.import_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  survey_id uuid not null references public.surveys(id) on delete cascade,
  scan_batch_id uuid not null references public.scan_batches(id) on delete cascade,
  filename text not null,
  file_size_bytes bigint not null,
  sha256 text not null,
  status text not null check (status in (
    'uploading', 'validating', 'parsing', 'normalizing',
    'deduplicating', 'classifying', 'persisting', 'completed', 'failed'
  )) default 'uploading',
  has_wigle_preamble boolean not null default false,
  total_rows integer not null default 0,
  valid_rows integer not null default 0,
  invalid_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  unique_bssids_indexed integer not null default 0,
  new_bssids_count integer not null default 0,
  gps_observations_count integer not null default 0,
  warnings_count integer not null default 0,
  error_message text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (workspace_id, sha256)
);

-- 7. ACCESS POINTS (BSSID-indexed canonical inventory per workspace)
create table if not exists public.access_points (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  bssid text not null,
  primary_ssid text,
  is_hidden_ssid boolean not null default false,
  observed_ssids jsonb not null default '[]'::jsonb,
  auth_classification text not null check (auth_classification in ('OPEN', 'ENHANCED_OPEN', 'PROTECTED', 'UNKNOWN')) default 'UNKNOWN',
  classification_reason text not null,
  raw_auth_modes jsonb not null default '[]'::jsonb,
  deprecated_crypto boolean not null default false,
  deprecated_crypto_details text,
  auth_changed boolean not null default false,
  ssid_collision boolean not null default false,
  observation_count integer not null default 0,
  peak_rssi integer,
  weakest_rssi integer,
  avg_rssi numeric(6,2),
  channels_observed jsonb not null default '[]'::jsonb,
  best_accuracy_meters numeric(10,2),
  first_seen timestamptz,
  last_seen timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, bssid)
);

-- 8. OBSERVATIONS (Every valid telemetry row, preserving raw + normalized values)
create table if not exists public.observations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  survey_id uuid not null references public.surveys(id) on delete cascade,
  scan_batch_id uuid not null references public.scan_batches(id) on delete cascade,
  import_file_id uuid not null references public.import_files(id) on delete cascade,
  access_point_id uuid not null references public.access_points(id) on delete cascade,
  bssid text not null,
  ssid text,
  is_hidden_ssid boolean not null default false,
  raw_auth_mode text,
  auth_classification text not null check (auth_classification in ('OPEN', 'ENHANCED_OPEN', 'PROTECTED', 'UNKNOWN')),
  classification_reason text not null,
  deprecated_crypto boolean not null default false,
  observed_at timestamptz,
  raw_first_seen text,
  channel integer,
  frequency_mhz integer,
  rssi integer,
  latitude double precision,
  longitude double precision,
  altitude_meters double precision,
  accuracy_meters double precision,
  has_valid_gps boolean not null default false,
  rcois text,
  mfgr_id text,
  radio_type text,
  raw_record jsonb not null,
  observation_fingerprint text not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, survey_id, observation_fingerprint)
);

-- 9. PROCESSING EVENTS (Audit trail for ingestion warnings and rejected rows)
create table if not exists public.processing_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  import_file_id uuid not null references public.import_files(id) on delete cascade,
  severity text not null check (severity in ('info', 'warning', 'error')),
  stage text not null,
  row_number integer,
  code text not null,
  message text not null,
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

-- 10. LAB TESTS (Isolated Controlled Wireless Resilience Lab — NEVER mixed with passive telemetry)
create table if not exists public.lab_tests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  target_bssid text not null,
  target_ssid text,
  auth_configuration text not null,
  pmf_policy text not null check (pmf_policy in ('Disabled', 'Optional', 'Required')),
  pmf_evidence text not null,
  client_device text not null,
  baseline_connectivity text not null,
  observed_outcome text not null,
  reconnect_latency_ms integer,
  operator_notes text,
  tested_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- INDEXES
create index if not exists idx_workspace_members_user on public.workspace_members(user_id);
create index if not exists idx_surveys_workspace on public.surveys(workspace_id);
create index if not exists idx_scan_batches_survey on public.scan_batches(survey_id);
create index if not exists idx_import_files_workspace_created on public.import_files(workspace_id, created_at desc);
create index if not exists idx_access_points_workspace_bssid on public.access_points(workspace_id, bssid);
create index if not exists idx_access_points_workspace_auth on public.access_points(workspace_id, auth_classification);
create index if not exists idx_observations_workspace_bssid on public.observations(workspace_id, bssid);
create index if not exists idx_observations_survey on public.observations(survey_id);
create index if not exists idx_observations_observed_at on public.observations(workspace_id, observed_at desc);
create index if not exists idx_observations_ap on public.observations(access_point_id);
create index if not exists idx_processing_events_file on public.processing_events(import_file_id);
create index if not exists idx_lab_tests_workspace on public.lab_tests(workspace_id, tested_at desc);

-- HELPER: Membership check for RLS
create or replace function public.is_workspace_member(ws_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws_id and user_id = auth.uid()
  );
$$;

-- ENABLE ROW LEVEL SECURITY
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.surveys enable row level security;
alter table public.scan_batches enable row level security;
alter table public.import_files enable row level security;
alter table public.access_points enable row level security;
alter table public.observations enable row level security;
alter table public.processing_events enable row level security;
alter table public.lab_tests enable row level security;

-- RLS POLICIES
create policy "Users can view own profile" on public.profiles
  for select using (id = auth.uid());
create policy "Users can update own profile" on public.profiles
  for update using (id = auth.uid());
create policy "Users can insert own profile" on public.profiles
  for insert with check (id = auth.uid());

create policy "Members can view workspaces" on public.workspaces
  for select using (public.is_workspace_member(id) or created_by = auth.uid());
create policy "Authenticated users can create workspaces" on public.workspaces
  for insert with check (auth.uid() = created_by);
create policy "Owners can update workspaces" on public.workspaces
  for update using (
    exists (
      select 1 from public.workspace_members
      where workspace_id = id and user_id = auth.uid() and role = 'owner'
    )
  );

create policy "Members can view membership" on public.workspace_members
  for select using (public.is_workspace_member(workspace_id) or user_id = auth.uid());
create policy "Users can join own created workspace" on public.workspace_members
  for insert with check (
    user_id = auth.uid() or exists (
      select 1 from public.workspaces where id = workspace_id and created_by = auth.uid()
    )
  );

create policy "Members can access surveys" on public.surveys
  for all using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "Members can access scan_batches" on public.scan_batches
  for all using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "Members can access import_files" on public.import_files
  for all using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "Members can access access_points" on public.access_points
  for all using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "Members can access observations" on public.observations
  for all using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "Members can access processing_events" on public.processing_events
  for all using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy "Members can access lab_tests" on public.lab_tests
  for all using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- AUTO-BOOTSTRAP PROFILE + DEFAULT WORKSPACE ON USER SIGNUP
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_ws_id uuid;
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email, 'operator'), '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.workspaces (name, slug, created_by)
  values (
    'Primary Recon Workspace',
    'recon-' || substr(new.id::text, 1, 8),
    new.id
  )
  returning id into new_ws_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new_ws_id, new.id, 'owner');

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
