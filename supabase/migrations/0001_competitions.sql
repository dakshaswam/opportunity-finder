-- Step 1: competition listings + scraper bookkeeping.
-- Run in the Supabase SQL editor (or `supabase db push`). Later steps add
-- profiles, interests, teams (sign-in step) on top of this.

create table if not exists public.competitions (
  id                text primary key,              -- stable hash of source page + name (scraper/src/validate.ts)
  source_url        text not null,
  name              text not null,
  host              text not null,
  category          text not null check (category in ('stock_pitch', 'case', 'investing', 'other')),
  cycle             text,
  deadline          date,                          -- null = not stated on the page
  event_date        date,
  team_min          int check (team_min between 1 and 12),
  team_max          int check (team_max between 1 and 12),
  prize             text,
  format            text check (format in ('virtual', 'in_person', 'hybrid')),
  location          text,
  levels            text[] not null default '{}',
  years_allowed     text[],
  school_scope      text not null default 'unclear'
                      check (school_scope in ('any_school', 'host_school_only', 'invited_schools', 'unclear')),
  school_scope_note text,
  eligibility       text not null default 'unclear'
                      check (eligibility in ('open_international', 'us_only', 'unclear')),
  eligibility_note  text,
  description       text not null default '',
  apply_url         text,
  review_status     text not null default 'auto' check (review_status in ('auto', 'approved', 'rejected')),
  active            boolean not null default true,  -- false = past edition or no longer on the source page
  last_verified     timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists competitions_feed_idx on public.competitions (active, deadline);
create index if not exists competitions_source_idx on public.competitions (source_url);

create table if not exists public.sources (
  url                text primary key,
  content_hash       text,                          -- unchanged hash => skip the Claude call
  last_fetched_at    timestamptz,
  last_changed_at    timestamptz,
  last_status        text check (last_status in ('ok', 'unchanged', 'error', 'skipped')),
  last_error         text,
  competitions_found int not null default 0
);

-- Keep updated_at honest.
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists competitions_touch on public.competitions;
create trigger competitions_touch before update on public.competitions
  for each row execute function public.touch_updated_at();

-- Row-level security: the app (anon/authenticated key) may only READ visible listings.
-- The scraper writes with the service-role key, which bypasses RLS.
alter table public.competitions enable row level security;
alter table public.sources enable row level security;   -- no policies = no app access at all

drop policy if exists "read visible competitions" on public.competitions;
create policy "read visible competitions" on public.competitions
  for select to anon, authenticated
  using (active and review_status <> 'rejected');
-- After the sign-in step, change `to anon, authenticated` to `to authenticated`
-- if listings should be members-only.
