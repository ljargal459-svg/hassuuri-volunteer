-- ХАССУУРЬ САН · ОЮУНЫ СОРИЛ / V7.5
-- 3 ангилал · 10 асуулт · зөв хариулт бүр 10 оноо · ангилал тус бүрийн best score-оор 300 хүртэл нийлбэр оноо
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.quiz_questions (
  id uuid primary key,
  category text not null check (category in ('history','general','iq')),
  prompt text not null check (char_length(prompt) between 8 and 500),
  options jsonb not null check (jsonb_typeof(options)='array' and jsonb_array_length(options)=4),
  explanation text not null check (char_length(explanation) between 3 and 1000),
  difficulty text not null default 'Дунд' check (difficulty in ('Хялбар','Дунд','Ахисан')),
  sort_order integer not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists quiz_questions_category_active_order_idx on public.quiz_questions(category,active,sort_order);
alter table public.quiz_questions enable row level security;
revoke all on table public.quiz_questions from anon, public, authenticated;
grant select on table public.quiz_questions to authenticated;
drop policy if exists quiz_questions_linked_members_read on public.quiz_questions;
create policy quiz_questions_linked_members_read on public.quiz_questions for select to authenticated
using (exists(select 1 from public.member_portal_links l where l.user_id=(select auth.uid())));

create table if not exists private.quiz_answer_keys (
  question_id uuid primary key references public.quiz_questions(id) on delete cascade,
  correct_answer text not null check (correct_answer in ('A','B','C','D'))
);
alter table private.quiz_answer_keys enable row level security;
revoke all on table private.quiz_answer_keys from public, anon, authenticated;
drop policy if exists quiz_answer_keys_deny_client_access on private.quiz_answer_keys;
create policy quiz_answer_keys_deny_client_access on private.quiz_answer_keys for all to public using (false) with check (false);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  application_id uuid not null references public.member_applications(id) on delete cascade,
  category text not null check (category in ('history','general','iq')),
  score integer not null check (score between 0 and 100),
  correct_answers integer not null check (correct_answers between 0 and 10),
  total_questions integer not null default 10 check (total_questions=10),
  duration_seconds integer not null check (duration_seconds between 1 and 1800),
  created_at timestamptz not null default now(),
  constraint quiz_attempt_score_matches_answers check (score=correct_answers*10)
);
create index if not exists quiz_attempts_member_history_idx on public.quiz_attempts(user_id,created_at desc);
create index if not exists quiz_attempts_leaderboard_idx on public.quiz_attempts(application_id,category,score desc);
alter table public.quiz_attempts enable row level security;
revoke all on table public.quiz_attempts from anon, public, authenticated;
grant select on table public.quiz_attempts to authenticated;
drop policy if exists quiz_attempts_read_own on public.quiz_attempts;
create policy quiz_attempts_read_own on public.quiz_attempts for select to authenticated
using (user_id=(select auth.uid()) or public.is_site_admin());


