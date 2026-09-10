import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useThemePreference } from '@/context/theme-preference-context';
import { useTheme } from '@/hooks/use-theme';
import { MIND_MAP_BASE_URL, MIND_MAP_HTML } from '@/subject/mind-map-html';
import type { MindElixirData } from '@/subject/mind-map-types';

export type MindMapVariant = 'inline' | 'fullscreen';

export type MindMapViewerHandle = {
  sendCommand: (cmd: 'zoomIn' | 'zoomOut' | 'reset') => void;
};

export type MindMapViewerProps = {
  data: MindElixirData;
  variant?: MindMapVariant;
  onNodeSelect?: (topic: string) => void;
  /** Opens fullscreen modal; shown in toolbar next to zoom controls (inline only). */
  onExpand?: () => void;
  /** Render toolbar inside the viewer; default true for inline, false for fullscreen */
  showToolbar?: boolean;
  viewerRef?: React.MutableRefObject<MindMapViewerHandle | null>;
};

const INLINE_HEIGHT = Platform.OS === 'web' ? 420 : 380;

type ToolbarCmd = 'zoomOut' | 'reset' | 'zoomIn' | 'expand';

const TOOLBAR_ICONS: Record<
  ToolbarCmd,
  { ios: string; android: string; web: string; label: string }
> = {
  zoomOut: {
    ios: 'minus.magnifyingglass',
    android: 'zoom_out',
    web: 'zoom_out',
    label: 'Zoom out',
  },
  reset: {
    ios: 'arrow.counterclockwise',
    android: 'center_focus_strong',
    web: 'center_focus_strong',
    label: 'Reset view',
  },
  zoomIn: {
    ios: 'plus.magnifyingglass',
    android: 'zoom_in',
    web: 'zoom_in',
    label: 'Zoom in',
  },
  expand: {
    ios: 'arrow.up.left.and.arrow.down.right',
    android: 'open_in_full',
    web: 'open_in_full',
    label: 'Expand',
  },
};

function ToolbarButton({
  cmd,
  onPress,
  color,
  borderColor,
  backgroundColor,
}: {
  cmd: ToolbarCmd;
  onPress: () => void;
  color: string;
  borderColor: string;
  backgroundColor: string;
}) {
  const icon = TOOLBAR_ICONS[cmd];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={icon.label}
      style={({ pressed }) => [
        styles.toolbarBtn,
        { borderColor, backgroundColor },
        pressed && styles.pressed,
      ]}>
      <SymbolView name={icon as never} size={15} tintColor={color} weight="medium" />
    </Pressable>
  );
}

export function MindMapViewer({
  data,
  variant = 'inline',
  onNodeSelect,
  onExpand,
  showToolbar,
  viewerRef,
}: MindMapViewerProps) {
  const theme = useTheme();
  const { resolvedScheme } = useThemePreference();
  const webViewRef = useRef<WebView>(null);
  const readyRef = useRef(false);
  const [libReady, setLibReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFullscreen = variant === 'fullscreen';
  const showToolbarFinal = showToolbar ?? !isFullscreen;

  const serializedData = useMemo(() => JSON.stringify(data), [data]);

  const injectCommand = useCallback((cmd: 'zoomIn' | 'zoomOut' | 'reset') => {
    webViewRef.current?.postMessage(JSON.stringify({ type: 'command', command: cmd }));
    webViewRef.current?.injectJavaScript(
      `window.__mindMapCommand && window.__mindMapCommand(${JSON.stringify(cmd)}); true;`,
    );
  }, []);

  if (viewerRef) {
    viewerRef.current = { sendCommand: injectCommand };
  }

  const pushData = useCallback(() => {
    if (!readyRef.current) return;
    const msg = JSON.stringify({
      type: 'init',
      data: JSON.parse(serializedData),
      theme: resolvedScheme,
    });
    webViewRef.current?.postMessage(msg);
    webViewRef.current?.injectJavaScript(
      `window.__initMindMap && window.__initMindMap(${JSON.stringify(serializedData)}, ${JSON.stringify(resolvedScheme)}); true;`,
    );
  }, [serializedData, resolvedScheme]);

  useEffect(() => {
    pushData();
  }, [pushData]);

  useEffect(() => {
    if (!readyRef.current) return;
    webViewRef.current?.postMessage(JSON.stringify({ type: 'setTheme', theme: resolvedScheme }));
    webViewRef.current?.injectJavaScript(
      `window.__mindMapCommand && true; if(window.__mindMapApplyTheme) window.__mindMapApplyTheme(${JSON.stringify(resolvedScheme)}); true;`,
    );
  }, [resolvedScheme]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      try {
        const payload = JSON.parse(event.nativeEvent.data) as {
          type?: string;
          message?: string;
          topic?: string;
        };
        if (payload.type === 'ready') {
          readyRef.current = true;
          setLibReady(true);
          setError(null);
          pushData();
        } else if (payload.type === 'error') {
          setError(payload.message ?? 'Could not render the mind map.');
        } else if (payload.type === 'nodeSelected' && payload.topic) {
          onNodeSelect?.(payload.topic);
        }
      } catch {
        // Ignore non-JSON messages from the WebView shell.
      }
    },
    [pushData, onNodeSelect],
  );

  const containerStyle = isFullscreen
    ? [styles.containerFullscreen, { backgroundColor: theme.background }]
    : [
        styles.containerInline,
        {
          height: INLINE_HEIGHT,
          backgroundColor: theme.background,
          borderColor: theme.composerBorder,
        },
      ];

  return (
    <View style={containerStyle}>
      {showToolbarFinal && libReady && !error && (
        <View
          style={[
            styles.toolbar,
            {
              backgroundColor: theme.chatSurface,
              borderBottomColor: theme.composerBorder,
            },
          ]}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.toolbarHint}>
            Drag to pan · pinch or buttons to zoom
          </ThemedText>
          <View style={styles.toolbarGroup}>
            {(['zoomOut', 'reset', 'zoomIn'] as const).map((cmd) => (
              <ToolbarButton
                key={cmd}
                cmd={cmd}
                onPress={() => injectCommand(cmd)}
                color={theme.text}
                borderColor={theme.composerBorder}
                backgroundColor={theme.background}
              />
            ))}
            {!isFullscreen && onExpand ? (
              <ToolbarButton
                cmd="expand"
                onPress={onExpand}
                color={theme.accent}
                borderColor={theme.composerBorder}
                backgroundColor={theme.accentMuted}
              />
            ) : null}
          </View>
        </View>
      )}
      {!libReady && !error && (
        <View style={styles.overlay}>
          <ThemedText type="small" themeColor="textSecondary">
            Loading mind map…
          </ThemedText>
        </View>
      )}
      {error && (
        <View style={styles.overlay}>
          <ThemedText type="small" themeColor="textSecondary">
            {error}
          </ThemedText>
        </View>
      )}
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: MIND_MAP_HTML, baseUrl: MIND_MAP_BASE_URL }}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        mixedContentMode="always"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        onMessage={handleMessage}
        onLoadEnd={pushData}
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  containerInline: {
    width: '100%',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginTop: Spacing.two,
  },
  containerFullscreen: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toolbarHint: {
    flex: 1,
    minWidth: 0,
    fontSize: 11,
  },
  toolbarGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  toolbarBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
    paddingHorizontal: Spacing.three,
  },
  pressed: {
    opacity: 0.7,
  },
});
