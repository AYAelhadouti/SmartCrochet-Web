-- Cloud backup + live updates between devices (src/services/AutoBackup.js).
-- Run once in Supabase: Dashboard -> SQL Editor -> paste -> Run. Safe to run again.

-- 1. One row per user: the latest snapshot of their projects, parts, sessions and counts.
create table if not exists public.user_backups (
  user_id    text primary key,
  snapshot   jsonb not null,
  updated_at timestamptz not null default now()
);

-- 2. Live updates: let Supabase Realtime announce changes to this table, so the
--    other devices download a new backup as soon as it is uploaded.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_backups'
  ) then
    alter publication supabase_realtime add table public.user_backups;
  end if;
end $$;

-- 3. Access rules. Needed once the app uses the public anon key instead of the
--    service_role key (src/lib/supabase.js): each signed-in user can only read and
--    write their own row. Realtime also uses the "select" rule to decide who
--    gets notified.
alter table public.user_backups enable row level security;

drop policy if exists "own backup: read"   on public.user_backups;
drop policy if exists "own backup: insert" on public.user_backups;
drop policy if exists "own backup: update" on public.user_backups;

create policy "own backup: read"   on public.user_backups
  for select using (auth.uid()::text = user_id);
create policy "own backup: insert" on public.user_backups
  for insert with check (auth.uid()::text = user_id);
create policy "own backup: update" on public.user_backups
  for update using (auth.uid()::text = user_id) with check (auth.uid()::text = user_id);
