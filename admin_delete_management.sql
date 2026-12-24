-- V7.4: Админ зөвхөн эрх бүхий бүртгэлийг бүрмөсөн устгах боломжтой.
-- Устгасан гишүүний хүсэлттэй холбоотой member_portal_links,
-- member_portal_activities болон volunteer_records нь FK ON DELETE CASCADE-ээр хамт устна.
-- Auth хэрэглэгчийн (auth.users) нэвтрэх дансыг энд устгахгүй.

alter table public.member_applications enable row level security;
alter table public.event_registrations enable row level security;

grant select, delete on table public.member_applications to authenticated;
grant select, delete on table public.event_registrations to authenticated;

drop policy if exists "Admins delete applications" on public.member_applications;
create policy "Admins delete applications"
on public.member_applications
for delete to authenticated
using (public.is_site_admin());

drop policy if exists "Admins delete event registrations" on public.event_registrations;
create policy "Admins delete event registrations"
on public.event_registrations
for delete to authenticated
using (public.is_site_admin());

notify pgrst, 'reload schema';
