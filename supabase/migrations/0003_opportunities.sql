-- Programs tab: internships, summer programs, startup programs, fellowships.
-- Same trust rules as competitions: eligibility claims need a quote from the page.

create table if not exists public.opportunities (
  id                text primary key,
  source_url        text not null,
  name              text not null,
  host              text not null,
  kind              text not null check (kind in ('internship', 'summer_program', 'startup', 'fellowship', 'other')),
  cycle             text,
  deadline          date,
  start_date        date,
  end_date          date,
  compensation      text,
  cost              text,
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
  work_auth_note    text,
  description       text not null default '',
  apply_url         text,
  review_status     text not null default 'auto' check (review_status in ('auto', 'approved', 'rejected')),
  active            boolean not null default true,
  last_verified     timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists opportunities_feed_idx on public.opportunities (active, deadline);
create index if not exists opportunities_source_idx on public.opportunities (source_url);

drop trigger if exists opportunities_touch on public.opportunities;
create trigger opportunities_touch before update on public.opportunities
  for each row execute function public.touch_updated_at();

alter table public.opportunities enable row level security;
drop policy if exists "read visible opportunities" on public.opportunities;
create policy "read visible opportunities" on public.opportunities
  for select to anon, authenticated
  using (active and review_status <> 'rejected');

grant select on public.opportunities to anon, authenticated;
grant all on public.opportunities to service_role;

-- Discovery now searches for both kinds of listing.
alter table public.discovery_candidates add column if not exists track text not null default 'competitions'
  check (track in ('competitions', 'opportunities'));

notify pgrst, 'reload schema';
