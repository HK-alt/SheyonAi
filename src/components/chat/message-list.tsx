import { useCallback, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { MessageBubble } from '@/components/chat/message-bubble';
import { TypingIndicator } from '@/components/chat/typing-indicator';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { MindElixirData } from '@/subject/mind-map-types';
import type { ParsedAnatomy } from '@/subject/biology-lab/anatomy-parser';
import type { ParsedField } from '@/subject/physics-lab/field-parser';
import type { ParsedMolecule } from '@/subject/chemistry-lab/molecule-parser';
import type { ParsedWebsitePreview } from '@/subject/website-preview-parser';
import type { GenerationProgress, Message, TutorMode, TypingStage } from '@/types/chat';

/** Continuous scroll distance required before hiding / showing chrome. */
const ACCUMULATE_HIDE_PX = 56;
const ACCUMULATE_SHOW_PX = 72;
/** Ignore scroll-driven toggles while header/layout is settling. */
const TOGGLE_COOLDOWN_MS = Platform.OS === 'web' ? 420 : 280;
const TOP_SHOW_OFFSET = 40;
/** Stay hidden while pinned near the composer — layout jitter looks like scroll-up. */
const BOTTOM_LOCK_PX = 100;

type MessageListProps = {
  messages: Message[];
  isTyping: boolean;
  typingStage?: TypingStage;
  /** Determinate progress for Diagram image generation. */
  generationProgress?: GenerationProgress | null;
  streamingMessageId?: string | null;
  isGenerating?: boolean;
  onRegenerate?: () => void;
  onEditMessage?: (messageId: string, content: string) => Promise<void>;
  onMindMapNodeSelect?: (topic: string) => void;
  onMindMapExpand?: (messageId: string, data: MindElixirData) => void;
  onWebsitePreviewExpand?: (messageId: string, preview: ParsedWebsitePreview) => void;
  onAnatomyExpand?: (messageId: string, anatomy: ParsedAnatomy) => void;
  onFieldExpand?: (messageId: string, field: ParsedField) => void;
  onMoleculeExpand?: (messageId: string, molecule: ParsedMolecule) => void;
  showTutorFollowUps?: boolean;
  onTutorFollowUp?: (mode: TutorMode, text: string) => void;
  onQuizReview?: (summary: string) => void;
  onCoachReply?: (text: string) => void;
  kidMode?: boolean;
  onKidChoice?: (text: string) => void;
  /** Hide on scroll down, show on scroll up (user-driven only). */
  onHeaderVisibilityChange?: (visible: boolean) => void;
  hasMoreOlder?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => void;
  subject?: string;
};

export function MessageList({
  messages,
  isTyping,
  typingStage,
  generationProgress = null,
  streamingMessageId,
  isGenerating = false,
  onRegenerate,
  onEditMessage,
  onMindMapNodeSelect,
  onMindMapExpand,
  onWebsitePreviewExpand,
  onAnatomyExpand,
  onFieldExpand,
  onMoleculeExpand,
  showTutorFollowUps,
  onTutorFollowUp,
  onQuizReview,
  onCoachReply,
  kidMode = false,
  onKidChoice,
  onHeaderVisibilityChange,
  hasMoreOlder,
  loadingOlder,
  onLoadOlder,
  subject,
}: MessageListProps) {
  const listRef = useRef<FlatList<Message>>(null);

  const lastMessage = messages[messages.length - 1];
  const lastAssistantId =
    lastMessage && lastMessage.role === 'assistant' ? lastMessage.id : null;
  const scrollRafRef = useRef<number | null>(null);
  const lastOffsetYRef = useRef(0);
  const lastContentHeightRef = useRef(0);
  const lastLayoutHeightRef = useRef(0);
  const accumulatedDyRef = useRef(0);
  const headerVisibleRef = useRef(true);
  const cooldownUntilRef = useRef(0);
  const userScrollingRef = useRef(false);
  const programmaticScrollRef = useRef(false);
  const programmaticClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevLastMessageIdRef = useRef<string | undefined>(undefined);
  const prevLengthRef = useRef(0);
  const loadOlderLockRef = useRef(false);
  const prependAdjustRef = useRef<number | null>(null);

  const setHeaderVisible = useCallback(
    (visible: boolean) => {
      if (headerVisibleRef.current === visible) return;
      headerVisibleRef.current = visible;
      accumulatedDyRef.current = 0;
      cooldownUntilRef.current = Date.now() + TOGGLE_COOLDOWN_MS;
      onHeaderVisibilityChange?.(visible);
    },
    [onHeaderVisibilityChange],
  );

  useEffect(() => {
    if (messages.length === 0 && !isTyping) return;
    const lastId = lastMessage?.id;
    const prepended =
      messages.length > prevLengthRef.current &&
      prevLastMessageIdRef.current !== undefined &&
      lastId === prevLastMessageIdRef.current;
    prevLengthRef.current = messages.length;
    prevLastMessageIdRef.current = lastId;
    if (prepended && !isTyping && !streamingMessageId) {
      prependAdjustRef.current = lastContentHeightRef.current;
      return;
    }

    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      programmaticScrollRef.current = true;
      if (programmaticClearTimerRef.current) {
        clearTimeout(programmaticClearTimerRef.current);
      }
      programmaticClearTimerRef.current = setTimeout(() => {
        programmaticScrollRef.current = false;
        programmaticClearTimerRef.current = null;
      }, 320);
      listRef.current?.scrollToEnd({ animated: !streamingMessageId });
    });

    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [messages.length, isTyping, streamingMessageId, lastMessage?.id]);

  useEffect(() => {
    return () => {
      if (programmaticClearTimerRef.current) {
        clearTimeout(programmaticClearTimerRef.current);
      }
    };
  }, []);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const y = contentOffset.y;
      const contentHeight = contentSize.height;
      const layoutHeight = layoutMeasurement.height;

      // Header collapse / URL-bar resize / streaming growth shift list geometry.
      // Resync the baseline and skip direction logic so we don't oscillate.
      const contentDelta = contentHeight - lastContentHeightRef.current;
      const layoutDelta = layoutHeight - lastLayoutHeightRef.current;
      lastContentHeightRef.current = contentHeight;
      lastLayoutHeightRef.current = layoutHeight;

      const dy = y - lastOffsetYRef.current;
      lastOffsetYRef.current = y;

      if (Math.abs(contentDelta) > 2 || Math.abs(layoutDelta) > 2) {
        accumulatedDyRef.current = 0;
        return;
      }

      if (programmaticScrollRef.current) return;
      if (Platform.OS !== 'web' && !userScrollingRef.current) return;
      if (Date.now() < cooldownUntilRef.current) return;

      if (y <= TOP_SHOW_OFFSET) {
        accumulatedDyRef.current = 0;
        setHeaderVisible(true);
        if (
          hasMoreOlder &&
          onLoadOlder &&
          !loadingOlder &&
          !loadOlderLockRef.current
        ) {
          loadOlderLockRef.current = true;
          onLoadOlder();
          setTimeout(() => {
            loadOlderLockRef.current = false;
          }, 800);
        }
        return;
      }

      const distanceFromBottom = contentHeight - layoutHeight - y;
      const nearBottom = distanceFromBottom <= BOTTOM_LOCK_PX;

      // Near the composer: keep chrome hidden; ignore bounce that looks like scroll-up.
      if (nearBottom) {
        accumulatedDyRef.current = 0;
        if (!headerVisibleRef.current) return;
        if (dy > 4) setHeaderVisible(false);
        return;
      }

      if (dy === 0) return;

      // Accumulate only while moving in one direction; reset on reversal.
      if (dy > 0) {
        if (accumulatedDyRef.current < 0) accumulatedDyRef.current = 0;
        accumulatedDyRef.current += dy;
      } else {
        if (accumulatedDyRef.current > 0) accumulatedDyRef.current = 0;
        accumulatedDyRef.current += dy;
      }

      if (accumulatedDyRef.current >= ACCUMULATE_HIDE_PX) {
        setHeaderVisible(false);
      } else if (accumulatedDyRef.current <= -ACCUMULATE_SHOW_PX) {
        setHeaderVisible(true);
      }
    },
    [setHeaderVisible, hasMoreOlder, loadingOlder, onLoadOlder],
  );

  return (
    <FlatList
      ref={listRef}
      data={messages}
      extraData={`${streamingMessageId ?? ''}:${loadingOlder ? '1' : '0'}`}
      keyExtractor={(item) => item.id}
      initialNumToRender={16}
      maxToRenderPerBatch={8}
      windowSize={7}
      onContentSizeChange={(_w, h) => {
        const pending = prependAdjustRef.current;
        if (pending != null && h > pending) {
          listRef.current?.scrollToOffset({
            offset: lastOffsetYRef.current + (h - pending),
            animated: false,
          });
        }
        prependAdjustRef.current = null;
        lastContentHeightRef.current = h;
      }}
      ListHeaderComponent={
        hasMoreOlder ? (
          <Pressable
            onPress={onLoadOlder}
            disabled={loadingOlder}
            accessibilityRole="button"
            accessibilityLabel="Load earlier messages"
            style={({ pressed }) => [styles.loadOlder, pressed && styles.loadOlderPressed]}>
            {loadingOlder ? (
              <ActivityIndicator size="small" />
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Load earlier messages
              </ThemedText>
            )}
          </Pressable>
        ) : null
      }
      renderItem={({ item, index }) => (
        <MessageBubble
          message={item}
          isStreaming={item.id === streamingMessageId}
          isLastAssistant={item.id === lastAssistantId}
          hasLaterMessages={index < messages.length - 1}
          canEdit={!isGenerating && !item.id.startsWith('temp-') && !!onEditMessage}
          onEditMessage={onEditMessage}
          onRegenerate={onRegenerate}
          onMindMapNodeSelect={onMindMapNodeSelect}
          onMindMapExpand={onMindMapExpand}
          onWebsitePreviewExpand={onWebsitePreviewExpand}
          onAnatomyExpand={onAnatomyExpand}
          onFieldExpand={onFieldExpand}
          onMoleculeExpand={onMoleculeExpand}
          showTutorFollowUps={showTutorFollowUps && !isTyping && !streamingMessageId}
          onTutorFollowUp={onTutorFollowUp}
          onQuizReview={onQuizReview}
          onCoachReply={onCoachReply}
          kidMode={kidMode}
          onKidChoice={onKidChoice}
          subject={subject}
        />
      )}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      onScroll={handleScroll}
      scrollEventThrottle={16}
      onScrollBeginDrag={() => {
        userScrollingRef.current = true;
      }}
      onScrollEndDrag={(event) => {
        const velocityY = event.nativeEvent.velocity?.y ?? 0;
        if (Math.abs(velocityY) < 0.05) {
          userScrollingRef.current = false;
        }
      }}
      onMomentumScrollBegin={() => {
        userScrollingRef.current = true;
      }}
      onMomentumScrollEnd={() => {
        userScrollingRef.current = false;
        accumulatedDyRef.current = 0;
      }}
      ListFooterComponent={
        isTyping ? (
          <View style={styles.typingRow}>
            <TypingIndicator stage={typingStage} progress={generationProgress} />
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
    flexGrow: 1,
    ...Platform.select({
      web: {
        paddingHorizontal: Spacing.four,
        paddingTop: Spacing.five,
        paddingBottom: Spacing.four,
      },
    }),
  },
  loadOlder: {
    alignSelf: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
  loadOlderPressed: {
    opacity: 0.6,
  },
  typingRow: {
    alignItems: 'flex-start',
    marginBottom: Spacing.three,
    paddingLeft: Spacing.one,
    ...Platform.select({
      web: { paddingLeft: 0 },
    }),
  },
});
