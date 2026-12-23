-- AIS Lucky Number: locations, branch accounts, and cross-location search
-- Apply only to Singapore project lzoovqniexazdipseift.
create extension if not exists pgcrypto;

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  login_email text not null unique,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

alter table public.lucky_numbers
  add column if not exists location_id uuid references public.locations(id) on delete set null;
alter table public.lucky_numbers
  add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.lucky_numbers
  add column if not exists updated_by uuid references auth.users(id) on delete set null;
create index if not exists lucky_numbers_location_idx on public.lucky_numbers(location_id);
create index if not exists lucky_numbers_phone_idx on public.lucky_numbers(phone);

create or replace function public.current_location_id()
returns uuid language sql stable security invoker
set search_path = public
as $$
  select p.location_id from public.user_profiles p where p.user_id = (select auth.uid())
$$;

create or replace function public.is_system_owner()
returns boolean language sql stable security invoker
set search_path = public
as $$
  select coalesce((select auth.jwt()->'app_metadata'->>'role') = 'owner', false)
$$;

alter table public.locations enable row level security;
alter table public.user_profiles enable row level security;
alter table public.lucky_numbers enable row level security;

drop policy if exists "locations readable by signed in users" on public.locations;
create policy "locations readable by signed in users" on public.locations
for select to authenticated using (true);

drop policy if exists "owner manages locations" on public.locations;
create policy "owner manages locations" on public.locations
for all to authenticated using (public.is_system_owner())
with check (public.is_system_owner());

drop policy if exists "users read own profile" on public.user_profiles;
create policy "users read own profile" on public.user_profiles
for select to authenticated using (user_id = (select auth.uid()) or public.is_system_owner());

drop policy if exists "owner manages profiles" on public.user_profiles;
create policy "owner manages profiles" on public.user_profiles
for all to authenticated using (public.is_system_owner())
with check (public.is_system_owner());

drop policy if exists "all branches can search numbers" on public.lucky_numbers;
create policy "all branches can search numbers" on public.lucky_numbers
for select to authenticated using (true);

drop policy if exists "branch manages own numbers" on public.lucky_numbers;
create policy "branch manages own numbers" on public.lucky_numbers
for all to authenticated
using (public.is_system_owner() or location_id = public.current_location_id())
with check (public.is_system_owner() or location_id = public.current_location_id());

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.locations, public.user_profiles, public.lucky_numbers to authenticated;

create or replace function public.set_lucky_number_audit()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
  new.updated_at = now();
  new.updated_by = auth.uid();
  if tg_op = 'INSERT' then new.created_by = auth.uid(); end if;
  return new;
end $$;
drop trigger if exists trg_lucky_numbers_audit on public.lucky_numbers;
create trigger trg_lucky_numbers_audit before insert or update on public.lucky_numbers
for each row execute function public.set_lucky_number_audit();

-- Expired rows are archived, never hard-deleted, for audit/history.
create or replace function public.archive_expired_lucky_numbers()
returns integer language plpgsql security invoker set search_path=public as $$
declare affected integer;
begin
 update public.lucky_numbers set status='archived'
 where expires_at < current_date and status='available';
 get diagnostics affected = row_count;
 return affected;
end $$;
