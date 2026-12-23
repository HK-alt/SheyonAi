import * as Clipboard from 'expo-clipboard';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { extractUchenClipboardText } from '@/subject/dzongkha-lab/uchen-text';

type MessageActionsProps = {
  content: string;
  variant?: 'user' | 'assistant';
  visible?: boolean;
  canRegenerate?: boolean;
  onRegenerate?: () => void;
  canEdit?: boolean;
  onEdit?: () => void;
  keyTerms?: string[];
  /** When true, show a Copy Uchen action if the message has Tibetan script. */
  showCopyUchen?: boolean;
};

const ACTION_ICONS = {
  copy: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
  uchen: { ios: 'character.textbox', android: 'translate', web: 'translate' },
  keys: { ios: 'key', android: 'key', web: 'key' },
  regenerate: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
} as const;

function ActionButton({
  label,
  icon,
  active = false,
  onPress,
  onFocusChange,
}: {
  label: string;
  icon: (typeof ACTION_ICONS)[keyof typeof ACTION_ICONS];
  active?: boolean;
  onPress: () => void;
  onFocusChange: (focused: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      hitSlop={6}
      style={({ pressed, hovered }) => [
        styles.action,
        {
          backgroundColor: hovered ? theme.backgroundElement : 'transparent',
          borderColor: hovered ? theme.composerBorder : 'transparent',
        },
        pressed && styles.pressed,
      ]}>
      <SymbolView
        name={icon}
        size={15}
        tintColor={active ? theme.accent : theme.actionIcon}
        weight="medium"
      />
    </Pressable>
  );
}

export function MessageActions({
  content,
  variant = 'assistant',
  visible = true,
  canRegenerate = false,
  onRegenerate,
  canEdit = false,
  onEdit,
  keyTerms = [],
  showCopyUchen = false,
}: MessageActionsProps) {
  const theme = useTheme();
  const [copied, setCopied] = useState<'all' | 'keys' | 'uchen' | null>(null);
  const [hasFocus, setHasFocus] = useState(false);
  const uchenText = showCopyUchen ? extractUchenClipboardText(content) : '';

  async function handleCopy() {
    await Clipboard.setStringAsync(content);
    setCopied('all');
    setTimeout(() => setCopied(null), 1500);
  }

  async function handleCopyUchen() {
    if (!uchenText) return;
    await Clipboard.setStringAsync(uchenText);
    setCopied('uchen');
    setTimeout(() => setCopied(null), 1500);
  }

  async function handleCopyKeys() {
    await Clipboard.setStringAsync(keyTerms.map((term) => `• ${term}`).join('\n'));
    setCopied('keys');
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <View
      accessibilityLabel={`${variant} message actions`}
      style={[
        styles.row,
        variant === 'user' && styles.userRow,
        Platform.OS === 'web' && !visible && !hasFocus && styles.hiddenWeb,
      ]}>
      <ActionButton
        label={copied === 'all' ? 'Message copied' : 'Copy message'}
        icon={ACTION_ICONS.copy}
        active={copied === 'all'}
        onPress={handleCopy}
        onFocusChange={setHasFocus}
      />
      {uchenText.length > 0 ? (
        <ActionButton
          label={copied === 'uchen' ? 'Uchen copied' : 'Copy Uchen'}
          icon={ACTION_ICONS.uchen}
          active={copied === 'uchen'}
          onPress={handleCopyUchen}
          onFocusChange={setHasFocus}
        />
      ) : null}
      {keyTerms.length > 0 && (
        <ActionButton
          label={copied === 'keys' ? 'Key terms copied' : 'Copy key terms'}
          icon={ACTION_ICONS.keys}
          active={copied === 'keys'}
          onPress={handleCopyKeys}
          onFocusChange={setHasFocus}
        />
      )}
      {canEdit && onEdit ? (
        <ActionButton
          label="Edit message"
          icon={ACTION_ICONS.edit}
          onPress={onEdit}
          onFocusChange={setHasFocus}
        />
      ) : null}
      {canRegenerate && onRegenerate ? (
        <ActionButton
          label="Regenerate response"
          icon={ACTION_ICONS.regenerate}
          onPress={onRegenerate}
          onFocusChange={setHasFocus}
        />
      ) : null}
      {copied ? (
        <ThemedText type="small" style={[styles.status, { color: theme.textSecondary }]}>
          {copied === 'keys' ? 'Keys copied' : copied === 'uchen' ? 'Uchen copied' : 'Copied'}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.half,
    minHeight: 30,
    marginTop: Spacing.one,
  },
  userRow: {
    alignSelf: 'flex-end',
  },
  hiddenWeb: {
    opacity: 0,
  },
  action: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  pressed: {
    opacity: 0.55,
    transform: [{ scale: 0.96 }],
  },
  status: {
    marginLeft: Spacing.half,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
});
