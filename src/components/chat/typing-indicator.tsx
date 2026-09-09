import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AssistantAvatar } from '@/components/chat/assistant-avatar';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { TYPING_STAGE_LABELS, type TypingStage } from '@/types/chat';

type TypingIndicatorProps = {
  stage?: TypingStage;
};

function StatusPulse({ color }: { color: string }) {
  const opacity = useSharedValue(0.45);
  const scale = useSharedValue(0.8);

  useEffect(() => {
    const timing = { duration: 760, easing: Easing.inOut(Easing.sin) };
    opacity.value = withRepeat(
      withSequence(withTiming(1, timing), withTiming(0.45, timing)),
      -1,
      false,
    );
    scale.value = withRepeat(
      withSequence(withTiming(1, timing), withTiming(0.8, timing)),
      -1,
      false,
    );
  }, [opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return <Animated.View style={[styles.statusDot, { backgroundColor: color }, animatedStyle]} />;
}

function ActivityRail({ color, trackColor }: { color: string; trackColor: string }) {
  const progress = useSharedValue(-1);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, {
        duration: 1400,
        easing: Easing.inOut(Easing.cubic),
      }),
      -1,
      false,
    );
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: 0.65 + (1 - Math.abs(progress.value)) * 0.35,
    transform: [{ translateX: progress.value * 52 }],
  }));

  return (
    <Animated.View
      entering={FadeIn.delay(100).duration(240)}
      style={[styles.rail, { backgroundColor: trackColor }]}>
      <Animated.View style={[styles.railGlow, { backgroundColor: color }, animatedStyle]} />
    </Animated.View>
  );
}

function StageLabel({ stage }: { stage: TypingStage }) {
  const opacity = useSharedValue(1);
  const translateX = useSharedValue(0);

  useEffect(() => {
    opacity.value = 0;
    translateX.value = 6;
    opacity.value = withTiming(1, { duration: 220 });
    translateX.value = withSpring(0, { damping: 18, stiffness: 220 });
  }, [opacity, stage, translateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <ThemedText themeColor="textSecondary" style={styles.stageLabel}>
        {TYPING_STAGE_LABELS[stage]}
      </ThemedText>
    </Animated.View>
  );
}

function AssistantAvatarPulse() {
  const theme = useTheme();
  const scale = useSharedValue(1);
  const haloOpacity = useSharedValue(0.35);

  useEffect(() => {
    const timing = { duration: 1100, easing: Easing.inOut(Easing.sin) };
    scale.value = withRepeat(
      withSequence(withTiming(1.04, timing), withTiming(1, timing)),
      -1,
      false,
    );
    haloOpacity.value = withRepeat(
      withSequence(withTiming(0.75, timing), withTiming(0.25, timing)),
      -1,
      false,
    );
  }, [haloOpacity, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: haloOpacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.avatarWrap, animatedStyle]}>
      <Animated.View style={[styles.avatarHalo, { backgroundColor: theme.accentMuted }, haloStyle]} />
      <AssistantAvatar size={24} />
    </Animated.View>
  );
}

export function TypingIndicator({ stage = 'thinking' }: TypingIndicatorProps) {
  const theme = useTheme();

  return (
    <Animated.View
      entering={FadeInDown.duration(280).springify().damping(18)}
      style={styles.container}
      accessibilityRole="progressbar"
      accessibilityLabel={`Sheyon Ai is ${TYPING_STAGE_LABELS[stage].toLowerCase()}`}
      accessibilityLiveRegion="polite">
      <AssistantAvatarPulse />

      <View style={styles.content}>
        <View style={styles.labelRow}>
          <ThemedText type="smallBold" style={styles.assistantName}>
            Sheyon Ai
          </ThemedText>
          <StatusPulse color={theme.accent} />
          <StageLabel stage={stage} />
        </View>

        <ActivityRail color={theme.accent} trackColor={theme.accentMuted} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.one,
  },
  content: {
    flex: 1,
    gap: 9,
    paddingTop: 1,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  assistantName: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.15,
  },
  stageLabel: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  avatarWrap: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarHalo: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 10,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  rail: {
    width: 118,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  railGlow: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
  },
});
