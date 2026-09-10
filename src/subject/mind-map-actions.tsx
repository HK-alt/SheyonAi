import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { mindMapToOutline } from '@/subject/mind-map-utils';
import type { MindElixirData } from '@/subject/mind-map-types';

type MindMapActionsProps = {
  data: MindElixirData;
};

export function MindMapActions({ data }: MindMapActionsProps) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);

  async function handleCopyOutline() {
    await Clipboard.setStringAsync(mindMapToOutline(data));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <View style={styles.row}>
      <Pressable
        onPress={handleCopyOutline}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={copied ? 'Outline copied' : 'Copy outline'}
        style={({ pressed }) => [
          styles.action,
          {
            borderColor: copied ? theme.accent : theme.composerBorder,
            backgroundColor: copied ? theme.accentMuted : theme.background,
          },
          pressed && styles.pressed,
        ]}>
        <SymbolView
          name={
            {
              ios: copied ? 'checkmark' : 'doc.on.doc',
              android: copied ? 'check' : 'content_copy',
              web: copied ? 'check' : 'content_copy',
            } as never
          }
          size={14}
          tintColor={copied ? theme.accent : theme.actionIcon}
          weight="medium"
        />
        <ThemedText
          type="small"
          style={{ color: copied ? theme.accent : theme.text, fontWeight: '600' }}>
          {copied ? 'Copied' : 'Copy outline'}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexShrink: 0,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one + 1,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  pressed: {
    opacity: 0.7,
  },
});
