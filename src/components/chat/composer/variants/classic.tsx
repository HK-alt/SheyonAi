import { Platform, StyleSheet, View } from 'react-native';

import { AttachmentPreview } from '@/components/chat/composer/attachment-preview';
import {
  AttachButton,
  ComposerHint,
  ComposerTextInput,
  SendStopButton,
} from '@/components/chat/composer/composer-controls';
import type { ComposerVariantProps } from '@/components/chat/composer/types';
import { VoiceInputButton } from '@/components/chat/composer/voice-input-button';
import { useTheme } from '@/hooks/use-theme';

export function ClassicComposer(props: ComposerVariantProps) {
  const theme = useTheme();
  const simpleChat = props.simpleChat === true;

  return (
    <>
      {props.hint && <ComposerHint message={props.hint} />}
      {!simpleChat ? (
        <AttachmentPreview attachments={props.attachments} onRemove={props.onRemoveAttachment} />
      ) : null}
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: theme.composerBackground,
            borderColor: theme.composerBorder,
            ...(Platform.OS !== 'web' ? { shadowColor: theme.composerShadow } : null),
          },
        ]}>
        {!simpleChat ? <AttachButton onPress={props.onOpenAttachmentSheet} /> : null}
        <ComposerTextInput
          value={props.text}
          onChangeText={props.setText}
          placeholder={props.inputPlaceholder}
          uchenInput={props.uchenInput}
          onEnterSubmit={props.onPrimaryPress}
        />
        {!simpleChat ? (
          <VoiceInputButton
            disabled={props.isGenerating || props.isSending}
            onTranscript={props.onAppendTranscript}
            onListeningChange={(listening) => {
              if (listening) props.setHint('Listening…');
            }}
            onUnavailable={() =>
              props.setHint('Voice input requires a development build (not available in Expo Go)')
            }
          />
        ) : null}
        <SendStopButton
          canSend={props.canSend}
          isGenerating={props.isGenerating}
          onPress={props.onPrimaryPress}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 26,
    borderWidth: 1,
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 4,
    minHeight: 52,
    ...Platform.select({
      web: {
        boxShadow: '0 10px 28px rgba(17, 17, 17, 0.07)',
      },
      default: {
        elevation: 4,
        shadowOpacity: 0.1,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 4 },
      },
    }),
  },
});
