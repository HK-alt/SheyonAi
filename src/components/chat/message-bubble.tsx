import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AssistantAvatar } from '@/components/chat/assistant-avatar';
import { MathFormula } from '@/components/chat/math-formula';
import { MarkdownText } from '@/components/chat/markdown-text';
import { MessageActions } from '@/components/chat/message-actions';
import { KeyTermsRow } from '@/components/chat/key-terms-row';
import { CoachCard } from '@/components/chat/coach-card';
import { FlashcardDeck } from '@/components/chat/flashcard-deck';
import { HintCard } from '@/components/chat/hint-card';
import { KidChoiceRow } from '@/components/chat/kid-choice-row';
import { LessonCard } from '@/components/chat/lesson-card';
import { PlanCard } from '@/components/chat/plan-card';
import { QuizCard } from '@/components/chat/quiz-card';
import { SolveCard } from '@/components/chat/solve-card';
import { TutorFollowUps } from '@/components/chat/tutor-follow-ups';
import { MessageAttachments } from '@/components/chat/message-attachments';
import { CitationCard } from '@/components/rag/citation-card';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useDzongkhaPalette } from '@/hooks/use-dzongkha-palette';
import { useThemePreference } from '@/context/theme-preference-context';
import { hasUchen } from '@/subject/dzongkha-lab/uchen-text';
import { parseKidChoices, stripKidChoices } from '@/lib/kid-choices';
import { extractStandaloneEquation, wrapComposerMath } from '@/lib/latex-insert';
import { extractKeyTerms } from '@/lib/markdown-enrich';
import { hasExplicitMathDelimiters } from '@/lib/math-preprocess';
import { hasMathDelimiters } from '@/lib/markdown-math';
import { isMindMapPending } from '@/subject/mind-map-parser';
import { resolveMindMapContent, isMindMapFallback } from '@/subject/mind-map-inference';
import { MindMapCard } from '@/subject/mind-map-card';
import { MindMapActions } from '@/subject/mind-map-actions';
import {
  isTutorFlashcardsPending,
  tryParseTutorFlashcards,
} from '@/subject/flashcard-parser';
import {
  isPresentationPending,
  PresentationCard,
  tryParsePresentation,
} from '@/subject/presentation';
import { tryParseTutorCoach } from '@/subject/coach-parser';
import { tryParseTutorHint } from '@/subject/hint-parser';
import { tryParseTutorLesson } from '@/subject/lesson-parser';
import { tryParseTutorPlan } from '@/subject/plan-parser';
import { tryParseTutorSolve } from '@/subject/solve-parser';
import {
  isTutorQuizPending,
  tryParseTutorQuiz,
} from '@/subject/quiz-parser';
import { AnatomyCard } from '@/subject/biology-lab/anatomy-card';
import {
  isAnatomyPending,
  tryParseAnatomy,
  type ParsedAnatomy,
} from '@/subject/biology-lab/anatomy-parser';
import { buildDiagramViewerHtml } from '@/subject/biology-lab/diagram-html';
import {
  isDiagramPending,
  tryParseDiagram,
} from '@/subject/biology-lab/diagram-parser';
import { DiagramImageCard } from '@/subject/diagram-image-card';
import {
  isDiagramImagePending,
  tryParseDiagramImage,
} from '@/subject/diagram-image-parser';
import {
  buildGraphViewerHtml,
  isScienceGraphPending,
  resolveScienceGraphContent,
  isScienceGraphFallback,
} from '@/subject/science-graph';
import {
  buildTreeVizHtml,
  isTreeVizPending,
  tryParseTreeViz,
} from '@/subject/tree-viz';
import { FieldCard } from '@/subject/physics-lab/field-card';
import {
  isFieldPending,
  resolveFieldContent,
  type ParsedField,
} from '@/subject/physics-lab/field-parser';
import { MoleculeCard } from '@/subject/chemistry-lab/molecule-card';
import {
  isMoleculePending,
  resolveMoleculeContent,
  type ParsedMolecule,
} from '@/subject/chemistry-lab/molecule-parser';
import {
  isWebsitePreviewPending,
  tryParseWebsitePreview,
  type ParsedWebsitePreview,
} from '@/subject/website-preview-parser';
import { WebsitePreviewCard } from '@/subject/website-preview-card';
import { DzongkhaBilingualView } from '@/subject/dzongkha-lab/dzongkha-bilingual-view';
import { DzongkhaEnglishReveal } from '@/subject/dzongkha-lab/dzongkha-english-reveal';
import { DzongkhaUchenTools } from '@/subject/dzongkha-lab/dzongkha-uchen-tools';
import {
  shouldOfferDzongkhaEnglishReveal,
  stripDzongkhaEnglishReveal,
} from '@/subject/dzongkha-lab/english-reveal';
import { tryParseBilingualReply } from '@/subject/dzongkha-lab/parse-bilingual-reply';
import { mathPadPalette } from '@/subject/subjects/math-composer';
import type { MindElixirData } from '@/subject/mind-map-types';
import type { Message, TutorMode } from '@/types/chat';