insert into public.quiz_questions(id,category,prompt,options,explanation,difficulty,sort_order,active) values
('6da1e53e-4f79-5ae3-8012-2a2f808e5805'::uuid, 'history', $q$Тэмүжин ямар нэрээр төрсөн бэ?$q$, '[{"id": "A", "text": "Хасар"}, {"id": "B", "text": "Өгэдэй"}, {"id": "C", "text": "Тэмүжин"}, {"id": "D", "text": "Толуй"}]'::jsonb, $e$Чингис хааны төрсөн нэр нь Тэмүжин байв.$e$, 'Хялбар', 1, true),
('d106e852-ec24-55e0-9a22-512ed270b039'::uuid, 'history', $q$Тэмүжинг Чингис хаанд өргөмжилсөн он аль вэ?$q$, '[{"id": "A", "text": "1189 он"}, {"id": "B", "text": "1206 он"}, {"id": "C", "text": "1211 он"}, {"id": "D", "text": "1227 он"}]'::jsonb, $e$1206 оны Их хуралдайгаар Тэмүжинг Чингис хаанд өргөмжилж, Монголын олон аймаг нэгдсэн төрийн дор нэгдсэн.$e$, 'Хялбар', 2, true),
('907656c7-4e88-5dbf-95ea-74b4a666ae3f'::uuid, 'history', $q$1206 оны хуралдааны хамгийн чухал үр дүн юу байсан бэ?$q$, '[{"id": "A", "text": "Монгол аймгууд нэгдсэн төрд нэгдсэн"}, {"id": "B", "text": "Юань улс байгуулагдсан"}, {"id": "C", "text": "Хархорум нийслэл болсон"}, {"id": "D", "text": "Алтан орд улс байгуулагдсан"}]'::jsonb, $e$1206 оны их хуралдайгаар Тэмүжинг Чингис хаанд өргөмжилж, Монгол аймгуудыг нэгтгэсэн нэгдсэн төрийг байгуулсан.$e$, 'Хялбар', 3, true),
('8458fa0f-d964-5554-8b72-c70203145374'::uuid, 'history', $q$Чингис хааны дараа Их хаанд өргөмжлөгдсөн хүн хэн бэ?$q$, '[{"id": "A", "text": "Зүчи"}, {"id": "B", "text": "Цагадай"}, {"id": "C", "text": "Өгэдэй"}, {"id": "D", "text": "Толуй"}]'::jsonb, $e$Чингис хааны залгамжлагчаар гуравдугаар хүү Өгэдэй сонгогдож, 1229 онд Их хаан болсон.$e$, 'Дунд', 4, true),
('0d2987b9-95e0-5ed1-a031-111492f62eca'::uuid, 'history', $q$Хархорум хотыг нийслэл болгон хөгжүүлэх ажлыг аль хааны үед эхлүүлсэн бэ?$q$, '[{"id": "A", "text": "Чингис хааны үед"}, {"id": "B", "text": "Өгэдэй хааны үед"}, {"id": "C", "text": "Мөнх хааны үед"}, {"id": "D", "text": "Хубилай хааны үед"}]'::jsonb, $e$Өгэдэй хааны үед Хархорумыг эзэнт гүрний төв хот болгон байгуулж, 1235 оноос хотын бүтээн байгуулалт эрчимжсэн.$e$, 'Дунд', 5, true),
('9d66c44f-a67d-5739-b14f-e4fa3e13d59c'::uuid, 'history', $q$Хархорум хот Монголын аль голын хөндийд оршдог вэ?$q$, '[{"id": "A", "text": "Туул голын хөндий"}, {"id": "B", "text": "Сэлэнгэ голын хөндий"}, {"id": "C", "text": "Хэрлэн голын хөндий"}, {"id": "D", "text": "Орхон голын хөндий"}]'::jsonb, $e$Хархорум нь Монголын төв хэсэгт, Орхон голын хөндийд байрладаг.$e$, 'Хялбар', 6, true),
('ce9184b7-0e91-5f75-9432-e3f4c6571e2e'::uuid, 'history', $q$Юань улсыг байгуулж, 1271 онд улсын нэрийг зарласан хаан хэн бэ?$q$, '[{"id": "A", "text": "Мөнх хаан"}, {"id": "B", "text": "Хубилай хаан"}, {"id": "C", "text": "Өгэдэй хаан"}, {"id": "D", "text": "Гүюг хаан"}]'::jsonb, $e$Хубилай хаан 1271 онд өөрийн улсын нэрийг Юань хэмээн зарласан.$e$, 'Дунд', 7, true),
('3527510b-bb7f-58d4-89f0-e60f1a9a7ae9'::uuid, 'history', $q$Орхоны хөндийн соёлын дурсгалт газарт аль түүхэн хот багтдаг вэ?$q$, '[{"id": "A", "text": "Балгас"}, {"id": "B", "text": "Хархорум"}, {"id": "C", "text": "Авзага"}, {"id": "D", "text": "Хэрлэн барс"}]'::jsonb, $e$ЮНЕСКО-гийн Орхоны хөндийн соёлын дурсгалт газрын бүрэлдэхүүнд 13–14-р зууны Хархорум хотын туурь багтдаг.$e$, 'Дунд', 8, true),
('6adb1f50-3278-5179-b51d-6f36be9eedb5'::uuid, 'history', $q$Чингис хаан хэдэн онд таалал төгссөн бэ?$q$, '[{"id": "A", "text": "1211 он"}, {"id": "B", "text": "1220 он"}, {"id": "C", "text": "1227 он"}, {"id": "D", "text": "1235 он"}]'::jsonb, $e$Чингис хаан 1227 онд таалал төгссөн.$e$, 'Хялбар', 9, true),
('1272433c-bf08-54ad-9df6-83706797834f'::uuid, 'history', $q$Хубилай хаан Чингис хааны хэн нь байсан бэ?$q$, '[{"id": "A", "text": "Ач хүү"}, {"id": "B", "text": "Дүү"}, {"id": "C", "text": "Зээ хүү"}, {"id": "D", "text": "Ахын хүү"}]'::jsonb, $e$Хубилай хаан бол Чингис хааны отгон хүү Толуйгийн хүү буюу Чингис хааны ач хүү юм.$e$, 'Хялбар', 10, true),
('a11feeb0-5559-5de9-891a-c56613c67338'::uuid, 'general', $q$Нарны аймгийн хамгийн том гараг аль вэ?$q$, '[{"id": "A", "text": "Дэлхий"}, {"id": "B", "text": "Ангараг"}, {"id": "C", "text": "Бархасбадь"}, {"id": "D", "text": "Сугар"}]'::jsonb, $e$Бархасбадь нь Нарны аймгийн хамгийн том гараг юм.$e$, 'Хялбар', 1, true),
('1885db92-9742-5ad9-aa16-143869d086ed'::uuid, 'general', $q$Дэлхийн байгалийн дагуул юу вэ?$q$, '[{"id": "A", "text": "Ангараг"}, {"id": "B", "text": "Сар"}, {"id": "C", "text": "Нар"}, {"id": "D", "text": "Сугар"}]'::jsonb, $e$Сар бол Дэлхийн байгалийн цорын ганц дагуул юм.$e$, 'Хялбар', 2, true),
('6a023943-86c7-5093-9c77-c65114088375'::uuid, 'general', $q$Усны химийн томьёо аль вэ?$q$, '[{"id": "A", "text": "CO₂"}, {"id": "B", "text": "O₂"}, {"id": "C", "text": "NaCl"}, {"id": "D", "text": "H₂O"}]'::jsonb, $e$Усны молекул хоёр устөрөгч, нэг хүчилтөрөгчийн атомоос бүрдэнэ: H₂O.$e$, 'Хялбар', 3, true),
('2c7169dd-4f94-57ea-90da-3daf45b053d7'::uuid, 'general', $q$Дэлхийн хамгийн том далай аль вэ?$q$, '[{"id": "A", "text": "Атлантын далай"}, {"id": "B", "text": "Энэтхэгийн далай"}, {"id": "C", "text": "Номхон далай"}, {"id": "D", "text": "Хойд мөсөн далай"}]'::jsonb, $e$Номхон далай нь дэлхийн хамгийн том бөгөөд хамгийн гүн далай юм.$e$, 'Хялбар', 4, true),
('dc45a93a-da8c-517a-ae04-177901581b10'::uuid, 'general', $q$Алтны химийн тэмдэглэгээ аль вэ?$q$, '[{"id": "A", "text": "Ag"}, {"id": "B", "text": "Au"}, {"id": "C", "text": "Fe"}, {"id": "D", "text": "Al"}]'::jsonb, $e$Алтны химийн тэмдэг нь Au бөгөөд латин aurum нэрээс гаралтай.$e$, 'Дунд', 5, true),
('399caccc-443c-5cff-9311-aa70284ba6d7'::uuid, 'general', $q$Ердийн атмосферийн даралтанд ус Цельсийн хэдэн хэмд хөлддөг вэ?$q$, '[{"id": "A", "text": "0°C"}, {"id": "B", "text": "10°C"}, {"id": "C", "text": "32°C"}, {"id": "D", "text": "100°C"}]'::jsonb, $e$Цэвэр ус ердийн атмосферийн даралтанд 0°C орчимд хөлддөг.$e$, 'Хялбар', 6, true),
('33b56572-9682-5d4d-a610-c628285e5a15'::uuid, 'general', $q$Австрали улсын нийслэл аль хот вэ?$q$, '[{"id": "A", "text": "Сидней"}, {"id": "B", "text": "Мельбурн"}, {"id": "C", "text": "Канберра"}, {"id": "D", "text": "Перт"}]'::jsonb, $e$Австралийн нийслэл нь Сидней, Мельбурн биш, Канберра юм.$e$, 'Дунд', 7, true),
('a3112071-5cb2-5173-b18d-4a632b1112f6'::uuid, 'general', $q$Хүний зүрх хэдэн тасалгаатай вэ?$q$, '[{"id": "A", "text": "Хоёр"}, {"id": "B", "text": "Гурав"}, {"id": "C", "text": "Дөрөв"}, {"id": "D", "text": "Тав"}]'::jsonb, $e$Хүний зүрх баруун, зүүн тосгуур болон баруун, зүүн ховдол гэсэн дөрвөн тасалгаатай.$e$, 'Дунд', 8, true),
('ee750f5e-39b6-5d66-a917-7921b84c4f8c'::uuid, 'general', $q$Ургамал фотосинтез хийхдээ агаараас голчлон ямар хийг авдаг вэ?$q$, '[{"id": "A", "text": "Хүчилтөрөгч"}, {"id": "B", "text": "Нүүрсхүчлийн хий"}, {"id": "C", "text": "Азот"}, {"id": "D", "text": "Устөрөгч"}]'::jsonb, $e$Ургамал фотосинтезийн үед нүүрсхүчлийн хийг авч, ус болон гэрлийн энергийг ашиглан органик бодис үүсгэнэ.$e$, 'Дунд', 9, true),
('268c4730-db6e-5d08-8335-9a8f61b4ad38'::uuid, 'general', $q$Дэлхий Нарыг нэг бүтэн тойроход ойролцоогоор хэдэн хоног зарцуулдаг вэ?$q$, '[{"id": "A", "text": "30 хоног"}, {"id": "B", "text": "180 хоног"}, {"id": "C", "text": "365.25 хоног"}, {"id": "D", "text": "400 хоног"}]'::jsonb, $e$Дэлхий Нарыг нэг удаа тойроход ойролцоогоор 365.25 хоног зарцуулдаг.$e$, 'Дунд', 10, true),
('f9d6a256-48b7-5713-b89a-2ff052e498fb'::uuid, 'iq', $q$Дарааллын дараагийн тоог олоорой: 2, 4, 8, 16, ...$q$, '[{"id": "A", "text": "18"}, {"id": "B", "text": "24"}, {"id": "C", "text": "30"}, {"id": "D", "text": "32"}]'::jsonb, $e$Тоонууд бүр өмнөхөөсөө 2 дахин их байна. 16 × 2 = 32.$e$, 'Хялбар', 1, true),
('0768d862-9f3f-5d51-9d3d-cad342e81c9a'::uuid, 'iq', $q$Дарааллыг үргэлжлүүлээрэй: 1, 4, 9, 16, ...$q$, '[{"id": "A", "text": "20"}, {"id": "B", "text": "24"}, {"id": "C", "text": "25"}, {"id": "D", "text": "36"}]'::jsonb, $e$Эдгээр нь 1², 2², 3², 4². Дараагийнх нь 5² = 25.$e$, 'Хялбар', 2, true),
('bc4c764d-6a0c-5c00-80e8-5396a8c33ec5'::uuid, 'iq', $q$Дараагийн тоог ол: 3, 8, 15, 24, 35, ...$q$, '[{"id": "A", "text": "44"}, {"id": "B", "text": "46"}, {"id": "C", "text": "48"}, {"id": "D", "text": "50"}]'::jsonb, $e$Зөрүү нь 5, 7, 9, 11 гэж хоёр нэгжээр нэмэгдэж байна. Дараагийн зөрүү 13 тул 35 + 13 = 48.$e$, 'Дунд', 3, true),
('93a29fc6-5cd8-58fd-947e-039a75816e03'::uuid, 'iq', $q$Фибоначчийн дарааллыг үргэлжлүүл: 1, 1, 2, 3, 5, 8, ...$q$, '[{"id": "A", "text": "11"}, {"id": "B", "text": "12"}, {"id": "C", "text": "13"}, {"id": "D", "text": "15"}]'::jsonb, $e$Фибоначчийн дараалалд дараагийн тоо нь өмнөх хоёр тооны нийлбэр байдаг: 5 + 8 = 13.$e$, 'Дунд', 4, true),
('a662c4c5-a6f2-5c5d-baba-eb9d2fdc7319'::uuid, 'iq', $q$Дарааллыг үргэлжлүүлээрэй: 64, 32, 16, 8, ...$q$, '[{"id": "A", "text": "2"}, {"id": "B", "text": "4"}, {"id": "C", "text": "6"}, {"id": "D", "text": "12"}]'::jsonb, $e$Тоонууд бүр өмнөхөөсөө 2 дахин багасаж байна. 8 ÷ 2 = 4.$e$, 'Хялбар', 5, true),
('3f71cf2b-75fb-5336-a37c-17b4947157f4'::uuid, 'iq', $q$Бүх “Зор” нь “Мин”. Нэг ч “Мин” нь “Тал” биш. Тэгвэл “Зор” нь “Тал” байж болох уу?$q$, '[{"id": "A", "text": "Тийм, бүгд байж болно"}, {"id": "B", "text": "Зөвхөн зарим нь байж болно"}, {"id": "C", "text": "Үгүй, байж болохгүй"}, {"id": "D", "text": "Мэдээлэл хүрэлцэхгүй"}]'::jsonb, $e$Бүх Зор нь Мин бөгөөд нэг ч Мин Тал биш тул Зорын аль нь ч Тал байж болохгүй.$e$, 'Ахисан', 6, true),
('128f2635-c0cf-5022-9662-9d8138199d1c'::uuid, 'iq', $q$5 машин 5 минутанд 5 эд зүйл үйлдвэрлэдэг бол 100 машин 100 эд зүйл үйлдвэрлэхэд хэдэн минут хэрэгтэй вэ?$q$, '[{"id": "A", "text": "5 минут"}, {"id": "B", "text": "20 минут"}, {"id": "C", "text": "100 минут"}, {"id": "D", "text": "500 минут"}]'::jsonb, $e$Нэг машин 5 минутанд нэг эд зүйл үйлдвэрлэнэ. 100 машин зэрэг ажиллавал 5 минутанд 100 эд зүйл гаргана.$e$, 'Ахисан', 7, true),
('db0a4e8b-fb3a-58cd-b182-cf336cbe2a5b'::uuid, 'iq', $q$Фермер 17 хоньтой байв. 9-өөс бусад нь бүгд зугтжээ. Ферм дээр хэдэн хонь үлдсэн бэ?$q$, '[{"id": "A", "text": "8"}, {"id": "B", "text": "9"}, {"id": "C", "text": "17"}, {"id": "D", "text": "0"}]'::jsonb, $e$“9-өөс бусад нь бүгд зугтсан” гэдэг нь 9 хонь үлдсэн гэсэн үг.$e$, 'Хялбар', 8, true),
('0d55c696-a211-538d-a782-8f6cd25d4f8d'::uuid, 'iq', $q$Дарааллыг үргэлжлүүл: 1, 2, 6, 24, 120, ...$q$, '[{"id": "A", "text": "240"}, {"id": "B", "text": "360"}, {"id": "C", "text": "600"}, {"id": "D", "text": "720"}]'::jsonb, $e$Тоонуудыг дараалан 2, 3, 4, 5, 6-аар үржүүлнэ. 120 × 6 = 720.$e$, 'Ахисан', 9, true),
('6c4938ab-55fe-5aff-9362-4ca94e738613'::uuid, 'iq', $q$Өнөөдөр Пүрэв гараг бол 10 хоногийн дараа ямар гараг байх вэ?$q$, '[{"id": "A", "text": "Баасан"}, {"id": "B", "text": "Бямба"}, {"id": "C", "text": "Ням"}, {"id": "D", "text": "Даваа"}]'::jsonb, $e$7 хоногийн дараа дахин Пүрэв. Үлдсэн 3 хоногийн дараа Ням болно.$e$, 'Дунд', 10, true)
on conflict (id) do update set category=excluded.category,prompt=excluded.prompt,options=excluded.options,explanation=excluded.explanation,difficulty=excluded.difficulty,sort_order=excluded.sort_order,active=excluded.active;
insert into private.quiz_answer_keys(question_id,correct_answer) values
('6da1e53e-4f79-5ae3-8012-2a2f808e5805'::uuid,'C'),
('d106e852-ec24-55e0-9a22-512ed270b039'::uuid,'B'),
('907656c7-4e88-5dbf-95ea-74b4a666ae3f'::uuid,'A'),
('8458fa0f-d964-5554-8b72-c70203145374'::uuid,'C'),
('0d2987b9-95e0-5ed1-a031-111492f62eca'::uuid,'B'),
('9d66c44f-a67d-5739-b14f-e4fa3e13d59c'::uuid,'D'),
('ce9184b7-0e91-5f75-9432-e3f4c6571e2e'::uuid,'B'),
('3527510b-bb7f-58d4-89f0-e60f1a9a7ae9'::uuid,'B'),
('6adb1f50-3278-5179-b51d-6f36be9eedb5'::uuid,'C'),
('1272433c-bf08-54ad-9df6-83706797834f'::uuid,'A'),
('a11feeb0-5559-5de9-891a-c56613c67338'::uuid,'C'),
('1885db92-9742-5ad9-aa16-143869d086ed'::uuid,'B'),
('6a023943-86c7-5093-9c77-c65114088375'::uuid,'D'),
('2c7169dd-4f94-57ea-90da-3daf45b053d7'::uuid,'C'),
('dc45a93a-da8c-517a-ae04-177901581b10'::uuid,'B'),
('399caccc-443c-5cff-9311-aa70284ba6d7'::uuid,'A'),
('33b56572-9682-5d4d-a610-c628285e5a15'::uuid,'C'),
('a3112071-5cb2-5173-b18d-4a632b1112f6'::uuid,'C'),
('ee750f5e-39b6-5d66-a917-7921b84c4f8c'::uuid,'B'),
('268c4730-db6e-5d08-8335-9a8f61b4ad38'::uuid,'C'),
('f9d6a256-48b7-5713-b89a-2ff052e498fb'::uuid,'D'),
('0768d862-9f3f-5d51-9d3d-cad342e81c9a'::uuid,'C'),
('bc4c764d-6a0c-5c00-80e8-5396a8c33ec5'::uuid,'C'),
('93a29fc6-5cd8-58fd-947e-039a75816e03'::uuid,'C'),
('a662c4c5-a6f2-5c5d-baba-eb9d2fdc7319'::uuid,'B'),
('3f71cf2b-75fb-5336-a37c-17b4947157f4'::uuid,'C'),
('128f2635-c0cf-5022-9662-9d8138199d1c'::uuid,'A'),
('db0a4e8b-fb3a-58cd-b182-cf336cbe2a5b'::uuid,'B'),
('0d55c696-a211-538d-a782-8f6cd25d4f8d'::uuid,'D'),
('6c4938ab-55fe-5aff-9362-4ca94e738613'::uuid,'C')
on conflict (question_id) do update set correct_answer=excluded.correct_answer;

