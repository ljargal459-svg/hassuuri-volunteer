-- Run once in Supabase SQL Editor after the original schema.sql.
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  settings jsonb not null default '{}'::jsonb
);
alter table public.site_settings enable row level security;
grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;
drop policy if exists "Read site settings" on public.site_settings;
create policy "Read site settings" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "Admin edit site settings" on public.site_settings;
create policy "Admin edit site settings" on public.site_settings for all to authenticated using (public.is_site_admin()) with check (public.is_site_admin());
