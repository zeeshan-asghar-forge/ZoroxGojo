-- ZoroxGojo Challenge System Migration (002)
-- Idempotent and safe to re-run on the live database.
-- Run this in the Supabase SQL Editor AFTER supabase/schema.sql.

-- 0. Profiles: notification preference + player colors
alter table public.profiles
  add column if not exists notify_activity boolean not null default true;

update public.profiles set color = '#FF9F0A' where id = 'a';
update public.profiles set color = '#0A84FF' where id = 'b';

-- 1. Challenges
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  challenger_id text not null references public.profiles(id),
  opponent_id text not null references public.profiles(id),
  title text not null check (char_length(trim(title)) between 1 and 120),
  stake text check (stake is null or char_length(stake) <= 80),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'completed', 'rejected', 'cancelled', 'expired')),
  duration_hours int not null check (duration_hours in (6, 12, 24, 48, 72, 168)),
  created_at timestamptz not null default now(),
  pending_expires_at timestamptz not null,
  responded_at timestamptz,
  started_at timestamptz,
  deadline_at timestamptz,
  completed_at timestamptz,
  winner_id text references public.profiles(id),
  result text check (result in ('win', 'draw')),
  check (challenger_id <> opponent_id)
);

create index if not exists idx_challenges_status on public.challenges (status, created_at desc);
create index if not exists idx_challenges_players on public.challenges (challenger_id, opponent_id);

-- 2. Challenge exercises (the prescription)
create table if not exists public.challenge_exercises (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  position smallint not null check (position between 1 and 6),
  name text not null check (char_length(trim(name)) between 1 and 30),
  unit text not null check (unit in ('reps', 'seconds')),
  sets smallint not null check (sets between 1 and 10),
  target int not null check (target > 0),
  unique (challenge_id, position)
);

create index if not exists idx_challenge_exercises_challenge
  on public.challenge_exercises (challenge_id, position);

-- 3. Per-player set completions
create table if not exists public.challenge_progress (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  person_id text not null references public.profiles(id),
  exercise_id uuid not null references public.challenge_exercises(id) on delete cascade,
  set_number smallint not null check (set_number >= 1),
  completed_at timestamptz not null default now(),
  unique (challenge_id, person_id, exercise_id, set_number)
);

create index if not exists idx_challenge_progress_challenge
  on public.challenge_progress (challenge_id, person_id);

-- 4. Notifications (in-app)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  person_id text not null references public.profiles(id) on delete cascade,
  from_person_id text references public.profiles(id),
  type text not null check (type in (
    'challenge_received', 'challenge_accepted', 'challenge_rejected',
    'challenge_cancelled', 'challenge_won', 'challenge_lost',
    'challenge_draw', 'challenge_expired', 'nudge', 'friend_logged'
  )),
  challenge_id uuid references public.challenges(id) on delete cascade,
  title text not null,
  body text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists idx_notifications_person
  on public.notifications (person_id, created_at desc);

-- 5. Web Push subscriptions (service role only, never exposed to anon)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  person_id text not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_person
  on public.push_subscriptions (person_id);

-- 6. Row Level Security
alter table public.challenges enable row level security;
alter table public.challenge_exercises enable row level security;
alter table public.challenge_progress enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists "Public read challenges" on public.challenges;
create policy "Public read challenges"
  on public.challenges for select to anon, authenticated using (true);

drop policy if exists "Public read challenge_exercises" on public.challenge_exercises;
create policy "Public read challenge_exercises"
  on public.challenge_exercises for select to anon, authenticated using (true);

drop policy if exists "Public read challenge_progress" on public.challenge_progress;
create policy "Public read challenge_progress"
  on public.challenge_progress for select to anon, authenticated using (true);

drop policy if exists "Public read notifications" on public.notifications;
create policy "Public read notifications"
  on public.notifications for select to anon, authenticated using (true);

-- Intentionally NO policies on push_subscriptions (service role bypasses RLS).
-- Intentionally NO write policies anywhere; all writes go through service-role RPCs.

