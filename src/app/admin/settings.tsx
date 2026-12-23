import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
  useWindowDimensions,
} from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';

import { AdminHeaderAction, AdminHeaderActions } from '@/components/admin/admin-header-action';
import { AdminListBody } from '@/components/admin/admin-list-body';
import { AdminPage } from '@/components/admin/admin-page';
import { AdminSettingRow } from '@/components/admin/admin-setting-row';
import { AdminSettingSection } from '@/components/admin/admin-setting-section';
import { AdminTextField } from '@/components/admin/admin-text-field';
import { ThemedText } from '@/components/themed-text';
import { adminCardChrome } from '@/constants/admin-theme';
import { useThemePreference } from '@/context/theme-preference-context';
import { useAdminTheme as useTheme } from '@/hooks/use-admin-theme';
import { adminNotify } from '@/lib/admin-notify';
import { LEARNING_LEVELS, type LearningLevel } from '@/lib/learning-level';
import { supabase } from '@/lib/supabase';
import type { ThemePreference } from '@/types/chat';

// ---- Types ---------------------------------------------------------------

type AppConfig = {
  maintenance_mode: boolean;
  default_learning_level: LearningLevel;
  feature_flags: {
    rag_enabled: boolean;
    vision_enabled: boolean;
    image_generation: boolean;
    research: boolean;
    mind_maps: boolean;
    presentations: boolean;
    kid_mode: boolean;
  };
  branding: {
    app_name: string;
    support_email: string;
    tagline: string;
  };
  pricing: {
    premium_monthly_usd: number;
    premium_yearly_usd: number;
    pro_monthly_usd: number;
    pro_yearly_usd: number;
  };
  limits: {
    free_daily_messages: number;
    premium_daily_messages: number;
    pro_daily_messages: number;
    max_upload_mb: number;
  };
};

type SectionId =
  | 'appearance'
  | 'branding'
  | 'pricing'
  | 'limits'
  | 'platform'
  | 'features'
  | 'learning';

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  description: string;
  symbol: SymbolViewProps['name'];
}[] = [
  {
    value: 'system',
    label: 'System',
    description: 'Match the device appearance setting.',
    symbol: { ios: 'circle.lefthalf.filled', android: 'contrast', web: 'contrast' },
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Bright slate surfaces for daytime use.',
    symbol: { ios: 'sun.max.fill', android: 'light_mode', web: 'light_mode' },
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Deep charcoal console for low-light work.',
    symbol: { ios: 'moon.fill', android: 'dark_mode', web: 'dark_mode' },
  },
];

const DEFAULT_CONFIG: AppConfig = {
  maintenance_mode: false,
  default_learning_level: 'general',
  feature_flags: {
    rag_enabled: true,
    vision_enabled: true,
    image_generation: true,
    research: true,
    mind_maps: true,
    presentations: true,
    kid_mode: true,
  },
  branding: {
    app_name: 'Sheyon Ai',
    support_email: 'support@sheyonai.app',
    tagline: 'Learn with Sheyon Ai',
  },
  pricing: {
    premium_monthly_usd: 9.99,
    premium_yearly_usd: 79,
    pro_monthly_usd: 19.99,
    pro_yearly_usd: 159,
  },
  limits: {
    free_daily_messages: 30,
    premium_daily_messages: 300,
    pro_daily_messages: 0,
    max_upload_mb: 25,
  },
};

