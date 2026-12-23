import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useEntitlements } from '@/context/entitlements-context';
import { useGenerateImage, type ImageStyle } from '@/hooks/use-generate-image';
import { useKeyboardInset, useWebKeyboardViewportPin } from '@/hooks/use-keyboard-inset';
import { useTheme } from '@/hooks/use-theme';
import { requireFeatureOrUpgrade } from '@/lib/prompt-upgrade';

const IMAGE_REVEAL_MS = 980;
const IMAGE_REVEAL_EASING = Easing.out(Easing.cubic);
const PREVIEW_CLOSE_MS = 240;
const PREVIEW_CLOSE_EASING = Easing.in(Easing.cubic);
const SHIMMER_MS = 1600;

type ImageGenerationScreenProps = {
  /** Explore studio (default) or saved Library gallery. */
  mode?: 'explore' | 'library';
  onUseInChat?: (payload: {
    localUri: string;
    mimeType: string;
    name: string;
    prompt: string;
  }) => void;
};

type GalleryItem = {
  id: string;
  title: string;
  url: string;
  mimeType: string;
  prompt: string;
  style: ImageStyle;
  createdAt: number;
  aspect: number;
};

type DiscoverCard = {
  id: string;
  title: string;
  prompt: string;
  style: ImageStyle;
  imageUrl: string;
  aspect: number;
  tone: string;
};

/** Preview modal placeholder opened as soon as generation starts. */
type GeneratingDraft = {
  id: '__generating__';
  title: string;
  prompt: string;
  style: ImageStyle;
  aspect: number;
  generating: true;
};

type PreviewItem = GalleryItem | DiscoverCard | GeneratingDraft;

function isGeneratingDraft(item: PreviewItem | null): item is GeneratingDraft {
  return item != null && 'generating' in item && item.generating === true;
}

type StyleOption = {
  id: ImageStyle;
  label: string;
  hint: string;
  icon: { ios: string; android: string; web: string };
};

const GALLERY_STORAGE_KEY = 'sheyonai.images.gallery.v1';
const MAX_GALLERY_ITEMS = 60;

const STYLES: StyleOption[] = [
  {
    id: 'open',
    label: 'Auto',
    hint: 'Follow the prompt as written',
    icon: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  },
  {
    id: 'photo',
    label: 'Photo',
    hint: 'Natural, realistic camera look',
    icon: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
  },
  {
    id: 'cinematic',
    label: 'Film',
    hint: 'Dramatic light and depth',
    icon: { ios: 'film', android: 'movie', web: 'movie' },
  },
  {
    id: 'product',
    label: 'Product',
    hint: 'Studio shot, clean backdrop',
    icon: { ios: 'cube', android: 'inventory_2', web: 'inventory_2' },
  },
  {
    id: 'illustration',
    label: 'Illustration',
    hint: 'Polished digital artwork',
    icon: { ios: 'paintpalette', android: 'palette', web: 'palette' },
  },
  {
    id: 'watercolor',
    label: 'Watercolor',
    hint: 'Soft pigment and paper grain',
    icon: { ios: 'drop', android: 'water_drop', web: 'water_drop' },
  },
  {
    id: 'render',
    label: '3D',
    hint: 'Crisp materials and lighting',
    icon: { ios: 'view.3d', android: 'view_in_ar', web: 'view_in_ar' },
  },
  {
    id: 'diagram',
    label: 'Diagram',
    hint: 'Clear labeled structure',
    icon: { ios: 'square.grid.2x2', android: 'grid_view', web: 'grid_view' },
  },
  {
    id: 'sketch',
    label: 'Sketch',
    hint: 'Ink lines on white',
    icon: { ios: 'pencil.tip', android: 'draw', web: 'draw' },
  },
  {
    id: 'minimal',
    label: 'Minimal',
    hint: 'Quiet composition and space',
    icon: { ios: 'circle', android: 'architecture', web: 'architecture' },
  },
];

const STYLE_FILTERS: { id: 'all' | ImageStyle; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'photo', label: 'Photo' },
  { id: 'cinematic', label: 'Film' },
  { id: 'product', label: 'Product' },
  { id: 'illustration', label: 'Art' },
  { id: 'watercolor', label: 'Paint' },
  { id: 'render', label: '3D' },
  { id: 'diagram', label: 'Diagram' },
  { id: 'sketch', label: 'Sketch' },
  { id: 'minimal', label: 'Minimal' },
];

