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

export type HomeTab = 'chat' | 'camera' | 'images' | 'library' | 'research';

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
    id: 'images' as const,
    label: 'Images',
    icon: {
      ios: 'photo.on.rectangle' as const,
      android: 'image' as const,
      web: 'image' as const,
    },
    iconActive: {
      ios: 'photo.on.rectangle.fill' as const,
      android: 'image' as const,
      web: 'image' as const,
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
        {
          backgroundColor: hovered ? theme.backgroundSelected : theme.backgroundElement,
          borderColor: theme.headerBorder,
        },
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
    <Animated.View
      style={[
        collapseStyle,
        { backgroundColor: theme.background, pointerEvents: visible ? 'auto' : 'none' },
      ]}>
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
            paddingTop: insets.top + (showBrandRow ? (isWeb ? 8 : 6) : isWeb ? 10 : 8),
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
                size={20}
                weight="semibold"
                tintColor={theme.text}
              />
            </BrandIconButton>

            <View style={styles.brandTitleWrap}>
              <BrandLogo size={22} rounded={7} />
              <ThemedText type="smallBold" style={styles.brandTitle} numberOfLines={1}>
                SheyonAI
              </ThemedText>
            </View>

            <BrandIconButton onPress={onNewChat} accessibilityLabel="Start new chat">
              <SymbolView
                name={{ ios: 'square.and.pencil', android: 'edit', web: 'edit' }}
                size={18}
                weight="semibold"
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
            const tint = selected ? theme.text : theme.textSecondary;

            return (
              <Pressable
                key={tab.id}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={tab.label}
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
                    size={16}
                    tintColor={tint}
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
                    {tab.label}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.indicator,
                    showBrandRow && styles.indicatorCompact,
                    {
                      backgroundColor: selected ? theme.text : 'transparent',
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
    minHeight: 44,
    gap: Spacing.two,
    marginBottom: 0,
  },
  brandIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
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
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  tabList: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  tabListWeb: {
    maxWidth: 560,
  },
  tabListCompact: {
    maxWidth: '100%',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 8,
    paddingBottom: 8,
    minHeight: 40,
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
    paddingTop: 6,
    paddingBottom: 6,
    minHeight: 36,
  },
  tabContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 20,
  },
  label: {
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: -0.15,
  },
  labelWeb: {
    fontSize: 14,
    lineHeight: 18,
    letterSpacing: -0.2,
  },
  labelCompact: {
    fontSize: 13,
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
