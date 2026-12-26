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

-- V8.1 phase 2: plans. The limits live in this table, so the owner can change them in the
-- Table Editor without a new deploy. The app's server reads the same table.
create table if not exists public.plan_limits (
  plan        text primary key check (plan in ('free', 'pro', 'team')),
  max_cases   integer not null check (max_cases >= 0),
  ai_per_day  integer not null check (ai_per_day >= 0)
);
insert into public.plan_limits (plan, max_cases, ai_per_day) values
  ('free', 10, 20), ('pro', 500, 400), ('team', 2000, 1500)
on conflict (plan) do nothing;
alter table public.plan_limits enable row level security;
drop policy if exists "plan_limits: read" on public.plan_limits;
create policy "plan_limits: read" on public.plan_limits for select to anon, authenticated using (true);
revoke insert, update, delete on public.plan_limits from anon, authenticated, public;
grant select on public.plan_limits to anon, authenticated;

-- One row per person with their subscription. Only the server writes here (webhook from the
-- payment company, with the service role key); the person can only read their own row.
create table if not exists public.subscriptions (
  owner                uuid primary key references auth.users(id) on delete cascade,
  plan                 text not null default 'pro' check (plan in ('pro', 'team')),
  status               text not null default 'none',
  customer_id          text,
  sub_id               text,
  price_id             text,
  cycle                text,
  current_period_end   timestamptz,
  cancel_at_period_end boolean not null default false,
  trial_end            timestamptz,
  trial_used           boolean not null default false,
  event_at             bigint not null default 0,
  updated_at           timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;
drop policy if exists "subscriptions: read own" on public.subscriptions;
create policy "subscriptions: read own" on public.subscriptions for select to authenticated using (owner = auth.uid());
revoke all on public.subscriptions from anon, public;
revoke insert, update, delete on public.subscriptions from authenticated;
grant select on public.subscriptions to authenticated;
create index if not exists subscriptions_customer on public.subscriptions (customer_id);

-- The plan in force: a paid plan while the subscription is active, in trial, or up to 7 days
-- after a failed payment (time to fix the card). Everything else is free.
create or replace function public.plan_of(o uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select s.plan from public.subscriptions s
    where s.owner = o
      and (s.status in ('active', 'trialing')
           or (s.status = 'past_due' and (s.current_period_end is null or s.current_period_end > now() - interval '7 days')))
  ), 'free')
$$;
revoke all on function public.plan_of(uuid) from public, anon;

-- Limit: the plan's number of cases per person, so one account can't fill the database.
-- Only new cases count; editing or deleting one is always allowed, also after a downgrade.
create or replace function public.cases_quota() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lim integer;
begin
  if exists (select 1 from public.cases where owner = new.owner and id = new.id) then return new; end if;
  select max_cases into lim from public.plan_limits where plan = public.plan_of(new.owner);
  if (select count(*) from public.cases where owner = new.owner and not deleted) >= coalesce(lim, 10) then
    raise exception 'quota' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists cases_quota on public.cases;
create trigger cases_quota before insert on public.cases
  for each row execute function public.cases_quota();
