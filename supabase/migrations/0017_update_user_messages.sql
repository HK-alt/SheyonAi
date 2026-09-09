-- Allow message editing without permitting clients to rewrite assistant output
-- or mutate message ownership, role, attachments, and timestamps.
revoke update on table public.messages from authenticated;
grant update (content) on table public.messages to authenticated;

create policy "Users can update own user messages"
  on public.messages for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and role = 'user'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and role = 'user'
    and exists (
      select 1
      from public.conversations c
      where c.id = conversation_id
        and c.user_id = (select auth.uid())
    )
  );
