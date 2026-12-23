import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type KidReadAloudBarProps = {
  enabled: boolean;
  speaking: boolean;
  onToggle: (enabled: boolean) => void;
  onStop: () => void;
  onReplay: () => void;
};

/**
 * Sticky top bar for Kindergarten — toggle AI read-aloud on/off.
 */
export function KidReadAloudBar({
  enabled,
  speaking,
  onToggle,
  onStop,
  onReplay,
}: KidReadAloudBarProps) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.composerBackground,
          borderBottomColor: theme.composerBorder,
        },
      ]}>
      <View style={styles.left}>
        <ThemedText style={styles.emoji}>🔊</ThemedText>
        <View style={styles.copy}>
          <ThemedText type="smallBold" style={[styles.title, { color: theme.text }]}>
            Read aloud
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.caption}>
            {enabled ? (speaking ? 'Reading…' : 'Loud kid voice') : 'Off'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.actions}>
        {enabled && speaking ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop reading"
            onPress={onStop}
            style={({ pressed }) => [
              styles.actionBtn,
              { backgroundColor: theme.backgroundElement },
              pressed && styles.pressed,
            ]}>
            <SymbolView
              name={{ ios: 'stop.fill', android: 'stop', web: 'stop' }}
              size={18}
              tintColor={theme.text}
            />
            <ThemedText type="smallBold" style={{ color: theme.text }}>
              Stop
            </ThemedText>
          </Pressable>
        ) : null}

        {enabled && !speaking ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Read again"
            onPress={onReplay}
            style={({ pressed }) => [
              styles.actionBtn,
              { backgroundColor: theme.backgroundElement },
              pressed && styles.pressed,
            ]}>
            <SymbolView
              name={{ ios: 'speaker.wave.2.fill', android: 'volume_up', web: 'volume_up' }}
              size={18}
              tintColor={theme.text}
            />
            <ThemedText type="smallBold" style={{ color: theme.text }}>
              Read
            </ThemedText>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: enabled }}
          accessibilityLabel={enabled ? 'Turn off read aloud' : 'Turn on read aloud'}
          onPress={() => onToggle(!enabled)}
          style={({ pressed }) => [
            styles.toggle,
            {
              backgroundColor: enabled ? '#16A34A' : theme.backgroundElement,
              borderColor: enabled ? '#16A34A' : theme.composerBorder,
            },
            pressed && styles.pressed,
          ]}>
          <ThemedText
            type="smallBold"
            style={{ color: enabled ? '#FFFFFF' : theme.text }}>
            {enabled ? 'On' : 'Off'}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
    zIndex: 12,
    ...Platform.select({
      web: {
        position: 'sticky',
        top: 0,
      },
    }),
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 1,
  },
  emoji: {
    fontSize: 22,
    lineHeight: 26,
  },
  copy: {
    gap: 1,
    flexShrink: 1,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.two,
    paddingVertical: 8,
    borderRadius: 14,
    minHeight: 44,
  },
  toggle: {
    minWidth: 56,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
