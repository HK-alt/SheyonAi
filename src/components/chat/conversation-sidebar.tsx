import { formatDistanceToNowStrict } from 'date-fns';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandLogo } from '@/components/brand-logo';
import { AssistantAvatar } from '@/components/chat/assistant-avatar';
import { GoPremiumButton } from '@/components/go-premium-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useAuthContext } from '@/context/auth-context';
import { useChat } from '@/context/chat-context';
import { useSidebarOrg } from '@/hooks/use-sidebar-org';
import { useTheme } from '@/hooks/use-theme';
import { displayChatTitle } from '@/lib/chat-title';
import type { Conversation } from '@/types/chat';

type SortMode = 'recent' | 'alpha';
type SheetMode = 'actions' | 'move' | 'rename' | null;

export const SIDEBAR_WIDTH = Platform.OS === 'web' ? 280 : 288;
export const SIDEBAR_COLLAPSED_WIDTH = 56;

type ConversationSidebarProps = {
  variant: 'persistent' | 'overlay';
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onRequestClose?: () => void;
  /** Fired after opening a chat (select or new) so Research can switch back to Chat. */
  onActivateConversation?: () => void;
  /** Open the image Library (saved generations). */
  onOpenLibrary?: () => void;
  /** Highlight the Library nav item when that destination is active. */
  libraryActive?: boolean;
};

type GroupedChats = {
  label: string;
  items: Conversation[];
};

type SidebarListRow =
  | { key: string; type: 'section'; label: string }
  | { key: string; type: 'folder-header'; folderId: string; folderName: string; collapsed: boolean; count: number }
  | { key: string; type: 'conversation'; conversation: Conversation; showPin?: boolean }
  | { key: string; type: 'empty'; searching: boolean }
  | { key: string; type: 'load-more' };

function groupConversations(conversations: Conversation[]): GroupedChats[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 7 * 86_400_000;
  const startOfMonth = startOfToday - 30 * 86_400_000;

  const buckets: GroupedChats[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 days', items: [] },
    { label: 'Previous 30 days', items: [] },
    { label: 'Older', items: [] },
  ];

  for (const conversation of conversations) {
    const at = conversation.updatedAt;
    if (at >= startOfToday) buckets[0].items.push(conversation);
    else if (at >= startOfYesterday) buckets[1].items.push(conversation);
    else if (at >= startOfWeek) buckets[2].items.push(conversation);
    else if (at >= startOfMonth) buckets[3].items.push(conversation);
    else buckets[4].items.push(conversation);
  }

  return buckets.filter((group) => group.items.length > 0);
}

function userLabel(email?: string | null, name?: string | null) {
  if (name?.trim()) return name.trim();
  if (email) return email.split('@')[0] ?? email;
  return 'Account';
}

function userInitial(label: string) {
  return (label[0] ?? 'U').toUpperCase();
}

function relativeUpdatedAt(updatedAt: number): string {
  try {
    return formatDistanceToNowStrict(updatedAt, { addSuffix: true });
  } catch {
    return '';
  }
}

function sortAlpha(items: Conversation[]): Conversation[] {
  return [...items].sort((a, b) =>
    displayChatTitle(a.title).localeCompare(displayChatTitle(b.title), undefined, {
      sensitivity: 'base',
    }),
  );
}

