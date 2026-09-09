import AsyncStorage from '@react-native-async-storage/async-storage';

export const CHAT_CACHE_PREFIX = 'sheyonai.cache.v3.';
const LEGACY_CACHE_PREFIXES = ['sheyonai.cache.v2.'] as const;

/** Removes persisted chat snapshot for a user (e.g. on sign-in/out to avoid stale conversation ids). */
export async function clearChatCacheForUser(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.removeItem(`${CHAT_CACHE_PREFIX}${userId}`);
    await Promise.all(
      LEGACY_CACHE_PREFIXES.map((prefix) => AsyncStorage.removeItem(`${prefix}${userId}`)),
    );
  } catch {
    // Non-fatal.
  }
}