type MessageBubbleProps = {
  message: Message;
  isStreaming?: boolean;
  isLastAssistant?: boolean;
  hasLaterMessages?: boolean;
  canEdit?: boolean;
  onEditMessage?: (messageId: string, content: string) => Promise<void>;
  onRegenerate?: () => void;
  onMindMapNodeSelect?: (topic: string) => void;
  onMindMapExpand?: (messageId: string, data: MindElixirData) => void;
  onWebsitePreviewExpand?: (messageId: string, preview: ParsedWebsitePreview) => void;
  onAnatomyExpand?: (messageId: string, anatomy: ParsedAnatomy) => void;
  onFieldExpand?: (messageId: string, field: ParsedField) => void;
  onMoleculeExpand?: (messageId: string, molecule: ParsedMolecule) => void;
  showTutorFollowUps?: boolean;
  onTutorFollowUp?: (mode: TutorMode, text: string) => void;
  onQuizReview?: (summary: string) => void;
  onCoachReply?: (text: string) => void;
  /** Kindergarten simple chat: bigger type, quiz kid variant, tap choices. */
  kidMode?: boolean;
  onKidChoice?: (text: string) => void;
  /** When `dzongkha`, enable bilingual layout, Uchen copy, and tap-to-gloss. */
  subject?: string;
};

function formatMessageTime(createdAt: number) {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(createdAt);
}