const FEATURE_FLAG_ROWS: {
  key: keyof AppConfig['feature_flags'];
  label: string;
  description: string;
}[] = [
  {
    key: 'rag_enabled',
    label: 'RAG (document Q&A)',
    description: 'Let users upload documents and ask questions about them.',
  },
  {
    key: 'vision_enabled',
    label: 'Vision',
    description: 'Allow image attachments in chat conversations.',
  },
  {
    key: 'image_generation',
    label: 'Image generation',
    description: 'Enable the Images studio for generating pictures.',
  },
  {
    key: 'research',
    label: 'Research',
    description: 'Allow web, arXiv, and PubMed research search.',
  },
  {
    key: 'mind_maps',
    label: 'Mind maps',
    description: 'Allow Pro users to generate interactive mind maps.',
  },
  {
    key: 'presentations',
    label: 'Presentations',
    description: 'Allow Pro users to generate slide decks.',
  },
  {
    key: 'kid_mode',
    label: 'Kindergarten mode',
    description: 'Allow Premium users to use the kid learning level.',
  },
];

const NAV_ITEMS: {
  id: SectionId;
  label: string;
  hint: string;
  symbol: SymbolViewProps['name'];
}[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    hint: 'Light & dark',
    symbol: { ios: 'circle.lefthalf.filled', android: 'contrast', web: 'contrast' },
  },
  {
    id: 'branding',
    label: 'Branding',
    hint: 'Name & identity',
    symbol: { ios: 'paintbrush.fill', android: 'brush', web: 'brush' },
  },
  {
    id: 'pricing',
    label: 'Pricing',
    hint: 'Plan amounts',
    symbol: { ios: 'dollarsign.circle.fill', android: 'attach_money', web: 'attach_money' },
  },
  {
    id: 'limits',
    label: 'Limits',
    hint: 'Usage caps',
    symbol: { ios: 'gauge.with.dots.needle.67percent', android: 'speed', web: 'speed' },
  },
  {
    id: 'platform',
    label: 'Platform',
    hint: 'Availability',
    symbol: { ios: 'wrench.and.screwdriver.fill', android: 'build', web: 'build' },
  },
  {
    id: 'features',
    label: 'Features',
    hint: 'Product flags',
    symbol: { ios: 'flag.fill', android: 'flag', web: 'flag' },
  },
  {
    id: 'learning',
    label: 'Learning',
    hint: 'Default level',
    symbol: { ios: 'book.fill', android: 'menu_book', web: 'menu_book' },
  },
];

// ---- Data layer ----------------------------------------------------------

async function loadConfig(): Promise<AppConfig> {
  const { data, error } = await supabase.rpc('admin_get_config');
  if (error) throw error;
  const raw = data as Record<string, unknown>;
  const branding = (raw['branding'] as AppConfig['branding']) ?? DEFAULT_CONFIG.branding;
  const pricing = (raw['pricing'] as AppConfig['pricing']) ?? DEFAULT_CONFIG.pricing;
  const limits = (raw['limits'] as AppConfig['limits']) ?? DEFAULT_CONFIG.limits;
  return {
    maintenance_mode: Boolean(raw['maintenance_mode'] ?? false),
    default_learning_level: (raw['default_learning_level'] as LearningLevel) ?? 'general',
    feature_flags: {
      rag_enabled: Boolean((raw['feature_flags'] as any)?.rag_enabled ?? true),
      vision_enabled: Boolean((raw['feature_flags'] as any)?.vision_enabled ?? true),
      image_generation: Boolean((raw['feature_flags'] as any)?.image_generation ?? true),
      research: Boolean((raw['feature_flags'] as any)?.research ?? true),
      mind_maps: Boolean((raw['feature_flags'] as any)?.mind_maps ?? true),
      presentations: Boolean((raw['feature_flags'] as any)?.presentations ?? true),
      kid_mode: Boolean((raw['feature_flags'] as any)?.kid_mode ?? true),
    },
    branding: { ...DEFAULT_CONFIG.branding, ...branding },
    pricing: { ...DEFAULT_CONFIG.pricing, ...pricing },
    limits: { ...DEFAULT_CONFIG.limits, ...limits },
  };
}

async function saveConfigKey(key: string, value: unknown) {
  const { error } = await supabase.rpc('admin_set_config', {
    p_key: key,
    p_value: value as any,
  });
  if (error) throw error;
}

// ---- Overview strip ------------------------------------------------------

