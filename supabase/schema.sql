-- ZoroxGojo Supabase Schema
-- Run this entire file in the Supabase SQL Editor in one go.
-- It is idempotent and safe to re-run.
--
-- IMPORTANT: Edit your friend's display name on the ('b', 'Friend', ...) line below
-- before running (or update it later in the profiles table).

create extension if not exists pgcrypto;

-- 1. Profiles ('a' and 'b')
create table if not exists public.profiles (
  id text primary key check (id in ('a', 'b')),
  display_name text not null check (char_length(trim(display_name)) between 1 and 40),
  color text not null default '#a3e635',
  goal_steps int not null default 10000 check (goal_steps between 1000 and 100000),
  goal_water_l numeric(4,2) not null default 3 check (goal_water_l > 0 and goal_water_l <= 15),
  goal_sleep_h numeric(4,2) not null default 8 check (goal_sleep_h > 0 and goal_sleep_h <= 24),
  goal_workout_min int not null default 45 check (goal_workout_min between 5 and 600),
  updated_at timestamptz not null default now()
);

-- Seed the two profiles. Edit 'Friend' on the second line to your friend's name!
insert into public.profiles (id, display_name, color, goal_steps, goal_water_l, goal_sleep_h, goal_workout_min)
values
  ('a', 'Zeeshan', '#a3e635', 10000, 3, 8, 45),
  ('b', 'Friend', '#a78bfa', 10000, 3, 8, 45) -- <-- Edit your friend's name here
on conflict (id) do nothing;

-- 2. Daily Logs
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  person_id text not null references public.profiles(id) on delete cascade,
  log_date date not null,
  steps int check (steps is null or (steps >= 0 and steps <= 100000)),
  water_liters numeric(4,2) check (water_liters is null or (water_liters >= 0 and water_liters <= 15)),
  sleep_hours numeric(4,2) check (sleep_hours is null or (sleep_hours >= 0 and sleep_hours <= 24)),
  weight_kg numeric(5,2) check (weight_kg is null or (weight_kg >= 20 and weight_kg <= 300)),
  calories_burned int check (calories_burned is null or (calories_burned >= 0 and calories_burned <= 10000)),
  mood smallint check (mood is null or (mood >= 1 and mood <= 5)),
  notes text check (notes is null or char_length(notes) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (person_id, log_date)
);

-- 3. Workouts (multiple per day allowed)
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  person_id text not null references public.profiles(id) on delete cascade,
  log_date date not null,
  type text not null check (char_length(trim(type)) between 1 and 40),
  duration_min int not null check (duration_min >= 1 and duration_min <= 600),
  intensity smallint not null check (intensity >= 1 and intensity <= 5),
  calories int check (calories is null or (calories >= 0 and calories <= 10000)),
  note text check (note is null or char_length(note) <= 140),
  created_at timestamptz not null default now()
);

-- 4. PIN brute-force tracking (service role only)
create table if not exists public.pin_attempts (
  id uuid primary key default gen_random_uuid(),
  ip text not null,
  attempted_at timestamptz not null default now()
);

-- 5. Indexes
create index if not exists idx_daily_logs_person_date
  on public.daily_logs (person_id, log_date);

create index if not exists idx_workouts_person_date
  on public.workouts (person_id, log_date);

create index if not exists idx_pin_attempts_ip_attempted_at
  on public.pin_attempts (ip, attempted_at);

-- 6. updated_at trigger on daily_logs (and profiles)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_daily_logs_updated_at on public.daily_logs;
create trigger trg_daily_logs_updated_at
  before update on public.daily_logs
  for each row
  execute function public.set_updated_at();

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- 7. Row Level Security (public SELECT on profiles, daily_logs, workouts; service role only for writes and pin_attempts)
alter table public.profiles enable row level security;
alter table public.daily_logs enable row level security;
alter table public.workouts enable row level security;
alter table public.pin_attempts enable row level security;

-- Drop any existing policies on these tables to ensure clean state
drop policy if exists "Public read profiles" on public.profiles;
create policy "Public read profiles"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read daily_logs" on public.daily_logs;
create policy "Public read daily_logs"
  on public.daily_logs
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read workouts" on public.workouts;
create policy "Public read workouts"
  on public.workouts
  for select
  to anon, authenticated
  using (true);

-- Intentionally NO INSERT, UPDATE, DELETE policies for anon/authenticated on any table.
-- Intentionally NO policies at all on pin_attempts (service role bypasses RLS).

-- 8. Enable Supabase Realtime on daily_logs and workouts (idempotent)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'daily_logs'
    ) then
      alter publication supabase_realtime add table public.daily_logs;
    end if;

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'workouts'
    ) then
      alter publication supabase_realtime add table public.workouts;
    end if;
  end if;
end;
$$;
