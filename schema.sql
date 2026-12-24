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

-- API access grants (RLS policies below still decide which rows can be accessed).
grant usage on schema public to anon, authenticated;
grant select on public.projects, public.events to anon, authenticated;
grant insert, update, delete on public.projects, public.events to authenticated;
grant insert on public.member_applications to anon, authenticated;
grant select, update, delete on public.member_applications to authenticated;
grant select on public.admin_users to authenticated;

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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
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

alter table public.admin_users enable row level security;
alter table public.projects enable row level security;
alter table public.events enable row level security;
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