function OverviewStrip({
  config,
  flagsOn,
  flagsTotal,
  scheme,
}: {
  config: AppConfig;
  flagsOn: number;
  flagsTotal: number;
  scheme: 'light' | 'dark';
}) {
  const theme = useTheme();
  const live = !config.maintenance_mode;

  const cells = [
    { label: 'Application', value: config.branding.app_name, sub: config.branding.support_email },
    {
      label: 'Theme',
      value: scheme === 'dark' ? 'Dark' : 'Light',
      sub: 'Console appearance',
    },
    { label: 'Features', value: `${flagsOn} / ${flagsTotal}`, sub: 'Enabled flags' },
    {
      label: 'Status',
      value: live ? 'Live' : 'Maintenance',
      sub: live ? 'Serving traffic' : 'Banner active',
      tone: live ? theme.success : theme.danger,
    },
  ] as const;

  return (
    <Animated.View
      entering={FadeInDown.duration(280).easing(Easing.out(Easing.cubic))}
      style={[
        overviewStyles.card,
        adminCardChrome(theme),
        { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
      ]}>
      {cells.map((cell, i) => (
        <View
          key={cell.label}
          style={[
            overviewStyles.cell,
            i < cells.length - 1 && {
              borderRightWidth: StyleSheet.hairlineWidth,
              borderRightColor: theme.border,
            },
          ]}>
          <ThemedText style={overviewStyles.label} themeColor="textSecondary">
            {cell.label}
          </ThemedText>
          <ThemedText
            style={[overviewStyles.value, 'tone' in cell ? { color: cell.tone } : null]}
            numberOfLines={1}>
            {cell.value}
          </ThemedText>
          <ThemedText style={overviewStyles.sub} themeColor="textSecondary" numberOfLines={1}>
            {cell.sub}
          </ThemedText>
        </View>
      ))}
    </Animated.View>
  );
}

const overviewStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    overflow: 'hidden',
  },
  cell: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: Platform.OS === 'web' ? 160 : '45%',
    paddingHorizontal: 18,
    paddingVertical: 16,
    gap: 4,
    minWidth: 140,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  value: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.4,
    lineHeight: 24,
  },
  sub: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
});

// ---- Side nav ------------------------------------------------------------

