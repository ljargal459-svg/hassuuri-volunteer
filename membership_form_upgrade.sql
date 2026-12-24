-- Хассуурь сан: гишүүнээр бүртгүүлэх маягтыг уян хатан болгох
-- Энэ migration нь хуучин хүсэлтүүдийг устгахгүй. Хуучин full_name/phone талбарууд хэвээр үлдэнэ.

alter table public.member_applications
  add column if not exists form_data jsonb not null default '{}'::jsonb;

-- Маягтын талбаруудыг админ өөрчлөх боломжтой тул нэр/утсыг заавал байлгахгүй.
-- Хэрэв тухайн маягтад заавал талбар болгосон бол RLS policy мөн шалгана.
alter table public.member_applications
  alter column full_name drop not null,
  alter column phone drop not null;

alter table public.member_applications
  drop constraint if exists member_applications_full_name_check,
  drop constraint if exists member_applications_phone_check;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'member_applications_form_data_is_object'
      and conrelid = 'public.member_applications'::regclass
  ) then
    alter table public.member_applications
      add constraint member_applications_form_data_is_object
      check (jsonb_typeof(form_data) = 'object' and pg_column_size(form_data) <= 32768);
  end if;
end $$;

-- Public users may only submit pending applications. They cannot read or edit them.
drop policy if exists "Anyone can submit membership application" on public.member_applications;
create policy "Anyone can submit membership application"
on public.member_applications for insert to anon, authenticated
with check (
  status = 'pending'
  and (full_name is null or char_length(full_name) between 2 and 100)
  and (phone is null or char_length(phone) between 6 and 30)
  and (email is null or char_length(email) <= 120)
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
