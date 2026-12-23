import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MindMapActions } from '@/subject/mind-map-actions';
import { MindMapViewer } from '@/subject/mind-map-viewer';
import type { MindElixirData } from '@/subject/mind-map-types';
import { mindMapTopicCount } from '@/subject/mind-map-utils';

type MindMapExpandedPanelProps = {
  data: MindElixirData;
  onNodeSelect?: (topic: string) => void;
  onDismiss?: () => void;
};

const ACCENT = '#0F766E';

/** Inline expanded mind map between chat header and composer. */
export function MindMapExpandedPanel({
  data,
  onNodeSelect,
  onDismiss,
}: MindMapExpandedPanelProps) {
  const theme = useTheme();
  const topicCount = mindMapTopicCount(data);
  const topicLabel =
    topicCount === 0 ? 'Interactive map' : `${topicCount} topic${topicCount === 1 ? '' : 's'}`;

  return (
    <View style={[styles.panel, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.subHeader,
          {
            borderBottomColor: theme.headerBorder,
            backgroundColor: theme.chatSurface,
          },
        ]}>
        <View style={[styles.iconWell, { backgroundColor: `${ACCENT}18` }]}>
          <SymbolView
            name={
              {
                ios: 'point.3.connected.trianglepath.filled',
                android: 'account_tree',
                web: 'account_tree',
              } as never
            }
            size={20}
            tintColor={ACCENT}
            weight="medium"
          />
        </View>

        <View style={styles.headerText}>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, { backgroundColor: `${ACCENT}16` }]}>
              <ThemedText style={[styles.badgeLabel, { color: ACCENT }]}>Mind map</ThemedText>
            </View>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {topicLabel}
            </ThemedText>
          </View>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
            {data.nodeData.topic}
          </ThemedText>
        </View>

        {onDismiss ? (
          <Pressable
            onPress={onDismiss}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back to chat"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.backLabel}>
              Back to chat
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.viewerWrap}>
        <MindMapViewer
          data={data}
          variant="fullscreen"
          showToolbar
          onNodeSelect={onNodeSelect}
        />
      </View>

      <View
        style={[
          styles.footer,
          {
            borderTopColor: theme.headerBorder,
            backgroundColor: theme.chatSurface,
          },
        ]}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint} numberOfLines={1}>
          Tap a node to explore it in chat
        </ThemedText>
        <MindMapActions data={data} />
      </View>
    </View>
  );
}

/** @deprecated Use MindMapExpandedPanel — kept as alias for existing imports. */
export const MindMapModal = MindMapExpandedPanel;

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    minHeight: 0,
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  badge: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.02,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  backBtn: {
    flexShrink: 0,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.one,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  backLabel: {
    fontWeight: '600',
  },
  viewerWrap: {
    flex: 1,
    minHeight: 0,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  hint: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
  },
  pressed: {
    opacity: 0.65,
  },
});