-- 7. Realtime publication (idempotent, guarded)
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['challenges', 'challenge_exercises', 'challenge_progress', 'notifications']
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;

-- 8. Internal helper: insert a notification row
create or replace function public._insert_notification(
  p_person_id text,
  p_from_person_id text,
  p_type text,
  p_challenge_id uuid,
  p_title text,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications (person_id, from_person_id, type, challenge_id, title, body)
  values (p_person_id, p_from_person_id, p_type, p_challenge_id, p_title, left(coalesce(p_body, ''), 280));
end;
$$;

revoke all on function public._insert_notification(text, text, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public._insert_notification(text, text, text, uuid, text, text)
  to service_role;

-- 9. create_challenge
create or replace function public.create_challenge(
  p_challenger_id text,
  p_opponent_id text,
  p_title text,
  p_stake text,
  p_duration_hours int,
  p_exercises jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_challenge_id uuid;
  v_ex jsonb;
  v_pos int := 0;
  v_count int;
  v_total_sets int := 0;
begin
  if p_challenger_id is null or p_challenger_id not in ('a', 'b') then
    raise exception 'invalid_challenger';
  end if;
  if p_opponent_id is null or p_opponent_id not in ('a', 'b') or p_opponent_id = p_challenger_id then
    raise exception 'invalid_opponent';
  end if;
  if p_duration_hours not in (6, 12, 24, 48, 72, 168) then
    raise exception 'invalid_duration';
  end if;
  if p_title is null or char_length(trim(p_title)) = 0 or char_length(p_title) > 120 then
    raise exception 'invalid_title';
  end if;
  if p_stake is not null and char_length(p_stake) > 80 then
    raise exception 'invalid_stake';
  end if;
  if p_exercises is null or jsonb_typeof(p_exercises) <> 'array' then
    raise exception 'invalid_exercises';
  end if;

  select count(*) into v_count from jsonb_array_elements(p_exercises);
  if v_count < 1 or v_count > 6 then
    raise exception 'invalid_exercise_count';
  end if;

  -- One pending or active challenge between the two at a time
  if exists (
    select 1 from public.challenges
    where status in ('pending', 'active')
      and ((challenger_id = p_challenger_id and opponent_id = p_opponent_id)
        or (challenger_id = p_opponent_id and opponent_id = p_challenger_id))
  ) then
    raise exception 'challenge_in_progress';
  end if;

  insert into public.challenges (
    challenger_id, opponent_id, title, stake, duration_hours, pending_expires_at
  ) values (
    p_challenger_id, p_opponent_id, trim(p_title), nullif(trim(coalesce(p_stake, '')), ''),
    p_duration_hours, now() + interval '24 hours'
  ) returning id into v_challenge_id;

  for v_ex in select * from jsonb_array_elements(p_exercises) loop
    v_pos := v_pos + 1;
    v_total_sets := v_total_sets + (v_ex->>'sets')::int;
    insert into public.challenge_exercises (challenge_id, position, name, unit, sets, target)
    values (
      v_challenge_id,
      v_pos,
      left(trim(v_ex->>'name'), 30),
      v_ex->>'unit',
      (v_ex->>'sets')::int,
      (v_ex->>'target')::int
    );
  end loop;

  perform public._insert_notification(
    p_opponent_id, p_challenger_id, 'challenge_received', v_challenge_id,
    'New challenge', p_title
  );

  return jsonb_build_object('ok', true, 'challenge_id', v_challenge_id, 'total_sets', v_total_sets);
end;
$$;

revoke all on function public.create_challenge(text, text, text, text, int, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_challenge(text, text, text, text, int, jsonb)
  to service_role;

-- 10. respond_to_challenge (accept / reject)
create or replace function public.respond_to_challenge(
  p_challenge_id uuid,
  p_person_id text,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ch public.challenges%rowtype;
begin
  if p_action not in ('accept', 'reject') then
    raise exception 'invalid_action';
  end if;

  select * into v_ch from public.challenges where id = p_challenge_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_ch.status <> 'pending' then
    raise exception 'not_pending';
  end if;
  if v_ch.opponent_id <> p_person_id then
    raise exception 'not_opponent';
  end if;
  if now() > v_ch.pending_expires_at then
    -- Lazy expiry is handled by resolve_expired_challenges(); just reject here.
    raise exception 'pending_expired';
  end if;

  if p_action = 'accept' then
    update public.challenges
      set status = 'active',
          responded_at = now(),
          started_at = now(),
          deadline_at = now() + make_interval(hours => v_ch.duration_hours)
      where id = p_challenge_id;
    perform public._insert_notification(
      v_ch.challenger_id, p_person_id, 'challenge_accepted', p_challenge_id,
      'Challenge accepted', v_ch.title
    );
    return jsonb_build_object('ok', true, 'status', 'active');
  else
    update public.challenges
      set status = 'rejected', responded_at = now()
      where id = p_challenge_id;
    perform public._insert_notification(
      v_ch.challenger_id, p_person_id, 'challenge_rejected', p_challenge_id,
      'Challenge declined', v_ch.title
    );
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;
end;
$$;

revoke all on function public.respond_to_challenge(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.respond_to_challenge(uuid, text, text)
  to service_role;

-- 11. cancel_challenge (challenger cancels while pending)
create or replace function public.cancel_challenge(
  p_challenge_id uuid,
  p_person_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ch public.challenges%rowtype;
begin
  select * into v_ch from public.challenges where id = p_challenge_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_ch.challenger_id <> p_person_id then
    raise exception 'not_challenger';
  end if;
  if v_ch.status <> 'pending' then
    raise exception 'not_pending';
  end if;

  update public.challenges set status = 'cancelled' where id = p_challenge_id;
  perform public._insert_notification(
    v_ch.opponent_id, p_person_id, 'challenge_cancelled', p_challenge_id,
    'Challenge cancelled', v_ch.title
  );
  return jsonb_build_object('ok', true, 'status', 'cancelled');
end;
$$;

revoke all on function public.cancel_challenge(uuid, text)
  from public, anon, authenticated;
grant execute on function public.cancel_challenge(uuid, text)
  to service_role;

-- 12. complete_set — enforces timing rule, decides winner atomically
create or replace function public.complete_set(
  p_challenge_id uuid,
  p_person_id text,
  p_exercise_id uuid,
  p_set_number smallint
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ch public.challenges%rowtype;
  v_ex public.challenge_exercises%rowtype;
  v_prev timestamptz;
  v_baseline timestamptz;
  v_min_seconds numeric;
  v_done int;
  v_total int;
  v_winner text;
begin
  select * into v_ch from public.challenges where id = p_challenge_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_ch.status <> 'active' then
    raise exception 'not_active';
  end if;
  if p_person_id is null or p_person_id not in (v_ch.challenger_id, v_ch.opponent_id) then
    raise exception 'not_participant';
  end if;
  if now() > v_ch.deadline_at then
    raise exception 'deadline_passed';
  end if;

  select * into v_ex from public.challenge_exercises
    where id = p_exercise_id and challenge_id = p_challenge_id;
  if not found then
    raise exception 'exercise_not_found';
  end if;
  if p_set_number is null or p_set_number < 1 or p_set_number > v_ex.sets then
    raise exception 'invalid_set_number';
  end if;

  -- Anti-cheat timing: a set can only be completed after enough real time has
  -- passed since this player's previous set (or since the challenge started).
  -- reps: target * 0.75 seconds per set; seconds unit: target seconds per set.
  select max(completed_at) into v_prev
    from public.challenge_progress
    where challenge_id = p_challenge_id and person_id = p_person_id;

  v_baseline := coalesce(v_prev, v_ch.started_at);
  v_min_seconds := case
    when v_ex.unit = 'seconds' then v_ex.target::numeric
    else v_ex.target::numeric * 0.75
  end;

  if now() < v_baseline + make_interval(secs => v_min_seconds) then
    raise exception 'too_early';
  end if;

  insert into public.challenge_progress (challenge_id, person_id, exercise_id, set_number)
  values (p_challenge_id, p_person_id, p_exercise_id, p_set_number)
  on conflict (challenge_id, person_id, exercise_id, set_number) do nothing;

  if not found then
    raise exception 'set_already_done';
  end if;

  -- Did this player finish every set?
  select count(*) into v_done
    from public.challenge_progress
    where challenge_id = p_challenge_id and person_id = p_person_id;

  select coalesce(sum(sets), 0) into v_total
    from public.challenge_exercises
    where challenge_id = p_challenge_id;

  if v_done >= v_total then
    v_winner := p_person_id;
    update public.challenges
      set status = 'completed', result = 'win', winner_id = v_winner,
          completed_at = now()
      where id = p_challenge_id;

    perform public._insert_notification(
      v_winner, null, 'challenge_won', p_challenge_id,
      'Challenge won', v_ch.title
    );
    perform public._insert_notification(
      case when v_ch.challenger_id = v_winner then v_ch.opponent_id else v_ch.challenger_id end,
      v_winner, 'challenge_lost', p_challenge_id,
      'Challenge lost', v_ch.title
    );

    return jsonb_build_object(
      'ok', true, 'status', 'completed', 'result', 'win',
      'winner_id', v_winner, 'completed', true
    );
  end if;

  return jsonb_build_object('ok', true, 'status', 'active', 'completed', false);
end;
$$;

revoke all on function public.complete_set(uuid, text, uuid, smallint)
  from public, anon, authenticated;
grant execute on function public.complete_set(uuid, text, uuid, smallint)
  to service_role;

-- 13. undo_set — remove the player's most recent completed set while active
create or replace function public.undo_set(
  p_challenge_id uuid,
  p_person_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ch public.challenges%rowtype;
  v_row public.challenge_progress%rowtype;
begin
  select * into v_ch from public.challenges where id = p_challenge_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  if v_ch.status <> 'active' then
    raise exception 'not_active';
  end if;
  if p_person_id is null or p_person_id not in (v_ch.challenger_id, v_ch.opponent_id) then
    raise exception 'not_participant';
  end if;

  select * into v_row
    from public.challenge_progress
    where challenge_id = p_challenge_id and person_id = p_person_id
    order by completed_at desc, id desc
    limit 1
    for update;

  if not found then
    raise exception 'nothing_to_undo';
  end if;

  delete from public.challenge_progress where id = v_row.id;

  return jsonb_build_object(
    'ok', true, 'status', 'active',
    'undone', jsonb_build_object(
      'exercise_id', v_row.exercise_id,
      'set_number', v_row.set_number
    )
  );
end;
$$;

revoke all on function public.undo_set(uuid, text)
  from public, anon, authenticated;
grant execute on function public.undo_set(uuid, text)
  to service_role;

-- 14. resolve_expired_challenges — idempotent lazy sweeper
create or replace function public.resolve_expired_challenges()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
  v_row record;
  v_other text;
begin
  -- Pending challenges past their 24h response window
  for v_row in
    update public.challenges
      set status = 'expired'
      where status = 'pending' and pending_expires_at < now()
      returning id, challenger_id, opponent_id, title
  loop
    v_count := v_count + 1;
    perform public._insert_notification(
      v_row.challenger_id, null, 'challenge_expired', v_row.id,
      'Challenge expired', v_row.title
    );
  end loop;

  -- Active challenges past their deadline -> draw
  for v_row in
    update public.challenges
      set status = 'expired', result = 'draw', completed_at = now()
      where status = 'active' and deadline_at < now()
      returning id, challenger_id, opponent_id, title
  loop
    v_count := v_count + 1;
    perform public._insert_notification(
      v_row.challenger_id, null, 'challenge_draw', v_row.id,
      'Challenge ended in a draw', v_row.title
    );
    perform public._insert_notification(
      v_row.opponent_id, null, 'challenge_draw', v_row.id,
      'Challenge ended in a draw', v_row.title
    );
  end loop;

  return v_count;
end;
$$;

revoke all on function public.resolve_expired_challenges()
  from public, anon, authenticated;
grant execute on function public.resolve_expired_challenges()
  to service_role;
