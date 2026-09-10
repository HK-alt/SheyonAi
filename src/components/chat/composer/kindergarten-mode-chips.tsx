import { ScrollView, StyleSheet } from 'react-native';

import { ComposerChip, type ComposerChipIcon } from '@/components/chat/composer/composer-chip';
import { KINDERGARTEN_MODES } from '@/subject/subjects/kindergarten-modes';
import { Spacing } from '@/constants/theme';
import type { KindergartenMode } from '@/types/chat';

const KINDERGARTEN_MODE_ICONS: Record<KindergartenMode, { icon: ComposerChipIcon; color: string }> = {
  learn: {
    icon: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
    color: '#3B82F6',
  },
  play: {
    icon: { ios: 'gamecontroller.fill', android: 'sports_esports', web: 'sports_esports' },
    color: '#E86A2E',
  },
  story: {
    icon: { ios: 'text.book.closed.fill', android: 'auto_stories', web: 'auto_stories' },
    color: '#7C3AED',
  },
  quiz: {
    icon: { ios: 'list.clipboard.fill', android: 'quiz', web: 'quiz' },
    color: '#16A34A',
  },
};

type KindergartenModeChipsProps = {
  activeMode: KindergartenMode;
  onSelect: (mode: KindergartenMode) => void;
  disabled?: boolean;
  /** When false, chips sit in a parent horizontal scroller. */
  scroll?: boolean;
};

export function KindergartenModeChips({
  activeMode,
  onSelect,
  disabled,
  scroll = true,
}: KindergartenModeChipsProps) {
  const chips = KINDERGARTEN_MODES.map(({ id, label }) => {
    const { icon, color } = KINDERGARTEN_MODE_ICONS[id];
    return (
      <ComposerChip
        key={id}
        label={label}
        icon={icon}
        iconColor={color}
        active={activeMode === id}
        disabled={disabled}
        size="kid"
        onPress={() => onSelect(id)}
      />
    );
  });

  if (!scroll) return chips;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}>
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: 2,
  },
});