export function ConversationSidebar({
  variant,
  collapsed = false,
  onToggleCollapsed,
  onRequestClose,
  onActivateConversation,
  onOpenLibrary,
  libraryActive = false,
}: ConversationSidebarProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuthContext();
  const {
    conversations,
    activeConversationId,
    setActiveConversation,
    createConversation,
    renameConversation,
    deleteConversation,
    clearAllConversations,
    conversationsHasMore,
    loadingMoreConversations,
    loadMoreConversations,
    searchRemoteConversations,
    ensureConversationsByIds,
  } = useChat();
  const org = useSidebarOrg(user?.id);

  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [accountHovered, setAccountHovered] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [folderDraft, setFolderDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Conversation | null>(null);
  const [sheetMode, setSheetMode] = useState<SheetMode>(null);
  const [sheetConversation, setSheetConversation] = useState<Conversation | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const isWeb = Platform.OS === 'web';
  const isPersistent = variant === 'persistent';
  const isOverlay = variant === 'overlay';
  const isCollapsed = isPersistent && collapsed;
  const isMobileChrome = isOverlay || !isWeb;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter((conversation) =>
      conversation.title.toLowerCase().includes(needle),
    );
  }, [conversations, query]);

  const byId = useMemo(() => new Map(filtered.map((c) => [c.id, c])), [filtered]);

  const pinnedConversations = useMemo(
    () => org.pinnedIds.map((id) => byId.get(id)).filter((c): c is Conversation => Boolean(c)),
    [org.pinnedIds, byId],
  );

  const folderSections = useMemo(() => {
    return org.folders
      .map((folder) => {
        const items = filtered.filter((c) => org.folderByConversationId[c.id] === folder.id);
        return {
          folder,
          items: sortMode === 'alpha' ? sortAlpha(items) : items,
        };
      })
      .filter((section) => section.items.length > 0 || !query.trim());
  }, [org.folders, org.folderByConversationId, filtered, query, sortMode]);

  const unfiled = useMemo(() => {
    const pinned = new Set(org.pinnedIds);
    const items = filtered.filter((c) => !pinned.has(c.id) && !org.folderByConversationId[c.id]);
    return sortMode === 'alpha' ? sortAlpha(items) : items;
  }, [filtered, org.pinnedIds, org.folderByConversationId, sortMode]);

  const groups = useMemo(() => {
    if (sortMode === 'alpha') {
      return unfiled.length > 0 ? [{ label: 'A–Z', items: unfiled }] : [];
    }
    return groupConversations(unfiled);
  }, [unfiled, sortMode]);

  const chatCount = filtered.length;

  const listRows = useMemo<SidebarListRow[]>(() => {
    const rows: SidebarListRow[] = [];
    const pinnedItems =
      sortMode === 'alpha' ? sortAlpha(pinnedConversations) : pinnedConversations;
    if (pinnedItems.length > 0) {
      rows.push({ key: 'section-pinned', type: 'section', label: 'Pinned' });
      for (const conversation of pinnedItems) {
        rows.push({
          key: `conv-${conversation.id}`,
          type: 'conversation',
          conversation,
          showPin: true,
        });
      }
    }
    for (const { folder, items } of folderSections) {
      rows.push({
        key: `folder-${folder.id}`,
        type: 'folder-header',
        folderId: folder.id,
        folderName: folder.name,
        collapsed: folder.collapsed,
        count: items.length,
      });
      if (!folder.collapsed) {
        for (const conversation of items) {
          rows.push({
            key: `conv-${conversation.id}`,
            type: 'conversation',
            conversation,
          });
        }
      }
    }
    const empty =
      groups.length === 0 &&
      pinnedItems.length === 0 &&
      folderSections.every((section) => section.items.length === 0);
    if (empty) {
      rows.push({ key: 'empty', type: 'empty', searching: Boolean(query.trim()) });
    } else {
      for (const group of groups) {
        rows.push({ key: `section-${group.label}`, type: 'section', label: group.label });
        for (const conversation of group.items) {
          rows.push({
            key: `conv-${conversation.id}`,
            type: 'conversation',
            conversation,
          });
        }
      }
    }
    if (conversationsHasMore && !query.trim()) {
      rows.push({ key: 'load-more', type: 'load-more' });
    }
    return rows;
  }, [
    pinnedConversations,
    folderSections,
    groups,
    query,
    conversationsHasMore,
    sortMode,
  ]);

  useEffect(() => {
    const needle = query.trim();
    if (needle.length < 2) return;
    const timer = setTimeout(() => {
      void searchRemoteConversations(needle);
    }, 280);
    return () => clearTimeout(timer);
  }, [query, searchRemoteConversations]);

  const conversationIdsKey = useMemo(
    () => conversations.map((c) => c.id).sort().join(','),
    [conversations],
  );

  useEffect(() => {
    if (!org.ready) return;
    const pinnedAndFiled = [
      ...org.pinnedIds,
      ...Object.keys(org.folderByConversationId),
    ];
    // During Fast Refresh (or a rolling web deploy), an already-mounted
    // provider can briefly have the previous context shape.
    if (typeof ensureConversationsByIds === 'function') {
      void ensureConversationsByIds(pinnedAndFiled);
    }
    if (conversationsHasMore) return;
    org.pruneMissing(new Set(conversationIdsKey ? conversationIdsKey.split(',') : []));
    // Intentionally keyed by id list, not the whole org object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    conversationIdsKey,
    org.ready,
    org.pruneMissing,
    conversationsHasMore,
    ensureConversationsByIds,
    org.pinnedIds,
    org.folderByConversationId,
  ]);

  const handleEndReached = useCallback(() => {
    if (query.trim() || !conversationsHasMore) return;
    void loadMoreConversations();
  }, [query, conversationsHasMore, loadMoreConversations]);

  const accountName = userLabel(
    user?.email,
    typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null,
  );
  const accountSub = user?.email ?? 'Sheyon Ai';

  function closeIfOverlay() {
    onRequestClose?.();
  }

  function handleSelect(id: string) {
    setActiveConversation(id);
    onActivateConversation?.();
    closeIfOverlay();
  }

  function handleNewChat() {
    createConversation();
    onActivateConversation?.();
    closeIfOverlay();
  }

  function handleSettings() {
    closeIfOverlay();
    router.push('/settings');
  }

  function handleOpenLibrary() {
    onOpenLibrary?.();
    closeIfOverlay();
  }

  function confirmDelete(conversation: Conversation) {
    if (Platform.OS === 'web') {
      setPendingDelete(conversation);
      return;
    }
    Alert.alert('Delete chat', `Delete "${displayChatTitle(conversation.title)}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteConversation(conversation.id),
      },
    ]);
  }

  function handleDeleteConfirmed() {
    if (!pendingDelete) return;
    const conversationId = pendingDelete.id;
    setPendingDelete(null);
    deleteConversation(conversationId);
  }

  function submitFolder() {
    const name = folderDraft.trim();
    if (!name) return;
    if (renamingFolderId) {
      org.renameFolder(renamingFolderId, name);
      setRenamingFolderId(null);
      setFolderDraft('');
      setCreatingFolder(false);
      return;
    }
    if (org.createFolder(name)) {
      setFolderDraft('');
      setCreatingFolder(false);
    }
  }

  function cancelFolderComposer() {
    setCreatingFolder(false);
    setRenamingFolderId(null);
    setFolderDraft('');
  }

  function closeSheet() {
    setSheetMode(null);
    setSheetConversation(null);
    setRenameDraft('');
  }

  function openChatActions(conversation: Conversation) {
    setSheetConversation(conversation);
    setRenameDraft(displayChatTitle(conversation.title));
    setSheetMode('actions');
  }

  function openMoveSheet(conversation: Conversation) {
    setSheetConversation(conversation);
    setSheetMode('move');
  }

  function openRenameSheet(conversation: Conversation) {
    setSheetConversation(conversation);
    setRenameDraft(displayChatTitle(conversation.title));
    setSheetMode('rename');
  }

  function submitRename() {
    if (!sheetConversation) return;
    const next = renameDraft.trim();
    if (!next) return;
    renameConversation(sheetConversation.id, next);
    closeSheet();
  }

  function handleClearAll() {
    Alert.alert(
      'Clear all chats?',
      'This permanently deletes every conversation in this account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: () => {
            clearAllConversations();
            closeIfOverlay();
          },
        },
      ],
    );
  }

  function openFolderActions(folderId: string, folderName: string) {
    Alert.alert(folderName, undefined, [
      {
        text: 'Rename',
        onPress: () => {
          if (Platform.OS === 'ios' && typeof Alert.prompt === 'function') {
            Alert.prompt(
              'Rename folder',
              undefined,
              (value) => {
                if (value) org.renameFolder(folderId, value);
              },
              'plain-text',
              folderName,
            );
            return;
          }
          setRenamingFolderId(folderId);
          setFolderDraft(folderName);
          setCreatingFolder(true);
        },
      },
      {
        text: 'Delete folder',
        style: 'destructive',
        onPress: () => org.deleteFolder(folderId),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  if (isCollapsed) {
    return (
      <View
        style={[
          styles.collapsedRail,
          {
            backgroundColor: theme.drawerBackground,
            borderRightColor: theme.headerBorder,
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}>
        <BrandLogo size={28} rounded={8} />
        <RailButton
          label="Expand sidebar"
          onPress={onToggleCollapsed}
          icon={
            <SymbolView
              name={{ ios: 'sidebar.left', android: 'menu', web: 'menu' }}
              size={22}
              weight="semibold"
              tintColor={theme.text}
            />
          }
        />
        <RailButton
          label="New chat"
          onPress={handleNewChat}
          icon={
            <SymbolView
              name={{ ios: 'square.and.pencil', android: 'edit', web: 'edit' }}
              size={21}
              weight="semibold"
              tintColor={theme.text}
            />
          }
        />
        {onOpenLibrary ? (
          <RailButton
            label="Library"
            onPress={handleOpenLibrary}
            icon={
              <SymbolView
                name={{
                  ios: libraryActive ? 'photo.on.rectangle.fill' : 'photo.on.rectangle',
                  android: 'photo_library',
                  web: 'photo_library',
                }}
                size={21}
                weight="semibold"
                tintColor={libraryActive ? theme.accent : theme.textSecondary}
              />
            }
          />
        ) : null}
        <View style={styles.flex} />
        <RailButton
          label="Settings"
          onPress={handleSettings}
          icon={
            <View style={[styles.miniAvatar, { backgroundColor: theme.accentMuted }]}>
              <ThemedText style={[styles.miniAvatarLabel, { color: theme.accent }]}>
                {userInitial(accountName)}
              </ThemedText>
            </View>
          }
        />
      </View>
    );
  }

  function renderConversationRow(conversation: Conversation, opts?: { showPin?: boolean }) {
    const isActive = conversation.id === activeConversationId;
    const pinned = org.isPinned(conversation.id);
    const showActions = Platform.OS !== 'web' || hoveredId === conversation.id || isActive;
    const isHot = hoveredId === conversation.id || isActive;
    const when = relativeUpdatedAt(conversation.updatedAt);

    return (
      <View
        onPointerEnter={() => setHoveredId(conversation.id)}
        onPointerLeave={() =>
          setHoveredId((current) => (current === conversation.id ? null : current))
        }
        style={[
          styles.item,
          isMobileChrome && styles.itemMobile,
          isHot && {
            backgroundColor: isActive ? theme.accentMuted : theme.drawerItemActive,
          },
        ]}>
        {isActive ? (
          <View style={[styles.activeBar, { backgroundColor: theme.accent }]} />
        ) : null}
        <Pressable
          onPress={() => handleSelect(conversation.id)}
          onLongPress={() => openChatActions(conversation)}
          accessibilityRole="button"
          accessibilityLabel={conversation.title}
          style={({ pressed }) => [
            styles.itemMain,
            isMobileChrome && styles.itemMainMobile,
            pressed && styles.pressed,
          ]}>
          <View style={styles.itemTitleRow}>
            {opts?.showPin || pinned ? (
              <SymbolView
                name={{ ios: 'pin.fill', android: 'push_pin', web: 'push_pin' }}
                size={11}
                tintColor={theme.accent}
              />
            ) : null}
            <ThemedText
              type="small"
              numberOfLines={1}
              style={[
                styles.itemTitle,
                isMobileChrome && styles.itemTitleMobile,
                isActive && styles.itemTitleActive,
                isActive && { color: theme.accent },
              ]}>
              {displayChatTitle(conversation.title)}
            </ThemedText>
          </View>
          {when ? (
            <ThemedText themeColor="textSecondary" style={styles.itemMeta} numberOfLines={1}>
              {when}
            </ThemedText>
          ) : null}
        </Pressable>
        {showActions ? (
          <Pressable
            onPress={() => openChatActions(conversation)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Actions for ${displayChatTitle(conversation.title)}`}
            style={({ pressed }) => [
              styles.deleteHit,
              isMobileChrome && styles.deleteHitMobile,
              pressed && styles.pressed,
            ]}>
            <SymbolView
              name={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }}
              size={isMobileChrome ? 16 : 15}
              tintColor={theme.textSecondary}
            />
          </Pressable>
        ) : (
          <View style={styles.deleteHit} />
        )}
      </View>
    );
  }

  return (
    <View
      style={[
        isPersistent ? styles.persistent : styles.overlayPanel,
        {
          backgroundColor: theme.drawerBackground,
          borderRightColor: theme.headerBorder,
          paddingTop: isPersistent ? Math.max(insets.top, 10) : 0,
          paddingBottom: Math.max(insets.bottom, isMobileChrome ? 12 : 10),
        },
      ]}>
      <View
        style={[
          styles.heroBand,
          isMobileChrome && styles.heroBandMobile,
          { backgroundColor: theme.accentMuted, borderColor: theme.composerBorder },
        ]}>
        <View
          pointerEvents="none"
          style={[styles.heroOrb, { backgroundColor: theme.accent, opacity: 0.14 }]}
        />
        <View
          pointerEvents="none"
          style={[styles.heroOrbSmall, { borderColor: theme.accent }]}
        />
        <View style={[styles.brandRow, isMobileChrome && styles.brandRowMobile]}>
          <View style={styles.brandLeft}>
            <View
              style={[
                styles.logoFrame,
                {
                  backgroundColor: theme.composerBackground,
                  borderColor: theme.composerBorder,
                },
              ]}>
              <AssistantAvatar size={28} />
            </View>
            <View style={styles.brandText}>
              <ThemedText style={[styles.brandKicker, { color: theme.accent }]}>
                Studio
              </ThemedText>
              <View style={styles.brandTitleRow}>
                <ThemedText
                  style={[styles.brandName, isMobileChrome && styles.brandNameMobile, { color: theme.text }]}>
                  Sheyon
                </ThemedText>
                <View style={[styles.aiBadge, { backgroundColor: theme.text }]}>
                  <ThemedText style={[styles.aiBadgeLabel, { color: theme.background }]}>
                    Ai
                  </ThemedText>
                </View>
              </View>
            </View>
          </View>
          {isPersistent ? (
            <IconHit
              label="Collapse sidebar"
              onPress={onToggleCollapsed}
              icon={
                <SymbolView
                  name={{ ios: 'sidebar.left', android: 'menu_open', web: 'menu_open' }}
                  size={22}
                  weight="semibold"
                  tintColor={theme.textSecondary}
                />
              }
            />
          ) : (
            <IconHit
              label="Close menu"
              onPress={onRequestClose}
              icon={
                <View
                  style={[
                    styles.closeChip,
                    {
                      backgroundColor: theme.composerBackground,
                      borderColor: theme.composerBorder,
                    },
                  ]}>
                  <SymbolView
                    name={{ ios: 'xmark', android: 'close', web: 'close' }}
                    size={18}
                    weight="semibold"
                    tintColor={theme.textSecondary}
                  />
                </View>
              }
            />
          )}
        </View>
      </View>

      <View style={styles.navSection}>
        <Pressable
          onPress={handleNewChat}
          accessibilityRole="button"
          accessibilityLabel="New chat"
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            styles.newChat,
            isMobileChrome && styles.newChatMobile,
            {
              backgroundColor: theme.text,
              opacity: pressed ? 0.88 : hovered ? 0.94 : 1,
            },
          ]}>
          <View style={styles.newChatCopy}>
            <ThemedText style={styles.newChatEyebrow}>Start</ThemedText>
            <ThemedText style={styles.newChatLabel}>New conversation</ThemedText>
          </View>
          <View style={[styles.newChatGlyph, { backgroundColor: theme.accent }]}>
            <SymbolView
              name={{ ios: 'plus', android: 'add', web: 'add' }}
              size={20}
              weight="semibold"
              tintColor="#FFFFFF"
            />
          </View>
        </Pressable>

        <View style={styles.tileRow}>
          <Pressable
            onPress={() => {
              if (creatingFolder) {
                cancelFolderComposer();
                return;
              }
              setRenamingFolderId(null);
              setFolderDraft('');
              setCreatingFolder(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="New folder"
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
              styles.navTile,
              {
                backgroundColor:
                  hovered || pressed ? theme.drawerItemActive : theme.composerBackground,
                borderColor: theme.composerBorder,
              },
            ]}>
            <View style={[styles.navTileIcon, { backgroundColor: theme.accentMuted }]}>
              <SymbolView
                name={{
                  ios: 'folder.badge.plus',
                  android: 'create_new_folder',
                  web: 'create_new_folder',
                }}
                size={18}
                tintColor={theme.accent}
              />
            </View>
            <ThemedText style={[styles.navTileLabel, { color: theme.text }]}>Folder</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.navTileHint}>
              Organize
            </ThemedText>
          </Pressable>

          {onOpenLibrary ? (
            <Pressable
              onPress={handleOpenLibrary}
              accessibilityRole="button"
              accessibilityLabel="Open image library"
              accessibilityState={{ selected: libraryActive }}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                styles.navTile,
                {
                  backgroundColor: libraryActive
                    ? theme.accentMuted
                    : hovered || pressed
                      ? theme.drawerItemActive
                      : theme.composerBackground,
                  borderColor: libraryActive ? theme.accent : theme.composerBorder,
                },
              ]}>
              <View
                style={[
                  styles.navTileIcon,
                  {
                    backgroundColor: libraryActive ? theme.composerBackground : theme.accentMuted,
                  },
                ]}>
                <SymbolView
                  name={{
                    ios: libraryActive ? 'photo.on.rectangle.fill' : 'photo.on.rectangle',
                    android: 'photo_library',
                    web: 'photo_library',
                  }}
                  size={18}
                  tintColor={theme.accent}
                />
              </View>
              <ThemedText
                style={[
                  styles.navTileLabel,
                  { color: libraryActive ? theme.accent : theme.text },
                ]}>
                Library
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.navTileHint}>
                Images
              </ThemedText>
            </Pressable>
          ) : (
            <View style={styles.navTileSpacer} />
          )}
        </View>

        {creatingFolder ? (
          <View
            style={[
              styles.folderComposer,
              {
                backgroundColor: theme.composerBackground,
                borderColor: theme.accent,
              },
            ]}>
            <TextInput
              value={folderDraft}
              onChangeText={setFolderDraft}
              placeholder={renamingFolderId ? 'Rename folder' : 'Folder name'}
              placeholderTextColor={theme.textSecondary}
              autoFocus
              onSubmitEditing={submitFolder}
              style={[styles.folderInput, { color: theme.text }]}
            />
            <Pressable
              onPress={cancelFolderComposer}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Cancel folder"
              style={({ pressed }) => [styles.folderCancel, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                Cancel
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={submitFolder}
              disabled={!folderDraft.trim()}
              style={({ pressed }) => [
                styles.folderSave,
                {
                  backgroundColor: theme.accent,
                  opacity: !folderDraft.trim() ? 0.4 : pressed ? 0.85 : 1,
                },
              ]}>
              <ThemedText type="small" style={styles.folderSaveLabel}>
                {renamingFolderId ? 'Save' : 'Add'}
              </ThemedText>
            </Pressable>
          </View>
        ) : null}
      </View>

      <View
        style={[
          styles.searchWrap,
          {
            borderBottomColor: theme.composerBorder,
          },
        ]}>
        <SymbolView
          name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
          size={14}
          tintColor={theme.textSecondary}
        />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Find a thread"
          placeholderTextColor={theme.textSecondary}
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.searchInput, { color: theme.text }]}
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => setQuery('')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={({ pressed }) => [styles.clearSearch, pressed && styles.pressed]}>
            <SymbolView
              name={{ ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' }}
              size={15}
              tintColor={theme.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.listToolbar}>
        <View style={styles.listCountRow}>
          <View style={[styles.listCountDash, { backgroundColor: theme.accent }]} />
          <ThemedText style={[styles.listCount, { color: theme.text }]}>
            {chatCount === 0 ? 'Inbox' : chatCount === 1 ? '1 thread' : `${chatCount} threads`}
          </ThemedText>
        </View>
        <View
          style={[
            styles.sortGroup,
            { backgroundColor: theme.backgroundElement, borderColor: theme.composerBorder },
          ]}>
          <Pressable
            onPress={() => setSortMode('recent')}
            accessibilityRole="button"
            accessibilityState={{ selected: sortMode === 'recent' }}
            accessibilityLabel="Sort by recent"
            style={({ pressed }) => [
              styles.sortChip,
              sortMode === 'recent' && {
                backgroundColor: theme.composerBackground,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              style={[
                styles.sortChipLabel,
                { color: sortMode === 'recent' ? theme.text : theme.textSecondary },
              ]}>
              Recent
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={() => setSortMode('alpha')}
            accessibilityRole="button"
            accessibilityState={{ selected: sortMode === 'alpha' }}
            accessibilityLabel="Sort A to Z"
            style={({ pressed }) => [
              styles.sortChip,
              sortMode === 'alpha' && {
                backgroundColor: theme.composerBackground,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText
              style={[
                styles.sortChipLabel,
                { color: sortMode === 'alpha' ? theme.text : theme.textSecondary },
              ]}>
              A–Z
            </ThemedText>
          </Pressable>
        </View>
      </View>

      <FlatList
        style={styles.list}
        data={listRows}
        keyExtractor={(item) => item.key}
        initialNumToRender={18}
        maxToRenderPerBatch={12}
        windowSize={8}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.4}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={isMobileChrome ? styles.listContentMobile : undefined}
        renderItem={({ item }) => {
          if (item.type === 'section') {
            return (
              <View style={[styles.group, isMobileChrome && styles.groupMobile]}>
                <View style={styles.groupLabelRow}>
                  <View style={[styles.groupDash, { backgroundColor: theme.accent }]} />
                  <ThemedText
                    type="small"
                    style={[
                      styles.groupLabel,
                      isMobileChrome && styles.groupLabelMobile,
                      { color: theme.textSecondary },
                    ]}>
                    {item.label}
                  </ThemedText>
                </View>
              </View>
            );
          }
          if (item.type === 'folder-header') {
            return (
              <View style={[styles.group, isMobileChrome && styles.groupMobile]}>
                <Pressable
                  onPress={() => org.toggleFolderCollapsed(item.folderId)}
                  onLongPress={() => openFolderActions(item.folderId, item.folderName)}
                  style={styles.folderHeader}>
                  <SymbolView
                    name={{
                      ios: item.collapsed ? 'chevron.right' : 'chevron.down',
                      android: item.collapsed ? 'chevron_right' : 'expand_more',
                      web: item.collapsed ? 'chevron_right' : 'expand_more',
                    }}
                    size={12}
                    tintColor={theme.textSecondary}
                  />
                  <SymbolView
                    name={{ ios: 'folder.fill', android: 'folder', web: 'folder' }}
                    size={13}
                    tintColor={theme.accent}
                  />
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={[
                      styles.groupLabel,
                      styles.folderLabel,
                      isMobileChrome && styles.groupLabelMobile,
                    ]}
                    numberOfLines={1}>
                    {item.folderName}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.folderCount}>
                    {item.count}
                  </ThemedText>
                </Pressable>
              </View>
            );
          }
          if (item.type === 'empty') {
            return (
              <View style={styles.emptyState}>
                <View style={[styles.emptyIcon, { backgroundColor: theme.accentMuted }]}>
                  <SymbolView
                    name={{ ios: 'bubble.left.and.bubble.right', android: 'chat', web: 'chat' }}
                    size={18}
                    tintColor={theme.accent}
                  />
                </View>
                <ThemedText type="small" style={styles.emptyTitle}>
                  {item.searching ? 'No chats found' : 'No conversations yet'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.emptySub}>
                  {item.searching ? 'Try a different search' : 'Start a new chat to begin'}
                </ThemedText>
              </View>
            );
          }
          if (item.type === 'load-more') {
            return (
              <View style={styles.loadMoreRow}>
                {loadingMoreConversations ? (
                  <ActivityIndicator size="small" color={theme.textSecondary} />
                ) : (
                  <ThemedText type="small" themeColor="textSecondary">
                    Scroll for older chats
                  </ThemedText>
                )}
              </View>
            );
          }
          return renderConversationRow(item.conversation, { showPin: item.showPin });
        }}
      />

      <GoPremiumButton variant="sidebar" />

      <Pressable
        onPress={handleSettings}
        onLongPress={handleClearAll}
        accessibilityRole="button"
        accessibilityLabel="Open settings"
        accessibilityHint="Long press to clear all chats"
        onPointerEnter={() => setAccountHovered(true)}
        onPointerLeave={() => setAccountHovered(false)}
        style={({ pressed }) => [
          styles.accountDock,
          isMobileChrome && styles.accountDockMobile,
          {
            backgroundColor: theme.composerBackground,
            borderColor: theme.composerBorder,
            opacity: accountHovered || pressed ? 0.94 : 1,
          },
        ]}>
        <View
          style={[
            styles.accountAvatar,
            isMobileChrome && styles.accountAvatarMobile,
            { backgroundColor: theme.text },
          ]}>
          <ThemedText
            type="smallBold"
            style={{
              color: theme.composerBackground,
              fontSize: isMobileChrome ? 13 : 12,
              lineHeight: isMobileChrome ? 17 : 16,
            }}>
            {userInitial(accountName)}
          </ThemedText>
        </View>
        <View style={styles.accountText}>
          <ThemedText type="small" numberOfLines={1} style={styles.accountName}>
            {accountName}
          </ThemedText>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            numberOfLines={1}
            style={styles.accountSub}>
            {isMobileChrome ? 'Settings · hold to clear' : accountSub}
          </ThemedText>
        </View>
        <View style={[styles.accountGear, { backgroundColor: theme.backgroundElement }]}>
          <SymbolView
            name={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
            size={18}
            tintColor={theme.textSecondary}
          />
        </View>
      </Pressable>

      <Modal
        visible={sheetMode !== null && sheetConversation !== null}
        transparent
        animationType="fade"
        onRequestClose={closeSheet}>
        <View style={styles.sheetOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss"
            onPress={closeSheet}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.sheetCard,
              {
                backgroundColor: theme.composerBackground,
                borderColor: theme.composerBorder,
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}>
            <View style={[styles.sheetHandle, { backgroundColor: theme.backgroundSelected }]} />
            <ThemedText style={styles.sheetTitle} numberOfLines={2}>
              {sheetConversation
                ? displayChatTitle(sheetConversation.title)
                : 'Chat options'}
            </ThemedText>

            {sheetMode === 'actions' && sheetConversation ? (
              <View style={styles.sheetActions}>
                <Pressable
                  onPress={() => {
                    org.togglePin(sheetConversation.id);
                    closeSheet();
                  }}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    { backgroundColor: pressed ? theme.drawerItemActive : theme.backgroundElement },
                  ]}>
                  <SymbolView
                    name={{
                      ios: org.isPinned(sheetConversation.id) ? 'pin.slash' : 'pin',
                      android: 'push_pin',
                      web: 'push_pin',
                    }}
                    size={17}
                    tintColor={theme.text}
                  />
                  <ThemedText style={styles.sheetActionLabel}>
                    {org.isPinned(sheetConversation.id) ? 'Unpin chat' : 'Pin chat'}
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => openRenameSheet(sheetConversation)}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    { backgroundColor: pressed ? theme.drawerItemActive : theme.backgroundElement },
                  ]}>
                  <SymbolView
                    name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                    size={17}
                    tintColor={theme.text}
                  />
                  <ThemedText style={styles.sheetActionLabel}>Rename</ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => openMoveSheet(sheetConversation)}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    { backgroundColor: pressed ? theme.drawerItemActive : theme.backgroundElement },
                  ]}>
                  <SymbolView
                    name={{ ios: 'folder', android: 'folder', web: 'folder' }}
                    size={17}
                    tintColor={theme.text}
                  />
                  <ThemedText style={styles.sheetActionLabel}>Move to folder</ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const target = sheetConversation;
                    closeSheet();
                    confirmDelete(target);
                  }}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    { backgroundColor: pressed ? '#FEE2E2' : theme.backgroundElement },
                  ]}>
                  <SymbolView
                    name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                    size={17}
                    tintColor="#DC2626"
                  />
                  <ThemedText style={[styles.sheetActionLabel, { color: '#DC2626' }]}>
                    Delete
                  </ThemedText>
                </Pressable>
              </View>
            ) : null}

            {sheetMode === 'move' && sheetConversation ? (
              <ScrollView style={styles.sheetScroll} keyboardShouldPersistTaps="handled">
                {org.folders.length === 0 ? (
                  <ThemedText themeColor="textSecondary" style={styles.sheetEmpty}>
                    Create a folder first, then move chats into it.
                  </ThemedText>
                ) : (
                  org.folders.map((folder) => {
                    const active =
                      org.folderByConversationId[sheetConversation.id] === folder.id;
                    return (
                      <Pressable
                        key={folder.id}
                        onPress={() => {
                          org.moveToFolder(sheetConversation.id, folder.id);
                          closeSheet();
                        }}
                        style={({ pressed }) => [
                          styles.sheetAction,
                          {
                            backgroundColor: active
                              ? theme.accentMuted
                              : pressed
                                ? theme.drawerItemActive
                                : theme.backgroundElement,
                          },
                        ]}>
                        <SymbolView
                          name={{ ios: 'folder.fill', android: 'folder', web: 'folder' }}
                          size={17}
                          tintColor={active ? theme.accent : theme.text}
                        />
                        <ThemedText
                          style={[
                            styles.sheetActionLabel,
                            active && { color: theme.accent, fontWeight: '600' },
                          ]}>
                          {folder.name}
                        </ThemedText>
                      </Pressable>
                    );
                  })
                )}
                {org.folderByConversationId[sheetConversation.id] ? (
                  <Pressable
                    onPress={() => {
                      org.moveToFolder(sheetConversation.id, null);
                      closeSheet();
                    }}
                    style={({ pressed }) => [
                      styles.sheetAction,
                      {
                        backgroundColor: pressed
                          ? theme.drawerItemActive
                          : theme.backgroundElement,
                      },
                    ]}>
                    <SymbolView
                      name={{ ios: 'tray.and.arrow.up', android: 'outdent', web: 'outdent' }}
                      size={17}
                      tintColor={theme.text}
                    />
                    <ThemedText style={styles.sheetActionLabel}>Remove from folder</ThemedText>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setSheetMode('actions')}
                  style={({ pressed }) => [
                    styles.sheetAction,
                    { backgroundColor: pressed ? theme.drawerItemActive : 'transparent' },
                  ]}>
                  <ThemedText themeColor="textSecondary" style={styles.sheetActionLabel}>
                    Back
                  </ThemedText>
                </Pressable>
              </ScrollView>
            ) : null}

            {sheetMode === 'rename' && sheetConversation ? (
              <View style={styles.renameBlock}>
                <TextInput
                  value={renameDraft}
                  onChangeText={setRenameDraft}
                  autoFocus
                  placeholder="Chat title"
                  placeholderTextColor={theme.textSecondary}
                  onSubmitEditing={submitRename}
                  style={[
                    styles.renameInput,
                    {
                      color: theme.text,
                      borderColor: theme.composerBorder,
                      backgroundColor: theme.backgroundElement,
                    },
                  ]}
                />
                <View style={styles.renameActions}>
                  <Pressable
                    onPress={() => setSheetMode('actions')}
                    style={({ pressed }) => [
                      styles.renameBtn,
                      { backgroundColor: theme.backgroundElement },
                      pressed && styles.pressed,
                    ]}>
                    <ThemedText style={styles.renameBtnLabel}>Cancel</ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={submitRename}
                    disabled={!renameDraft.trim()}
                    style={({ pressed }) => [
                      styles.renameBtn,
                      {
                        backgroundColor: theme.accent,
                        opacity: !renameDraft.trim() ? 0.45 : pressed ? 0.88 : 1,
                      },
                    ]}>
                    <ThemedText style={[styles.renameBtnLabel, { color: '#FFFFFF' }]}>
                      Save
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={pendingDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDelete(null)}>
        <View style={styles.modalOverlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel deleting chat"
            onPress={() => setPendingDelete(null)}
            style={StyleSheet.absoluteFill}
          />
          <View
            accessibilityRole="alert"
            style={[
              styles.deleteModal,
              {
                backgroundColor: theme.background,
                borderColor: theme.headerBorder,
              },
            ]}>
            <View style={styles.deleteModalIcon}>
              <SymbolView
                name={{ ios: 'trash.fill', android: 'delete', web: 'delete' }}
                size={21}
                tintColor="#DC2626"
              />
            </View>
            <ThemedText style={styles.deleteModalTitle}>Delete this chat?</ThemedText>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.deleteModalMessage}>
              “{pendingDelete ? displayChatTitle(pendingDelete.title) : ''}” and its messages will
              be permanently deleted. This action cannot be undone.
            </ThemedText>
            <View style={styles.deleteModalActions}>
              <Pressable
                onPress={() => setPendingDelete(null)}
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.deleteModalButton,
                  {
                    backgroundColor:
                      hovered || pressed ? theme.backgroundSelected : theme.backgroundElement,
                    borderColor: theme.composerBorder,
                  },
                ]}>
                <ThemedText type="small" style={styles.deleteModalButtonLabel}>
                  Cancel
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={handleDeleteConfirmed}
                accessibilityRole="button"
                accessibilityLabel="Permanently delete chat"
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                  styles.deleteModalButton,
                  styles.deleteModalConfirm,
                  { opacity: pressed ? 0.82 : hovered ? 0.92 : 1 },
                ]}>
                <ThemedText type="small" style={styles.deleteModalConfirmLabel}>
                  Delete chat
                </ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function RailButton({
  label,
  onPress,
  icon,
}: {
  label: string;
  onPress?: () => void;
  icon: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.railButton,
        { backgroundColor: pressed ? theme.drawerItemActive : 'transparent' },
      ]}>
      {icon}
    </Pressable>
  );
}

