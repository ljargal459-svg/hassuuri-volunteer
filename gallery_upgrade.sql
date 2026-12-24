-- Хассуурь сан / Олон зурагтай ажлын цомог
-- Одоо байгаа Supabase төсөл дээр ЭНЭ SQL-ийг нэг удаа ажиллуулна.
-- Хуучин cover_url зураг бүрэн хадгалагдана; gallery_urls эхлээд хоосон байна.

alter table public.projects
  add column if not exists gallery_urls jsonb not null default '[]'::jsonb;

-- Хуучин нүүр зургийг цомгийн эхний зураг болгон бүртгэх.
update public.projects
set gallery_urls = jsonb_build_array(cover_url)
where cover_url is not null
  and (gallery_urls is null or gallery_urls = '[]'::jsonb);

-- JSON array хэлбэрийг баталгаажуулах.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'projects_gallery_urls_is_array'
      and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects
      add constraint projects_gallery_urls_is_array
      check (jsonb_typeof(gallery_urls) = 'array');
  end if;
end $$;

