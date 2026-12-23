import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getAttachmentSignedUrl } from '@/services/attachments';
import type { ParsedDiagramImage } from '@/subject/diagram-image-parser';

type DiagramImageCardProps = {
  diagram: ParsedDiagramImage;
  /** Compact inline card in the message bubble. */
  compact?: boolean;
};

export function DiagramImageCard({ diagram, compact = true }: DiagramImageCardProps) {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setUrl(null);
    getAttachmentSignedUrl(diagram.path)
      .then((signed) => {
        if (!cancelled) {
          setUrl(signed);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load diagram image');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [diagram.path]);

  const maxWidth = compact ? Math.min(windowWidth - 48, 420) : windowWidth - 32;

  return (
    <View style={styles.wrap}>
      {diagram.introText ? (
        <ThemedText style={styles.intro}>{diagram.introText}</ThemedText>
      ) : null}
      <ThemedText type="smallBold" style={styles.title}>
        {diagram.title}
      </ThemedText>
      <View
        style={[
          styles.frame,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.headerBorder,
            maxWidth,
          },
        ]}>
        {loading ? (
          <View style={styles.placeholder}>
            <ActivityIndicator color={theme.accent} />
            <ThemedText type="small" themeColor="textSecondary">
              Loading diagram…
            </ThemedText>
          </View>
        ) : error ? (
          <View style={styles.placeholder}>
            <ThemedText type="small" themeColor="textSecondary">
              {error}
            </ThemedText>
          </View>
        ) : url ? (
          <Pressable
            onPress={() => setFullscreen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${diagram.title} fullscreen`}>
            <Image
              source={{ uri: url }}
              style={[styles.image, { width: maxWidth, height: maxWidth * 0.75 }]}
              resizeMode="contain"
              accessibilityLabel={diagram.alt}
            />
          </Pressable>
        ) : null}
      </View>
      {url ? (
        <Pressable onPress={() => setFullscreen(true)} hitSlop={8}>
          <ThemedText type="small" style={{ color: theme.accent, fontWeight: '600' }}>
            Fullscreen
          </ThemedText>
        </Pressable>
      ) : null}

      <Modal
        visible={fullscreen}
        animationType="fade"
        transparent
        onRequestClose={() => setFullscreen(false)}>
        <View style={styles.modalBackdrop}>
          <Pressable
            style={styles.modalClose}
            onPress={() => setFullscreen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close fullscreen">
            <ThemedText type="smallBold" style={{ color: '#fff' }}>
              Close
            </ThemedText>
          </Pressable>
          {url ? (
            <Image
              source={{ uri: url }}
              style={styles.modalImage}
              resizeMode="contain"
              accessibilityLabel={diagram.alt}
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  intro: {
    marginBottom: Spacing.one,
  },
  title: {
    marginBottom: Spacing.one,
  },
  frame: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  image: {
    backgroundColor: '#fff',
  },
  placeholder: {
    minHeight: 160,
    minWidth: 200,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.four,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.three,
  },
  modalClose: {
    position: 'absolute',
    top: 48,
    right: 24,
    zIndex: 2,
    padding: Spacing.two,
  },
  modalImage: {
    width: '100%',
    height: '80%',
  },
});