function IconHit({
  label,
  onPress,
  icon,
}: {
  label: string;
  onPress?: () => void;
  icon: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.iconHit, pressed && styles.pressed]}>
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  persistent: {
    width: SIDEBAR_WIDTH,
    height: '100%',
    zIndex: 2,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    ...Platform.select({
      web: {
        flexShrink: 0,
        transitionProperty: 'width',
        transitionDuration: '180ms',
      },
    }),
  },
  overlayPanel: {
    flex: 1,
    paddingHorizontal: 16,
  },
  collapsedRail: {
    width: SIDEBAR_COLLAPSED_WIDTH,
    height: '100%',
    zIndex: 2,
    borderRightWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 6,
    ...Platform.select({
      web: { flexShrink: 0 },
    }),
  },
  heroBand: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroBandMobile: {
    borderRadius: 20,
    marginBottom: 16,
    paddingHorizontal: 12,
  },
  heroOrb: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    top: -48,
    right: -28,
  },
  heroOrbSmall: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    bottom: -18,
    left: 18,
    opacity: 0.35,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Platform.OS === 'web' ? 12 : 10,
    zIndex: 1,
  },
  brandRowMobile: {
    paddingVertical: 14,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    minWidth: 0,
    flex: 1,
  },
  logoFrame: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-4deg' }],
  },
  brandText: {
    minWidth: 0,
    gap: 1,
  },
  brandKicker: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandName: {
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.8,
    fontWeight: '700',
  },
  brandNameMobile: {
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.9,
    fontWeight: '700',
  },
  aiBadge: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  aiBadgeLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  closeChip: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navSection: {
    gap: 10,
    marginBottom: 12,
  },
  newChat: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 58,
    borderRadius: 16,
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 10,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  newChatMobile: {
    minHeight: 62,
    borderRadius: 18,
  },
  newChatCopy: {
    gap: 2,
    minWidth: 0,
    flex: 1,
  },
  newChatEyebrow: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  newChatLabel: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  newChatGlyph: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileRow: {
    flexDirection: 'row',
    gap: 8,
  },
  navTile: {
    flex: 1,
    minHeight: 88,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 6,
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  navTileSpacer: {
    flex: 1,
  },
  navTileIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTileLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  navTileHint: {
    fontSize: 11,
    lineHeight: 14,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    paddingVertical: 0,
    ...Platform.select({
      web: { outlineStyle: 'none' as unknown as undefined },
    }),
  },
  clearSearch: {
    padding: 2,
  },
  folderComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingLeft: 12,
    paddingRight: 6,
  },
  folderInput: {
    flex: 1,
    fontSize: 14,
    lineHeight: 18,
    paddingVertical: 8,
    ...Platform.select({
      web: { outlineStyle: 'none' as unknown as undefined },
    }),
  },
  folderCancel: {
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  folderSave: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  folderSaveLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContentMobile: {
    paddingBottom: Spacing.two,
  },
  loadMoreRow: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  emptyState: {
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    gap: 4,
  },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
  },
  emptySub: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  group: {
    marginBottom: 6,
  },
  groupMobile: {
    marginBottom: 8,
  },
  groupLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  groupLabelMobile: {
    fontSize: 10,
    letterSpacing: 0.7,
  },
  folderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    minHeight: 28,
  },
  folderLabel: {
    flex: 1,
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    textTransform: 'none',
    letterSpacing: 0,
    fontSize: 12,
  },
  folderCount: {
    fontSize: 11,
    lineHeight: 14,
    minWidth: 16,
    textAlign: 'right',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderRadius: 10,
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 6,
    gap: 4,
    overflow: 'hidden',
  },
  itemMobile: {
    minHeight: 52,
    borderRadius: 11,
    paddingLeft: 10,
    paddingRight: 4,
    marginBottom: 2,
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 2.5,
    borderRadius: 2,
  },
  itemMain: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    justifyContent: 'center',
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  itemMainMobile: {
    minHeight: 44,
    paddingLeft: 4,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  itemTitle: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
  },
  itemTitleMobile: {
    fontSize: 13.5,
    lineHeight: 18,
  },
  itemTitleActive: {
    fontWeight: '600',
  },
  itemMeta: {
    fontSize: 11,
    lineHeight: 14,
    marginTop: 1,
    paddingLeft: 1,
  },
  deleteHit: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  deleteHitMobile: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  listToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 8,
    gap: 8,
  },
  listCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
    flex: 1,
  },
  listCountDash: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
  },
  listCount: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sortGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
  },
  sortChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  sortChipLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  groupLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 6,
    paddingTop: 8,
    paddingBottom: 4,
  },
  groupDash: {
    width: 10,
    height: 2,
    borderRadius: 1,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(10, 10, 12, 0.45)',
  },
  sheetCard: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxHeight: '78%',
    ...Platform.select({
      web: {
        maxWidth: 420,
        alignSelf: 'center',
        width: '100%',
        borderRadius: 18,
        marginBottom: 24,
      },
    }),
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '700',
    letterSpacing: -0.3,
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  sheetActions: {
    gap: 8,
    paddingBottom: 4,
  },
  sheetScroll: {
    maxHeight: 320,
  },
  sheetAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 6,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  sheetActionLabel: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
  },
  sheetEmpty: {
    fontSize: 14,
    lineHeight: 20,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  renameBlock: {
    gap: 12,
    paddingBottom: 4,
  },
  renameInput: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 15,
    lineHeight: 20,
    ...Platform.select({
      web: { outlineStyle: 'none' as unknown as undefined },
    }),
  },
  renameActions: {
    flexDirection: 'row',
    gap: 8,
  },
  renameBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  renameBtnLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  deleteModal: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.18,
        shadowRadius: 30,
      },
      android: { elevation: 12 },
      web: { boxShadow: '0 16px 40px rgba(0, 0, 0, 0.18)' },
    }),
  },
  deleteModalIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    backgroundColor: '#FEE2E2',
  },
  deleteModalTitle: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  deleteModalMessage: {
    maxWidth: 340,
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
  },
  deleteModalActions: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 24,
  },
  deleteModalButton: {
    minWidth: 104,
    height: 40,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  deleteModalButtonLabel: {
    fontWeight: '600',
  },
  deleteModalConfirm: {
    minWidth: 120,
    borderWidth: 0,
    backgroundColor: '#DC2626',
  },
  deleteModalConfirmLabel: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  accountDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: { cursor: 'pointer' },
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
      },
      android: { elevation: 2 },
    }),
  },
  accountDockMobile: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 18,
    gap: 11,
  },
  accountAvatar: {
    width: 32,
    height: 32,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountAvatarMobile: {
    width: 36,
    height: 36,
    borderRadius: 12,
  },
  accountText: {
    flex: 1,
    minWidth: 0,
  },
  accountName: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  accountSub: {
    fontSize: 11,
    lineHeight: 14,
  },
  accountGear: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { cursor: 'pointer' },
    }),
  },
  miniAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  iconHit: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.72,
  },
});
