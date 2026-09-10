import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/brand-logo';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type HomeTab = 'chat' | 'camera' | 'research';

type HomeTabBarProps = {
  active: HomeTab;
  onChange: (tab: HomeTab) => void;
  /** When false, collapses for fullscreen chat scrolling. */
  visible?: boolean;
  /**
   * Mobile / narrow chrome: ☰ SheyonAI ✎ above the tab row.
   * Desktop with persistent sidebar should leave this off.
   */
  showBrandRow?: boolean;
  onOpenDrawer?: () => void;
  onNewChat?: () => void;
  /** Kindergarten: hide Vision/Research tabs (chat only). */
  simpleChat?: boolean;
};

const HEADER_ANIM_MS = 220;
const HEADER_EASING = Easing.out(Easing.cubic);

const BASE_TABS = [
  {
    id: 'chat' as const,
    label: 'Chat',
    icon: {
      ios: 'bubble.left.and.bubble.right' as const,
      android: 'forum' as const,
      web: 'forum' as const,
    },
    iconActive: {
      ios: 'bubble.left.and.bubble.right.fill' as const,
      android: 'forum' as const,
      web: 'forum' as const,
    },
  },
  {
    id: 'camera' as const,
    label: 'Vision',
    icon: {
      ios: 'eye' as const,
      android: 'visibility' as const,
      web: 'visibility' as const,
    },
    iconActive: {
      ios: 'eye.fill' as const,
      android: 'visibility' as const,
      web: 'visibility' as const,
    },
  },
  {
    id: 'research' as const,
    label: 'Research',
    icon: {
      ios: 'doc.text.magnifyingglass' as const,
      android: 'manage_search' as const,
      web: 'manage_search' as const,
    },
    iconActive: {
      ios: 'doc.text.magnifyingglass' as const,
      android: 'manage_search' as const,
      web: 'manage_search' as const,
    },
  },
];

function BrandIconButton({
  onPress,
  accessibilityLabel,
  children,
}: {
  onPress?: () => void;
  accessibilityLabel: string;
  children: ReactNode;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.brandIconButton,
        { backgroundColor: hovered ? theme.backgroundElement : 'transparent' },
        pressed && styles.pressed,
      ]}>
      {children}
    </Pressable>
  );
}

export function HomeTabBar({
  active,
  onChange,
  visible = true,
  showBrandRow = false,
  onOpenDrawer,
  onNewChat,
  simpleChat = false,
}: HomeTabBarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';

  const progress = useSharedValue(visible ? 1 : 0);
  const measuredHeight = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, {
      duration: HEADER_ANIM_MS,
      easing: HEADER_EASING,
    });
  }, [visible, progress]);

  const collapseStyle = useAnimatedStyle(() => {
    const h = measuredHeight.value;
    if (h <= 0) {
      return { overflow: 'hidden' as const };
    }
    return {
      height: h * progress.value,
      opacity: progress.value,
      overflow: 'hidden' as const,
    };
  });

  // Desktop sidebar already covers nav; kindergarten has no Vision/Research tabs.
  if (simpleChat && !showBrandRow) {
    return null;
  }

  return (
    <Animated.View style={[collapseStyle, { pointerEvents: visible ? 'auto' : 'none' }]}>
      <View
        onLayout={(event) => {
          const next = event.nativeEvent.layout.height;
          if (next > 0 && next >= measuredHeight.value - 0.5) {
            measuredHeight.value = next;
          }
        }}
        style={[
          styles.container,
          isWeb && styles.containerWeb,
          showBrandRow && styles.containerWithBrand,
          {
            paddingTop: insets.top + (showBrandRow ? (isWeb ? 6 : 4) : isWeb ? 10 : 8),
            borderBottomColor: theme.headerBorder,
            backgroundColor: theme.background,
            zIndex: 2,
          },
        ]}>
        {showBrandRow ? (
          <View style={styles.brandRow}>
            <BrandIconButton onPress={onOpenDrawer} accessibilityLabel="Open conversations">
              <SymbolView
                name={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' }}
                size={18}
                weight="medium"
                tintColor={theme.text}
              />
            </BrandIconButton>

            <View style={styles.brandTitleWrap}>
              <BrandLogo size={22} rounded={6} />
              <ThemedText type="smallBold" style={styles.brandTitle} numberOfLines={1}>
                SheyonAI
              </ThemedText>
            </View>

            <BrandIconButton onPress={onNewChat} accessibilityLabel="Start new chat">
              <SymbolView
                name={{ ios: 'square.and.pencil', android: 'edit', web: 'edit' }}
                size={17}
                weight="medium"
                tintColor={theme.text}
              />
            </BrandIconButton>
          </View>
        ) : null}

        {!simpleChat ? (
        <View
          accessibilityRole="tablist"
          style={[
            styles.tabList,
            isWeb && styles.tabListWeb,
            showBrandRow && styles.tabListCompact,
          ]}>
          {BASE_TABS.map((tab) => {
            const selected = active === tab.id;
            const label = tab.label;
            const tint = selected ? theme.text : theme.textSecondary;
            const iconTint = selected ? theme.accent : theme.textSecondary;

            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={label}
                hitSlop={4}
                onPress={() => onChange(tab.id)}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.tab,
                  isWeb && styles.tabWeb,
                  showBrandRow && styles.tabCompact,
                  hovered && !selected && { backgroundColor: theme.backgroundElement },
                  pressed && styles.pressed,
                ]}>
                <View style={styles.tabContent}>
                  <SymbolView
                    name={selected ? tab.iconActive : tab.icon}
                    size={isWeb ? 15 : 16}
                    tintColor={iconTint}
                    weight={selected ? 'semibold' : 'medium'}
                  />
                  <ThemedText
                    style={[
                      styles.label,
                      isWeb && styles.labelWeb,
                      showBrandRow && styles.labelCompact,
                      {
                        color: tint,
                        fontWeight: selected ? '600' : '500',
                      },
                    ]}
                    numberOfLines={1}>
                    {label}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.indicator,
                    showBrandRow && styles.indicatorCompact,
                    {
                      backgroundColor: selected ? theme.accent : 'transparent',
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'stretch',
    paddingHorizontal: Spacing.three,
    paddingBottom: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  containerWeb: {
    paddingHorizontal: Spacing.four,
    ...Platform.select({
      web: {
        boxShadow: '0 1px 0 rgba(17, 17, 17, 0.04)',
      },
    }),
  },
  containerWithBrand: {
    gap: 2,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    minHeight: 36,
    gap: Spacing.two,
    marginBottom: 2,
  },
  brandIconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  brandTitleWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  brandTitle: {
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  tabList: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  tabListWeb: {
    maxWidth: 480,
  },
  tabListCompact: {
    maxWidth: '100%',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 10,
    minHeight: 42,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  tabWeb: {
    paddingTop: 12,
    paddingBottom: 12,
    minHeight: 44,
  },
  tabCompact: {
    paddingTop: 8,
    paddingBottom: 9,
    minHeight: 38,
  },
  tabContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 18,
  },
  label: {
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: -0.15,
  },
  labelWeb: {
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: -0.2,
  },
  labelCompact: {
    fontSize: 12.5,
    lineHeight: 16,
    letterSpacing: -0.1,
  },
  indicator: {
    position: 'absolute',
    left: '20%',
    right: '20%',
    bottom: 0,
    height: 2,
    borderRadius: 999,
  },
  indicatorCompact: {
    left: '16%',
    right: '16%',
  },
  pressed: {
    opacity: 0.72,
  },
});
