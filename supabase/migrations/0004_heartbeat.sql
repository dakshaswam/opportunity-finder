-- Let the app show when the scraper last ran ("Live · checked 3m ago").
-- Only the 'last_tick' row is readable; budgets and the query cursor stay private.
grant select on public.discovery_meta to anon, authenticated;

drop policy if exists "read scraper heartbeat" on public.discovery_meta;
create policy "read scraper heartbeat" on public.discovery_meta
  for select to anon, authenticated
  using (key = 'last_tick');

notify pgrst, 'reload schema';
