-- ХАССУУРЬ САН / Арга хэмжээний онлайн бүртгэлийн шинэчлэл
-- Өмнөх арга хэмжээ, гишүүний мэдээллийг устгахгүй. Давтан ажиллуулахад аюулгүй.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  phone text not null check (char_length(btrim(phone)) between 6 and 30),
  email text check (email is null or char_length(email) <= 120),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'registered' check (status in ('registered','cancelled')),
  created_at timestamptz not null default now()
);

alter table public.events
  add column if not exists registration_enabled boolean not null default false,
  add column if not exists registration_start_at timestamptz,
  add column if not exists registration_end_at timestamptz,
  add column if not exists capacity integer,
  add column if not exists registered_count integer not null default 0;

alter table public.events
  drop constraint if exists events_capacity_positive,
  drop constraint if exists events_registration_window_valid;

alter table public.events
  add constraint events_capacity_positive
    check (capacity is null or capacity > 0),
  add constraint events_registration_window_valid
    check (registration_start_at is null or registration_end_at is null or registration_end_at > registration_start_at);

alter table public.event_registrations enable row level security;

-- Нийтийн хэрэглэгч бүртгэл илгээх боломжтой ч бусдын бүртгэлийг харах эрхгүй.
revoke all on table public.event_registrations from anon;
grant insert on table public.event_registrations to anon, authenticated;
grant select, update, delete on table public.event_registrations to authenticated;

drop policy if exists "Public can register for open events" on public.event_registrations;
create policy "Public can register for open events"
  on public.event_registrations for insert to anon, authenticated
  with check (
    status = 'registered'
    and char_length(btrim(full_name)) between 2 and 100
    and char_length(btrim(phone)) between 6 and 30
    and (email is null or char_length(email) <= 120)
    and (note is null or char_length(note) <= 500)
  );

drop policy if exists "Admins read event registrations" on public.event_registrations;
create policy "Admins read event registrations"
  on public.event_registrations for select to authenticated
  using (public.is_site_admin());

drop policy if exists "Admins update event registrations" on public.event_registrations;
create policy "Admins update event registrations"
  on public.event_registrations for update to authenticated
  using (public.is_site_admin())
  with check (public.is_site_admin());

drop policy if exists "Admins delete event registrations" on public.event_registrations;
create policy "Admins delete event registrations"
  on public.event_registrations for delete to authenticated
  using (public.is_site_admin());

-- Бүртгэлд давхар бүртгэл, цуцлалт хийгдэхэд суудлын тоог найдвартай шинэчилнэ.
create or replace function private.validate_event_registration()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_enabled boolean;
  v_start timestamptz;
  v_end timestamptz;
  v_capacity integer;
  v_count integer;
  v_event_date date;
begin
  if tg_op = 'UPDATE' then
    if new.event_id is distinct from old.event_id then
      raise exception 'Бүртгэлийг өөр арга хэмжээнд шилжүүлэх боломжгүй.';
    end if;
    if new.status is not distinct from old.status or new.status <> 'registered' then
      return new;
    end if;
  end if;

  if new.status <> 'registered' then
    raise exception 'Бүртгэлийн төлөв буруу байна.';
  end if;

  select e.registration_enabled, e.registration_start_at, e.registration_end_at,
         e.capacity, e.registered_count, e.event_date
    into v_enabled, v_start, v_end, v_capacity, v_count, v_event_date
  from public.events e
  where e.id = new.event_id
  for update;

  if not found then raise exception 'Арга хэмжээ олдсонгүй.'; end if;
  if not coalesce(v_enabled, false) then raise exception 'Энэ арга хэмжээний бүртгэл нээгдээгүй байна.'; end if;
  if v_event_date < (now() at time zone 'Asia/Ulaanbaatar')::date then raise exception 'Арга хэмжээний хугацаа өнгөрсөн байна.'; end if;
  if v_start is not null and now() < v_start then raise exception 'Бүртгэл эхлэх хугацаа болоогүй байна.'; end if;
  if v_end is not null and now() > v_end then raise exception 'Бүртгэлийн хугацаа дууссан байна.'; end if;
  if v_capacity is not null and v_count >= v_capacity then raise exception 'Оролцогчдын дээд хязгаар дүүрсэн байна.'; end if;
  return new;
end;
$$;

-- Одоо байгаа trigger-ийг шинэчилж, бүртгэл сэргээх үед ч хүчинтэй эсэхийг шалгана.
drop trigger if exists validate_event_registration_before_insert on public.event_registrations;
create trigger validate_event_registration_before_insert
  before insert or update of status, event_id on public.event_registrations
  for each row execute function private.validate_event_registration();

create or replace function private.sync_event_registration_count()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'registered' then
      update public.events set registered_count = registered_count + 1 where id = new.event_id;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.status is distinct from new.status then
      update public.events
      set registered_count = greatest(0, registered_count
        + case when new.status = 'registered' then 1 else 0 end
        - case when old.status = 'registered' then 1 else 0 end)
      where id = new.event_id;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.status = 'registered' then
      update public.events set registered_count = greatest(0, registered_count - 1) where id = old.event_id;
    end if;
    return old;
  end if;
  return null;
end;
$$;
revoke all on function private.validate_event_registration() from public, anon, authenticated;
revoke all on function private.sync_event_registration_count() from public, anon, authenticated;
drop trigger if exists sync_event_registration_count_after_change on public.event_registrations;
create trigger sync_event_registration_count_after_change
  after insert or delete or update of status on public.event_registrations
  for each row execute function private.sync_event_registration_count();

-- Хуучин бүртгэлээс суудлын тоог нэг удаа дахин тооцно.
update public.events e
set registered_count = (
  select count(*)::integer
  from public.event_registrations r
  where r.event_id = e.id and r.status = 'registered'
);

create index if not exists event_registrations_event_status_idx
  on public.event_registrations (event_id, status, created_at desc);

notify pgrst, 'reload schema';
