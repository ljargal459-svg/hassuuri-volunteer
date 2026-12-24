-- ХАССУУРЬ САН / V7.1 — Гишүүний профайл, зураг, оноо, түвшин, админ удирдлага
-- Нэмэлт migration: өмнөх бүртгэл болон ажилласан цагийн өгөгдлийг устгахгүй.
-- Supabase SQL Editor дээр нэг удаа ажиллуулна.

alter table public.member_applications
  add column if not exists points_adjustment integer not null default 0,
  add column if not exists level_override text;

alter table public.member_portal_links
  add column if not exists avatar_url text;

-- Онооны засвар болон түвшний утгыг хязгаарлана.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.member_applications'::regclass
      and conname = 'member_applications_points_adjustment_range'
  ) then
    alter table public.member_applications
      add constraint member_applications_points_adjustment_range
      check (points_adjustment between -1000000 and 1000000);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.member_applications'::regclass
      and conname = 'member_applications_level_override_values'
  ) then
    alter table public.member_applications
      add constraint member_applications_level_override_values
      check (level_override is null or level_override in (
        'Шинэ волонтер', 'Суралцагч волонтер', 'Туршлагатай волонтер',
        'Идэвхтэй волонтер', 'Манлайлагч'
      ));
  end if;
end $$;

-- Гишүүн зөвхөн өөрийн профайл зургийн URL-ийг солих боломжтой.
drop policy if exists portal_link_avatar_update on public.member_portal_links;
create policy portal_link_avatar_update
  on public.member_portal_links
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- Өмнөх өргөн UPDATE эрхийг хязгаарлаж, гишүүн зөвхөн avatar_url талбарыг өөрчилнө.
revoke update on table public.member_portal_links from authenticated;
revoke update (application_id, user_id, avatar_url) on table public.member_portal_links from authenticated;
grant update (avatar_url) on table public.member_portal_links to authenticated;

-- Гишүүн зөвхөн portal link-ээр холбогдсон өөрийн бүртгэлийг уншина.
drop policy if exists member_application_portal_self_read on public.member_applications;
create policy member_application_portal_self_read
  on public.member_applications for select to authenticated
  using (exists (
    select 1 from public.member_portal_links l
    where l.application_id = member_applications.id
      and l.user_id = (select auth.uid())
  ));

-- Хуучин V7 клиенттэй нийцтэй байлгах админ RPC-г SECURITY INVOKER болгоно.
-- Админ RLS policy-г давж гарахгүй; энгийн гишүүн is_site_admin шалгалтаар хаагдана.
create or replace function public.portal_admin_members()
returns table(application_id uuid, full_name text, email text)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_site_admin() then
    raise exception 'Админ эрх шаардлагатай';
  end if;
  return query
    select a.id, a.full_name, a.email
    from public.member_applications a
    where a.status = 'approved'
    order by a.full_name;
end;
$$;
revoke all on function public.portal_admin_members() from public, anon;
grant execute on function public.portal_admin_members() to authenticated;
revoke all on function public.portal_my_profile() from public, anon;
grant execute on function public.portal_my_profile() to authenticated;

-- volunteer-media bucket нь өмнөх сайтын нийтэд харагдах зурагнуудад ашиглагддаг.
-- Профайл зураг нь profiles/<auth.uid()>/avatar замд хадгалагдана.
-- Upsert-д SELECT + INSERT + UPDATE зөвшөөрөл шаардлагатай.
drop policy if exists "Members read own profile avatar objects" on storage.objects;
create policy "Members read own profile avatar objects"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'volunteer-media'
    and (storage.foldername(name))[1] = 'profiles'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

drop policy if exists "Members upload own profile avatar objects" on storage.objects;
create policy "Members upload own profile avatar objects"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'volunteer-media'
    and (storage.foldername(name))[1] = 'profiles'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

drop policy if exists "Members update own profile avatar objects" on storage.objects;
create policy "Members update own profile avatar objects"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'volunteer-media'
    and (storage.foldername(name))[1] = 'profiles'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'volunteer-media'
    and (storage.foldername(name))[1] = 'profiles'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- Нэвтэрсэн гишүүний профайлын мэдээлэл.
create or replace function public.portal_my_profile_v2()
returns table(
  application_id uuid,
  full_name text,
  email text,
  avatar_url text,
  points_adjustment integer,
  level_override text
)
language sql
security invoker
set search_path = ''
as $$
  select a.id, a.full_name, a.email, l.avatar_url,
         coalesce(a.points_adjustment, 0), a.level_override
  from public.member_applications a
  left join public.member_portal_links l on l.application_id = a.id
  where a.id = (select p.application_id from public.portal_my_profile() p limit 1)
    and a.status = 'approved';
$$;
revoke all on function public.portal_my_profile_v2() from public, anon;
grant execute on function public.portal_my_profile_v2() to authenticated;

-- Админд зөвшөөрөгдсөн бүх гишүүний цаг, ажил, оноо, түвшний хураангуй.
create or replace function public.portal_admin_members_v2()
returns table(
  application_id uuid,
  full_name text,
  email text,
  points_adjustment integer,
  level_override text,
  avatar_url text,
  total_hours numeric,
  activity_count bigint,
  has_account boolean
)
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_site_admin() then
    raise exception 'Админ эрх шаардлагатай';
  end if;
  return query
    select a.id, a.full_name, a.email,
           coalesce(a.points_adjustment, 0), a.level_override,
           l.avatar_url, coalesce(sum(v.hours), 0)::numeric,
           count(v.id), (l.user_id is not null)
    from public.member_applications a
    left join public.member_portal_links l on l.application_id = a.id
    left join public.member_portal_activities v on v.application_id = a.id
    where a.status = 'approved'
    group by a.id, a.full_name, a.email, a.points_adjustment,
             a.level_override, l.avatar_url, l.user_id
    order by a.full_name nulls last;
end;
$$;
revoke all on function public.portal_admin_members_v2() from public, anon;
grant execute on function public.portal_admin_members_v2() to authenticated;

notify pgrst, 'reload schema';
