import { Platform, StyleSheet, View } from 'react-native';

import { MarkdownText } from '@/components/chat/markdown-text';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useDzongkhaPalette } from '@/hooks/use-dzongkha-palette';
import type { BilingualReply } from '@/subject/dzongkha-lab/parse-bilingual-reply';

type Props = {
  bilingual: BilingualReply;
  isStreaming?: boolean;
};

export function DzongkhaBilingualView({ bilingual, isStreaming = false }: Props) {
  const palette = useDzongkhaPalette();
  const sideBySide = Platform.OS === 'web';

  return (
    <View style={styles.wrap}>
      {bilingual.intro ? (
        <MarkdownText content={bilingual.intro} isStreaming={isStreaming} uchenMode />
      ) : null}
      <View style={[styles.grid, sideBySide && styles.gridRow]}>
        <View
          style={[
            styles.pane,
            { borderColor: palette.paperBorder, backgroundColor: palette.chip },
            sideBySide && styles.paneHalf,
          ]}>
          <ThemedText type="smallBold" style={[styles.label, { color: palette.ink }]}>
            Dzongkha
          </ThemedText>
          <MarkdownText content={bilingual.dzongkha} isStreaming={isStreaming} uchenMode />
        </View>
        <View
          style={[
            styles.pane,
            { borderColor: palette.paperBorder, backgroundColor: palette.paper },
            sideBySide && styles.paneHalf,
          ]}>
          <ThemedText type="smallBold" style={styles.label}>
            English
          </ThemedText>
          <MarkdownText content={bilingual.english} isStreaming={isStreaming} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.two,
  },
  grid: {
    gap: Spacing.two,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  pane: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: Spacing.one,
    flex: 1,
    overflow: 'visible',
  },
  paneHalf: {
    minWidth: 0,
  },
  label: {
    opacity: 0.8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    fontSize: 11,
    fontFamily: Fonts.sans,
  },
});
