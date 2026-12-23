-- Discovery: pages found by web search, waiting to be checked or already judged.
-- Written only by the scraper (service-role key). RLS on with no policies = the app can't read it.

create table if not exists discovery_candidates (
  url         text primary key,           -- normalised (no www/utm/hash, https)
  title       text,
  snippet     text,
  query       text,                       -- which search found it
  score       integer not null default 0, -- triage score before any model call
  status      text not null default 'pending'
              check (status in ('pending', 'accepted', 'rejected', 'error')),
  reason      text,
  found_at    timestamptz not null default now(),
  checked_at  timestamptz
);
create index if not exists discovery_candidates_status_idx on discovery_candidates (status, found_at);

-- Small key/value store: daily budget usage, query rotation cursor, last full scrape.
create table if not exists discovery_meta (
  key   text primary key,
  value jsonb
);

alter table discovery_candidates enable row level security;
alter table discovery_meta enable row level security;

-- Explicit grants (newer projects don't always grant these on tables made in SQL).
-- RLS still decides which rows: the app can only read visible listings.
grant select on public.competitions to anon, authenticated;
grant all on public.competitions, public.sources, public.discovery_candidates, public.discovery_meta to service_role;

-- Make the API notice the new tables immediately.
notify pgrst, 'reload schema';
