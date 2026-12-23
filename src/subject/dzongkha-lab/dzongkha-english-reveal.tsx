import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MarkdownText } from '@/components/chat/markdown-text';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useChat } from '@/context/chat-context';
import { useDzongkhaPalette } from '@/hooks/use-dzongkha-palette';
import {
  getCachedDzongkhaEnglish,
  requestDzongkhaEnglishReveal,
  setCachedDzongkhaEnglish,
} from '@/hooks/use-dzongkha-english-reveal';
import { useTheme } from '@/hooks/use-theme';
import { splitDzongkhaEnglishReveal } from '@/subject/dzongkha-lab/english-reveal';

type Props = {
  content: string;
  messageId: string;
};

const TRACK_W = 34;
const TRACK_H = 20;
const THUMB = 16;

export function DzongkhaEnglishReveal({ content, messageId }: Props) {
  const theme = useTheme();
  const palette = useDzongkhaPalette();
  const { activeConversationId } = useChat();
  const attached = splitDzongkhaEnglishReveal(content).english;
  const [revealed, setRevealed] = useState(false);
  const [english, setEnglish] = useState<string | null>(
    () => attached ?? getCachedDzongkhaEnglish(messageId),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(revealed ? 1 : 0, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, revealed]);

  useEffect(() => {
    if (attached) {
      setEnglish(attached);
      setCachedDzongkhaEnglish(messageId, attached);
    }
  }, [attached, messageId]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * (TRACK_W - THUMB - 4) }],
  }));

  const revealEnglish = async () => {
    if (english || loading) return;
    if (!activeConversationId || activeConversationId.startsWith('draft-')) {
      setError('English will be available after this chat is saved.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await requestDzongkhaEnglishReveal({
        conversationId: activeConversationId,
        messageId,
        content,
      });
      setEnglish(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reveal English.');
    } finally {
      setLoading(false);
    }
  };

  const onToggle = () => {
    const next = !revealed;
    setRevealed(next);
    if (next) void revealEnglish();
  };

  return (
    <View style={[styles.wrap, { borderTopColor: palette.paperBorder }]}>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Reveal in English"
        accessibilityState={{ checked: revealed, busy: loading }}
        onPress={onToggle}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
          styles.toggle,
          {
            backgroundColor: revealed ? palette.chip : hovered ? palette.chip : 'transparent',
            borderColor: revealed ? palette.chipBorder : palette.paperBorder,
          },
          pressed && styles.pressed,
        ]}>
        <ThemedText
          type="smallBold"
          style={[styles.label, { color: revealed ? palette.ink : theme.textSecondary }]}>
          English
        </ThemedText>
        <View
          style={[
            styles.track,
            {
              backgroundColor: revealed ? palette.rail : palette.chipBorder,
            },
          ]}>
          <Animated.View
            style={[
              styles.thumb,
              { backgroundColor: revealed ? palette.paper : theme.background },
              thumbStyle,
            ]}
          />
        </View>
      </Pressable>

      {revealed ? (
        <View
          style={[
            styles.panel,
            { backgroundColor: palette.chip, borderColor: palette.paperBorder },
          ]}>
          {loading ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={palette.rail} />
              <ThemedText type="small" themeColor="textSecondary">
                Translating…
              </ThemedText>
            </View>
          ) : error ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry English translation"
              onPress={() => void revealEnglish()}>
              <ThemedText type="small" style={{ color: theme.destructive }}>
                {error} Tap to retry.
              </ThemedText>
            </Pressable>
          ) : english ? (
            <MarkdownText content={english} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: Spacing.two,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 28,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    fontFamily: Fonts.sans,
  },
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    padding: 2,
    justifyContent: 'center',
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    ...Platform.select({
      web: {
        boxShadow: '0 1px 2px rgba(26, 22, 18, 0.18)',
      } as object,
      default: {
        shadowColor: '#1A1612',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.16,
        shadowRadius: 1.5,
        elevation: 1,
      },
    }),
  },
  pressed: {
    opacity: 0.72,
  },
  panel: {
    alignSelf: 'stretch',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 22,
  },
});
