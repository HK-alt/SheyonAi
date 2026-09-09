import { Suspense, lazy, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuthContext } from '@/context/auth-context';

const ChatProvider = lazy(() =>
  import('@/context/chat-context').then((mod) => ({ default: mod.ChatProvider })),
);

function ChatBootFallback() {
  return <View style={styles.boot} />;
}

/** Loads chat state only after sign-in so the public bundle stays small. */
export function SessionChatProvider({ children }: { children: ReactNode }) {
  const { session } = useAuthContext();
  if (!session) return children;
  return (
    <Suspense fallback={<ChatBootFallback />}>
      <ChatProvider>{children}</ChatProvider>
    </Suspense>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: '#F7F6F3',
  },
});
