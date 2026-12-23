import { useEffect, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  LayoutAnimation,
  Platform,
  type KeyboardEvent,
} from 'react-native';

/** Ignore URL-bar collapse and other small viewport jitter. */
export const MIN_WEB_KEYBOARD_INSET = 60;

function insetFromEvent(event: KeyboardEvent) {
  const { height, screenY } = event.endCoordinates;
  const reported = Math.max(0, Math.round(height));
  // Also derive from window / screen bottom — some Android edge-to-edge builds
  // report height as 0 while screenY is still valid.
  if (typeof screenY === 'number' && Number.isFinite(screenY)) {
    const windowHeight = Dimensions.get('window').height;
    const screenHeight = Dimensions.get('screen').height;
    const fromWindow = Math.max(0, Math.round(windowHeight - screenY));
    const fromScreen = Math.max(0, Math.round(screenHeight - screenY));
    // Prefer the larger reliable signal; screenY against screen is more stable
    // when the window has not resized yet.
    return Math.max(reported, fromWindow, fromScreen);
  }
  return reported;
}

/**
 * Covered height under the visual viewport (keyboard / browser chrome).
 * Returns 0 for small URL-bar jitter.
 */
export function measureWebKeyboardInset(
  viewport: VisualViewport,
  baselineHeight: number,
): number {
  const fromInner = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
  const fromBaseline = Math.max(0, baselineHeight - viewport.height - viewport.offsetTop);
  // layoutViewport can shrink with the keyboard on some mobile browsers;
  // also compare against the largest seen document/client height.
  const docHeight = Math.max(
    baselineHeight,
    document.documentElement?.clientHeight ?? 0,
    window.screen?.height ?? 0,
  );
  const fromDoc = Math.max(0, docHeight - viewport.height - viewport.offsetTop);
  const covered = Math.round(Math.max(fromInner, fromBaseline, fromDoc));
  return covered < MIN_WEB_KEYBOARD_INSET ? 0 : covered;
}

/**
 * Pin the document to the visual viewport so flex docks stay visible above
 * the mobile browser keyboard. Pass null to restore.
 */
export function pinWebDocumentToVisualViewport(
  viewport: VisualViewport | null,
  active: boolean,
) {
  if (typeof document === 'undefined') return;

  const html = document.documentElement;
  const body = document.body;
  const root = document.getElementById('root');

  if (!active || !viewport) {
    html.style.height = '';
    html.style.overflow = '';
    if (body) {
      body.style.height = '';
      body.style.overflow = '';
      body.style.transform = '';
    }
    if (root) {
      root.style.height = '';
    }
    return;
  }

  const h = `${Math.round(viewport.height)}px`;
  const translate =
    viewport.offsetTop > 0 ? `translateY(${Math.round(viewport.offsetTop)}px)` : '';

  html.style.height = h;
  html.style.overflow = 'hidden';
  if (body) {
    body.style.height = h;
    body.style.overflow = 'hidden';
    body.style.transform = translate;
  }
  if (root) {
    root.style.height = '100%';
  }

  window.scrollTo(0, 0);
}

/**
 * Space taken from the bottom of the screen by the system keyboard
 * (or the mobile browser chrome / on-screen keyboard).
 */
export function useKeyboardInset() {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const viewport = window.visualViewport;
      if (!viewport) {
        return;
      }

      let baselineHeight = window.innerHeight;
      let baselineWidth = window.innerWidth;

      const sync = () => {
        if (window.innerWidth !== baselineWidth) {
          baselineWidth = window.innerWidth;
          baselineHeight = window.innerHeight;
        }

        const covered = measureWebKeyboardInset(viewport, baselineHeight);
        if (covered === 0) {
          baselineHeight = Math.max(window.innerHeight, Math.round(viewport.height));
        }
        setInset(covered);
      };

      viewport.addEventListener('resize', sync);
      viewport.addEventListener('scroll', sync);
      window.addEventListener('resize', sync);
      sync();

      return () => {
        viewport.removeEventListener('resize', sync);
        viewport.removeEventListener('scroll', sync);
        window.removeEventListener('resize', sync);
      };
    }

    const animateIos = (event?: KeyboardEvent) => {
      if (Platform.OS !== 'ios') return;
      LayoutAnimation.configureNext({
        duration: event?.duration || 250,
        update: { type: LayoutAnimation.Types.keyboard },
      });
    };

    const apply = (event: KeyboardEvent) => {
      animateIos(event);
      setInset(insetFromEvent(event));
    };

    const clear = (event: KeyboardEvent) => {
      animateIos(event);
      setInset(0);
    };

    const subscriptions =
      Platform.OS === 'ios'
        ? [
            Keyboard.addListener('keyboardWillChangeFrame', apply),
            Keyboard.addListener('keyboardWillHide', clear),
          ]
        : [
            // Edge-to-edge Android: listen to both will/did when available so
            // the dock lifts as soon as the keyboard frame is known.
            Keyboard.addListener('keyboardDidShow', apply),
            Keyboard.addListener('keyboardDidHide', clear),
            Keyboard.addListener('keyboardWillShow', apply),
            Keyboard.addListener('keyboardWillHide', clear),
          ];

    return () => {
      subscriptions.forEach((sub) => sub.remove());
    };
  }, []);

  return inset;
}

/**
 * On web, pin the document to visualViewport while the keyboard covers the
 * bottom of the layout viewport. No-op on native.
 */
export function useWebKeyboardViewportPin(keyboardInset: number) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const viewport = window.visualViewport;
    if (!viewport) return;

    const sync = () => {
      const active = keyboardInset > 0;
      pinWebDocumentToVisualViewport(viewport, active);
    };

    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);

    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      pinWebDocumentToVisualViewport(null, false);
    };
  }, [keyboardInset]);
}
