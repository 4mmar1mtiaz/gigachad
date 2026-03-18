-- Proposal Generation Platform — initial schema

-- Enable UUID extension
create extension if not exists "pgcrypto";

-- ─── projects ─────────────────────────────────────────────────────────────────
create table if not exists projects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─── inputs ───────────────────────────────────────────────────────────────────
create table if not exists inputs (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects(id) on delete cascade,
  website_url      text,
  capability_text  text,
  rfp_text         text,
  pricing_input    jsonb,
  created_at       timestamptz not null default now()
);

-- ─── extracted_data ───────────────────────────────────────────────────────────
create table if not exists extracted_data (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects(id) on delete cascade,
  company_info     jsonb,
  capability_data  jsonb,
  rfp_data         jsonb,
  created_at       timestamptz not null default now()
);

-- ─── proposals ────────────────────────────────────────────────────────────────
create table if not exists proposals (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects(id) on delete cascade,
  content      text,
  sections     jsonb,
  edit_history jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ─── updated_at trigger ───────────────────────────────────────────────────────
create or replace function update_updated_at_column()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_updated_at
  before update on projects
  for each row execute function update_updated_at_column();

create trigger proposals_updated_at
  before update on proposals
  for each row execute function update_updated_at_column();

-- ─── RLS (Row Level Security) — disable for now, enable per your auth setup ──
-- alter table projects enable row level security;
-- alter table inputs enable row level security;
-- alter table extracted_data enable row level security;
-- alter table proposals enable row level security;
