import { ScrollView, StyleSheet } from 'react-native';

import { ComposerChip, type ComposerChipIcon } from '@/components/chat/composer/composer-chip';
import { KINDERGARTEN_STAGES } from '@/subject/subjects/kindergarten-modes';
import { Spacing } from '@/constants/theme';
import type { KindergartenStage } from '@/types/chat';

const STAGE_ICONS: Record<KindergartenStage, { icon: ComposerChipIcon; color: string }> = {
  alphabet: {
    icon: { ios: 'textformat.abc', android: 'abc', web: 'abc' },
    color: '#2563EB',
  },
  colors: {
    icon: { ios: 'paintpalette.fill', android: 'palette', web: 'palette' },
    color: '#DB2777',
  },
  numbers: {
    icon: { ios: 'textformat.123', android: 'looks_one', web: 'looks_one' },
    color: '#EA580C',
  },
  shapes: {
    icon: { ios: 'triangle.fill', android: 'change_history', web: 'change_history' },
    color: '#7C3AED',
  },
  animals: {
    icon: { ios: 'pawprint.fill', android: 'pets', web: 'pets' },
    color: '#16A34A',
  },
  songs: {
    icon: { ios: 'music.note', android: 'music_note', web: 'music_note' },
    color: '#CA8A04',
  },
  feelings: {
    icon: { ios: 'face.smiling.fill', android: 'sentiment_satisfied', web: 'sentiment_satisfied' },
    color: '#E11D48',
  },
  body: {
    icon: { ios: 'hand.raised.fill', android: 'accessibility_new', web: 'accessibility_new' },
    color: '#0891B2',
  },
};

type KindergartenStageChipsProps = {
  activeStage: KindergartenStage;
  onSelect: (stage: KindergartenStage) => void;
  disabled?: boolean;
  scroll?: boolean;
};

export function KindergartenStageChips({
  activeStage,
  onSelect,
  disabled,
  scroll = true,
}: KindergartenStageChipsProps) {
  const chips = KINDERGARTEN_STAGES.map(({ id, label }) => {
    const { icon, color } = STAGE_ICONS[id];
    return (
      <ComposerChip
        key={id}
        label={label}
        icon={icon}
        iconColor={color}
        active={activeStage === id}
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