create or replace function private.quiz_game_submit_internal(
  p_category text,
  p_question_ids uuid[],
  p_answers text[],
  p_duration_seconds integer
)
returns table(score integer, correct_answers integer, total_questions integer, duration_seconds integer, answer_review jsonb, attempt_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_application_id uuid;
  v_question_id uuid;
  v_selected text;
  v_correct text;
  v_prompt text;
  v_options jsonb;
  v_explanation text;
  v_selected_text text;
  v_correct_text text;
  v_correct_count integer := 0;
  v_review jsonb := '[]'::jsonb;
  v_total integer;
  v_duration integer;
  v_attempt_id uuid;
  i integer;
begin
  if v_uid is null then raise exception 'Оюуны сорилд оролцохын тулд гишүүний эрхээрээ нэвтэрнэ үү.'; end if;
  if p_category is null or p_category not in ('history','general','iq') then raise exception 'Сорилын ангилал буруу байна.'; end if;
  if coalesce(cardinality(p_question_ids),0)<>10 or coalesce(cardinality(p_answers),0)<>10 then
    raise exception 'Нэг сорилд яг 10 асуулт шаардлагатай.';
  end if;
  if (select count(distinct x) from unnest(p_question_ids) x)<>10 then raise exception 'Асуулт давхар сонгогдсон байна.'; end if;
  if p_duration_seconds is null or p_duration_seconds<1 or p_duration_seconds>1800 then raise exception 'Сорилын хугацааны мэдээлэл буруу байна.'; end if;
  select l.application_id into v_application_id from public.member_portal_links l where l.user_id=v_uid;
  if v_application_id is null then raise exception 'Баталгаажсан гишүүний профайлтай холбогдоно уу.'; end if;
  if not exists(select 1 from public.member_applications a where a.id=v_application_id and a.status='approved') then
    raise exception 'Таны гишүүний бүртгэл баталгаажаагүй байна.';
  end if;

  for i in 1..10 loop
    v_question_id := p_question_ids[i];
    v_selected := coalesce(p_answers[i],'');
    select q.prompt,q.options,q.explanation,k.correct_answer
      into v_prompt,v_options,v_explanation,v_correct
    from public.quiz_questions q
    join private.quiz_answer_keys k on k.question_id=q.id
    where q.id=v_question_id and q.category=p_category and q.active=true;
    if not found then raise exception 'Сорилын асуултын мэдээлэл хүчингүй байна.'; end if;
    if v_selected<>'' and not exists (
      select 1 from jsonb_array_elements(v_options) option_item
      where option_item->>'id'=v_selected
    ) then raise exception 'Хариултын сонголт хүчингүй байна.'; end if;
    select option_item->>'text' into v_selected_text
      from jsonb_array_elements(v_options) option_item where option_item->>'id'=v_selected;
    select option_item->>'text' into v_correct_text
      from jsonb_array_elements(v_options) option_item where option_item->>'id'=v_correct;
    if v_selected=v_correct then v_correct_count := v_correct_count+1; end if;
    v_review := v_review || jsonb_build_array(jsonb_build_object(
      'question_id',v_question_id,'prompt',v_prompt,'selected_answer',v_selected,
      'selected_text',coalesce(v_selected_text,''),'correct_answer',v_correct,
      'correct_text',coalesce(v_correct_text,''),'is_correct',(v_selected=v_correct),
      'explanation',v_explanation
    ));
  end loop;

  v_total := v_correct_count*10;
  v_duration := p_duration_seconds;
  insert into public.quiz_attempts(user_id,application_id,category,score,correct_answers,total_questions,duration_seconds)
  values(v_uid,v_application_id,p_category,v_total,v_correct_count,10,v_duration)
  returning id into v_attempt_id;
  return query select v_total,v_correct_count,10,v_duration,v_review,v_attempt_id;
end;
$$;
revoke all on function private.quiz_game_submit_internal(text,uuid[],text[],integer) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.quiz_game_submit_internal(text,uuid[],text[],integer) to authenticated;

create or replace function public.quiz_game_submit(
  p_category text,
  p_question_ids uuid[],
  p_answers text[],
  p_duration_seconds integer
)
returns table(score integer, correct_answers integer, total_questions integer, duration_seconds integer, answer_review jsonb, attempt_id uuid)
language sql
security invoker
set search_path = ''
as $$
  select * from private.quiz_game_submit_internal(p_category,p_question_ids,p_answers,p_duration_seconds);
$$;
revoke all on function public.quiz_game_submit(text,uuid[],text[],integer) from public,anon;
grant execute on function public.quiz_game_submit(text,uuid[],text[],integer) to authenticated;

create or replace function private.quiz_game_leaderboard_internal()
returns table(rank bigint,user_id uuid,application_id uuid,full_name text,avatar_url text,history_best integer,general_best integer,iq_best integer,total_best integer,attempt_count bigint)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists(select 1 from public.member_portal_links l where l.user_id=auth.uid()) then
    raise exception 'Онооны самбарыг зөвхөн бүртгэлтэй гишүүд харах боломжтой.';
  end if;
  return query
  with best as (
    select a.application_id,a.user_id,
      max(a.score) filter(where a.category='history')::integer as history_best,
      max(a.score) filter(where a.category='general')::integer as general_best,
      max(a.score) filter(where a.category='iq')::integer as iq_best,
      count(*)::bigint as attempt_count
    from public.quiz_attempts a group by a.application_id,a.user_id
  ), ranked as (
    select row_number() over(order by
        (coalesce(b.history_best,0)+coalesce(b.general_best,0)+coalesce(b.iq_best,0)) desc,
        b.attempt_count asc,
        a.full_name asc
      ) as position,
      b.user_id,b.application_id,a.full_name,l.avatar_url,
      coalesce(b.history_best,0)::integer as h,
      coalesce(b.general_best,0)::integer as g,
      coalesce(b.iq_best,0)::integer as iq,
      (coalesce(b.history_best,0)+coalesce(b.general_best,0)+coalesce(b.iq_best,0))::integer as total,
      b.attempt_count
    from best b
    join public.member_applications a on a.id=b.application_id and a.status='approved'
    left join public.member_portal_links l on l.application_id=b.application_id and l.user_id=b.user_id
  )
  select ranked.position,ranked.user_id,ranked.application_id,ranked.full_name,ranked.avatar_url,
         ranked.h,ranked.g,ranked.iq,ranked.total,ranked.attempt_count
  from ranked order by ranked.position limit 10;
end;
$$;
revoke all on function private.quiz_game_leaderboard_internal() from public,anon;
grant execute on function private.quiz_game_leaderboard_internal() to authenticated;

create or replace function public.quiz_game_leaderboard()
returns table(rank bigint,user_id uuid,application_id uuid,full_name text,avatar_url text,history_best integer,general_best integer,iq_best integer,total_best integer,attempt_count bigint)
language sql
security invoker
set search_path = ''
as $$ select * from private.quiz_game_leaderboard_internal(); $$;
revoke all on function public.quiz_game_leaderboard() from public,anon;
grant execute on function public.quiz_game_leaderboard() to authenticated;
notify pgrst,'reload schema';
