-- Хуучин quiz_attempts болон quiz_game_submit системд хүрэхгүй.
create table if not exists public.mini_game_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.member_applications(id) on delete cascade,
  game_key text not null check (game_key in ('memory','words','math','mongolia')),
  score integer not null check (score >= 0 and score <= 100),
  max_score integer not null default 100 check (max_score = 100),
  duration_seconds integer not null check (duration_seconds between 1 and 3600),
  created_at timestamptz not null default now()
);
create index if not exists mini_game_attempts_user_game_idx on public.mini_game_attempts(user_id, game_key, created_at desc);
alter table public.mini_game_attempts enable row level security;
drop policy if exists "Members can read own mini game scores" on public.mini_game_attempts;
create policy "Members can read own mini game scores" on public.mini_game_attempts for select to authenticated using (user_id = auth.uid());
revoke all on public.mini_game_attempts from anon, authenticated;
grant select on public.mini_game_attempts to authenticated;
create or replace function public.mini_game_submit(p_game_key text, p_score integer, p_duration_seconds integer)
returns jsonb language plpgsql security definer set search_path = public, auth
as $$
declare v_application_id uuid;
begin
  if auth.uid() is null then raise exception 'Гишүүнээр нэвтэрнэ үү.'; end if;
  if p_game_key not in ('memory','words','math','mongolia') then raise exception 'Тоглоомын төрөл буруу байна.'; end if;
  if p_score < 0 or p_score > 100 then raise exception 'Оноо буруу байна.'; end if;
  if p_duration_seconds < 1 or p_duration_seconds > 3600 then raise exception 'Тоглосон хугацаа буруу байна.'; end if;
  select application_id into v_application_id from public.member_portal_links where user_id = auth.uid();
  if v_application_id is null then raise exception 'Гишүүний профайл холбогдоогүй байна.'; end if;
  insert into public.mini_game_attempts(user_id, application_id, game_key, score, duration_seconds)
  values (auth.uid(), v_application_id, p_game_key, p_score, p_duration_seconds);
  return jsonb_build_object('saved', true, 'score', p_score, 'game_key', p_game_key);
end;
$$;
revoke all on function public.mini_game_submit(text, integer, integer) from public, anon;
grant execute on function public.mini_game_submit(text, integer, integer) to authenticated;
create or replace function public.mini_game_leaderboard()
returns table(game_key text, full_name text, avatar_url text, best_score integer, total_score bigint, user_id uuid)
language sql security definer set search_path = public, auth
as $$
  select a.game_key, coalesce(m.full_name, 'Гишүүн') as full_name, l.avatar_url,
         max(a.score)::integer as best_score, sum(a.score)::bigint as total_score, a.user_id
  from public.mini_game_attempts a
  join public.member_applications m on m.id = a.application_id
  left join public.member_portal_links l on l.user_id = a.user_id
  group by a.game_key, m.full_name, l.avatar_url, a.user_id
  order by sum(a.score) desc, max(a.score) desc
  limit 20;
$$;
revoke all on function public.mini_game_leaderboard() from public, anon;
grant execute on function public.mini_game_leaderboard() to authenticated;
