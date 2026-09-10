import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { KatexWebView } from '@/components/chat/katex-webview';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tryRenderKatex, wrapKatexHtmlForWebView } from '@/lib/katex-render';
import {
  completePartialLatex,
  formatSimpleInlineLatex,
  isSimpleInlineLatex,
  sanitizeLatex,
} from '@/lib/math-preprocess';

type MathFormulaProps = {
  latex: string;
  displayMode?: boolean;
  color?: string;
  /** Debounce WebView updates while tokens are still arriving. */
  isStreaming?: boolean;
};

const DEBOUNCE_MS = 120;

export const MathFormula = memo(function MathFormula({
  latex,
  displayMode = false,
  color,
  isStreaming = false,
}: MathFormulaProps) {
  const theme = useTheme();
  const textColor = color ?? theme.proseBody;
  const preparedLatex = isStreaming ? completePartialLatex(latex) : latex;
  const [debouncedLatex, setDebouncedLatex] = useState(preparedLatex);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastGoodSourceRef = useRef('');

  const activeLatex = isStreaming ? debouncedLatex : preparedLatex;

  useEffect(() => {
    if (!isStreaming) {
      setDebouncedLatex((prev) => (prev === preparedLatex ? prev : preparedLatex));
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setDebouncedLatex(preparedLatex);
    }, DEBOUNCE_MS);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [preparedLatex, isStreaming]);

  const prettyInline = formatSimpleInlineLatex(activeLatex);
  const simpleInline =
    isSimpleInlineLatex(activeLatex) &&
    !!prettyInline &&
    !/[\\^_]/.test(prettyInline);

  const renderResult = useMemo(() => {
    if (simpleInline) return { ok: false as const, source: '' };
    return tryRenderKatex(activeLatex, displayMode);
  }, [activeLatex, displayMode, simpleInline]);

  const effectiveDisplayMode = renderResult.ok ? renderResult.displayMode : displayMode;

  const source = useMemo(() => {
    if (simpleInline || !renderResult.ok) return '';
    return wrapKatexHtmlForWebView(
      renderResult.latex,
      textColor,
      effectiveDisplayMode,
      renderResult.html,
    );
  }, [renderResult, textColor, effectiveDisplayMode, simpleInline]);

  if (source) lastGoodSourceRef.current = source;
  const displaySource = source || (isStreaming ? lastGoodSourceRef.current : '');

  if (simpleInline) {
    if (!prettyInline) return null;
    return (
      <Text
        style={[
          styles.simpleInline,
          displayMode && styles.simpleDisplay,
          { color: textColor },
        ]}>
        {prettyInline}
      </Text>
    );
  }

  if (!displaySource) {
    const fallbackText = sanitizeLatex(latex);
    if (!fallbackText) return null;
    return (
      <Text
        style={[
          styles.fallback,
          displayMode ? styles.fallbackBlock : styles.fallbackInline,
          { color: textColor },
        ]}>
        {fallbackText}
      </Text>
    );
  }

  return (
    <View collapsable={false} style={effectiveDisplayMode ? styles.block : styles.inline}>
      <KatexWebView
        source={displaySource}
        minHeight={effectiveDisplayMode ? 56 : 24}
        displayMode={effectiveDisplayMode}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  simpleInline: {
    fontSize: 16,
    lineHeight: 24,
    fontStyle: 'italic',
    marginHorizontal: 1,
    alignSelf: 'center',
  },
  simpleDisplay: {
    fontSize: 22,
    lineHeight: 30,
    fontFamily: Fonts.serif,
    alignSelf: 'stretch',
    textAlign: 'center',
    marginVertical: Spacing.one,
  },
  inline: {
    alignSelf: 'center',
    marginHorizontal: 1,
  },
  block: {
    flexBasis: '100%',
    alignSelf: 'stretch',
    width: '100%',
    marginVertical: Spacing.one,
  },
  fallback: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    opacity: 0.7,
  },
  fallbackInline: {
    fontStyle: 'italic',
  },
  fallbackBlock: {
    textAlign: 'center',
    marginVertical: Spacing.one,
  },
});
