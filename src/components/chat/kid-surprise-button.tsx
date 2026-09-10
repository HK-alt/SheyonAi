import { useCallback, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type KidSurpriseButtonProps = {
  disabled?: boolean;
  onPress: () => void;
};

const NOTE_YELLOW = '#FFE566';
const NOTE_INK = '#5C4A1F';
const BUTTON_W = 96;
const BUTTON_H = 76;
const DRAG_SLOP = 12;

/**
 * Draggable Surprise note — tap generates a random kid activity; drag to move.
 * Uses RN responders (not RNGH) so taps reliably fire on Expo web.
 */
export function KidSurpriseButton({ disabled, onPress }: KidSurpriseButtonProps) {
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;

  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const didInit = useRef(false);
  const drag = useRef({
    startPageX: 0,
    startPageY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const maxX = Math.max(0, bounds.width - BUTTON_W);
  const maxY = Math.max(0, bounds.height - BUTTON_H);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setBounds({ width, height });
    const nextMaxX = Math.max(0, width - BUTTON_W);
    const nextMaxY = Math.max(0, height - BUTTON_H);
    if (!didInit.current) {
      didInit.current = true;
      setPos({ x: nextMaxX, y: Spacing.two });
      return;
    }
    setPos((prev) => ({
      x: Math.min(Math.max(prev.x, 0), nextMaxX),
      y: Math.min(Math.max(prev.y, 0), nextMaxY),
    }));
  };

  const clamp = useCallback(
    (x: number, y: number) => ({
      x: Math.min(Math.max(x, 0), maxX),
      y: Math.min(Math.max(y, 0), maxY),
    }),
    [maxX, maxY],
  );

  const onGrant = (event: GestureResponderEvent) => {
    drag.current = {
      startPageX: event.nativeEvent.pageX,
      startPageY: event.nativeEvent.pageY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    };
  };

  const onMove = (event: GestureResponderEvent) => {
    const dx = event.nativeEvent.pageX - drag.current.startPageX;
    const dy = event.nativeEvent.pageY - drag.current.startPageY;
    if (!drag.current.moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    drag.current.moved = true;
    setPos(clamp(drag.current.originX + dx, drag.current.originY + dy));
  };

  const onRelease = () => {
    if (disabled) return;
    if (!drag.current.moved) {
      onPressRef.current();
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, styles.overlay]}
      onLayout={onLayout}>
      <View
        accessibilityRole="button"
        accessibilityLabel="Surprise me with anything random. Drag to move."
        accessibilityState={{ disabled: !!disabled }}
        onStartShouldSetResponder={() => !disabled}
        onMoveShouldSetResponder={() => !disabled}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        onResponderTerminate={onRelease}
        style={[
          styles.note,
          disabled ? styles.disabled : null,
          {
            transform: [
              { translateX: pos.x },
              { translateY: pos.y },
              { rotate: '-6deg' },
            ],
          },
        ]}>
        <ThemedText style={styles.emoji}>🎲</ThemedText>
        <ThemedText style={styles.label}>Surprise</ThemedText>
        <ThemedText style={styles.hint}>tap or drag</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    zIndex: 40,
    elevation: 40,
  },
  note: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BUTTON_W,
    minHeight: BUTTON_H,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    backgroundColor: NOTE_YELLOW,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    zIndex: 41,
    elevation: 41,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    ...Platform.select({
      web: {
        cursor: 'grab',
        boxShadow: '2px 3px 6px rgba(0,0,0,0.18)',
        userSelect: 'none',
        touchAction: 'none',
      },
      android: {
        elevation: 8,
      },
    }),
  },
  disabled: {
    opacity: 0.55,
  },
  emoji: {
    fontSize: 28,
    lineHeight: 32,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: NOTE_INK,
    letterSpacing: 0.2,
  },
  hint: {
    fontSize: 10,
    fontWeight: '600',
    color: NOTE_INK,
    opacity: 0.55,
  },
});
