import * as Clipboard from 'expo-clipboard';
import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useDzongkhaPalette } from '@/hooks/use-dzongkha-palette';
import { useTheme } from '@/hooks/use-theme';
import {
  extractUchenSpans,
  lookupUchenGloss,
  type UchenGloss,
} from '@/subject/dzongkha-lab/uchen-text';

type Props = {
  content: string;
};

/**
 * Tap-to-gloss chips for Uchen in a Dzongkha assistant message.
 */
export function DzongkhaUchenTools({ content }: Props) {
  const theme = useTheme();
  const palette = useDzongkhaPalette();
  const spans = useMemo(() => extractUchenSpans(content, 16), [content]);
  const [active, setActive] = useState<UchenGloss | null>(null);

  if (spans.length === 0) return null;

  return (
    <View style={[styles.wrap, { borderTopColor: palette.paperBorder }]}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
        Tap a word
      </ThemedText>
      <View style={styles.chips}>
        {spans.map((uchen) => (
          <Pressable
            key={uchen}
            accessibilityRole="button"
            accessibilityLabel={`Gloss ${uchen}`}
            onPress={() => setActive(lookupUchenGloss(content, uchen))}
            style={({ pressed }) => [
              styles.chip,
              {
                borderColor: palette.chipBorder,
                backgroundColor: palette.chip,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText style={[styles.chipText, { color: palette.ink }]}>{uchen}</ThemedText>
          </Pressable>
        ))}
      </View>

      <Modal
        visible={!!active}
        transparent
        animationType="fade"
        onRequestClose={() => setActive(null)}>
        <Pressable style={styles.backdrop} onPress={() => setActive(null)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: theme.background }]}
            onPress={(e) => e.stopPropagation()}>
            {active ? (
              <>
                <ThemedText type="subtitle" style={styles.sheetUchen}>
                  {active.uchen}
                </ThemedText>
                {active.romanization ? (
                  <ThemedText themeColor="textSecondary">
                    {active.romanization}
                  </ThemedText>
                ) : null}
                {active.gloss ? (
                  <ThemedText style={styles.gloss}>{active.gloss}</ThemedText>
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    No gloss in this message — ask Chat for the meaning.
                  </ThemedText>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Copy Uchen word"
                  onPress={async () => {
                    await Clipboard.setStringAsync(active.uchen);
                    setActive(null);
                  }}
                  style={({ pressed }) => [
                    styles.copyBtn,
                    { backgroundColor: theme.accent },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText style={styles.copyLabel}>Copy Uchen</ThemedText>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: Spacing.two,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.one,
  },
  hint: {
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 10,
    overflow: 'visible',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  chipText: {
    fontSize: 18,
    lineHeight: 34,
    overflow: 'visible',
    fontFamily: Fonts.uchenMedium ?? Fonts.uchen,
    letterSpacing: 0,
    ...Platform.select({
      android: { includeFontPadding: true },
      default: {},
    }),
  },
  pressed: {
    opacity: 0.7,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
    padding: Spacing.three,
  },
  sheet: {
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  sheetUchen: {
    fontSize: 30,
    lineHeight: 52,
    overflow: 'visible',
    paddingVertical: 4,
    fontFamily: Fonts.uchen,
    letterSpacing: 0,
    ...Platform.select({
      android: { includeFontPadding: true },
      default: {},
    }),
  },
  gloss: {
    marginTop: Spacing.half,
  },
  copyBtn: {
    marginTop: Spacing.two,
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  copyLabel: {
    color: '#fff',
    fontWeight: '600',
  },
});
