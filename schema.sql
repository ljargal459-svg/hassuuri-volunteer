-- ХАССУУРЬ САН / VOLUNTEER CLUB
-- Supabase Dashboard -> SQL Editor дээр бүх SQL-ийг нэг удаа ажиллуулна.
-- Энэ схем нь public сайтад унших/бүртгүүлэх эрх, зөвхөн админд удирдах эрх олгоно.

create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_site_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_site_admin() from public;
grant execute on function public.is_site_admin() to authenticated;

-- API schema access; row permissions are granted after the tables are created.
grant usage on schema public to anon, authenticated;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 140),
  description text not null check (char_length(description) between 2 and 5000),
  happened_on date,
  location text,
  cover_url text,
  gallery_urls jsonb not null default '[]'::jsonb constraint projects_gallery_urls_is_array check (jsonb_typeof(gallery_urls) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 140),
  description text not null check (char_length(description) between 2 and 3000),
  event_date date not null,
  event_time text,
  location text,
  cover_url text,
  registration_enabled boolean not null default false,
  registration_start_at timestamptz,
  registration_end_at timestamptz,
  capacity integer check (capacity is null or capacity > 0),
  registered_count integer not null default 0 check (registered_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_registration_window_valid check (registration_start_at is null or registration_end_at is null or registration_end_at > registration_start_at)
);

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

create table if not exists public.member_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 100),
  phone text not null check (char_length(phone) between 6 and 30),
  email text check (email is null or char_length(email) <= 120),
  school text check (school is null or char_length(school) <= 120),
  interest text,
  message text check (message is null or char_length(message) <= 600),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

-- API access grants (RLS policies below still decide which rows can be accessed).
grant select on public.projects, public.events to anon, authenticated;
grant insert, update, delete on public.projects, public.events to authenticated;
grant insert on public.event_registrations to anon, authenticated;
grant select, update, delete on public.event_registrations to authenticated;
grant insert on public.member_applications to anon, authenticated;
grant select, update, delete on public.member_applications to authenticated;
grant select on public.admin_users to authenticated;

alter table public.admin_users enable row level security;
alter table public.projects enable row level security;
alter table public.events enable row level security;
alter table public.event_registrations enable row level security;
alter table public.member_applications enable row level security;

-- Public visitor: only published project/event records can be read.
drop policy if exists "Public can read projects" on public.projects;
create policy "Public can read projects" on public.projects for select to anon, authenticated using (true);
drop policy if exists "Admins manage projects" on public.projects;
create policy "Admins manage projects" on public.projects for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin());

drop policy if exists "Public can read events" on public.events;
create policy "Public can read events" on public.events for select to anon, authenticated using (true);
drop policy if exists "Admins manage events" on public.events;
create policy "Admins manage events" on public.events for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin());

-- Public can submit an application, but cannot read or change any application.
drop policy if exists "Anyone can submit membership application" on public.member_applications;
create policy "Anyone can submit membership application" on public.member_applications for insert to anon, authenticated with check (
  status = 'pending'
  and char_length(full_name) between 2 and 100
  and char_length(phone) between 6 and 30
);
drop policy if exists "Admins read applications" on public.member_applications;
create policy "Admins read applications" on public.member_applications for select to authenticated using (public.is_site_admin());
drop policy if exists "Admins update applications" on public.member_applications;
create policy "Admins update applications" on public.member_applications for update to authenticated using (public.is_site_admin()) with check (public.is_site_admin());
drop policy if exists "Admins delete applications" on public.member_applications;
create policy "Admins delete applications" on public.member_applications for delete to authenticated using (public.is_site_admin());

