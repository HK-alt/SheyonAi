import { useCallback, useEffect, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraScreen, type CameraCapture } from '@/components/camera/camera-screen';
import { ChatScreen } from '@/components/chat/chat-screen';
import { ConversationDrawer } from '@/components/chat/conversation-drawer';
import { ConversationSidebar } from '@/components/chat/conversation-sidebar';
import { ImageGenerationScreen } from '@/components/images/image-generation-screen';
import { HomeTabBar, type HomeTab } from '@/components/research/home-tab-bar';
import { ResearchScreen } from '@/components/research/research-screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAppSettings } from '@/context/app-settings-context';
import { useChat } from '@/context/chat-context';
import { useTheme } from '@/hooks/use-theme';
import type { HomeworkIntent } from '@/lib/homework-intent';
import { isKindergartenSimpleChat } from '@/lib/learning-level';

type CameraDraft = {
  capture: CameraCapture;
  intent: HomeworkIntent;
};

export default function HomeScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { createConversation } = useChat();
  const { learningLevel } = useAppSettings();
  const simpleChat = isKindergartenSimpleChat(learningLevel);
  const persistentSidebar = Platform.OS === 'web' && width >= 900;
  const [activeTab, setActiveTab] = useState<HomeTab>('chat');
  const [researchDraft, setResearchDraft] = useState<string | null>(null);
  const [cameraDraft, setCameraDraft] = useState<CameraDraft | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [chatChromeVisible, setChatChromeVisible] = useState(true);
  const [developmentNoticeVisible, setDevelopmentNoticeVisible] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (simpleChat && activeTab !== 'chat') {
      setActiveTab('chat');
    }
  }, [simpleChat, activeTab]);

  const handleAskAi = useCallback((prompt: string) => {
    setResearchDraft(prompt);
    setActiveTab('chat');
  }, []);

  const handleCameraPhoto = useCallback((capture: CameraCapture, intent: HomeworkIntent) => {
    setCameraDraft({ capture, intent });
    setActiveTab('chat');
  }, []);

  const handleUseGeneratedImage = useCallback(
    (payload: { localUri: string; mimeType: string; name: string; prompt: string }) => {
      // Seed chat with the signed image URL in markdown (no re-upload needed).
      const figureLine = payload.localUri
        ? `![Generated figure](${payload.localUri})\n\n`
        : '';
      const ask = payload.prompt
        ? `Help me study this figure: ${payload.prompt}`
        : 'Help me study this figure.';
      setResearchDraft(`${figureLine}${ask}`);
      setActiveTab('chat');
    },
    [],
  );

  const handleTabChange = useCallback(
    (tab: HomeTab) => {
      if (simpleChat && tab !== 'chat') return;
      setChatChromeVisible(true);
      setActiveTab(tab);
    },
    [simpleChat],
  );

  const handleOpenDrawer = useCallback(() => {
    setDrawerOpen(true);
  }, []);

  const handleNewChat = useCallback(() => {
    createConversation();
    setActiveTab('chat');
    setChatChromeVisible(true);
    setDrawerOpen(false);
  }, [createConversation]);

  const handleActivateConversation = useCallback(() => {
    setActiveTab('chat');
    setDrawerOpen(false);
  }, []);

  const handleOpenLibrary = useCallback(() => {
    setChatChromeVisible(true);
    setActiveTab('library');
    setDrawerOpen(false);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    try {
      setSidebarCollapsed(window.localStorage.getItem('sheyonai.sidebar.collapsed') === '1');
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((current) => {
      const next = !current;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('sheyonai.sidebar.collapsed', next ? '1' : '0');
        } catch {
          // Ignore storage errors.
        }
      }
      return next;
    });
  }, []);

  const fullscreenChat = activeTab === 'chat' && !chatChromeVisible;

  return (
    <ThemedView style={[styles.flex, persistentSidebar && styles.desktopRow]}>
      {persistentSidebar ? (
        <ConversationSidebar
          variant="persistent"
          collapsed={sidebarCollapsed}
          onToggleCollapsed={toggleSidebarCollapsed}
          onActivateConversation={() => setActiveTab('chat')}
          onOpenLibrary={handleOpenLibrary}
          libraryActive={activeTab === 'library'}
        />
      ) : null}
      <View style={styles.mainColumn}>
        <HomeTabBar
          active={activeTab}
          onChange={handleTabChange}
          visible={activeTab !== 'chat' || chatChromeVisible}
          showBrandRow={!persistentSidebar}
          onOpenDrawer={persistentSidebar ? undefined : handleOpenDrawer}
          onNewChat={persistentSidebar ? undefined : handleNewChat}
          simpleChat={simpleChat}
        />
        {developmentNoticeVisible && !fullscreenChat ? (
          <View
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            style={[
              styles.developmentNotice,
              {
                backgroundColor: theme.accentMuted,
                borderBottomColor: theme.composerBorder,
              },
            ]}>
            <SymbolView
              name={{ ios: 'info.circle.fill', android: 'info', web: 'info' }}
              size={20}
              tintColor={theme.accent}
            />
            <ThemedText style={[styles.developmentNoticeText, { color: theme.accent }]}>
              The app and website are currently under development. Some features may be unavailable.
            </ThemedText>
            <Pressable
              accessibilityLabel="Dismiss development notice"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setDevelopmentNoticeVisible(false)}
              style={({ pressed }) => [
                styles.dismissNoticeButton,
                pressed && styles.pressed,
              ]}>
              <SymbolView
                name={{ ios: 'xmark', android: 'close', web: 'close' }}
                size={20}
                weight="semibold"
                tintColor={theme.accent}
              />
            </Pressable>
          </View>
        ) : null}
        {fullscreenChat ? (
          <View style={{ height: insets.top, backgroundColor: theme.background }} />
        ) : null}
        {simpleChat || activeTab === 'chat' ? (
          <ChatScreen
            nestedHeader
            hidePersistentSidebar={persistentSidebar}
            hideHomeChrome={!persistentSidebar}
            seedText={simpleChat ? null : researchDraft}
            onSeedTextConsumed={() => setResearchDraft(null)}
            seedAttachment={simpleChat ? null : (cameraDraft?.capture ?? null)}
            seedHomeworkIntent={simpleChat ? null : (cameraDraft?.intent ?? null)}
            onSeedAttachmentConsumed={() => setCameraDraft(null)}
            onOpenResearch={simpleChat ? undefined : () => setActiveTab('research')}
            onChromeVisibilityChange={setChatChromeVisible}
          />
        ) : activeTab === 'camera' ? (
          <CameraScreen onUsePhoto={handleCameraPhoto} />
        ) : activeTab === 'images' || activeTab === 'library' ? (
          <ImageGenerationScreen
            mode={activeTab === 'library' ? 'library' : 'explore'}
            onUseInChat={handleUseGeneratedImage}
          />
        ) : (
          <ResearchScreen onAskAi={handleAskAi} />
        )}
      </View>
      {!persistentSidebar ? (
        <ConversationDrawer
          visible={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          onActivateConversation={handleActivateConversation}
          onOpenLibrary={handleOpenLibrary}
          libraryActive={activeTab === 'library'}
        />
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  desktopRow: {
    flexDirection: 'row',
  },
  mainColumn: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
  },
  developmentNotice: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  developmentNoticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  dismissNoticeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: {
        cursor: 'pointer',
      },
    }),
  },
  pressed: {
    opacity: 0.6,
  },
});
