import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useState } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';

import { useAdminTheme } from '@/hooks/use-admin-theme';
import { ThemedText } from '@/components/themed-text';

interface AdminSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  /** Show "⌘K" shortcut hint when empty (web only). Default true. */
  showShortcut?: boolean;
}

export function AdminSearchBar({
  value,
  onChangeText,
  placeholder = 'Search…',
  showShortcut = true,
}: AdminSearchBarProps) {
  const theme = useAdminTheme();
  const [focused, setFocused] = useState(false);
  const focusProgress = useSharedValue(0);

  const handleFocus = () => {
    setFocused(true);
    focusProgress.value = withTiming(1, { duration: 150 });
  };
  const handleBlur = () => {
    setFocused(false);
    focusProgress.value = withTiming(0, { duration: 200 });
  };

  const focusStyle = useAnimatedStyle(() => ({
    borderColor: focused
      ? theme.accent
      : theme.composerBorder,
    ...Platform.select({
      web: {
        boxShadow: focusProgress.value > 0.5
          ? `0 0 0 3px ${theme.ring}`
          : 'none',
      } as any,
    }),
  }));

  const isWeb = Platform.OS === 'web';

  return (
    <Animated.View
      style={[
        styles.searchBar,
        { backgroundColor: theme.composerBackground },
        focusStyle,
      ]}>
      <SymbolView
        name={{ ios: 'magnifyingglass', android: 'search', web: 'search' } as any}
        size={14}
        tintColor={focused ? theme.accent : theme.textSecondary}
        weight="medium"
      />
      <TextInput
        style={[styles.searchInput, { color: theme.text }]}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        value={value}
        onChangeText={onChangeText}
        onFocus={handleFocus}
        onBlur={handleBlur}
        autoCapitalize="none"
        autoCorrect={false}
      />

      {/* ⌘K shortcut hint (web, empty, unfocused) */}
      {isWeb && showShortcut && value.length === 0 && !focused && (
        <View style={[styles.shortcutHint, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <ThemedText style={[styles.shortcutText, { color: theme.textSecondary }]}>⌘K</ThemedText>
        </View>
      )}

      {/* Clear button */}
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={8}
          style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.6 }]}>
          <SymbolView
            name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' } as any}
            size={15}
            tintColor={theme.textSecondary}
          />
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 7,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    minWidth: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any }),
  },
  shortcutHint: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  shortcutText: {
    fontSize: 10,
    fontWeight: '600',
  },
  clearBtn: {
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
});