-- Арга хэмжээний онлайн бүртгэл: нийтийн хэрэглэгч зөвхөн нээлттэй арга хэмжээнд хүсэлт илгээнэ.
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
create policy "Admins read event registrations" on public.event_registrations for select to authenticated using (public.is_site_admin());
drop policy if exists "Admins update event registrations" on public.event_registrations;
create policy "Admins update event registrations" on public.event_registrations for update to authenticated using (public.is_site_admin()) with check (public.is_site_admin());
drop policy if exists "Admins delete event registrations" on public.event_registrations;
create policy "Admins delete event registrations" on public.event_registrations for delete to authenticated using (public.is_site_admin());

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.validate_event_registration()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_enabled boolean; v_start timestamptz; v_end timestamptz; v_capacity integer; v_count integer; v_event_date date;
begin
  if tg_op = 'UPDATE' then
    if new.event_id is distinct from old.event_id then raise exception 'Бүртгэлийг өөр арга хэмжээнд шилжүүлэх боломжгүй.'; end if;
    if new.status is not distinct from old.status or new.status <> 'registered' then return new; end if;
  end if;
  if new.status <> 'registered' then raise exception 'Бүртгэлийн төлөв буруу байна.'; end if;
  select e.registration_enabled,e.registration_start_at,e.registration_end_at,e.capacity,e.registered_count,e.event_date
    into v_enabled,v_start,v_end,v_capacity,v_count,v_event_date
    from public.events e where e.id = new.event_id for update;
  if not found then raise exception 'Арга хэмжээ олдсонгүй.'; end if;
  if not coalesce(v_enabled,false) then raise exception 'Энэ арга хэмжээний бүртгэл нээгдээгүй байна.'; end if;
  if v_event_date < (now() at time zone 'Asia/Ulaanbaatar')::date then raise exception 'Арга хэмжээний хугацаа өнгөрсөн байна.'; end if;
  if v_start is not null and now() < v_start then raise exception 'Бүртгэл эхлэх хугацаа болоогүй байна.'; end if;
  if v_end is not null and now() > v_end then raise exception 'Бүртгэлийн хугацаа дууссан байна.'; end if;
  if v_capacity is not null and v_count >= v_capacity then raise exception 'Оролцогчдын дээд хязгаар дүүрсэн байна.'; end if;
  return new;
end; $$;
create or replace function private.sync_event_registration_count()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'registered' then update public.events set registered_count = registered_count + 1 where id = new.event_id; end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.status is distinct from new.status then
      update public.events set registered_count = greatest(0, registered_count + case when new.status = 'registered' then 1 else 0 end - case when old.status = 'registered' then 1 else 0 end) where id = new.event_id;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if old.status = 'registered' then update public.events set registered_count = greatest(0, registered_count - 1) where id = old.event_id; end if;
    return old;
  end if;
  return null;
end; $$;
revoke all on function private.validate_event_registration() from public, anon, authenticated;
revoke all on function private.sync_event_registration_count() from public, anon, authenticated;
drop trigger if exists validate_event_registration_before_insert on public.event_registrations;
create trigger validate_event_registration_before_insert before insert or update of status,event_id on public.event_registrations for each row execute function private.validate_event_registration();
drop trigger if exists sync_event_registration_count_after_change on public.event_registrations;
create trigger sync_event_registration_count_after_change after insert or delete or update of status on public.event_registrations for each row execute function private.sync_event_registration_count();
create index if not exists event_registrations_event_status_idx on public.event_registrations(event_id,status,created_at desc);

-- Only the SQL project owner can grant admin membership; no public self-registration as admin.
drop policy if exists "Admins can read own admin row" on public.admin_users;
create policy "Admins can read own admin row" on public.admin_users for select to authenticated using (user_id = (select auth.uid()));

-- Public image bucket. Admin-only upload/update/delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('volunteer-media', 'volunteer-media', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public can view volunteer media" on storage.objects;
create policy "Public can view volunteer media" on storage.objects for select to anon, authenticated using (bucket_id = 'volunteer-media');
drop policy if exists "Admins upload volunteer media" on storage.objects;
create policy "Admins upload volunteer media" on storage.objects for insert to authenticated with check (bucket_id = 'volunteer-media' and public.is_site_admin());
drop policy if exists "Admins update volunteer media" on storage.objects;
create policy "Admins update volunteer media" on storage.objects for update to authenticated using (bucket_id = 'volunteer-media' and public.is_site_admin()) with check (bucket_id = 'volunteer-media' and public.is_site_admin());
drop policy if exists "Admins delete volunteer media" on storage.objects;
create policy "Admins delete volunteer media" on storage.objects for delete to authenticated using (bucket_id = 'volunteer-media' and public.is_site_admin());

-- Create the first admin only after creating an auth user in Supabase.
-- Replace THE_AUTH_USER_UUID with the user's actual UUID from Authentication -> Users.
-- insert into public.admin_users (user_id) values ('THE_AUTH_USER_UUID');
