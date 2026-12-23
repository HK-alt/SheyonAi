import type {
  AnnouncementAudience,
  AppPlan,
  BillingPeriod,
  EntitlementFeature,
  SubscriptionSource,
} from '@/types/database';

export type { EntitlementFeature };

export type AppAnnouncement = {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

export type FeatureMap = Record<EntitlementFeature, boolean>;

export type Entitlements = {
  user_id: string | null;
  plan: AppPlan;
  status: string;
  source: SubscriptionSource | null;
  billing_period: BillingPeriod | null;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  role: string;
  is_admin: boolean;
  is_disabled: boolean;
  maintenance_mode: boolean;
  feature_flags: Record<string, boolean>;
  announcements: AppAnnouncement[];
  features: FeatureMap;
};

const ALL_FEATURES: EntitlementFeature[] = [
  'general_chat',
  'subject_tutors',
  'vision',
  'image_generation',
  'research',
  'rag',
  'personal_tutor',
  'kid_mode',
  'mind_maps',
  'presentations',
  'coding',
];

export const FEATURE_COPY: Record<EntitlementFeature, { title: string; message: string }> = {
  general_chat: { title: 'Chat', message: 'Sign in to chat with Sheyon Ai.' },
  subject_tutors: {
    title: 'Subject tutors',
    message: 'Upgrade to Premium to use subject tutors.',
  },
  vision: {
    title: 'Vision',
    message: 'Upgrade to Premium to use Vision homework help.',
  },
  image_generation: {
    title: 'Image generation',
    message: 'Upgrade to Premium to generate images.',
  },
  research: {
    title: 'Research',
    message: 'Upgrade to Premium to use Research libraries.',
  },
  rag: {
    title: 'Document Q&A',
    message: 'Upgrade to Premium to ask questions about your documents.',
  },
  personal_tutor: {
    title: 'Personal Tutor',
    message: 'Upgrade to Premium to use the Personal Tutor toolkit.',
  },
  kid_mode: {
    title: 'Kindergarten',
    message: 'Upgrade to Premium to use Kindergarten mode.',
  },
  mind_maps: {
    title: 'Mind maps',
    message: 'Upgrade to Pro to generate mind maps.',
  },
  presentations: {
    title: 'Presentations',
    message: 'Upgrade to Pro to generate presentations.',
  },
  coding: {
    title: 'Coding workspace',
    message: 'Upgrade to Pro to use the coding workspace.',
  },
};

export function openEntitlements(): Entitlements {
  const features = Object.fromEntries(ALL_FEATURES.map((f) => [f, true])) as FeatureMap;
  return {
    user_id: null,
    plan: 'pro',
    status: 'none',
    source: null,
    billing_period: null,
    current_period_end: null,
    stripe_customer_id: null,
    role: 'student',
    is_admin: false,
    is_disabled: false,
    maintenance_mode: false,
    feature_flags: {},
    announcements: [],
    features,
  };
}

export function parseEntitlements(raw: unknown): Entitlements {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawFeatures = (data.features ?? {}) as Record<string, unknown>;
  const features = Object.fromEntries(
    ALL_FEATURES.map((f) => [f, Boolean(rawFeatures[f])]),
  ) as FeatureMap;
  const announcements = Array.isArray(data.announcements)
    ? (data.announcements as AppAnnouncement[])
    : [];
  return {
    user_id: typeof data.user_id === 'string' ? data.user_id : null,
    plan: data.plan === 'premium' || data.plan === 'pro' ? data.plan : 'free',
    status: typeof data.status === 'string' ? data.status : 'none',
    source: data.source === 'stripe' || data.source === 'admin' ? data.source : null,
    billing_period:
      data.billing_period === 'monthly' || data.billing_period === 'yearly'
        ? data.billing_period
        : null,
    current_period_end:
      typeof data.current_period_end === 'string' ? data.current_period_end : null,
    stripe_customer_id:
      typeof data.stripe_customer_id === 'string' ? data.stripe_customer_id : null,
    role: typeof data.role === 'string' ? data.role : 'student',
    is_admin: Boolean(data.is_admin),
    is_disabled: Boolean(data.is_disabled),
    maintenance_mode: Boolean(data.maintenance_mode),
    feature_flags: (data.feature_flags ?? {}) as Record<string, boolean>,
    announcements,
    features,
  };
}

export function featureForSubject(subject?: string | null): EntitlementFeature | null {
  if (!subject) return null;
  if (subject === 'coding') return 'coding';
  if (subject === 'personal') return 'personal_tutor';
  return 'subject_tutors';
}

export function canUseFeature(entitlements: Entitlements, feature: EntitlementFeature): boolean {
  return Boolean(entitlements.features[feature]);
}
