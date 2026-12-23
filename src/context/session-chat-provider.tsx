import type { ReactNode } from 'react';

import { useAuthContext } from '@/context/auth-context';
import { ChatProvider } from '@/context/chat-context';

/** Loads chat state only after sign-in. */
export function SessionChatProvider({ children }: { children: ReactNode }) {
  const { session } = useAuthContext();
  if (!session) return children;
  return <ChatProvider>{children}</ChatProvider>;
}
