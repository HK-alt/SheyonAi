import { MESSAGE_PAGE_SIZE } from '@/lib/chat-pagination';
import { supabase } from '@/lib/supabase';
import type { MessageAttachment } from '@/types/chat';
import type { MessageRow } from '@/types/database';

/** Strip client-only fields so Storage/DB payloads stay RLS-safe. */
export function sanitizeAttachmentsForDb(
  attachments: MessageAttachment[] = [],
): Pick<MessageAttachment, 'path' | 'mimeType' | 'name' | 'size'>[] {
  return attachments.map((item) => ({
    path: item.path,
    mimeType: item.mimeType,
    name: item.name,
    size: item.size,
  }));
}

/** Newest page first from the server, then reversed so the UI can render oldest → newest. */
export async function fetchMessages(
  conversationId: string,
  options?: { beforeCreatedAt?: string; beforeId?: string; limit?: number },
): Promise<{ rows: MessageRow[]; hasMore: boolean }> {
  const limit = options?.limit ?? MESSAGE_PAGE_SIZE;
  let query = supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  if (options?.beforeCreatedAt) {
    query = query.lt('created_at', options.beforeCreatedAt);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to load messages: ${error.message}`);
  const fetched = data ?? [];
  const hasMore = fetched.length > limit;
  const page = hasMore ? fetched.slice(0, limit) : fetched;
  return { rows: page.reverse(), hasMore };
}

/**
 * Inserts a user message. Assistant messages are written exclusively by the
 * deepseek-chat Edge Function (RLS blocks role='assistant' from clients).
 */
export async function insertUserMessage(
  conversationId: string,
  userId: string,
  content: string,
  attachments: MessageAttachment[] = [],
): Promise<MessageRow> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const sessionUserId = session?.user?.id;
  if (!sessionUserId) {
    throw new Error('Your session expired. Please sign in again.');
  }
  if (sessionUserId !== userId) {
    throw new Error('Your session does not match this account. Please sign in again.');
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      user_id: sessionUserId,
      role: 'user',
      content,
      attachments: sanitizeAttachmentsForDb(attachments),
    })
    .select()
    .single();
  if (error) throw new Error(`Failed to send message: ${error.message}`);
  return data;
}

export async function deleteMessage(id: string): Promise<void> {
  const { error } = await supabase.from('messages').delete().eq('id', id);
  if (error) throw new Error(`Failed to delete message: ${error.message}`);
}

/** Updates only user-authored content; RLS rejects assistant message updates. */
export async function updateUserMessage(id: string, content: string): Promise<void> {
  const { data, error } = await supabase
    .from('messages')
    .update({ content })
    .eq('id', id)
    .eq('role', 'user')
    .select('id')
    .single();
  if (error || !data) {
    throw new Error(`Failed to update message: ${error?.message ?? 'message not found'}`);
  }
}

export async function deleteMessages(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await supabase.from('messages').delete().in('id', ids);
  if (error) throw new Error(`Failed to replace later replies: ${error.message}`);
}
