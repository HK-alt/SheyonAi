import { CONVERSATION_PAGE_SIZE } from '@/lib/chat-pagination';
import { supabase } from '@/lib/supabase';
import type { ConversationRow } from '@/types/database';

function escapeIlike(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

export async function fetchConversations(options?: {
  offset?: number;
  limit?: number;
}): Promise<{ rows: ConversationRow[]; hasMore: boolean }> {
  const limit = options?.limit ?? CONVERSATION_PAGE_SIZE;
  const offset = options?.offset ?? 0;
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .order('updated_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw new Error(`Failed to load conversations: ${error.message}`);
  const rows = data ?? [];
  return { rows, hasMore: rows.length === limit };
}

export async function fetchConversationsByIds(ids: string[]): Promise<ConversationRow[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];
  const { data, error } = await supabase.from('conversations').select('*').in('id', unique);
  if (error) throw new Error(`Failed to load conversations: ${error.message}`);
  return data ?? [];
}

/** Title search across the user's chats (RLS-scoped), newest first. */
export async function searchConversations(
  query: string,
  limit = 40,
): Promise<ConversationRow[]> {
  const needle = query.trim();
  if (!needle) return [];
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .ilike('title', `%${escapeIlike(needle)}%`)
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to search conversations: ${error.message}`);
  return data ?? [];
}

export async function createConversation(
  userId: string,
  title: string,
): Promise<ConversationRow> {
  const { data, error } = await supabase
    .from('conversations')
    .insert({ user_id: userId, title })
    .select()
    .single();
  if (error) throw new Error(`Failed to create conversation: ${error.message}`);
  return data;
}

/**
 * Returns conversationId when it exists and belongs to the user; otherwise
 * creates a new conversation (handles orphaned local cache IDs that fail RLS).
 */
export async function ensureOwnedConversation(
  conversationId: string,
  userId: string,
  title: string,
): Promise<{ id: string; created: boolean }> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (!error && data?.id) {
    return { id: data.id, created: false };
  }

  const row = await createConversation(userId, title);
  return { id: row.id, created: true };
}

export async function renameConversation(id: string, title: string): Promise<void> {
  const { error } = await supabase.from('conversations').update({ title }).eq('id', id);
  if (error) throw new Error(`Failed to rename conversation: ${error.message}`);
}

/** Messages are removed too via ON DELETE CASCADE. */
export async function deleteConversation(id: string): Promise<void> {
  const { error } = await supabase.from('conversations').delete().eq('id', id);
  if (error) throw new Error(`Failed to delete conversation: ${error.message}`);
}

export async function deleteAllConversations(userId: string): Promise<void> {
  const { error } = await supabase.from('conversations').delete().eq('user_id', userId);
  if (error) throw new Error(`Failed to clear conversations: ${error.message}`);
}

/** Persists the per-conversation RAG document scope. Pass null to search all docs. */
export async function updateRagDocumentIds(
  id: string,
  documentIds: string[] | null,
): Promise<void> {
  const { error } = await supabase
    .from('conversations')
    .update({ rag_document_ids: documentIds })
    .eq('id', id);
  if (error) throw new Error(`Failed to update document scope: ${error.message}`);
}

/** Fetches the current rag_document_ids for a conversation. */
export async function fetchRagDocumentIds(id: string): Promise<string[] | null> {
  const { data, error } = await supabase
    .from('conversations')
    .select('rag_document_ids')
    .eq('id', id)
    .single();
  if (error) return null;
  const ids = data?.rag_document_ids;
  return Array.isArray(ids) && ids.length > 0 ? (ids as string[]) : null;
}
