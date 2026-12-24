-- V7: Гишүүний хувийн хэсэг. Supabase SQL Editor дээр нэг удаа ажиллуулна.
-- Өмнөх хүсэлт, админ, ажлын мэдээллийг өөрчлөхгүй.
create table if not exists public.member_portal_links (
 application_id uuid primary key references public.member_applications(id) on delete cascade,
 user_id uuid unique not null references auth.users(id) on delete cascade
);
create table if not exists public.member_portal_activities (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.member_applications(id) on delete cascade,
 activity_title text not null check (char_length(activity_title) between 2 and 200),
 activity_date date not null default current_date,
 hours numeric(8,2) not null check (hours > 0 and hours <= 1000),
 achievement text,
 certificate_url text,
 created_at timestamptz not null default now()
);
alter table public.member_portal_links enable row level security;
alter table public.member_portal_activities enable row level security;
grant select on public.member_portal_links to authenticated;
grant select, insert, update, delete on public.member_portal_activities to authenticated;
drop policy if exists portal_link_read on public.member_portal_links;
create policy portal_link_read on public.member_portal_links for select to authenticated
 using (user_id = (select auth.uid()) or public.is_site_admin());
drop policy if exists portal_activity_read on public.member_portal_activities;
create policy portal_activity_read on public.member_portal_activities for select to authenticated
 using (public.is_site_admin() or exists (select 1 from public.member_portal_links l where l.application_id = member_portal_activities.application_id and l.user_id = (select auth.uid())));
drop policy if exists portal_activity_admin on public.member_portal_activities;
create policy portal_activity_admin on public.member_portal_activities for all to authenticated
 using (public.is_site_admin()) with check (public.is_site_admin());
-- Баталгаажсан и-мэйлтэй, зөвшөөрөгдсөн хүсэлтийг холбох.
create or replace function public.portal_my_profile()
returns table(application_id uuid, full_name text, email text)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); mail text; target uuid; n integer;
begin
 if uid is null then raise exception 'Нэвтрэх шаардлагатай'; end if;
 select lower(trim(u.email)) into mail from auth.users u
 where u.id = uid and u.email_confirmed_at is not null;
 if mail is null then raise exception 'И-мэйлээ баталгаажуулна уу'; end if;
 select l.application_id into target from public.member_portal_links l where l.user_id = uid;
 if target is null then
  select count(*), min(a.id::text)::uuid into n,target from public.member_applications a
   where a.status = 'approved' and lower(trim(a.email)) = mail;
  if n <> 1 then raise exception 'Зөвшөөрөгдсөн нэг бүртгэл олдсонгүй. Админтай холбогдоно уу.'; end if;
  insert into public.member_portal_links(application_id,user_id) values(target,uid);
 end if;
 return query select a.id, a.full_name, a.email from public.member_applications a
 where a.id = target and a.status = 'approved';
end; $$;
revoke all on function public.portal_my_profile() from public;
grant execute on function public.portal_my_profile() to authenticated;
create or replace function public.portal_admin_members()
returns table(application_id uuid, full_name text, email text)
language plpgsql security definer set search_path = '' as $$
begin
 if not public.is_site_admin() then raise exception 'Админ эрх шаардлагатай'; end if;
 return query select a.id,a.full_name,a.email from public.member_applications a
 where a.status='approved' order by a.full_name;
end; $$;
revoke all on function public.portal_admin_members() from public;
grant execute on function public.portal_admin_members() to authenticated;
notify pgrst, 'reload schema';