function SettingsNav({
  active,
  onSelect,
  horizontal,
}: {
  active: SectionId;
  onSelect: (id: SectionId) => void;
  horizontal?: boolean;
}) {
  const theme = useTheme();

  return (
    <View
      style={[
        navStyles.wrap,
        horizontal && navStyles.wrapHorizontal,
        !horizontal && [
          navStyles.wrapVertical,
          adminCardChrome(theme),
          { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12 },
        ],
      ]}>
      {!horizontal ? (
        <ThemedText style={navStyles.heading} themeColor="textSecondary">
          Sections
        </ThemedText>
      ) : null}
      <View style={[navStyles.list, horizontal && navStyles.listHorizontal]}>
        {NAV_ITEMS.map((item) => {
          const selected = active === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => onSelect(item.id)}
              style={({ pressed }) => [
                navStyles.item,
                horizontal && navStyles.itemHorizontal,
                {
                  backgroundColor: selected ? theme.accentMuted : 'transparent',
                  borderColor: selected ? `${theme.accent}33` : 'transparent',
                },
                !horizontal &&
                  selected && {
                    borderLeftWidth: 2,
                    borderLeftColor: theme.accent,
                    paddingLeft: 10,
                  },
                pressed && { opacity: 0.8 },
              ]}>
              <SymbolView
                name={item.symbol}
                size={15}
                tintColor={selected ? theme.accent : theme.textSecondary}
              />
              <View style={navStyles.itemText}>
                <ThemedText
                  style={[
                    navStyles.itemLabel,
                    { color: selected ? theme.accent : theme.text },
                  ]}
                  numberOfLines={1}>
                  {item.label}
                </ThemedText>
                {!horizontal ? (
                  <ThemedText style={navStyles.itemHint} themeColor="textSecondary" numberOfLines={1}>
                    {item.hint}
                  </ThemedText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const navStyles = StyleSheet.create({
  wrap: {},
  wrapVertical: {
    padding: 10,
    gap: 6,
    width: 220,
    flexShrink: 0,
  },
  wrapHorizontal: {
    width: '100%',
  },
  heading: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 6,
  },
  list: {
    gap: 2,
  },
  listHorizontal: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  itemHorizontal: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  itemText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  itemLabel: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  itemHint: {
    fontSize: 11,
    fontWeight: '500',
  },
});

// ---- Field grid helper ---------------------------------------------------

function FieldGrid({ children }: { children: ReactNode }) {
  return <View style={fieldGridStyles.grid}>{children}</View>;
}

function FieldCell({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <View style={fieldGridStyles.cell}>
      <ThemedText style={fieldGridStyles.label}>{label}</ThemedText>
      {description ? (
        <ThemedText style={fieldGridStyles.desc} themeColor="textSecondary">
          {description}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

const fieldGridStyles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 18,
    gap: 16,
  },
  cell: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: Platform.OS === 'web' ? 200 : '100%',
    minWidth: Platform.OS === 'web' ? 180 : undefined,
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  desc: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: -4,
  },
});

// ---- Main screen ---------------------------------------------------------

export default function AdminSettingsScreen() {
  const theme = useTheme();
  const { preference, setPreference, resolvedScheme } = useThemePreference();
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 960;

  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [section, setSection] = useState<SectionId>('appearance');
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const configRef = useRef(config);
  configRef.current = config;

  const flagsOn = useMemo(
    () => Object.values(config.feature_flags).filter(Boolean).length,
    [config.feature_flags],
  );
  const flagsTotal = FEATURE_FLAG_ROWS.length;
  const activeNav = NAV_ITEMS.find((n) => n.id === section)!;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cfg = await loadConfig();
      setConfig(cfg);
    } catch (e: unknown) {
      console.error('Settings load error:', e);
      adminNotify('Load failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    };
  }, []);

  function flashSaved() {
    setSaveStatus('saved');
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaveStatus('idle'), 1600);
  }

  async function setSetting(key: string, value: unknown, localUpdater?: () => void) {
    setSaving(key);
    setSaveStatus('saving');
    try {
      await saveConfigKey(key, value);
      localUpdater?.();
      flashSaved();
    } catch (e: unknown) {
      setSaveStatus('idle');
      adminNotify('Save failed', e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setSaving(null);
    }
  }

  function saveBranding() {
    void setSetting('branding', configRef.current.branding);
  }

  function savePricing() {
    void setSetting('pricing', configRef.current.pricing);
  }

  function saveLimits() {
    void setSetting('limits', configRef.current.limits);
  }

  async function toggleMaintenance(val: boolean) {
    await setSetting('maintenance_mode', val, () =>
      setConfig((c) => ({ ...c, maintenance_mode: val })),
    );
  }

  async function toggleFeatureFlag(
    flag: keyof AppConfig['feature_flags'],
    val: boolean,
  ) {
    const newFlags = { ...config.feature_flags, [flag]: val };
    await setSetting('feature_flags', newFlags, () =>
      setConfig((c) => ({ ...c, feature_flags: newFlags })),
    );
  }

  async function setLearningLevel(level: LearningLevel) {
    await setSetting('default_learning_level', level, () =>
      setConfig((c) => ({ ...c, default_learning_level: level })),
    );
  }

  const levelLabel =
    LEARNING_LEVELS.find((l) => l.id === config.default_learning_level)?.label ?? 'General';

  function renderSection() {
    switch (section) {
      case 'appearance':
        return (
          <AdminSettingSection
            title="Appearance"
            description={`Console theme is ${resolvedScheme}. Applies across admin and the consumer app.`}
            symbol={activeNav.symbol}
            delayMs={40}>
            <View style={styles.themeList}>
              {THEME_OPTIONS.map((option) => {
                const selected = preference === option.value;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setPreference(option.value)}
                    style={({ pressed }) => [
                      styles.themeCard,
                      {
                        borderColor: selected ? theme.accent : theme.border,
                        backgroundColor: selected ? theme.accentMuted : theme.backgroundElement,
                      },
                      pressed && { opacity: 0.85 },
                    ]}>
                    <View
                      style={[
                        styles.themeIcon,
                        {
                          backgroundColor: selected ? theme.accent : theme.surface,
                          borderColor: selected ? theme.accent : theme.border,
                        },
                      ]}>
                      <SymbolView
                        name={option.symbol}
                        size={16}
                        tintColor={selected ? '#fff' : theme.textSecondary}
                      />
                    </View>
                    <View style={styles.themeText}>
                      <ThemedText
                        style={[styles.themeLabel, selected && { color: theme.accent }]}>
                        {option.label}
                      </ThemedText>
                      <ThemedText style={styles.themeDesc} themeColor="textSecondary">
                        {option.description}
                      </ThemedText>
                    </View>
                    {selected ? (
                      <SymbolView
                        name={{
                          ios: 'checkmark.circle.fill',
                          android: 'check_circle',
                          web: 'check_circle',
                        }}
                        size={18}
                        tintColor={theme.accent}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </AdminSettingSection>
        );

      case 'branding':
        return (
          <AdminSettingSection
            title="Branding"
            description="Identity shown across the admin console and product copy."
            symbol={activeNav.symbol}
            delayMs={40}>
            <AdminSettingRow
              label="App name"
              description="Displayed in the console header and product copy."
              variant="stack">
              <AdminTextField
                value={config.branding.app_name}
                onChangeText={(v) => {
                  const next = {
                    ...configRef.current,
                    branding: { ...configRef.current.branding, app_name: v },
                  };
                  configRef.current = next;
                  setConfig(next);
                }}
                onBlur={saveBranding}
              />
            </AdminSettingRow>
            <AdminSettingRow
              label="Support email"
              description="Public address for account and product support."
              variant="stack">
              <AdminTextField
                autoCapitalize="none"
                keyboardType="email-address"
                value={config.branding.support_email}
                onChangeText={(v) => {
                  const next = {
                    ...configRef.current,
                    branding: { ...configRef.current.branding, support_email: v },
                  };
                  configRef.current = next;
                  setConfig(next);
                }}
                onBlur={saveBranding}
              />
            </AdminSettingRow>
            <AdminSettingRow
              label="Tagline"
              description="Short line used in marketing and empty states."
              variant="stack"
              last>
              <AdminTextField
                value={config.branding.tagline}
                onChangeText={(v) => {
                  const next = {
                    ...configRef.current,
                    branding: { ...configRef.current.branding, tagline: v },
                  };
                  configRef.current = next;
                  setConfig(next);
                }}
                onBlur={saveBranding}
              />
            </AdminSettingRow>
          </AdminSettingSection>
        );

      case 'pricing':
        return (
          <AdminSettingSection
            title="Pricing"
            description="Subscription amounts charged to end users in USD."
            symbol={activeNav.symbol}
            delayMs={40}>
            <FieldGrid>
              {(
                [
                  ['premium_monthly_usd', 'Premium monthly'],
                  ['premium_yearly_usd', 'Premium yearly'],
                  ['pro_monthly_usd', 'Pro monthly'],
                  ['pro_yearly_usd', 'Pro yearly'],
                ] as const
              ).map(([key, label]) => (
                <FieldCell key={key} label={label}>
                  <AdminTextField
                    prefix="$"
                    keyboardType="decimal-pad"
                    value={String(config.pricing[key])}
                    onChangeText={(v) => {
                      const next = {
                        ...configRef.current,
                        pricing: {
                          ...configRef.current.pricing,
                          [key]: Number(v) || 0,
                        },
                      };
                      configRef.current = next;
                      setConfig(next);
                    }}
                    onBlur={savePricing}
                  />
                </FieldCell>
              ))}
            </FieldGrid>
          </AdminSettingSection>
        );

      case 'limits':
        return (
          <AdminSettingSection
            title="Limits"
            description="Usage caps applied per plan. Use 0 for unlimited where noted."
            symbol={activeNav.symbol}
            delayMs={40}>
            <FieldGrid>
              {(
                [
                  ['free_daily_messages', 'Free daily messages', undefined],
                  ['premium_daily_messages', 'Premium daily messages', undefined],
                  ['pro_daily_messages', 'Pro daily messages', '0 = unlimited'],
                  ['max_upload_mb', 'Max upload size', 'MB'],
                ] as const
              ).map(([key, label, hint]) => (
                <FieldCell
                  key={key}
                  label={label}
                  description={hint === '0 = unlimited' ? hint : undefined}>
                  <AdminTextField
                    suffix={hint === 'MB' ? 'MB' : undefined}
                    keyboardType="number-pad"
                    value={String(config.limits[key])}
                    onChangeText={(v) => {
                      const next = {
                        ...configRef.current,
                        limits: {
                          ...configRef.current.limits,
                          [key]: Number(v) || 0,
                        },
                      };
                      configRef.current = next;
                      setConfig(next);
                    }}
                    onBlur={saveLimits}
                  />
                </FieldCell>
              ))}
            </FieldGrid>
          </AdminSettingSection>
        );

      case 'platform':
        return (
          <AdminSettingSection
            title="Platform"
            description="Global availability controls for the live product."
            symbol={activeNav.symbol}
            delayMs={40}>
            <AdminSettingRow
              label="Maintenance mode"
              description="Shows a maintenance banner app-wide. Admins can still sign in."
              danger={config.maintenance_mode}
              last>
              {saving === 'maintenance_mode' ? (
                <ActivityIndicator color={theme.accent} />
              ) : (
                <Switch
                  value={config.maintenance_mode}
                  onValueChange={toggleMaintenance}
                  trackColor={{ true: theme.danger, false: theme.backgroundSelected }}
                />
              )}
            </AdminSettingRow>
          </AdminSettingSection>
        );

      case 'features':
        return (
          <AdminSettingSection
            title="Feature flags"
            description="Toggle product capabilities without shipping a new build."
            symbol={activeNav.symbol}
            delayMs={40}>
            {FEATURE_FLAG_ROWS.map((row, index) => (
              <AdminSettingRow
                key={row.key}
                label={row.label}
                description={row.description}
                last={index === FEATURE_FLAG_ROWS.length - 1}>
                {saving === 'feature_flags' ? (
                  <ActivityIndicator color={theme.accent} />
                ) : (
                  <Switch
                    value={config.feature_flags[row.key]}
                    onValueChange={(v) => toggleFeatureFlag(row.key, v)}
                    trackColor={{ true: theme.accent, false: theme.backgroundSelected }}
                  />
                )}
              </AdminSettingRow>
            ))}
          </AdminSettingSection>
        );

      case 'learning':
        return (
          <AdminSettingSection
            title="Default learning level"
            description={`Currently ${levelLabel}. Applied for users who have not chosen a level.`}
            symbol={activeNav.symbol}
            delayMs={40}>
            <View style={styles.levelList}>
              {LEARNING_LEVELS.map((level) => {
                const selected = config.default_learning_level === level.id;
                return (
                  <Pressable
                    key={level.id}
                    onPress={() => setLearningLevel(level.id)}
                    style={({ pressed }) => [
                      styles.levelCard,
                      {
                        borderColor: selected ? theme.accent : theme.border,
                        backgroundColor: selected ? theme.accentMuted : theme.backgroundElement,
                      },
                      pressed && { opacity: 0.85 },
                    ]}>
                    <View
                      style={[
                        styles.levelRadio,
                        {
                          borderColor: selected ? theme.accent : theme.borderStrong,
                          backgroundColor: selected ? theme.accent : 'transparent',
                        },
                      ]}>
                      {selected ? <View style={styles.levelRadioDot} /> : null}
                    </View>
                    <View style={styles.levelText}>
                      <ThemedText style={styles.levelLabel}>{level.label}</ThemedText>
                      <ThemedText style={styles.levelCaption} themeColor="textSecondary">
                        {level.caption}
                      </ThemedText>
                    </View>
                    {selected && saving === 'default_learning_level' ? (
                      <ActivityIndicator size="small" color={theme.accent} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </AdminSettingSection>
        );
    }
  }

  return (
    <AdminPage
      title="Platform Settings"
      subtitle={
        loading
          ? 'Branding, pricing, limits and system configuration'
          : `${config.branding.app_name} · ${resolvedScheme} theme · ${flagsOn}/${flagsTotal} features on`
      }
      actions={
        <AdminHeaderActions>
          {saveStatus === 'saving' ? (
            <View style={[styles.statusChip, { borderColor: theme.headerBorder }]}>
              <ActivityIndicator size="small" color={theme.accent} />
              <ThemedText style={styles.statusText} themeColor="textSecondary">
                Saving…
              </ThemedText>
            </View>
          ) : saveStatus === 'saved' ? (
            <View
              style={[
                styles.statusChip,
                { borderColor: theme.accent, backgroundColor: theme.accentMuted },
              ]}>
              <SymbolView
                name={{
                  ios: 'checkmark.circle.fill',
                  android: 'check_circle',
                  web: 'check_circle',
                }}
                size={14}
                tintColor={theme.success}
              />
              <ThemedText style={[styles.statusText, { color: theme.success }]}>Saved</ThemedText>
            </View>
          ) : null}
          <AdminHeaderAction
            label="Refresh"
            onPress={() => void load()}
            symbol={{ ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' }}
          />
        </AdminHeaderActions>
      }>
      <AdminListBody>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={theme.accent} />
              <ThemedText themeColor="textSecondary" style={{ marginTop: 8 }}>
                Loading settings…
              </ThemedText>
            </View>
          ) : (
            <View style={styles.stack}>
              <OverviewStrip
                config={config}
                flagsOn={flagsOn}
                flagsTotal={flagsTotal}
                scheme={resolvedScheme}
              />

              <View style={[styles.workspace, wide && styles.workspaceWide]}>
                <SettingsNav
                  active={section}
                  onSelect={setSection}
                  horizontal={!wide}
                />
                <View style={styles.panel}>{renderSection()}</View>
              </View>
            </View>
          )}
        </ScrollView>
      </AdminListBody>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  content: {
    flexGrow: 1,
    paddingBottom: 56,
  },
  stack: {
    gap: 16,
  },
  workspace: {
    gap: 14,
  },
  workspaceWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  panel: {
    flex: 1,
    minWidth: 0,
  },
  center: {
    paddingVertical: 72,
    alignItems: 'center',
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  themeList: {
    padding: 14,
    gap: 8,
  },
  themeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  themeIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  themeText: { flex: 1, gap: 2, minWidth: 0 },
  themeLabel: { fontSize: 14, fontWeight: '600', letterSpacing: -0.15 },
  themeDesc: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  levelList: {
    padding: 14,
    gap: 8,
  },
  levelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    ...Platform.select({ web: { cursor: 'pointer' } }),
  },
  levelRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  levelRadioDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#fff',
  },
  levelText: { flex: 1, gap: 2, minWidth: 0 },
  levelLabel: { fontSize: 14, fontWeight: '600', letterSpacing: -0.15 },
  levelCaption: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
});
