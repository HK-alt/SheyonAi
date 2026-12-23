import { useState } from 'react';
import {
  Platform,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

export interface AdminTextFieldProps extends Omit<TextInputProps, 'style'> {
  /** Optional prefix shown inside the field (e.g. "$"). */
  prefix?: string;
  /** Optional suffix shown inside the field (e.g. "MB"). */
  suffix?: string;
  /** Compact width for inline numeric fields. */
  compact?: boolean;
}

/**
 * Refined admin input — soft fill, accent focus ring.
 */
export function AdminTextField({
  prefix,
  suffix,
  compact = false,
  onFocus,
  onBlur,
  ...rest
}: AdminTextFieldProps) {
  const theme = useAdminTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.wrap,
        compact && styles.wrapCompact,
        {
          borderColor: focused ? theme.accent : theme.border,
          backgroundColor: focused ? theme.surface : theme.backgroundElement,
          ...Platform.select({
            web: focused
              ? { boxShadow: `0 0 0 3px ${theme.accent}22` }
              : { boxShadow: 'none' },
          }),
        },
      ]}>
      {prefix ? (
        <ThemedText style={styles.affix} themeColor="textSecondary">
          {prefix}
        </ThemedText>
      ) : null}
      <TextInput
        {...rest}
        style={[
          styles.input,
          compact && styles.inputCompact,
          { color: theme.text },
          Platform.select({ web: { outlineStyle: 'none' } as object }),
        ]}
        placeholderTextColor={theme.textSecondary}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
      />
      {suffix ? (
        <ThemedText style={styles.affix} themeColor="textSecondary">
          {suffix}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'web' ? 0 : 2,
    gap: 6,
    minHeight: 40,
  },
  wrapCompact: {
    minWidth: 120,
    maxWidth: 148,
    paddingHorizontal: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: -0.1,
    paddingVertical: 10,
    ...Platform.select({
      web: { outlineWidth: 0 },
      default: {},
    }),
  },
  inputCompact: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    minWidth: 48,
  },
  affix: {
    fontSize: 13,
    fontWeight: '600',
  },
});
