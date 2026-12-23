-- AIS Lucky Number initial schema
create extension if not exists pgcrypto;
create table if not exists public.lucky_numbers (
 id uuid primary key default gen_random_uuid(),
 branch text not null,
 number_name text not null default '',
 phone text not null check (phone ~ '^0[0-9]{9}$'),
 package_price numeric(12,2) not null default 0 check(package_price>=0),
 contract_months integer not null default 0 check(contract_months>=0),
 price numeric(12,2) not null default 0 check(price>=0),
 batch_start date not null default current_date,
 expires_at date not null,
 status text not null default 'available' check(status in ('available','reserved','sold','archived')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(phone, batch_start)
);
create index if not exists lucky_numbers_branch_idx on public.lucky_numbers(branch);
create index if not exists lucky_numbers_expiry_idx on public.lucky_numbers(expires_at);
create or replace function public.set_lucky_number_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
drop trigger if exists trg_lucky_numbers_updated_at on public.lucky_numbers;
create trigger trg_lucky_numbers_updated_at before update on public.lucky_numbers for each row execute function public.set_lucky_number_updated_at();
-- Expired stock is archived, not physically deleted, preserving an audit trail.
create or replace function public.archive_expired_lucky_numbers() returns integer language plpgsql security definer set search_path=public as $$ declare affected integer; begin update public.lucky_numbers set status='archived' where expires_at < current_date and status='available'; get diagnostics affected=row_count; return affected; end $$;
alter table public.lucky_numbers enable row level security;
-- No anonymous/public policies are created. Add authenticated staff policies after defining the shop access model.
