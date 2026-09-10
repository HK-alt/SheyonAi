import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useThemePreference } from '@/context/theme-preference-context';
import { useTheme } from '@/hooks/use-theme';
import { MIND_MAP_HTML } from '@/subject/mind-map-html';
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

const INLINE_HEIGHT = 420;

type MindMapFrameWindow = Window & {
  __initMindMap?: (raw: string, scheme: string) => void;
  __mindMapCommand?: (cmd: string) => void;
  __mindMapApplyTheme?: (scheme: string) => void;
};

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
  const containerRef = useRef<View>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const readyRef = useRef(false);
  const [libReady, setLibReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFullscreen = variant === 'fullscreen';
  const showToolbarFinal = showToolbar ?? !isFullscreen;

  const serializedData = useMemo(() => JSON.stringify(data), [data]);

  const getFrameWindow = useCallback((): MindMapFrameWindow | null => {
    return iframeRef.current?.contentWindow as MindMapFrameWindow | null;
  }, []);

  const postToFrame = useCallback(
    (payload: string) => {
      getFrameWindow()?.postMessage(payload, '*');
    },
    [getFrameWindow],
  );

  const injectCommand = useCallback(
    (cmd: 'zoomIn' | 'zoomOut' | 'reset') => {
      postToFrame(JSON.stringify({ type: 'command', command: cmd }));
      getFrameWindow()?.__mindMapCommand?.(cmd);
    },
    [getFrameWindow, postToFrame],
  );

  if (viewerRef) {
    viewerRef.current = { sendCommand: injectCommand };
  }

  const pushData = useCallback(() => {
    if (!readyRef.current) return;
    postToFrame(
      JSON.stringify({ type: 'init', data: JSON.parse(serializedData), theme: resolvedScheme }),
    );
    getFrameWindow()?.__initMindMap?.(serializedData, resolvedScheme);
  }, [getFrameWindow, postToFrame, resolvedScheme, serializedData]);

  useEffect(() => {
    pushData();
  }, [pushData]);

  useEffect(() => {
    if (!readyRef.current) return;
    postToFrame(JSON.stringify({ type: 'setTheme', theme: resolvedScheme }));
    getFrameWindow()?.__mindMapApplyTheme?.(resolvedScheme);
  }, [getFrameWindow, postToFrame, resolvedScheme]);

  const handleWindowMessage = useCallback(
    (event: MessageEvent) => {
      if (event.source !== getFrameWindow()) return;

      try {
        const payload = JSON.parse(String(event.data)) as {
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
        // Ignore non-JSON messages from the iframe shell.
      }
    },
    [getFrameWindow, onNodeSelect, pushData],
  );

  useEffect(() => {
    window.addEventListener('message', handleWindowMessage);
    return () => window.removeEventListener('message', handleWindowMessage);
  }, [handleWindowMessage]);

  useEffect(() => {
    const host = containerRef.current as unknown as HTMLElement | null;
    if (!host) return;

    readyRef.current = false;
    setLibReady(false);

    const iframe = document.createElement('iframe');
    iframe.srcdoc = MIND_MAP_HTML;
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    iframe.setAttribute('title', 'Mind map');
    iframe.style.border = 'none';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.background = 'transparent';

    iframeRef.current = iframe;
    host.appendChild(iframe);

    return () => {
      iframeRef.current = null;
      host.removeChild(iframe);
    };
  }, []);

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
            Drag to pan · scroll or buttons to zoom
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
      <View ref={containerRef} style={styles.webview} />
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
