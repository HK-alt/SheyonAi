import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  KINDERGARTEN_EMPTY_STATE_HINTS,
  KINDERGARTEN_MODE_HERO_EMOJI,
  KINDERGARTEN_MODE_STARTERS,
  KINDERGARTEN_STAGE_HERO_EMOJI,
  KINDERGARTEN_STAGE_HINTS,
  KINDERGARTEN_STAGE_STARTERS,
  type KindergartenStarter,
} from '@/subject/subjects/kindergarten-modes';
import type { KindergartenMode, KindergartenStage } from '@/types/chat';

type KidEmptyStateProps = {
  mode: KindergartenMode;
  stage?: KindergartenStage;
  onSelectPrompt: (prompt: string) => void;
};

function KidTile({
  starter,
  index,
  onPress,
}: {
  starter: KindergartenStarter;
  index: number;
  onPress: () => void;
}) {
  const theme = useTheme();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      entering={FadeInDown.delay(80 + index * 60).springify().damping(14)}
      style={styles.tileWrap}>
      <Animated.View style={animatedStyle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={starter.label}
          onPressIn={() => {
            scale.value = withSpring(0.94, { damping: 14, stiffness: 320 });
          }}
          onPressOut={() => {
            scale.value = withSpring(1, { damping: 12, stiffness: 260 });
          }}
          onPress={onPress}
          style={({ pressed }) => [
            styles.tile,
            {
              backgroundColor: theme.composerBackground,
              borderColor: theme.composerBorder,
            },
            pressed && styles.tilePressed,
          ]}>
          <ThemedText style={styles.tileEmoji}>{starter.emoji}</ThemedText>
          <ThemedText type="smallBold" style={[styles.tileLabel, { color: theme.text }]}>
            {starter.label}
          </ThemedText>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

export function KidEmptyState({ mode, stage = 'alphabet', onSelectPrompt }: KidEmptyStateProps) {
  const theme = useTheme();
  // Learn focuses on the selected learning stage tiles; other activities keep mode starters.
  const useStageTiles = mode === 'learn';
  const starters = useStageTiles
    ? KINDERGARTEN_STAGE_STARTERS[stage]
    : KINDERGARTEN_MODE_STARTERS[mode];
  const hero = useStageTiles
    ? KINDERGARTEN_STAGE_HERO_EMOJI[stage]
    : KINDERGARTEN_MODE_HERO_EMOJI[mode];
  const hint = useStageTiles
    ? KINDERGARTEN_STAGE_HINTS[stage]
    : KINDERGARTEN_EMPTY_STATE_HINTS[mode];

  return (
    <View style={styles.container}>
      <Animated.View entering={FadeIn.duration(320)} style={styles.hero}>
        <Animated.Text
          entering={FadeInDown.springify().damping(12)}
          style={styles.heroEmoji}>
          {hero}
        </Animated.Text>
        <ThemedText type="subtitle" style={[styles.greeting, { color: theme.text }]}>
          Hi!
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.hint}>
          {hint}
        </ThemedText>
      </Animated.View>

      <View style={styles.grid}>
        {starters.map((starter, index) => (
          <KidTile
            key={`${useStageTiles ? stage : mode}-${starter.label}`}
            starter={starter}
            index={index}
            onPress={() => onSelectPrompt(starter.prompt)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    gap: Spacing.four,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  heroEmoji: {
    fontSize: 72,
    lineHeight: 84,
    ...Platform.select({
      web: { fontSize: 80, lineHeight: 92 },
    }),
  },
  greeting: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
  },
  hint: {
    fontSize: 15,
    lineHeight: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  tileWrap: {
    width: '46%',
    maxWidth: 168,
    minWidth: 132,
  },
  tile: {
    minHeight: 112,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    gap: Spacing.one,
    ...Platform.select({
      web: { cursor: 'pointer', minHeight: 120 },
    }),
  },
  tilePressed: {
    opacity: 0.92,
  },
  tileEmoji: {
    fontSize: 40,
    lineHeight: 48,
  },
  tileLabel: {
    fontSize: 16,
    lineHeight: 20,
  },
});
