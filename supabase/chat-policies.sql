-- QuickChat: safe conversation membership policies
-- Run this in Supabase SQL Editor after schema.sql.

create or replace function public.is_conversation_member(target_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = target_conversation_id
      and cm.user_id = auth.uid()
  );
$$;

revoke all on function public.is_conversation_member(uuid) from public;
grant execute on function public.is_conversation_member(uuid) to authenticated;

drop policy if exists "Users can view their own memberships" on public.conversation_members;
drop policy if exists "Members can view participants in shared conversations" on public.conversation_members;

create policy "Members can view participants in shared conversations"
on public.conversation_members
for select
to authenticated
using (public.is_conversation_member(conversation_id));

drop policy if exists "Members can view their conversations" on public.conversations;
create policy "Members can view their conversations"
on public.conversations
for select
to authenticated
using (public.is_conversation_member(id));

drop policy if exists "Members can view messages" on public.messages;
create policy "Members can view messages"
on public.messages
for select
to authenticated
using (public.is_conversation_member(conversation_id));

drop policy if exists "Members can send messages" on public.messages;
create policy "Members can send messages"
on public.messages
for insert
to authenticated
with check (
  sender_id = auth.uid()
  and public.is_conversation_member(conversation_id)
);

-- Table privileges are separate from RLS policies.
-- RLS decides which rows a signed-in user may access; GRANT allows
-- the authenticated role to reach the table in the first place.
grant usage on schema public to authenticated;
grant select, update on table public.profiles to authenticated;
grant select on table public.conversations to authenticated;
grant select on table public.conversation_members to authenticated;
grant select, insert on table public.messages to authenticated;