function confirmReplaceLaterReplies(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(
      globalThis.confirm?.('This will replace later replies in this chat. Continue?') ?? true,
    );
  }
  return new Promise((resolve) => {
    Alert.alert(
      'Edit and resend?',
      'This will replace later replies in this chat.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Replace replies', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

function PendingContent({
  content,
  label,
  isStreaming,
  uchenMode = false,
}: {
  content: string;
  label: string;
  isStreaming: boolean;
  uchenMode?: boolean;
}) {
  const theme = useTheme();
  const pulse = useSharedValue(0.55);

  useEffect(() => {
    const breathe = { duration: 720, easing: Easing.inOut(Easing.sin) };
    pulse.value = withRepeat(withSequence(withTiming(1, breathe), withTiming(0.5, breathe)), -1, false);
  }, [pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const stripped = content.replace(/```[\s\S]*$/, '').trim();
  return (
    <>
      {stripped.length > 0 && (
        <MarkdownText content={stripped} isStreaming={isStreaming} uchenMode={uchenMode} />
      )}
      <Animated.Text style={[styles.pending, { color: theme.accent }, pulseStyle]}>
        {label}
      </Animated.Text>
    </>
  );
}

function StreamingCursor() {
  const theme = useTheme();
  const opacity = useSharedValue(1);

  useEffect(() => {
    const breathe = { duration: 520, easing: Easing.inOut(Easing.sin) };
    opacity.value = withRepeat(withSequence(withTiming(0.2, breathe), withTiming(1, breathe)), -1, false);
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View style={styles.cursorRow}>
      <Animated.View style={[styles.cursorGlow, { backgroundColor: theme.accentMuted }, animatedStyle]}>
        <View style={[styles.cursor, { backgroundColor: theme.accent }]} />
      </Animated.View>
    </View>
  );
}

export function MessageBubble({
  message,
  isStreaming = false,
  isLastAssistant = false,
  hasLaterMessages = false,
  canEdit = false,
  onEditMessage,
  onRegenerate,
  onMindMapExpand,
  onWebsitePreviewExpand,
  onAnatomyExpand,
  onFieldExpand,
  onMoleculeExpand,
  showTutorFollowUps = false,
  onTutorFollowUp,
  onQuizReview,
  onCoachReply,
  kidMode = false,
  onKidChoice,
  subject,
}: MessageBubbleProps) {
  const theme = useTheme();
  const isDzongkha = subject === 'dzongkha';
  const dzongkha = useDzongkhaPalette();
  const { resolvedScheme } = useThemePreference();
  const paper = mathPadPalette(resolvedScheme);
  const userHasUchen = isDzongkha && hasUchen(message.content);
  const isUser = message.role === 'user';
  const [actionsVisible, setActionsVisible] = useState(Platform.OS !== 'web');
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const parsedMindMap =
    !isUser && message.mindMap
      ? resolveMindMapContent(message.content, { preferInfer: !isStreaming })
      : null;
  const mindMapUsedFallback =
    !isUser && !!message.mindMap && !isStreaming && isMindMapFallback(message.content);
  const parsedWebsitePreview =
    !isUser && message.websitePreview ? tryParseWebsitePreview(message.content) : null;
  const parsedAnatomy =
    !isUser && message.biologyAnatomy ? tryParseAnatomy(message.content) : null;
  const parsedDiagramImage =
    !isUser ? tryParseDiagramImage(message.content) : null;
  const parsedDiagram =
    !isUser && !parsedDiagramImage && message.biologyDiagram
      ? tryParseDiagram(message.content)
      : null;
  const diagramPreview: ParsedWebsitePreview | null = parsedDiagram
    ? {
        introText: parsedDiagram.introText,
        htmlDocument: buildDiagramViewerHtml(parsedDiagram),
        title: parsedDiagram.title,
      }
    : null;
  const parsedScienceGraph =
    !isUser && message.scienceGraph
      ? resolveScienceGraphContent(message.content, { preferInfer: !isStreaming })
      : null;
  const scienceGraphUsedFallback =
    !isUser &&
    !!message.scienceGraph &&
    !isStreaming &&
    isScienceGraphFallback(message.content);
  const scienceGraphPreview: ParsedWebsitePreview | null = parsedScienceGraph
    ? {
        introText: parsedScienceGraph.introText,
        htmlDocument: buildGraphViewerHtml(parsedScienceGraph),
        title: parsedScienceGraph.title,
      }
    : null;
  const parsedTreeViz =
    !isUser && message.treeViz ? tryParseTreeViz(message.content) : null;
  const treeVizPreview: ParsedWebsitePreview | null = parsedTreeViz
    ? {
        introText: parsedTreeViz.introText,
        htmlDocument: buildTreeVizHtml(parsedTreeViz),
        title: parsedTreeViz.title,
      }
    : null;
  const parsedField =
    !isUser && message.physicsField
      ? resolveFieldContent(message.content, { preferInfer: !isStreaming })
      : null;
  const parsedMolecule =
    !isUser && message.chemistryMolecule
      ? resolveMoleculeContent(message.content, {
          preferInfer: !isStreaming,
        })
      : null;
  const parsedFlashcards =
    !isUser && message.flashcards ? tryParseTutorFlashcards(message.content) : null;
  const parsedQuiz = !isUser && message.quiz ? tryParseTutorQuiz(message.content) : null;
  const parsedHint =
    !isUser && message.tutorHint ? tryParseTutorHint(message.content) : null;
  const parsedCoach =
    !isUser && message.tutorCoach ? tryParseTutorCoach(message.content) : null;
  const parsedLesson =
    !isUser && message.tutorLesson ? tryParseTutorLesson(message.content) : null;
  const parsedSolve =
    !isUser && message.tutorSolve ? tryParseTutorSolve(message.content) : null;
  const parsedPlan =
    !isUser && message.tutorPlan ? tryParseTutorPlan(message.content) : null;
  const mindMapPending =
    !isUser && !!message.mindMap && isMindMapPending(message.content, isStreaming);
  const websitePreviewPending =
    !isUser &&
    !!message.websitePreview &&
    !message.biologyDiagram &&
    !message.diagramImage &&
    !message.scienceGraph &&
    !message.treeViz &&
    isWebsitePreviewPending(message.content, isStreaming);
  const anatomyPending =
    !isUser && !!message.biologyAnatomy && isAnatomyPending(message.content, isStreaming);
  const diagramImagePending =
    !isUser &&
    !!message.diagramImage &&
    !parsedDiagramImage &&
    (isDiagramImagePending(message.content, isStreaming) ||
      // Empty bubble after a dropped stream update — keep the generating state.
      message.content.trim().length === 0);
  const diagramPending =
    !isUser &&
    !parsedDiagramImage &&
    !!message.biologyDiagram &&
    !message.diagramImage &&
    (isDiagramPending(message.content, isStreaming) ||
      (!!message.websitePreview && isWebsitePreviewPending(message.content, isStreaming)));
  const scienceGraphPending =
    !isUser &&
    !!message.scienceGraph &&
    (isScienceGraphPending(message.content, isStreaming) ||
      (!!message.websitePreview &&
        !scienceGraphPreview &&
        isWebsitePreviewPending(message.content, isStreaming)));
  const treeVizPending =
    !isUser &&
    !!message.treeViz &&
    (isTreeVizPending(message.content, isStreaming) ||
      (!!message.websitePreview &&
        !treeVizPreview &&
        isWebsitePreviewPending(message.content, isStreaming)));
  const fieldPending =
    !isUser && !!message.physicsField && isFieldPending(message.content, isStreaming);
  const moleculePending =
    !isUser &&
    !!message.chemistryMolecule &&
    (isMoleculePending(message.content, isStreaming) ||
      (isStreaming && !parsedMolecule));
  const flashcardsPending =
    !isUser &&
    !!message.flashcards &&
    isTutorFlashcardsPending(message.content, isStreaming);
  const quizPending =
    !isUser && !!message.quiz && isTutorQuizPending(message.content, isStreaming);
  const parsedPresentation = !isUser ? tryParsePresentation(message.content) : null;
  const presentationPending =
    !isUser &&
    !!message.presentation &&
    isPresentationPending(message.content, isStreaming);
  const isParsedCard = Boolean(
    parsedMindMap ||
      parsedWebsitePreview ||
      parsedAnatomy ||
      parsedDiagramImage ||
      diagramPreview ||
      scienceGraphPreview ||
      treeVizPreview ||
      parsedField ||
      parsedMolecule ||
      parsedFlashcards ||
      parsedQuiz ||
      parsedPresentation,
  );
  const showMessageActions =
    !isStreaming &&
    (isParsedCard
      ? isLastAssistant && !!onRegenerate
      : message.content.length > 0);
  const keyTerms =
    !kidMode && !isUser && !isStreaming
      ? extractKeyTerms(isDzongkha ? stripDzongkhaEnglishReveal(message.content) : message.content)
      : [];
  const kidChoices =
    kidMode && !isUser && !isStreaming && !parsedQuiz
      ? parseKidChoices(message.content)
      : [];
  const kidBodyContent =
    kidMode && !isUser && kidChoices.length > 0
      ? stripKidChoices(message.content, kidChoices)
      : message.content;
  const dzongkhaBody =
    isDzongkha && !isUser ? stripDzongkhaEnglishReveal(kidBodyContent) : kidBodyContent;
  const bilingual =
    isDzongkha && !isUser && !isStreaming && !isParsedCard
      ? tryParseBilingualReply(dzongkhaBody)
      : null;
  const showEnglishReveal =
    isDzongkha &&
    !isUser &&
    !isStreaming &&
    !isParsedCard &&
    shouldOfferDzongkhaEnglishReveal(kidBodyContent);
  const userHasMath = isUser && hasMathDelimiters(message.content);
  const standaloneEquation = isUser ? extractStandaloneEquation(message.content) : null;
  const userMathContent =
    userHasMath && !standaloneEquation && !hasExplicitMathDelimiters(message.content)
      ? wrapComposerMath(message.content, true, { force: true })
      : message.content;
  const messageTime = formatMessageTime(message.createdAt);

  const startEditing = () => {
    setEditValue(message.content);
    setIsEditing(true);
    setActionsVisible(true);
  };

  const saveEdit = async () => {
    const nextContent = editValue.trim();
    if (!nextContent || nextContent === message.content || !onEditMessage) {
      setIsEditing(false);
      return;
    }
    if (hasLaterMessages && !(await confirmReplaceLaterReplies())) return;
    setIsSavingEdit(true);
    try {
      await onEditMessage(message.id, nextContent);
      setIsEditing(false);
    } catch {
      // The chat context presents the persistence error; keep the editor open.
    } finally {
      setIsSavingEdit(false);
    }
  };

  if (isUser) {
    return (
      <View
        style={styles.userRow}
        onPointerEnter={() => setActionsVisible(true)}
        onPointerLeave={() => !isEditing && setActionsVisible(false)}>
        {isEditing ? (
          <View
            style={[
              styles.editBubble,
              {
                backgroundColor: theme.composerBackground,
                borderColor: theme.accent,
              },
            ]}>
            <TextInput
              autoFocus
              multiline
              editable={!isSavingEdit}
              accessibilityLabel="Edit message"
              value={editValue}
              onChangeText={setEditValue}
              placeholderTextColor={theme.textSecondary}
              selectionColor={theme.accent}
              style={[
                styles.editInput,
                userHasUchen && styles.editInputUchen,
                { color: theme.text },
              ]}
            />
            <View style={styles.editControls}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel editing"
                disabled={isSavingEdit}
                onPress={() => setIsEditing(false)}
                style={({ pressed }) => [
                  styles.editButton,
                  { borderColor: theme.composerBorder },
                  pressed && styles.editButtonPressed,
                ]}>
                <ThemedText type="small" themeColor="textSecondary">Cancel</ThemedText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save and resend message"
                disabled={isSavingEdit || editValue.trim().length === 0}
                onPress={() => void saveEdit()}
                style={({ pressed }) => [
                  styles.editButton,
                  styles.saveButton,
                  { backgroundColor: theme.sendButton },
                  pressed && styles.editButtonPressed,
                  (isSavingEdit || editValue.trim().length === 0) && styles.editButtonDisabled,
                ]}>
                <ThemedText type="small" style={{ color: theme.sendButtonIcon }}>
                  {isSavingEdit ? 'Saving…' : 'Save & resend'}
                </ThemedText>
              </Pressable>
            </View>
          </View>
        ) : standaloneEquation ? (
          <View
            style={[
              styles.equationPlate,
              {
                backgroundColor: paper.surface,
                borderColor: paper.line,
                ...Platform.select({
                  ios: {
                    shadowColor: theme.accent,
                    shadowOffset: { width: 0, height: 5 },
                    shadowOpacity: 0.1,
                    shadowRadius: 12,
                  },
                  android: { elevation: 2 },
                }),
              },
            ]}>
            <View style={[styles.equationRail, { backgroundColor: theme.accent }]} />
            <View style={styles.equationInner}>
              {message.attachments && message.attachments.length > 0 && (
                <MessageAttachments attachments={message.attachments} />
              )}
              <View style={styles.equationHeader}>
                <View style={[styles.equationDot, { backgroundColor: theme.accent }]} />
                <ThemedText style={[styles.equationKicker, { color: theme.accent }]}>EQUATION</ThemedText>
              </View>
              {message.content.length > 0 ? (
                <MathFormula
                  latex={standaloneEquation.latex}
                  displayMode={standaloneEquation.displayMode}
                  color={paper.ink}
                />
              ) : null}
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.userBubble,
              Platform.OS === 'web' && styles.userBubbleWeb,
              userHasUchen && styles.userBubbleUchen,
              {
                backgroundColor: theme.userBubble,
                borderColor: theme.composerBorder,
                ...Platform.select({
                  ios: {
                    shadowColor: '#000',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.08,
                    shadowRadius: 8,
                  },
                  android: { elevation: 1 },
                }),
              },
            ]}>
            {message.attachments && message.attachments.length > 0 && (
              <MessageAttachments attachments={message.attachments} />
            )}
            {message.content.length > 0 &&
              (userHasMath ? (
                <MarkdownText
                  content={userMathContent}
                  textColor={theme.userBubbleText}
                  uchenMode={userHasUchen}
                />
              ) : (
                <ThemedText
                  style={[
                    styles.messageText,
                    userHasUchen && styles.messageTextUchen,
                    { color: theme.userBubbleText },
                  ]}>
                  {message.content}
                </ThemedText>
              ))}
          </View>
        )}
        {!isEditing ? (
          <View style={styles.userMeta}>
            <ThemedText style={[styles.timestamp, { color: theme.textSecondary }]}>
              {messageTime}
            </ThemedText>
            <MessageActions
              variant="user"
              visible={actionsVisible}
              content={message.content}
              canEdit={canEdit}
              onEdit={startEditing}
            />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <Animated.View
      entering={kidMode && isLastAssistant ? FadeInDown.springify().damping(14) : undefined}>
      <View
        style={[
          styles.assistantRow,
          Platform.OS === 'web' && styles.assistantRowWeb,
        ]}
        onPointerEnter={() => setActionsVisible(true)}
        onPointerLeave={() => setActionsVisible(false)}>
        <View style={styles.assistantContent}>
          <View style={styles.assistantHeader}>
            <AssistantAvatar size={kidMode ? 32 : 24} />
            <ThemedText type="smallBold" style={styles.assistantLabel}>
              Sheyon Ai
            </ThemedText>
            <View style={[styles.metaDivider, { backgroundColor: theme.composerBorder }]} />
            <ThemedText style={[styles.timestamp, { color: theme.textSecondary }]}>
              {messageTime}
            </ThemedText>
          </View>

        <View
          style={
            isDzongkha
              ? [
                  styles.assistantBubble,
                  Platform.OS === 'web' && styles.assistantBubbleWeb,
                  {
                    backgroundColor: dzongkha.paper,
                    borderColor: dzongkha.paperBorder,
                    ...Platform.select({
                      web: {
                        boxShadow: '0 10px 28px rgba(26, 22, 18, 0.07)',
                      } as object,
                      default: {
                        shadowColor: '#1A1612',
                        shadowOffset: { width: 0, height: 6 },
                        shadowOpacity: 0.08,
                        shadowRadius: 16,
                        elevation: 2,
                      },
                    }),
                  },
                ]
              : undefined
          }>
          {isDzongkha ? (
            <View
              pointerEvents="none"
              style={[styles.assistantRail, { backgroundColor: dzongkha.rail }]}
            />
          ) : null}

        {parsedMindMap ? (
          <>
            {parsedMindMap.introText.length > 0 && (
              <MarkdownText content={parsedMindMap.introText} />
            )}
            {mindMapUsedFallback ? (
              <ThemedText themeColor="textSecondary" style={styles.fallbackNote}>
                Used teaching fallback mind map — model returned unexpected format.
              </ThemedText>
            ) : null}
            <MindMapCard
              data={parsedMindMap.data}
              onPress={() => onMindMapExpand?.(message.id, parsedMindMap.data)}
            />
            {!isStreaming && <MindMapActions data={parsedMindMap.data} />}
          </>
        ) : parsedDiagramImage ? (
          <DiagramImageCard diagram={parsedDiagramImage} />
        ) : diagramPreview ? (
          <>
            {diagramPreview.introText.length > 0 && (
              <MarkdownText content={diagramPreview.introText} />
            )}
            <WebsitePreviewCard
              preview={diagramPreview}
              onPress={() => onWebsitePreviewExpand?.(message.id, diagramPreview)}
            />
          </>
        ) : scienceGraphPreview ? (
          <>
            {scienceGraphPreview.introText.length > 0 && (
              <MarkdownText content={scienceGraphPreview.introText} />
            )}
            {scienceGraphUsedFallback ? (
              <ThemedText themeColor="textSecondary" style={styles.fallbackNote}>
                Used teaching fallback graph — model returned unexpected format.
              </ThemedText>
            ) : null}
            <WebsitePreviewCard
              preview={scienceGraphPreview}
              onPress={() => onWebsitePreviewExpand?.(message.id, scienceGraphPreview)}
            />
          </>
        ) : treeVizPreview ? (
          <>
            {treeVizPreview.introText.length > 0 && (
              <MarkdownText content={treeVizPreview.introText} />
            )}
            <WebsitePreviewCard
              preview={treeVizPreview}
              onPress={() => onWebsitePreviewExpand?.(message.id, treeVizPreview)}
            />
          </>
        ) : parsedWebsitePreview ? (
          <>
            {parsedWebsitePreview.introText.length > 0 && (
              <MarkdownText content={parsedWebsitePreview.introText} />
            )}
            <WebsitePreviewCard
              preview={parsedWebsitePreview}
              onPress={() => onWebsitePreviewExpand?.(message.id, parsedWebsitePreview)}
            />
          </>
        ) : parsedAnatomy ? (
          <>
            {parsedAnatomy.introText.length > 0 && (
              <MarkdownText content={parsedAnatomy.introText} />
            )}
            <AnatomyCard
              anatomy={parsedAnatomy}
              onPress={() => onAnatomyExpand?.(message.id, parsedAnatomy)}
            />
          </>
        ) : parsedField ? (
          <>
            {parsedField.introText.length > 0 && (
              <MarkdownText content={parsedField.introText} />
            )}
            <FieldCard
              field={parsedField}
              onPress={() => onFieldExpand?.(message.id, parsedField)}
            />
          </>
        ) : parsedMolecule ? (
          <>
            {parsedMolecule.introText.length > 0 && (
              <MarkdownText content={parsedMolecule.introText} />
            )}
            <MoleculeCard
              molecule={parsedMolecule}
              onPress={() => onMoleculeExpand?.(message.id, parsedMolecule)}
            />
          </>
        ) : presentationPending ? (
          <PendingContent content={message.content} label="Building slide deck…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : parsedPresentation ? (
          <>
            {parsedPresentation.introText.length > 0 && (
              <MarkdownText content={parsedPresentation.introText} />
            )}
            <PresentationCard deck={parsedPresentation} />
          </>
        ) : parsedFlashcards ? (
          <>
            {parsedFlashcards.introText.length > 0 && (
              <MarkdownText content={parsedFlashcards.introText} />
            )}
            <FlashcardDeck deck={parsedFlashcards} />
          </>
        ) : parsedQuiz ? (
          <>
            {parsedQuiz.introText.length > 0 && (
              <MarkdownText content={parsedQuiz.introText} kidMode={kidMode} />
            )}
            <QuizCard
              quiz={parsedQuiz}
              onReview={onQuizReview}
              variant={kidMode ? 'kid' : 'default'}
            />
          </>
        ) : message.tutorHint ? (
          <HintCard
            hint={parsedHint}
            fallbackContent={parsedHint ? undefined : message.content}
            isStreaming={isStreaming}
            interactive={isLastAssistant && !isStreaming}
            onAction={onTutorFollowUp}
          />
        ) : message.tutorCoach ? (
          <CoachCard
            coach={parsedCoach}
            fallbackContent={parsedCoach ? undefined : message.content}
            isStreaming={isStreaming}
            interactive={isLastAssistant && !isStreaming}
            disabled={!onCoachReply}
            onReply={onCoachReply}
          />
        ) : parsedLesson ? (
          <LessonCard lesson={parsedLesson} leftover={parsedLesson.leftover} />
        ) : parsedSolve ? (
          <SolveCard solve={parsedSolve} />
        ) : parsedPlan ? (
          <PlanCard
            plan={parsedPlan}
            leftover={parsedPlan.leftover}
            interactive={isLastAssistant && !isStreaming}
            onAction={onTutorFollowUp}
          />
        ) : message.tutorLesson ? (
          <MarkdownText content={message.content} isStreaming={isStreaming} />
        ) : message.tutorSolve ? (
          <MarkdownText content={message.content} isStreaming={isStreaming} />
        ) : message.tutorPlan ? (
          <MarkdownText content={message.content} isStreaming={isStreaming} />
        ) : mindMapPending ? (
          <PendingContent content={message.content} label="Building mind map…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : diagramImagePending ? (
          <PendingContent
            content={message.content}
            label="Generating diagram image…"
            isStreaming={isStreaming}
            uchenMode={isDzongkha}
          />
        ) : diagramPending ? (
          <PendingContent content={message.content} label="Building diagram…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : scienceGraphPending ? (
          <PendingContent content={message.content} label="Building graph…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : treeVizPending ? (
          <PendingContent content={message.content} label="Building tree…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : websitePreviewPending ? (
          <PendingContent content={message.content} label="Building preview…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : anatomyPending ? (
          <PendingContent content={message.content} label="Loading 3D anatomy…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : fieldPending ? (
          <PendingContent content={message.content} label="Loading 3D field…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : moleculePending ? (
          <PendingContent content={message.content} label="Loading 3D molecule…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : flashcardsPending ? (
          <PendingContent content={message.content} label="Building flashcards…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : quizPending ? (
          <PendingContent content={message.content} label="Building quiz…" isStreaming={isStreaming} uchenMode={isDzongkha} />
        ) : bilingual ? (
          <DzongkhaBilingualView bilingual={bilingual} isStreaming={isStreaming} />
        ) : (
          <MarkdownText
            content={dzongkhaBody}
            isStreaming={isStreaming}
            kidMode={kidMode}
            uchenMode={isDzongkha && !kidMode}
          />
        )}
        {showEnglishReveal ? (
          <DzongkhaEnglishReveal content={kidBodyContent} messageId={message.id} />
        ) : null}
        {isDzongkha && !isUser && !isStreaming && !isParsedCard ? (
          <DzongkhaUchenTools content={dzongkhaBody} />
        ) : null}
        {kidMode &&
        isLastAssistant &&
        !isStreaming &&
        kidChoices.length > 0 &&
        onKidChoice ? (
          <KidChoiceRow
            choices={kidChoices}
            onSelect={onKidChoice}
            disabled={!onKidChoice}
          />
        ) : null}
        {isStreaming && <StreamingCursor />}
        </View>
        {showMessageActions && !kidMode && (
          <MessageActions
            content={isDzongkha ? dzongkhaBody : message.content}
            visible={actionsVisible}
            canRegenerate={isLastAssistant && !!onRegenerate}
            onRegenerate={onRegenerate}
            keyTerms={keyTerms}
            showCopyUchen={isDzongkha && !isUser}
          />
        )}
        {showMessageActions && !kidMode && keyTerms.length > 0 ? <KeyTermsRow terms={keyTerms} /> : null}
        {!isStreaming && showTutorFollowUps && isLastAssistant && onTutorFollowUp && Platform.OS !== 'web' ? (
          <TutorFollowUps
            hideCards={!!parsedFlashcards || !!message.flashcards}
            hideQuiz={!!parsedQuiz || !!message.quiz}
            hideSolve={!!parsedSolve || !!message.tutorSolve}
            hidePlan={!!parsedPlan || !!message.tutorPlan}
            onSelect={onTutorFollowUp}
          />
        ) : null}
        {!isStreaming && message.sources && message.sources.length > 0 && (
          <CitationCard sources={message.sources} />
        )}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  userRow: {
    alignItems: 'flex-end',
    marginBottom: Spacing.four,
    paddingLeft: Spacing.five,
    ...Platform.select({
      web: {
        marginBottom: 20,
        paddingLeft: 96,
      },
    }),
  },
  userBubble: {
    maxWidth: '88%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    borderBottomRightRadius: 5,
    paddingVertical: 10,
    paddingHorizontal: 15,
  },
  userBubbleWeb: {
    maxWidth: '72%',
    borderRadius: 17,
    paddingVertical: 11,
    paddingHorizontal: 15,
  },
  userBubbleUchen: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    overflow: 'visible',
  },
  userMeta: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.one,
    marginTop: 2,
  },
  editBubble: {
    width: '88%',
    maxWidth: 680,
    borderWidth: 1.5,
    borderRadius: 18,
    padding: Spacing.two,
    gap: Spacing.two,
  },
  editInput: {
    minHeight: 72,
    maxHeight: 240,
    paddingVertical: 8,
    paddingHorizontal: 10,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '400',
    textAlignVertical: 'top',
  },
  editInputUchen: {
    fontFamily: Fonts.uchen,
    fontSize: 20,
    lineHeight: 40,
    paddingVertical: 10,
    overflow: 'visible',
  },
  editControls: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.one,
  },
  editButton: {
    minHeight: 34,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    borderWidth: 0,
  },
  editButtonPressed: {
    opacity: 0.65,
  },
  editButtonDisabled: {
    opacity: 0.45,
  },
  equationPlate: {
    maxWidth: '92%',
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 18,
  },
  equationRail: {
    width: 4,
  },
  equationInner: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 8,
  },
  equationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  equationDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  equationKicker: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.6,
    fontWeight: '800',
  },
  assistantRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: Spacing.four,
    maxWidth: '100%',
    alignSelf: 'stretch',
  },
  assistantRowWeb: {
    marginBottom: 22,
    gap: 0,
  },
  assistantContent: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.two,
    paddingTop: 2,
  },
  assistantBubble: {
    alignSelf: 'stretch',
    maxWidth: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    paddingVertical: 20,
    paddingHorizontal: 20,
    paddingLeft: 22,
    gap: Spacing.two,
    overflow: 'visible',
    position: 'relative',
  },
  assistantBubbleWeb: {
    maxWidth: 720,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    paddingVertical: 20,
    paddingHorizontal: 22,
    paddingLeft: 24,
    overflow: 'visible',
  },
  assistantRail: {
    position: 'absolute',
    left: 0,
    top: 16,
    bottom: 16,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  assistantHeader: {
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 2,
  },
  assistantLabel: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.15,
  },
  metaDivider: {
    width: 3,
    height: 3,
    borderRadius: 2,
  },
  timestamp: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  messageText: {
    fontSize: 15.5,
    lineHeight: 23,
    fontWeight: '400',
  },
  messageTextUchen: {
    fontFamily: Fonts.uchen,
    fontSize: 20,
    lineHeight: 40,
    letterSpacing: 0,
    overflow: 'visible',
    ...Platform.select({
      android: { includeFontPadding: true },
      default: {},
    }),
  },
  cursorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  cursorGlow: {
    width: 18,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cursor: {
    width: 2.5,
    height: 16,
    borderRadius: 2,
  },
  pending: {
    marginTop: Spacing.one,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  fallbackNote: {
    marginTop: Spacing.one,
    marginBottom: Spacing.one,
    fontSize: 12,
    lineHeight: 17,
    fontStyle: 'italic',
  },
});
