-- Fast BC: cloud storage for business cases (run once in Supabase > SQL Editor > New query > Run).
-- Each person only ever reads or writes their own rows: Row Level Security is on and every
-- policy checks owner = auth.uid(). The browser uses only the public anon key plus the
-- person's own session token; the service role key stays in Netlify (account deletion only).

create table if not exists public.cases (
  owner      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null check (char_length(id) between 1 and 40),
  data       jsonb,
  deleted    boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner, id),
  constraint cases_data_size check (data is null or pg_column_size(data) < 2000000)
);

alter table public.cases enable row level security;
alter table public.cases force row level security;

drop policy if exists "cases: read own"   on public.cases;
drop policy if exists "cases: insert own" on public.cases;
drop policy if exists "cases: update own" on public.cases;
drop policy if exists "cases: delete own" on public.cases;
create policy "cases: read own"   on public.cases for select to authenticated using (owner = auth.uid());
create policy "cases: insert own" on public.cases for insert to authenticated with check (owner = auth.uid());
create policy "cases: update own" on public.cases for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "cases: delete own" on public.cases for delete to authenticated using (owner = auth.uid());

revoke all on public.cases from anon;
revoke all on public.cases from public;
grant select, insert, update, delete on public.cases to authenticated;

-- The server clock decides updated_at, so a wrong phone clock can't win every sync.
create or replace function public.cases_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists cases_touch on public.cases;
create trigger cases_touch before insert or update on public.cases
  for each row execute function public.cases_touch();

-- Limit: 500 cases per person, so one account can't fill the database.
create or replace function public.cases_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.cases where owner = new.owner and id = new.id)
     and (select count(*) from public.cases where owner = new.owner and not deleted) >= 500 then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists cases_quota on public.cases;
create trigger cases_quota before insert on public.cases
  for each row execute function public.cases_quota();
