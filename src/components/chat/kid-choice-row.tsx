import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type KidChoiceRowProps = {
  choices: string[];
  onSelect: (choice: string) => void;
  disabled?: boolean;
};

export function KidChoiceRow({ choices, onSelect, disabled }: KidChoiceRowProps) {
  const theme = useTheme();

  if (choices.length === 0) return null;

  return (
    <Animated.View entering={FadeInDown.springify().damping(14)} style={styles.row}>
      {choices.map((choice, index) => (
        <Pressable
          key={`${index}-${choice}`}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={choice}
          onPress={() => onSelect(choice)}
          style={({ pressed }) => [
            styles.choice,
            {
              backgroundColor: theme.composerBackground,
              borderColor: theme.accent,
            },
            pressed && !disabled && styles.pressed,
            disabled && styles.disabled,
          ]}>
          <ThemedText style={[styles.choiceText, { color: theme.text }]}>{choice}</ThemedText>
        </Pressable>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: Spacing.two,
    gap: Spacing.two,
  },
  choice: {
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceText: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
