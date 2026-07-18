-- Garnprjón v3 — initial server schema. Applied via the SQL editor (docs/OPS.md).

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'paid')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles
  for select using ((select auth.uid()) = user_id);
-- No insert/update/delete policies: rows are created by trigger below and the
-- tier column is only ever changed with the service role (v4 payments).

create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.patterns (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,               -- client-generated id; unique per user
  data jsonb not null,            -- the Pattern object
  progress jsonb not null default '[]'::jsonb,  -- done row ids
  meta jsonb not null default '{}'::jsonb,      -- { startedAt?, completedAt? }
  updated_at timestamptz not null,              -- client clock; LWW key
  deleted_at timestamptz,                        -- tombstone
  primary key (user_id, id)
);
alter table public.patterns enable row level security;
create policy "own patterns" on public.patterns
  for all using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ENTITLEMENTS — the single server-side definition. v4 edits ONLY this
-- function (and src/lib/entitlements.ts client-side). null = unlimited.
create function public.pattern_limit(t text)
returns int
language sql immutable
as $$ select case t when 'free' then 20 else null end $$;

create function public.enforce_pattern_limit()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  lim int;
  cnt int;
begin
  select public.pattern_limit(tier) into lim from public.profiles where user_id = new.user_id;
  if lim is null then return new; end if;
  select count(*) into cnt from public.patterns
    where user_id = new.user_id and deleted_at is null;
  if cnt >= lim then
    raise exception 'pattern_limit_exceeded';
  end if;
  return new;
end;
$$;
create trigger patterns_limit
  before insert on public.patterns
  for each row execute function public.enforce_pattern_limit();

-- Tombstone purge after 30 days. Requires the pg_cron extension
-- (Dashboard -> Database -> Extensions -> enable pg_cron). If unavailable,
-- run the DELETE manually now and then — it is an optimization, not correctness.
create extension if not exists pg_cron;
select cron.schedule(
  'purge-pattern-tombstones',
  '0 4 * * *',
  $$ delete from public.patterns where deleted_at is not null and deleted_at < now() - interval '30 days' $$
);
