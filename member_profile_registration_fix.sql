-- ХАССУУРЬ САН / V7.3 — гишүүний эрх үүсгэх, профайлтай холбох засвар
-- Өмнөх бүртгэл, гишүүний цаг, арга хэмжээний бүртгэлийг устгахгүй.
-- Гишүүн зөвшөөрөгдсөн хүсэлтдээ и-мэйлээрээ холбогдоно.
-- Ижил и-мэйлээр олон баталгаажсан хүсэлт байвал овог нэр + утсаар зөв хүсэлтийг танина.

-- Профайл дуудах үед автоматаар email-аар хоёрдмол холбоос үүсгэхгүй.
-- Одоо зөвхөн өмнө нь холбогдсон өөрийн профайлыг буцаана.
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
  from public.member_portal_links l
  join public.member_applications a on a.id = l.application_id
  where l.user_id = (select auth.uid())
    and a.status = 'approved';
$$;
revoke all on function public.portal_my_profile_v2() from public, anon;
grant execute on function public.portal_my_profile_v2() to authenticated;

-- Хуучин email-only RPC-г шинэ client ашиглахгүй. Шууд ажиллуулах эрхийг хаана.
revoke all on function public.portal_my_profile() from public, anon, authenticated;

-- Auth-д нэвтэрсэн хэрэглэгч өөрийн баталгаажсан email-тэй зөвшөөрөгдсөн хүсэлтийг холбоно.
create or replace function private.portal_link_my_member_internal(
  p_full_name text,
  p_phone text
)
returns table(application_id uuid, full_name text, email text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_target uuid;
  v_count integer;
  v_confirmed_at timestamptz;
  v_name text := lower(regexp_replace(btrim(coalesce(p_full_name, '')), '[[:space:]]+', ' ', 'g'));
  v_phone text := regexp_replace(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '^976', '');
begin
  if v_uid is null then
    raise exception 'Эхлээд гишүүний эрхээрээ нэвтэрнэ үү.';
  end if;

  select lower(btrim(u.email)), u.email_confirmed_at
    into v_email, v_confirmed_at
  from auth.users u
  where u.id = v_uid;

  if v_email is null then
    raise exception 'Таны эрхэд и-мэйл хаяг бүртгэлгүй байна. Админтай холбогдоно уу.';
  end if;
  if v_confirmed_at is null then
    raise exception 'И-мэйл хаягаа баталгаажуулсны дараа гишүүний профайлтай холбогдоно.';
  end if;

  -- Өмнө нь профайлтай холбогдсон бол дахин холбоос үүсгэхгүй.
  select l.application_id into v_target
  from public.member_portal_links l
  where l.user_id = v_uid;

  if v_target is not null then
    if not exists (
      select 1 from public.member_applications a
      where a.id = v_target and a.status = 'approved'
    ) then
      raise exception 'Таны гишүүний хүсэлт баталгаажсан төлөвт байхгүй байна. Админтай холбогдоно уу.';
    end if;
    return query
      select a.id, a.full_name, a.email
      from public.member_applications a
      where a.id = v_target;
    return;
  end if;

  -- И-мэйлээр тохирох зөвшөөрөгдсөн хүсэлтийн тоог олно.
  select count(*)::integer, (array_agg(a.id order by a.created_at))[1]
    into v_count, v_target
  from public.member_applications a
  where a.status = 'approved'
    and lower(btrim(a.email)) = v_email;

  if v_count = 0 then
    if exists (
      select 1 from public.member_applications a
      where a.status = 'pending' and lower(btrim(a.email)) = v_email
    ) then
      raise exception 'Таны гишүүнээр элсэх хүсэлт админы хяналтад байна. Баталгаажсаны дараа дахин оролдоно уу.';
    end if;
    raise exception 'Энэ и-мэйлээр баталгаажсан гишүүний хүсэлт олдсонгүй. Хүсэлтэд бүртгэсэн и-мэйлээр нэвтэрч байгаа эсэхээ шалгана уу.';
  end if;

  -- Нэг и-мэйлээр хоёр буюу түүнээс олон хүсэлт байвал нэр, утсаар ялгана.
  if v_count > 1 then
    if length(v_name) < 2 or length(v_phone) < 6 then
      raise exception 'Энэ и-мэйлээр хэд хэдэн гишүүний хүсэлт байна. Бүртгэлд оруулсан овог нэр, утасны дугаараа бөглөнө үү.';
    end if;

    select count(*)::integer, (array_agg(a.id order by a.created_at))[1]
      into v_count, v_target
    from public.member_applications a
    where a.status = 'approved'
      and lower(btrim(a.email)) = v_email
      and lower(regexp_replace(btrim(coalesce(a.full_name, '')), '[[:space:]]+', ' ', 'g')) = v_name
      and regexp_replace(regexp_replace(coalesce(a.phone, ''), '[^0-9]', '', 'g'), '^976', '') = v_phone;

    if v_count = 0 then
      raise exception 'Овог нэр эсвэл утасны дугаар хүсэлтэд бүртгэсэн мэдээлэлтэй таарахгүй байна. Яг ижил мэдээллээ оруулна уу.';
    elsif v_count > 1 then
      raise exception 'Таны мэдээллээр хэд хэдэн хүсэлт таарч байна. Админ гишүүний бүртгэлийг шалгаж холбох шаардлагатай.';
    end if;
  end if;

  if exists (
    select 1 from public.member_portal_links l
    where l.application_id = v_target and l.user_id <> v_uid
  ) then
    raise exception 'Энэ гишүүний профайл өөр нэвтрэх эрхтэй холбогдсон байна. Админтай холбогдоно уу.';
  end if;

  begin
    insert into public.member_portal_links(application_id, user_id)
    values (v_target, v_uid);
  exception when unique_violation then
    raise exception 'Энэ гишүүний бүртгэл өөр хэрэглэгчтэй холбогдсон байна. Админтай холбогдоно уу.';
  end;

  return query
    select a.id, a.full_name, a.email
    from public.member_applications a
    where a.id = v_target and a.status = 'approved';
end;
$$;
-- Definer эрхтэй дотоод функц private schema-д байрлана; browser RPC-ээр шууд дуудагдахгүй.
revoke all on function private.portal_link_my_member_internal(text, text) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.portal_link_my_member_internal(text, text) to authenticated;

-- Public API wrapper нь SECURITY INVOKER. Дотоод шалгалт л definer эрхтэй.
create or replace function public.portal_link_my_member(p_full_name text, p_phone text)
returns table(application_id uuid, full_name text, email text)
language sql
security invoker
set search_path = ''
as $$
  select * from private.portal_link_my_member_internal(p_full_name, p_phone);
$$;
revoke all on function public.portal_link_my_member(text, text) from public, anon;
grant execute on function public.portal_link_my_member(text, text) to authenticated;

-- Ирээдүйд гишүүнээр бүртгүүлэхэд овог нэр, утас, и-мэйл заавал байна.
-- Эдгээр мэдээлэл профайлын эрхийг баталгаажсан хүсэлттэй зөв холбох үндсэн түлхүүр болно.
drop policy if exists "Anyone can submit membership application" on public.member_applications;
create policy "Anyone can submit membership application"
on public.member_applications for insert to anon, authenticated
with check (
  status = 'pending'
  and char_length(btrim(full_name)) between 2 and 100
  and char_length(btrim(phone)) between 6 and 30
  and email is not null
  and char_length(btrim(email)) between 5 and 120
  and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  and (school is null or char_length(school) <= 120)
  and (message is null or char_length(message) <= 600)
  and jsonb_typeof(form_data) = 'object'
  and pg_column_size(form_data) <= 32768
  and not exists (
    select 1
    from public.site_settings s,
      lateral jsonb_array_elements(
        case
          when jsonb_typeof(s.settings #> '{memberForm,fields}') = 'array'
          then s.settings #> '{memberForm,fields}'
          else '[]'::jsonb
        end
      ) as configured_field
    where s.id = 1
      and coalesce((configured_field ->> 'visible')::boolean, true)
      and coalesce((configured_field ->> 'required')::boolean, false)
      and (
        not (form_data ? (configured_field ->> 'id'))
        or nullif(btrim(form_data -> (configured_field ->> 'id') ->> 'value'), '') is null
      )
  )
);

notify pgrst, 'reload schema';