const DISCOVER: DiscoverCard[] = [
  {
    id: 'd1',
    title: 'Studio portrait',
    prompt: 'Portrait of a person in a black sweater on a clean white backdrop, soft studio light',
    style: 'photo',
    imageUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=700&q=80',
    aspect: 1.32,
    tone: '#E4E2DC',
  },
  {
    id: 'd2',
    title: 'Still life painting',
    prompt: 'Classical still life oil painting of flowers in a dark vase, museum lighting',
    style: 'illustration',
    imageUrl: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=700&q=80',
    aspect: 0.88,
    tone: '#D9D1C4',
  },
  {
    id: 'd3',
    title: 'Ceramic product',
    prompt: 'Minimal product photo of a ceramic cup on linen, soft daylight from the left',
    style: 'product',
    imageUrl: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=700&q=80',
    aspect: 1.08,
    tone: '#E8E2D8',
  },
  {
    id: 'd4',
    title: 'Editorial portrait',
    prompt: 'Editorial portrait with voluminous curly hair and purple fabric, dramatic lighting',
    style: 'cinematic',
    imageUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=700&q=80',
    aspect: 1.38,
    tone: '#D5CBD8',
  },
  {
    id: 'd5',
    title: 'Architecture render',
    prompt: 'Modern concrete pavilion in a pine forest, photoreal 3D architectural render',
    style: 'render',
    imageUrl: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=700&q=80',
    aspect: 1.12,
    tone: '#D6D8D4',
  },
  {
    id: 'd6',
    title: 'Coastal fashion',
    prompt: 'Fashion photo of a woman in a flowing beige dress outdoors in soft golden light',
    style: 'photo',
    imageUrl: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=700&q=80',
    aspect: 1.42,
    tone: '#E2D8C8',
  },
  {
    id: 'd7',
    title: 'Watercolor hills',
    prompt: 'Watercolor landscape of soft green hills and a distant village under a pale sky',
    style: 'watercolor',
    imageUrl: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=700&q=80',
    aspect: 0.95,
    tone: '#D4DDD4',
  },
  {
    id: 'd8',
    title: 'Isometric shop',
    prompt: 'Isometric diagram of a small coffee shop with labeled counters and seating',
    style: 'diagram',
    imageUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=700&q=80',
    aspect: 1.0,
    tone: '#DBD4CB',
  },
  {
    id: 'd9',
    title: 'Wildlife dusk',
    prompt: 'A red fox in a snowy pine forest at dusk, cinematic wildlife photograph',
    style: 'cinematic',
    imageUrl: 'https://images.unsplash.com/photo-1474511320723-9a56873867b5?auto=format&fit=crop&w=700&q=80',
    aspect: 1.18,
    tone: '#C9D2D8',
  },
  {
    id: 'd10',
    title: 'Quiet interior',
    prompt: 'Minimal sunlit living room with one chair and a large window, restrained palette',
    style: 'minimal',
    imageUrl: 'https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=700&q=80',
    aspect: 1.2,
    tone: '#E6E3DC',
  },
  {
    id: 'd11',
    title: 'Neon alley',
    prompt: 'Rainy Tokyo alley at night with neon signs reflecting on wet pavement, cinematic mood',
    style: 'cinematic',
    imageUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=700&q=80',
    aspect: 1.35,
    tone: '#1A1520',
  },
  {
    id: 'd12',
    title: 'Mountain lake',
    prompt: 'Still alpine lake reflecting snowy peaks at sunrise, crisp landscape photograph',
    style: 'photo',
    imageUrl: 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=700&q=80',
    aspect: 1.25,
    tone: '#C8D5DE',
  },
  {
    id: 'd13',
    title: 'Sneaker product',
    prompt: 'Clean product shot of white sneakers on a soft gray seamless backdrop, softbox lighting',
    style: 'product',
    imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=700&q=80',
    aspect: 1.05,
    tone: '#E8E8EA',
  },
  {
    id: 'd14',
    title: 'Ink botanical',
    prompt: 'Black ink sketch of ferns and wildflowers on textured white paper, fine linework',
    style: 'sketch',
    imageUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=700&q=80',
    aspect: 1.15,
    tone: '#F2EFE8',
  },
  {
    id: 'd15',
    title: 'Glass tower',
    prompt: 'Photoreal 3D render of a glass skyscraper at golden hour with soft reflections',
    style: 'render',
    imageUrl: 'https://images.unsplash.com/photo-1486325212027-8081e485255e?auto=format&fit=crop&w=700&q=80',
    aspect: 1.4,
    tone: '#C9D0D8',
  },
  {
    id: 'd16',
    title: 'Market spices',
    prompt: 'Colorful spice market stall with stacked bowls of turmeric and paprika, warm daylight',
    style: 'photo',
    imageUrl: 'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=700&q=80',
    aspect: 1.1,
    tone: '#E4C9A0',
  },
  {
    id: 'd17',
    title: 'Abstract shapes',
    prompt: 'Minimal abstract composition of soft peach and cream geometric shapes with gentle shadows',
    style: 'minimal',
    imageUrl: 'https://images.unsplash.com/photo-1557672172-298e090bd0f1?auto=format&fit=crop&w=700&q=80',
    aspect: 1.0,
    tone: '#F0E4D8',
  },
  {
    id: 'd18',
    title: 'Cafe watercolor',
    prompt: 'Loose watercolor of a Paris cafe terrace with umbrellas and people, soft washes',
    style: 'watercolor',
    imageUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=700&q=70',
    aspect: 0.92,
    tone: '#E8DCC8',
  },
  {
    id: 'd19',
    title: 'Circuit diagram',
    prompt: 'Clean technical diagram of a simple circuit board with labeled components on white',
    style: 'diagram',
    imageUrl: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=700&q=80',
    aspect: 1.0,
    tone: '#D8DEE4',
  },
  {
    id: 'd20',
    title: 'Desert dunes',
    prompt: 'Sweeping sand dunes at sunset with long shadows, cinematic desert landscape',
    style: 'cinematic',
    imageUrl: 'https://images.unsplash.com/photo-1509316785289-025f5b846b35?auto=format&fit=crop&w=700&q=80',
    aspect: 1.3,
    tone: '#E0C8A8',
  },
  {
    id: 'd21',
    title: 'Watch close-up',
    prompt: 'Macro product photo of a luxury wristwatch on dark slate, sharp reflections',
    style: 'product',
    imageUrl: 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=700&q=80',
    aspect: 1.08,
    tone: '#2A2A2C',
  },
  {
    id: 'd22',
    title: 'Storybook forest',
    prompt: 'Whimsical illustration of a glowing forest path with oversized mushrooms and fireflies',
    style: 'illustration',
    imageUrl: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=700&q=80',
    aspect: 1.22,
    tone: '#2A3A2C',
  },
];

function styleLabel(id: ImageStyle): string {
  return STYLES.find((item) => item.id === id)?.label ?? id;
}

function aspectForStyle(style: ImageStyle): number {
  switch (style) {
    case 'diagram':
    case 'minimal':
      return 1;
    case 'product':
      return 1.05;
    case 'illustration':
    case 'watercolor':
      return 1.12;
    case 'cinematic':
    case 'photo':
      return 1.28;
    case 'render':
      return 1.15;
    default:
      return 1.12;
  }
}

function distributeColumns<T extends { aspect: number }>(items: T[], columnCount: number): T[][] {
  const columns = Array.from({ length: columnCount }, () => [] as T[]);
  const heights = Array.from({ length: columnCount }, () => 0);
  items.forEach((item) => {
    let target = 0;
    for (let i = 1; i < columnCount; i++) {
      if (heights[i] < heights[target]) target = i;
    }
    columns[target].push(item);
    heights[target] += item.aspect;
  });
  return columns;
}

type DevelopingCardProps = {
  aspect: number;
  percent: number;
  label: string;
  styleName: string;
  title: string;
  imageUrl?: string | null;
  borderColor: string;
  backgroundColor: string;
  surfaceColor: string;
  /** Fill a fixed parent (e.g. modal image well) instead of using aspect ratio. */
  fillParent?: boolean;
};

const CANVAS_PARTICLES = [
  { left: '12%', delay: 0, size: 7, drift: 18 },
  { left: '28%', delay: 280, size: 5, drift: 24 },
  { left: '46%', delay: 520, size: 8, drift: 16 },
  { left: '63%', delay: 160, size: 6, drift: 22 },
  { left: '78%', delay: 420, size: 5, drift: 20 },
  { left: '88%', delay: 680, size: 7, drift: 14 },
  { left: '34%', delay: 840, size: 4, drift: 26 },
  { left: '56%', delay: 980, size: 6, drift: 18 },
] as const;

