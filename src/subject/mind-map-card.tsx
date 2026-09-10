import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { MindElixirData } from '@/subject/mind-map-types';
import { mindMapTopicCount } from '@/subject/mind-map-utils';

type MindMapCardProps = {
  data: MindElixirData;
  onPress: () => void;
};

const ACCENT = '#0F766E';

/** Compact chat placeholder; full map opens in the modal by default. */
export function MindMapCard({ data, onPress }: MindMapCardProps) {
  const theme = useTheme();
  const topicCount = mindMapTopicCount(data);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open mind map: ${data.nodeData.topic}`}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.composerBorder,
        },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.accentBar, { backgroundColor: ACCENT }]} />
      <View style={[styles.iconWell, { backgroundColor: `${ACCENT}18` }]}>
        <SymbolView
          name={
            {
              ios: 'point.3.connected.trianglepath.filled',
              android: 'account_tree',
              web: 'account_tree',
            } as never
          }
          size={18}
          tintColor={ACCENT}
          weight="medium"
        />
      </View>
      <View style={styles.textBlock}>
        <ThemedText style={[styles.kicker, { color: ACCENT }]}>Mind map</ThemedText>
        <ThemedText type="smallBold" numberOfLines={2} style={styles.title}>
          {data.nodeData.topic}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {topicCount > 0 ? `${topicCount} topics · Tap to open` : 'Tap to open mind map'}
        </ThemedText>
      </View>
      <View style={[styles.expandWell, { backgroundColor: theme.background }]}>
        <SymbolView
          name={
            {
              ios: 'arrow.up.left.and.arrow.down.right',
              android: 'open_in_full',
              web: 'open_in_full',
            } as never
          }
          size={14}
          tintColor={theme.actionIcon}
          weight="medium"
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: Spacing.two,
    paddingVertical: Spacing.two + 2,
    paddingRight: Spacing.two,
    paddingLeft: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    overflow: 'hidden',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: Spacing.one,
    flexShrink: 0,
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.04,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 15,
    letterSpacing: -0.2,
  },
  expandWell: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pressed: {
    opacity: 0.78,
  },
});
