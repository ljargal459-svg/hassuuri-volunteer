-- V7.9: Сорилын асуулт бүрийн дараа зөв/буруу хариултыг шууд харуулах RPC.
-- Одоо ажиллаж буй Supabase төсөлд нэг удаа ажиллуулна.

create or replace function private.quiz_game_check_answer_internal(
  p_question_id uuid,
  p_answer text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_options jsonb;
  v_correct_id text;
  v_selected_id text := coalesce(p_answer,'');
  v_prompt text;
  v_explanation text;
  v_selected_text text := '';
  v_correct_text text := '';
  v_is_correct boolean := false;
begin
  if v_uid is null then raise exception 'Оюуны сорилд оролцохын тулд нэвтэрнэ үү.'; end if;
  if not exists (
    select 1 from public.member_portal_links l
    join public.member_applications a on a.id=l.application_id
    where l.user_id=v_uid and a.status='approved'
  ) then
    raise exception 'Баталгаажсан гишүүний профайлтай холбогдоно уу.';
  end if;
  select q.options,q.prompt,q.explanation,k.correct_answer
    into v_options,v_prompt,v_explanation,v_correct_id
  from public.quiz_questions q
  join private.quiz_answer_keys k on k.question_id=q.id
  where q.id=p_question_id and q.active=true;
  if not found then raise exception 'Асуулт олдсонгүй.'; end if;
  if v_selected_id<>'' and not exists (
    select 1 from jsonb_array_elements(v_options) item where item->>'id'=v_selected_id
  ) then raise exception 'Хариултын сонголт буруу байна.'; end if;
  select coalesce(item->>'text','') into v_selected_text
  from jsonb_array_elements(v_options) item where item->>'id'=v_selected_id;
  select coalesce(item->>'text','') into v_correct_text
  from jsonb_array_elements(v_options) item where item->>'id'=v_correct_id;
  v_is_correct := (v_selected_id<>'') and (v_selected_id=v_correct_id);
  return jsonb_build_object(
    'is_correct',v_is_correct,
    'selected_answer',v_selected_id,
    'selected_text',coalesce(v_selected_text,''),
    'correct_answer',v_correct_id,
    'correct_text',coalesce(v_correct_text,''),
    'explanation',v_explanation
  );
end;
$$;
revoke all on function private.quiz_game_check_answer_internal(uuid,text) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.quiz_game_check_answer_internal(uuid,text) to authenticated;

create or replace function public.quiz_game_check_answer(p_question_id uuid,p_answer text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.quiz_game_check_answer_internal(p_question_id,p_answer);
$$;
revoke all on function public.quiz_game_check_answer(uuid,text) from public,anon;
grant execute on function public.quiz_game_check_answer(uuid,text) to authenticated;
notify pgrst,'reload schema';