function CanvasParticle({
  left,
  delay,
  size,
  drift,
  active,
}: {
  left: string;
  delay: number;
  size: number;
  drift: number;
  active: boolean;
}) {
  const t = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      cancelAnimation(t);
      t.value = 0;
      return;
    }
    t.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, { duration: 2200 + drift * 20, easing: Easing.inOut(Easing.sin) }),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(t);
  }, [active, delay, drift, t]);

  const style = useAnimatedStyle(() => ({
    opacity: active ? interpolate(t.value, [0, 0.35, 0.7, 1], [0, 0.85, 0.55, 0]) : 0,
    transform: [
      { translateY: interpolate(t.value, [0, 1], [28, -drift]) },
      { translateX: interpolate(t.value, [0, 1], [0, drift * 0.25]) },
      { scale: interpolate(t.value, [0, 0.5, 1], [0.6, 1.15, 0.75]) },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.developingParticle,
        { left, width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
    />
  );
}

/**
 * ChatGPT / Grok-style generating canvas:
 * ambient orbs, mesh pulse, shimmer, particles, spinner ring, then scale-fade reveal.
 */
function DevelopingCard({
  aspect,
  percent,
  label,
  styleName,
  title,
  imageUrl,
  borderColor,
  backgroundColor,
  surfaceColor,
  fillParent = false,
}: DevelopingCardProps) {
  const progressSV = useSharedValue(0);
  const breath = useSharedValue(0);
  const sweep = useSharedValue(0);
  const sweepB = useSharedValue(0);
  const orb = useSharedValue(0);
  const spin = useSharedValue(0);
  const mesh = useSharedValue(0);
  const imageReveal = useSharedValue(0);
  const [canvasWidth, setCanvasWidth] = useState(280);
  const animating = !imageUrl;

  useEffect(() => {
    progressSV.value = withTiming(Math.max(0, Math.min(100, percent)) / 100, {
      duration: 520,
      easing: IMAGE_REVEAL_EASING,
    });
  }, [percent, progressSV]);

  useEffect(() => {
    if (!animating) {
      cancelAnimation(breath);
      cancelAnimation(sweep);
      cancelAnimation(sweepB);
      cancelAnimation(orb);
      cancelAnimation(spin);
      cancelAnimation(mesh);
      return;
    }

    breath.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    sweep.value = withRepeat(
      withTiming(1, { duration: SHIMMER_MS, easing: Easing.linear }),
      -1,
      false,
    );
    sweepB.value = withDelay(
      520,
      withRepeat(withTiming(1, { duration: SHIMMER_MS + 400, easing: Easing.linear }), -1, false),
    );
    orb.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    spin.value = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.linear }),
      -1,
      false,
    );
    mesh.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );

    return () => {
      cancelAnimation(breath);
      cancelAnimation(sweep);
      cancelAnimation(sweepB);
      cancelAnimation(orb);
      cancelAnimation(spin);
      cancelAnimation(mesh);
    };
  }, [animating, breath, mesh, orb, spin, sweep, sweepB]);

  useEffect(() => {
    if (imageUrl) {
      imageReveal.value = 0;
      imageReveal.value = withTiming(1, {
        duration: IMAGE_REVEAL_MS,
        easing: IMAGE_REVEAL_EASING,
      });
      return;
    }
    imageReveal.value = 0;
  }, [imageUrl, imageReveal]);

  const basePulseStyle = useAnimatedStyle(() => ({
    opacity: 0.72 + breath.value * 0.22,
    transform: [{ scale: 1 + breath.value * 0.025 }],
  }));

  const orbAStyle = useAnimatedStyle(() => ({
    opacity: 0.38 + orb.value * 0.34,
    transform: [
      { translateX: interpolate(orb.value, [0, 1], [-18, 22]) },
      { translateY: interpolate(orb.value, [0, 1], [14, -22]) },
      { scale: 0.88 + orb.value * 0.22 },
    ],
  }));

  const orbBStyle = useAnimatedStyle(() => ({
    opacity: 0.3 + (1 - orb.value) * 0.36,
    transform: [
      { translateX: interpolate(orb.value, [0, 1], [24, -18]) },
      { translateY: interpolate(orb.value, [0, 1], [-12, 24]) },
      { scale: 1.08 - orb.value * 0.16 },
    ],
  }));

  const orbCStyle = useAnimatedStyle(() => ({
    opacity: 0.2 + breath.value * 0.28,
    transform: [
      { translateY: interpolate(breath.value, [0, 1], [8, -10]) },
      { scale: 0.95 + breath.value * 0.12 },
    ],
  }));

  const meshStyle = useAnimatedStyle(() => ({
    opacity: 0.18 + mesh.value * 0.28,
    transform: [{ scale: 1 + mesh.value * 0.04 }],
  }));

  const sweepStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(sweep.value, [0, 1], [-canvasWidth * 0.55, canvasWidth * 1.05]),
      },
    ],
    opacity: animating ? 0.7 + breath.value * 0.2 : 0,
  }));

  const sweepBStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(sweepB.value, [0, 1], [-canvasWidth * 0.4, canvasWidth * 1.1]),
      },
    ],
    opacity: animating ? 0.28 + breath.value * 0.12 : 0,
  }));

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
    opacity: animating ? 0.9 : 0,
  }));

  const spinSoftStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-spin.value * 360}deg` }],
    opacity: animating ? 0.45 + breath.value * 0.2 : 0,
  }));

  const progressBarStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(progressSV.value, 0.04) }],
  }));

  const chromeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(imageReveal.value, [0, 0.35, 1], [1, 0.35, 0]),
  }));

  const imageStyle = useAnimatedStyle(() => ({
    opacity: imageReveal.value,
    transform: [{ scale: interpolate(imageReveal.value, [0, 1], [1.06, 1]) }],
  }));

  const status = imageUrl ? title : label;
  const roundedPercent = Math.round(percent);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: roundedPercent }}
      accessibilityLabel={`${status} ${roundedPercent}%`}
      style={fillParent ? styles.developingCardFill : styles.developingCard}>
      <View
        style={[
          fillParent ? styles.developingFrameFill : styles.cardFrame,
          { borderColor, backgroundColor: fillParent ? '#14141A' : backgroundColor },
        ]}>
        <View
          onLayout={(event) => {
            const next = event.nativeEvent.layout.width;
            if (next > 0) setCanvasWidth(next);
          }}
          style={[
            fillParent ? styles.developingMediaFill : styles.cardMedia,
            fillParent ? null : { aspectRatio: 1 / aspect },
            styles.developingCanvas,
            { backgroundColor: fillParent ? '#14141A' : surfaceColor },
          ]}>
          {/* Static fallback so the canvas is never blank if motion layers lag. */}
          <View pointerEvents="none" style={styles.developingFallback} />
          <Animated.View pointerEvents="none" style={[styles.developingBase, basePulseStyle]} />
          <Animated.View pointerEvents="none" style={[styles.developingMesh, meshStyle]} />
          <Animated.View pointerEvents="none" style={[styles.developingOrbA, orbAStyle]} />
          <Animated.View pointerEvents="none" style={[styles.developingOrbB, orbBStyle]} />
          <Animated.View pointerEvents="none" style={[styles.developingOrbC, orbCStyle]} />
          <Animated.View pointerEvents="none" style={[styles.developingSweep, sweepStyle]} />
          <Animated.View pointerEvents="none" style={[styles.developingSweepSoft, sweepBStyle]} />

          {CANVAS_PARTICLES.map((particle) => (
            <CanvasParticle
              key={`${particle.left}-${particle.delay}`}
              left={particle.left}
              delay={particle.delay}
              size={particle.size}
              drift={particle.drift}
              active={animating}
            />
          ))}

          {imageUrl ? (
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, imageStyle]}>
              <Image
                source={{ uri: imageUrl }}
                style={styles.cardImage}
                contentFit="cover"
                transition={IMAGE_REVEAL_MS}
              />
            </Animated.View>
          ) : null}

          <Animated.View pointerEvents="none" style={[styles.developingChrome, chromeStyle]}>
            <View style={styles.developingCenterBadge}>
              <View style={styles.developingSpinnerWrap}>
                <Animated.View style={[styles.developingSpinnerOuter, spinSoftStyle]} />
                <Animated.View style={[styles.developingSpinner, spinStyle]} />
                <View style={styles.developingPercentWell}>
                  <ThemedText style={styles.developingPercent}>{roundedPercent}%</ThemedText>
                  <ThemedText style={styles.developingLabel} numberOfLines={1}>
                    {status}
                  </ThemedText>
                </View>
              </View>
            </View>
            <View style={styles.developingProgressTrack}>
              <Animated.View style={[styles.developingProgressFill, progressBarStyle]} />
            </View>
          </Animated.View>

          {imageUrl || fillParent ? null : (
            <>
              <View style={styles.cardScrim} />
              <View style={styles.cardMeta}>
                <View style={[styles.styleBadge, { backgroundColor: 'rgba(255,255,255,0.92)' }]}>
                  <ThemedText style={styles.styleBadgeText}>{styleName}</ThemedText>
                </View>
                <ThemedText style={styles.cardTitle} numberOfLines={1}>
                  {imageUrl ? title : `${roundedPercent}%`}
                </ThemedText>
              </View>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

function FadeInPreviewImage({
  uri,
  alreadyVisible = false,
}: {
  uri: string;
  alreadyVisible?: boolean;
}) {
  const reveal = useSharedValue(alreadyVisible ? 1 : 0);

  useEffect(() => {
    if (alreadyVisible) {
      reveal.value = 1;
      return;
    }
    reveal.value = 0;
    reveal.value = withDelay(
      40,
      withTiming(1, {
        duration: IMAGE_REVEAL_MS,
        easing: IMAGE_REVEAL_EASING,
      }),
    );
  }, [alreadyVisible, uri, reveal]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [{ scale: interpolate(reveal.value, [0, 1], [1.05, 1]) }],
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFillObject, animStyle]}>
      <Image
        source={{ uri }}
        style={styles.modalImage}
        contentFit="contain"
        transition={alreadyVisible ? 0 : IMAGE_REVEAL_MS}
      />
    </Animated.View>
  );
}

export function ImageGenerationScreen({
  mode = 'explore',
  onUseInChat,
}: ImageGenerationScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  useWebKeyboardViewportPin(keyboardInset);
  const { width, height: windowHeight } = useWindowDimensions();
  const baselineWindowHeightRef = useRef(windowHeight);
  useEffect(() => {
    if (keyboardInset <= 0) {
      baselineWindowHeightRef.current = windowHeight;
    }
  }, [keyboardInset, windowHeight]);
  const androidWindowResized =
    Platform.OS === 'android' &&
    keyboardInset > 0 &&
    windowHeight < baselineWindowHeightRef.current - 64;
  const nativeKeyboardLift =
    Platform.OS === 'android' && !androidWindowResized
      ? keyboardInset
      : Platform.OS === 'ios'
        ? keyboardInset
        : 0;
  const { canUse } = useEntitlements();
  const { generate, stop, isGenerating, progress, result, error, setError } = useGenerateImage();
  const isLibrary = mode === 'library';

  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [galleryReady, setGalleryReady] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<ImageStyle>('open');
  const [styleFilter, setStyleFilter] = useState<'all' | ImageStyle>('all');
  const [composerOpen, setComposerOpen] = useState(false);
  const [stylePicked, setStylePicked] = useState(false);
  const [selected, setSelected] = useState<PreviewItem | null>(null);
  /** Keeps preview content mounted through the close animation. */
  const [previewContent, setPreviewContent] = useState<PreviewItem | null>(null);
  const [previewMounted, setPreviewMounted] = useState(false);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'download' | 'delete' | null>(null);
  /** Holds the just-finished item so the developing tile can fade it in before clearing. */
  const [revealItem, setRevealItem] = useState<GalleryItem | null>(null);
  const lastSavedResultUrl = useRef<string | null>(null);
  const revealClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewProgress = useSharedValue(0);

  const clearRevealTimer = useCallback(() => {
    if (revealClearRef.current) {
      clearTimeout(revealClearRef.current);
      revealClearRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (selected) {
      setPreviewContent(selected);
      if (!previewMounted) {
        setPreviewMounted(true);
        previewProgress.value = 0;
        previewProgress.value = withSpring(1, {
          damping: 24,
          stiffness: 280,
          mass: 0.86,
        });
      }
      return;
    }
    if (!previewMounted) return;
    previewProgress.value = withTiming(
      0,
      { duration: PREVIEW_CLOSE_MS, easing: PREVIEW_CLOSE_EASING },
      (finished) => {
        if (!finished) return;
        runOnJS(setPreviewMounted)(false);
        runOnJS(setPreviewContent)(null);
      },
    );
  }, [selected, previewMounted, previewProgress]);

  const previewBackdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(previewProgress.value, [0, 1], [0, 1]),
  }));

  const previewCardStyle = useAnimatedStyle(() => ({
    opacity: interpolate(previewProgress.value, [0, 0.45, 1], [0, 0.96, 1]),
    transform: [
      {
        translateY: interpolate(previewProgress.value, [0, 1], [22, 0]),
      },
      {
        scale: interpolate(previewProgress.value, [0, 1], [0.96, 1]),
      },
    ],
  }));

  const columnCount = width >= 1180 ? 4 : width >= 820 ? 3 : 2;
  const columnWidth = (width - 24 - 10 * (columnCount - 1)) / columnCount;
  const selectedStyle = STYLES.find((item) => item.id === style) ?? STYLES[0];
  const keyboardOpen = keyboardInset > 0;
  const hasPromptText = prompt.trim().length > 0;
  // Collapse only after a style is chosen and the user has started typing.
  const stylePickerCollapsed = stylePicked && hasPromptText;
  // Web: visualViewport pin already lifts the layout — keep a tight pad.
  // Native: dock sits in normal flow; spacer below handles the keyboard.
  const dockBottomPad = keyboardOpen
    ? Spacing.one
    : Math.max(insets.bottom, 12);
  // Leave room under the floating pills so cards can scroll clear of them.
  const composerClearance = (composerOpen ? 128 : 56) + dockBottomPad + 16;
  const bottomPad = composerClearance;

  useEffect(() => {
    setStyleFilter('all');
  }, [mode]);

  const closeSelected = useCallback(() => {
    setSelected(null);
    setActionNote(null);
    setBusyAction(null);
  }, []);

  const persistGallery = useCallback((next: GalleryItem[]) => {
    setGallery(next);
    AsyncStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next.slice(0, MAX_GALLERY_ITEMS))).catch(
      () => {},
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(GALLERY_STORAGE_KEY)
      .then((raw) => {
        if (cancelled || !raw) return;
        const parsed = JSON.parse(raw) as GalleryItem[];
        if (Array.isArray(parsed)) setGallery(parsed.slice(0, MAX_GALLERY_ITEMS));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setGalleryReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!result?.url || lastSavedResultUrl.current === result.url) return;
    lastSavedResultUrl.current = result.url;
    const item: GalleryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title: result.title,
      url: result.url,
      mimeType: result.mimeType,
      prompt,
      style,
      createdAt: Date.now(),
      aspect: aspectForStyle(style),
    };
    setGallery((current) => {
      const next = [item, ...current.filter((entry) => entry.url !== item.url)].slice(
        0,
        MAX_GALLERY_ITEMS,
      );
      AsyncStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
    setStyleFilter('all');
    setComposerOpen(false);
    setRevealItem(item);
    // Keep the generating card mounted so the image can scale-fade in place.
    setSelected((current) =>
      isGeneratingDraft(current)
        ? {
            ...current,
            title: item.title,
            prompt: item.prompt,
            style: item.style,
            aspect: item.aspect,
          }
        : item,
    );
    clearRevealTimer();
    revealClearRef.current = setTimeout(() => {
      setSelected(item);
      setRevealItem(null);
      revealClearRef.current = null;
    }, IMAGE_REVEAL_MS + 60);
  }, [clearRevealTimer, prompt, result, style]);

  // Stop / error: drop the developing tile and close a generating-only preview.
  useEffect(() => {
    if (isGenerating || result) return;
    clearRevealTimer();
    setRevealItem(null);
    setSelected((current) => (isGeneratingDraft(current) ? null : current));
  }, [clearRevealTimer, isGenerating, result]);

  useEffect(() => {
    return () => clearRevealTimer();
  }, [clearRevealTimer]);

  const percent = progress?.percent ?? 0;
  const developPercent = revealItem ? 100 : percent;
  const showDeveloping = isGenerating || revealItem != null;
  const canGenerate = !isGenerating && prompt.trim().length > 0;

  const filteredGallery = useMemo(() => {
    if (styleFilter === 'all') return gallery;
    return gallery.filter((item) => item.style === styleFilter);
  }, [gallery, styleFilter]);

  const filteredDiscover = useMemo(() => {
    if (styleFilter === 'all') return DISCOVER;
    return DISCOVER.filter((item) => item.style === styleFilter);
  }, [styleFilter]);

  const yoursColumns = useMemo(() => {
    const items = revealItem
      ? filteredGallery.filter((entry) => entry.id !== revealItem.id)
      : filteredGallery;
    return distributeColumns(items, columnCount);
  }, [filteredGallery, columnCount, revealItem]);
  const discoverColumns = useMemo(
    () => distributeColumns(filteredDiscover, columnCount),
    [filteredDiscover, columnCount],
  );

  const handleGenerate = useCallback(async () => {
    if (!requireFeatureOrUpgrade(canUse, 'image_generation')) return;
    clearRevealTimer();
    setRevealItem(null);
    setError(null);
    setActionNote(null);
    setComposerOpen(false);
    await generate({ prompt, style });
  }, [canUse, clearRevealTimer, generate, prompt, setError, style]);

  // As soon as generation starts, open the preview card with live percentage.
  useEffect(() => {
    if (!isGenerating || result?.url) return;
    const trimmed = prompt.trim();
    setSelected({
      id: '__generating__',
      title: trimmed.slice(0, 72) || 'Creating…',
      prompt: trimmed,
      style,
      aspect: aspectForStyle(style),
      generating: true,
    });
  }, [isGenerating, prompt, result?.url, style]);

  const handleStop = useCallback(() => {
    clearRevealTimer();
    setRevealItem(null);
    setSelected((current) => (isGeneratingDraft(current) ? null : current));
    stop();
  }, [clearRevealTimer, stop]);

  const openCreate = useCallback((seed?: { prompt?: string; style?: ImageStyle }) => {
    if (seed?.prompt) setPrompt(seed.prompt);
    if (seed?.style) setStyle(seed.style);
    // Seeded creates already have a style (and often a prompt) — collapse when both exist.
    setStylePicked(Boolean(seed?.style));
    setComposerOpen(true);
  }, []);

  const handleUseInChat = useCallback(
    (item: { url: string; mimeType?: string; title?: string; prompt: string }) => {
      if (!onUseInChat) return;
      onUseInChat({
        localUri: item.url,
        mimeType: item.mimeType || 'image/webp',
        name: `${(item.title || 'image').replace(/[^\w.-]+/g, '_').slice(0, 40)}.webp`,
        prompt: item.prompt,
      });
      closeSelected();
    },
    [closeSelected, onUseInChat],
  );

  const handleCopyPrompt = useCallback(async () => {
    if (!selected?.prompt) return;
    try {
      await Clipboard.setStringAsync(selected.prompt);
      setActionNote('Prompt copied');
    } catch {
      setActionNote('Could not copy prompt');
    }
  }, [selected]);

  const handleDownload = useCallback(async () => {
    if (!selected || isGeneratingDraft(selected)) return;
    const url = 'mimeType' in selected ? selected.url : selected.imageUrl;
    const filename = `${selected.title.replace(/[^\w.-]+/g, '_').slice(0, 40) || 'image'}.webp`;
    setBusyAction('download');
    setActionNote(null);
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const response = await fetch(url);
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        link.rel = 'noopener';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(objectUrl);
        setActionNote('Download started');
      } else {
        const FileSystem = await import('expo-file-system/legacy');
        const Sharing = await import('expo-sharing');
        const target = `${FileSystem.cacheDirectory ?? ''}${filename}`;
        const downloaded = await FileSystem.downloadAsync(url, target);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(downloaded.uri, {
            mimeType: 'mimeType' in selected ? selected.mimeType : 'image/jpeg',
            dialogTitle: 'Save image',
          });
        } else {
          setActionNote('Sharing is unavailable on this device');
        }
      }
    } catch {
      setActionNote('Could not download image');
    } finally {
      setBusyAction(null);
    }
  }, [selected]);

  const handleDelete = useCallback(() => {
    if (!selected || !('mimeType' in selected)) return;
    const item = selected as GalleryItem;
    const remove = () => {
      setBusyAction('delete');
      persistGallery(gallery.filter((entry) => entry.id !== item.id));
      setBusyAction(null);
      closeSelected();
    };

    if (Platform.OS === 'web') {
      const confirmed =
        typeof window !== 'undefined' ? window.confirm('Remove this image from your library?') : true;
      if (confirmed) remove();
      return;
    }

    Alert.alert('Delete image', 'Remove this image from your library?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ]);
  }, [closeSelected, gallery, persistGallery, selected]);

  const previewItem = previewContent ?? selected;
  const selectedIsGenerating = isGeneratingDraft(previewItem);
  const selectedIsOwned = previewItem != null && 'mimeType' in previewItem;

  const renderCard = (
    item: GalleryItem | DiscoverCard,
    imageUri: string,
    owned: boolean,
  ) => (
    <Pressable
      key={item.id}
      onPress={() => {
        setActionNote(null);
        setSelected(item);
      }}
      onLongPress={() => openCreate({ prompt: item.prompt, style: item.style })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View
        style={[
          styles.cardFrame,
          {
            borderColor: theme.composerBorder,
            backgroundColor: theme.composerBackground,
          },
        ]}>
        <View
          style={[
            styles.cardMedia,
            {
              aspectRatio: 1 / item.aspect,
              backgroundColor: 'tone' in item ? item.tone : theme.backgroundElement,
            },
          ]}>
          <Image source={{ uri: imageUri }} style={styles.cardImage} contentFit="cover" />
          <View style={styles.cardScrim} />
          <View style={styles.cardMeta}>
            <View style={[styles.styleBadge, { backgroundColor: 'rgba(255,255,255,0.92)' }]}>
              <ThemedText style={styles.styleBadgeText}>{styleLabel(item.style)}</ThemedText>
            </View>
            <ThemedText style={styles.cardTitle} numberOfLines={1}>
              {item.title}
            </ThemedText>
          </View>
        </View>
      </View>
      {!owned ? null : null}
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.mainColumn,
          Platform.OS === 'web' && keyboardOpen ? styles.mainColumnWebKeyboard : null,
        ]}>
      <View style={styles.headerBlock}>
        <View style={styles.headerCopy}>
          <ThemedText style={[styles.kicker, { color: theme.textSecondary }]}>
            {isLibrary ? 'Gallery' : 'Studio'}
          </ThemedText>
          <ThemedText style={styles.pageTitle}>{isLibrary ? 'Library' : 'Images'}</ThemedText>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        style={styles.filterScroll}
        keyboardShouldPersistTaps="handled">
        {STYLE_FILTERS.map((item) => {
          const active = styleFilter === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setStyleFilter(item.id)}
                style={({ pressed }) => [
                styles.filterChip,
                {
                  backgroundColor: active ? theme.accentMuted : theme.composerBackground,
                  borderColor: active ? theme.accent : theme.composerBorder,
                },
                pressed && styles.pressed,
              ]}>
              <ThemedText
                style={[
                  styles.filterChipLabel,
                  { color: active ? theme.accent : theme.textSecondary },
                ]}>
                {item.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.gridContent, { paddingBottom: bottomPad }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}>
        {showDeveloping ? (
          <View style={[styles.developingRow, { width: columnWidth }]}>
            <DevelopingCard
              aspect={revealItem?.aspect ?? aspectForStyle(style)}
              percent={developPercent}
              label={progress?.label ?? 'Generating'}
              styleName={styleLabel(revealItem?.style ?? style)}
              title={revealItem?.title ?? 'Creating…'}
              imageUrl={revealItem?.url}
              borderColor={theme.composerBorder}
              backgroundColor={theme.composerBackground}
              surfaceColor="#14141A"
            />
          </View>
        ) : null}
        {isLibrary ? (
          !galleryReady ? (
            <View style={styles.empty}>
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : filteredGallery.length === 0 && !showDeveloping ? (
            <View style={styles.empty}>
              <View
                style={[
                  styles.emptyMark,
                  { backgroundColor: theme.composerBackground, borderColor: theme.composerBorder },
                ]}>
                <SymbolView
                  name={{ ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' }}
                  size={22}
                  tintColor={theme.textSecondary}
                />
              </View>
              <ThemedText style={styles.emptyTitle}>Your library is empty</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.emptyBody}>
                Generate photos, film stills, product shots, paintings, 3D renders, or diagrams.
              </ThemedText>
              <Pressable
                onPress={() => openCreate()}
                style={({ pressed }) => [
                  styles.emptyCta,
                  { backgroundColor: theme.text },
                  pressed && styles.pressed,
                ]}>
                <ThemedText style={[styles.emptyCtaLabel, { color: theme.background }]}>
                  New image
                </ThemedText>
              </Pressable>
            </View>
          ) : filteredGallery.length === 0 && showDeveloping ? null : (
            <View style={styles.columns}>
              {yoursColumns.map((column, columnIndex) => (
                <View key={`y-${columnIndex}`} style={styles.column}>
                  {column.map((item) => renderCard(item, item.url, true))}
                </View>
              ))}
            </View>
          )
        ) : filteredDiscover.length === 0 ? (
          <View style={styles.empty}>
            <ThemedText style={styles.emptyTitle}>No matches</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.emptyBody}>
              Try another style filter.
            </ThemedText>
          </View>
        ) : (
          <View style={styles.columns}>
            {discoverColumns.map((column, columnIndex) => (
              <View key={`d-${columnIndex}`} style={styles.column}>
                {column.map((item) => renderCard(item, item.imageUrl, false))}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <View
        pointerEvents="box-none"
        style={[
          styles.composerDock,
          Platform.OS === 'web' && keyboardOpen ? styles.composerDockWebKeyboard : null,
          {
            paddingBottom: dockBottomPad,
            bottom: Platform.OS === 'web' ? 0 : nativeKeyboardLift,
          },
        ]}>
        {composerOpen ? (
          <View pointerEvents="box-none" style={styles.composerStack}>
            {!stylePickerCollapsed ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.stylePickerScroll}
                contentContainerStyle={styles.stylePicker}
                keyboardShouldPersistTaps="handled">
                {STYLES.map((item) => {
                  const active = style === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      disabled={isGenerating}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        setStyle(item.id);
                        setStylePicked(true);
                      }}
                      style={({ pressed }) => [
                        styles.styleChip,
                        {
                          borderColor: active ? theme.accent : theme.composerBorder,
                          backgroundColor: active ? theme.accentMuted : theme.composerBackground,
                          ...(Platform.OS !== 'web' ? { shadowColor: theme.composerShadow } : null),
                        },
                        pressed && styles.pressed,
                      ]}>
                      <SymbolView
                        name={item.icon}
                        size={14}
                        tintColor={active ? theme.accent : theme.textSecondary}
                      />
                      <ThemedText
                        style={[
                          styles.styleChipLabel,
                          { color: active ? theme.accent : theme.text },
                        ]}>
                        {item.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {isGenerating || error ? (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: theme.composerBackground,
                    borderColor: theme.composerBorder,
                    ...(Platform.OS !== 'web' ? { shadowColor: theme.composerShadow } : null),
                  },
                ]}>
                {isGenerating ? (
                  <View style={[styles.statusProgressTrack, { backgroundColor: theme.backgroundElement }]}>
                    <View
                      style={[
                        styles.statusProgressFill,
                        {
                          width: `${Math.max(4, Math.min(100, Math.round(percent)))}%`,
                          backgroundColor: theme.accent,
                        },
                      ]}
                    />
                  </View>
                ) : null}
                <ThemedText
                  themeColor="textSecondary"
                  style={[styles.statusPillLabel, error ? { color: theme.destructive } : null]}
                  numberOfLines={1}>
                  {isGenerating
                    ? `${progress?.label ?? 'Generating'} · ${Math.round(percent)}%`
                    : error}
                </ThemedText>
              </View>
            ) : null}

            <View
              style={[
                styles.inputPill,
                {
                  backgroundColor: theme.composerBackground,
                  borderColor: theme.composerBorder,
                  ...(Platform.OS !== 'web' ? { shadowColor: theme.composerShadow } : null),
                },
              ]}>
              <Pressable
                disabled={isGenerating}
                onPress={() => setStylePicked((current) => !current)}
                accessibilityRole="button"
                accessibilityLabel="Change image style"
                style={({ pressed }) => [
                  styles.styleActiveChip,
                  { backgroundColor: theme.backgroundElement },
                  pressed && !isGenerating && styles.pressed,
                ]}>
                <SymbolView name={selectedStyle.icon} size={14} tintColor={theme.text} />
              </Pressable>

              <TextInput
                value={prompt}
                onChangeText={setPrompt}
                editable={!isGenerating}
                multiline
                autoFocus
                placeholder="Describe an image…"
                placeholderTextColor={theme.textSecondary}
                style={[styles.composerInputInline, { color: theme.text }]}
              />

              <Pressable
                onPress={() => {
                  if (isGenerating) handleStop();
                  else if (!hasPromptText) {
                    setComposerOpen(false);
                    setStylePicked(false);
                  } else handleGenerate();
                }}
                disabled={!isGenerating && hasPromptText && !canGenerate}
                accessibilityRole="button"
                accessibilityLabel={
                  isGenerating ? 'Stop generating' : hasPromptText ? 'Generate image' : 'Close create'
                }
                style={({ pressed }) => [
                  styles.generateCircle,
                  {
                    backgroundColor: isGenerating
                      ? theme.sendButton
                      : canGenerate
                        ? theme.sendButton
                        : theme.backgroundElement,
                  },
                  pressed && styles.pressed,
                ]}>
                {isGenerating ? (
                  <View style={[styles.stopSquare, { backgroundColor: theme.sendButtonIcon }]} />
                ) : hasPromptText ? (
                  <SymbolView
                    name={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' }}
                    size={18}
                    tintColor={canGenerate ? theme.sendButtonIcon : theme.textSecondary}
                    weight="bold"
                  />
                ) : (
                  <SymbolView
                    name={{ ios: 'xmark', android: 'close', web: 'close' }}
                    size={15}
                    weight="semibold"
                    tintColor={theme.textSecondary}
                  />
                )}
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={() => openCreate()}
            accessibilityRole="button"
            accessibilityLabel="Create image"
            style={({ pressed }) => [
              styles.inputPill,
              {
                backgroundColor: theme.composerBackground,
                borderColor: theme.composerBorder,
                ...(Platform.OS !== 'web' ? { shadowColor: theme.composerShadow } : null),
              },
              pressed && styles.pressed,
            ]}>
            <View style={[styles.createPlus, { backgroundColor: theme.backgroundElement }]}>
              <SymbolView
                name={{ ios: 'plus', android: 'add', web: 'add' }}
                size={18}
                weight="medium"
                tintColor={theme.text}
              />
            </View>
            <ThemedText themeColor="textSecondary" style={styles.createPlaceholder}>
              Describe an image…
            </ThemedText>
            <View style={[styles.generateCircle, { backgroundColor: theme.sendButtonDisabled }]}>
              <SymbolView
                name={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' }}
                size={18}
                tintColor={theme.textSecondary}
                weight="bold"
              />
            </View>
          </Pressable>
        )}
      </View>
      </View>

      <Modal
        visible={previewMounted}
        transparent
        animationType="none"
        onRequestClose={closeSelected}>
        <View style={[styles.modalShell, { paddingTop: Math.max(insets.top, 18) }]}>
          <Animated.View
            pointerEvents="none"
            style={[styles.modalDim, previewBackdropStyle]}
          />
          <Pressable
            accessibilityLabel="Dismiss image preview"
            style={StyleSheet.absoluteFillObject}
            onPress={closeSelected}
          />
          <Animated.View
            style={[
              styles.modalCard,
              previewCardStyle,
              {
                backgroundColor: theme.composerBackground,
                borderColor: theme.composerBorder,
              },
            ]}>
            {previewItem ? (
              <ScrollView
                bounces={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalScroll}
                keyboardShouldPersistTaps="handled">
                <View style={styles.modalTopRow}>
                  <View style={[styles.styleBadge, { backgroundColor: theme.backgroundElement }]}>
                    <ThemedText style={[styles.styleBadgeText, { color: theme.textSecondary }]}>
                      {styleLabel(previewItem.style)}
                    </ThemedText>
                  </View>
                  <Pressable
                    onPress={closeSelected}
                    accessibilityRole="button"
                    accessibilityLabel="Close image"
                    hitSlop={10}
                    style={({ pressed }) => [
                      styles.modalClose,
                      { backgroundColor: theme.backgroundElement },
                      pressed && styles.pressed,
                    ]}>
                    <SymbolView
                      name={{ ios: 'xmark', android: 'close', web: 'close' }}
                      size={14}
                      tintColor={theme.text}
                    />
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.modalImageWrap,
                    {
                      backgroundColor: selectedIsGenerating ? '#14141A' : theme.backgroundElement,
                    },
                  ]}>
                  {selectedIsGenerating ? (
                    <DevelopingCard
                      aspect={previewItem.aspect}
                      percent={developPercent}
                      label={progress?.label ?? 'Generating'}
                      styleName={styleLabel(previewItem.style)}
                      title={previewItem.title}
                      imageUrl={revealItem?.url}
                      borderColor="transparent"
                      backgroundColor="#14141A"
                      surfaceColor="#14141A"
                      fillParent
                    />
                  ) : (
                    <FadeInPreviewImage
                      key={
                        selectedIsOwned
                          ? (previewItem as GalleryItem).url
                          : (previewItem as DiscoverCard).imageUrl
                      }
                      uri={
                        selectedIsOwned
                          ? (previewItem as GalleryItem).url
                          : (previewItem as DiscoverCard).imageUrl
                      }
                      alreadyVisible={
                        selectedIsOwned &&
                        revealItem?.url === (previewItem as GalleryItem).url
                      }
                    />
                  )}
                </View>

                <ThemedText style={styles.modalTitle} numberOfLines={2}>
                  {selectedIsGenerating && !revealItem
                    ? progress?.label ?? 'Creating image'
                    : previewItem.title}
                </ThemedText>
                <ThemedText themeColor="textSecondary" style={styles.modalPrompt} numberOfLines={5}>
                  {previewItem.prompt}
                </ThemedText>

                {actionNote ? (
                  <ThemedText style={[styles.actionNote, { color: theme.accent }]}>
                    {actionNote}
                  </ThemedText>
                ) : null}

                {selectedIsGenerating ? (
                  <View style={styles.modalActions}>
                    <Pressable
                      onPress={closeSelected}
                      style={({ pressed }) => [
                        styles.secondaryAction,
                        { borderColor: theme.composerBorder },
                        pressed && styles.pressed,
                      ]}>
                      <ThemedText style={styles.secondaryActionLabel}>Hide</ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={handleStop}
                      style={({ pressed }) => [
                        styles.primaryAction,
                        { backgroundColor: theme.text, flex: 1 },
                        pressed && styles.pressed,
                      ]}>
                      <ThemedText style={[styles.primaryActionLabel, { color: theme.background }]}>
                        Stop · {Math.round(developPercent)}%
                      </ThemedText>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <View style={styles.toolRow}>
                      <Pressable
                        onPress={handleCopyPrompt}
                        accessibilityLabel="Copy prompt"
                        style={({ pressed }) => [
                          styles.toolButton,
                          { borderColor: theme.composerBorder },
                          pressed && styles.pressed,
                        ]}>
                        <SymbolView
                          name={{ ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' }}
                          size={15}
                          tintColor={theme.text}
                        />
                        <ThemedText style={styles.toolLabel}>Copy</ThemedText>
                      </Pressable>
                      <Pressable
                        onPress={handleDownload}
                        disabled={busyAction === 'download'}
                        accessibilityLabel="Download image"
                        style={({ pressed }) => [
                          styles.toolButton,
                          { borderColor: theme.composerBorder },
                          pressed && styles.pressed,
                        ]}>
                        {busyAction === 'download' ? (
                          <ActivityIndicator size="small" color={theme.text} />
                        ) : (
                          <SymbolView
                            name={{ ios: 'arrow.down.circle', android: 'download', web: 'download' }}
                            size={15}
                            tintColor={theme.text}
                          />
                        )}
                        <ThemedText style={styles.toolLabel}>Save</ThemedText>
                      </Pressable>
                      {selectedIsOwned ? (
                        <Pressable
                          onPress={handleDelete}
                          disabled={busyAction === 'delete'}
                          accessibilityLabel="Delete image"
                          style={({ pressed }) => [
                            styles.toolButton,
                            { borderColor: theme.composerBorder },
                            pressed && styles.pressed,
                          ]}>
                          <SymbolView
                            name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                            size={15}
                            tintColor={theme.destructive ?? '#E5484D'}
                          />
                          <ThemedText
                            style={[styles.toolLabel, { color: theme.destructive ?? '#E5484D' }]}>
                            Delete
                          </ThemedText>
                        </Pressable>
                      ) : null}
                    </View>

                    <View style={styles.modalActions}>
                      <Pressable
                        onPress={() => {
                          openCreate({ prompt: previewItem.prompt, style: previewItem.style });
                          closeSelected();
                        }}
                        style={({ pressed }) => [
                          styles.secondaryAction,
                          { borderColor: theme.composerBorder },
                          pressed && styles.pressed,
                        ]}>
                        <ThemedText style={styles.secondaryActionLabel}>
                          {selectedIsOwned ? 'Recreate' : 'Use style'}
                        </ThemedText>
                      </Pressable>
                      {selectedIsOwned && onUseInChat ? (
                        <Pressable
                          onPress={() =>
                            handleUseInChat({
                              url: (previewItem as GalleryItem).url,
                              mimeType: (previewItem as GalleryItem).mimeType,
                              title: previewItem.title,
                              prompt: previewItem.prompt,
                            })
                          }
                          style={({ pressed }) => [
                            styles.primaryAction,
                            { backgroundColor: theme.text, flex: 1 },
                            pressed && styles.pressed,
                          ]}>
                          <ThemedText style={[styles.primaryActionLabel, { color: theme.background }]}>
                            Use in Chat
                          </ThemedText>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={closeSelected}
                          style={({ pressed }) => [
                            styles.primaryAction,
                            { backgroundColor: theme.text, flex: 1 },
                            pressed && styles.pressed,
                          ]}>
                          <ThemedText style={[styles.primaryActionLabel, { color: theme.background }]}>
                            Close
                          </ThemedText>
                        </Pressable>
                      )}
                    </View>

                    {selectedIsOwned ? (
                      <Pressable
                        onPress={closeSelected}
                        accessibilityRole="button"
                        accessibilityLabel="Close preview"
                        style={({ pressed }) => [
                          styles.doneButton,
                          { borderColor: theme.composerBorder },
                          pressed && styles.pressed,
                        ]}>
                        <ThemedText style={styles.secondaryActionLabel}>Done</ThemedText>
                      </Pressable>
                    ) : null}
                  </>
                )}
              </ScrollView>
            ) : null}
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
  },
  flex: {
    flex: 1,
    minHeight: 0,
  },
  headerBlock: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    gap: 14,
  },
  headerCopy: {
    gap: 2,
  },
  kicker: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  pageTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '600',
    letterSpacing: -0.7,
  },
  filterScroll: {
    flexGrow: 0,
    marginBottom: 8,
  },
  filterRow: {
    paddingHorizontal: Spacing.three,
    gap: 8,
  },
  filterChip: {
    minHeight: 32,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  filterChipLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  gridContent: {
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  column: {
    flex: 1,
    gap: 10,
  },
  developingRow: {
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  developingCard: {
    width: '100%',
  },
  developingCardFill: {
    width: '100%',
    height: '100%',
  },
  developingFrameFill: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    borderRadius: 12,
  },
  developingMediaFill: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  developingCanvas: {
    overflow: 'hidden',
    position: 'relative',
  },
  developingFallback: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#14141A',
    ...Platform.select({
      web: {
        backgroundImage:
          'radial-gradient(ellipse 80% 60% at 20% 25%, rgba(99,102,241,0.55), transparent 55%), radial-gradient(ellipse 70% 55% at 80% 75%, rgba(14,165,233,0.45), transparent 50%), radial-gradient(circle at 50% 55%, rgba(244,114,182,0.22), transparent 45%)',
      },
      default: {},
    }),
  },
  developingBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(20, 20, 26, 0.55)',
  },
  developingMesh: {
    ...StyleSheet.absoluteFillObject,
    ...Platform.select({
      web: {
        backgroundImage:
          'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.28) 1px, transparent 0)',
        backgroundSize: '18px 18px',
      },
      default: {
        backgroundColor: 'rgba(255,255,255,0.06)',
      },
    }),
  },
  developingOrbA: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    top: -24,
    left: -36,
    backgroundColor: 'rgba(99, 102, 241, 0.62)',
  },
  developingOrbB: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    right: -40,
    bottom: -20,
    backgroundColor: 'rgba(14, 165, 233, 0.55)',
  },
  developingOrbC: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    left: '32%',
    top: '34%',
    backgroundColor: 'rgba(244, 114, 182, 0.34)',
  },
  developingSweep: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 120,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  developingSweepSoft: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 72,
    backgroundColor: 'rgba(186, 230, 253, 0.24)',
  },
  developingParticle: {
    position: 'absolute',
    bottom: '18%',
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  developingChrome: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 12,
  },
  developingCenterBadge: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  developingSpinnerWrap: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  developingSpinner: {
    position: 'absolute',
    width: 122,
    height: 122,
    borderRadius: 61,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.18)',
    borderTopColor: '#FFFFFF',
    borderRightColor: 'rgba(255,255,255,0.55)',
  },
  developingSpinnerOuter: {
    position: 'absolute',
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 2,
    borderColor: 'rgba(147, 197, 253, 0.16)',
    borderBottomColor: 'rgba(147, 197, 253, 0.85)',
    borderLeftColor: 'rgba(196, 181, 253, 0.55)',
  },
  developingPercentWell: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 10,
  },
  developingPercent: {
    color: '#FFFFFF',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '600',
    letterSpacing: -0.8,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 10,
  },
  developingLabel: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  developingProgressTrack: {
    width: '100%',
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  developingProgressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.92)',
    ...Platform.select({
      web: { transformOrigin: 'left center' },
      default: {},
    }),
  },
  card: {
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  cardFrame: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cardMedia: {
    width: '100%',
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
    ...Platform.select({
      web: {
        backgroundImage:
          'linear-gradient(to top, rgba(20,20,20,0.72) 0%, rgba(20,20,20,0.18) 42%, rgba(20,20,20,0) 70%)',
      },
      default: {
        backgroundColor: 'rgba(0,0,0,0.18)',
      },
    }),
  },
  cardMeta: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    gap: 6,
  },
  styleBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  styleBadgeText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  cardTitle: {
    color: '#fff',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingTop: 64,
    gap: 8,
  },
  emptyMark: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 300,
  },
  emptyCta: {
    marginTop: 10,
    minHeight: 40,
    borderRadius: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  emptyCtaLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  mainColumn: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
  },
  mainColumnWebKeyboard: {
    overflow: 'hidden',
  },
  composerDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    width: '100%',
    paddingHorizontal: 14,
    alignItems: 'center',
    zIndex: 4,
    backgroundColor: 'transparent',
  },
  composerDockWebKeyboard: {
    zIndex: 6,
  },
  composerStack: {
    width: '100%',
    maxWidth: 580,
    alignItems: 'stretch',
    gap: 8,
  },
  inputPill: {
    width: '100%',
    maxWidth: 580,
    minHeight: 52,
    borderRadius: 26,
    borderWidth: 1,
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    ...Platform.select({
      web: {
        boxShadow: '0 10px 28px rgba(17, 17, 17, 0.07)',
        cursor: 'pointer',
      },
      default: {
        elevation: 4,
        shadowOpacity: 0.1,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 4 },
      },
    }),
  },
  createPlus: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createPlaceholder: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '400',
    letterSpacing: -0.2,
    paddingVertical: 7,
  },
  stopSquare: {
    width: 11,
    height: 11,
    borderRadius: 2.5,
  },
  statusPill: {
    alignSelf: 'center',
    maxWidth: '92%',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow: '0 6px 18px rgba(17, 17, 17, 0.06)',
      },
      default: {
        elevation: 2,
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  statusProgressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
  },
  statusProgressFill: {
    height: '100%',
  },
  statusPillLabel: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: -0.1,
    textAlign: 'center',
  },
  composerInputInline: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    maxHeight: 120,
    fontSize: 16,
    lineHeight: 22,
    paddingTop: Platform.OS === 'ios' ? 8 : 6,
    paddingBottom: Platform.OS === 'ios' ? 8 : 6,
    paddingHorizontal: 4,
    letterSpacing: -0.2,
    fontWeight: '400',
    textAlignVertical: 'center',
    ...Platform.select({
      web: { outlineStyle: 'none' as unknown as undefined },
    }),
  },
  stylePickerScroll: {
    flexGrow: 0,
    width: '100%',
  },
  stylePicker: {
    gap: 8,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  styleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    borderRadius: 999,
    borderWidth: 1,
    paddingLeft: 10,
    paddingRight: 12,
    ...Platform.select({
      web: {
        boxShadow: '0 4px 14px rgba(17, 17, 17, 0.05)',
        cursor: 'pointer',
      },
      default: {
        elevation: 2,
        shadowOpacity: 0.08,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  styleChipLabel: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  styleActiveChip: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  generateCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  primaryAction: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  primaryActionLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryAction: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  secondaryActionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalShell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  modalDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18,18,18,0.52)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '92%',
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    zIndex: 2,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 18 },
        shadowOpacity: 0.22,
        shadowRadius: 28,
      },
      android: {
        elevation: 16,
      },
      web: {
        boxShadow: '0 24px 64px rgba(15, 23, 42, 0.28)',
      },
    }),
  },
  modalScroll: {
    padding: 14,
    gap: 10,
  },
  modalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalClose: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  modalImageWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  modalPrompt: {
    fontSize: 13,
    lineHeight: 19,
  },
  actionNote: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
  },
  toolRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toolButton: {
    minHeight: 38,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  toolLabel: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  doneButton: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  pressed: {
    opacity: 0.78,
  },
});
