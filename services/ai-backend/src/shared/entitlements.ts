import type { SupabaseClient } from '@supabase/supabase-js';

export type EntitlementFeature =
  | 'general_chat'
  | 'subject_tutors'
  | 'vision'
  | 'image_generation'
  | 'research'
  | 'rag'
  | 'personal_tutor'
  | 'kid_mode'
  | 'mind_maps'
  | 'presentations'
  | 'coding';

export type Entitlements = {
  user_id: string;
  plan: 'free' | 'premium' | 'pro';
  status: string;
  source: 'stripe' | 'admin' | null;
  role: string;
  is_admin: boolean;
  is_disabled: boolean;
  maintenance_mode: boolean;
  feature_flags: Record<string, boolean>;
  features: Record<EntitlementFeature, boolean>;
};

const FEATURE_LABEL: Record<EntitlementFeature, string> = {
  general_chat: 'chat',
  subject_tutors: 'subject tutors',
  vision: 'Vision',
  image_generation: 'image generation',
  research: 'Research',
  rag: 'document Q&A',
  personal_tutor: 'Personal Tutor',
  kid_mode: 'Kindergarten mode',
  mind_maps: 'mind maps',
  presentations: 'presentations',
  coding: 'the coding workspace',
};

const UPGRADE_HINT: Partial<Record<EntitlementFeature, string>> = {
  subject_tutors: 'Upgrade to Premium to use subject tutors.',
  vision: 'Upgrade to Premium to use Vision.',
  image_generation: 'Upgrade to Premium to generate images.',
  research: 'Upgrade to Premium to use Research.',
  rag: 'Upgrade to Premium to ask questions about documents.',
  personal_tutor: 'Upgrade to Premium to use Personal Tutor.',
  kid_mode: 'Upgrade to Premium to use Kindergarten mode.',
  mind_maps: 'Upgrade to Pro to generate mind maps.',
  presentations: 'Upgrade to Pro to generate presentations.',
  coding: 'Upgrade to Pro to use the coding workspace.',
};

export class EntitlementError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 402, code = 'upgrade_required') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function loadEntitlements(
  admin: SupabaseClient,
  userId: string,
): Promise<Entitlements> {
  const { data, error } = await admin.rpc('get_entitlements_for', {
    p_user_id: userId,
  });
  if (error) {
    throw new EntitlementError('Could not load plan entitlements.', 500, 'entitlements_error');
  }
  const raw = (data ?? {}) as Partial<Entitlements>;
  const features = (raw.features ?? {}) as Record<string, boolean>;
  return {
    user_id: userId,
    plan: raw.plan === 'premium' || raw.plan === 'pro' ? raw.plan : 'free',
    status: raw.status ?? 'none',
    source: raw.source === 'stripe' || raw.source === 'admin' ? raw.source : null,
    role: raw.role ?? 'student',
    is_admin: Boolean(raw.is_admin),
    is_disabled: Boolean(raw.is_disabled),
    maintenance_mode: Boolean(raw.maintenance_mode),
    feature_flags: (raw.feature_flags ?? {}) as Record<string, boolean>,
    features: {
      general_chat: Boolean(features.general_chat ?? true),
      subject_tutors: Boolean(features.subject_tutors),
      vision: Boolean(features.vision),
      image_generation: Boolean(features.image_generation),
      research: Boolean(features.research),
      rag: Boolean(features.rag),
      personal_tutor: Boolean(features.personal_tutor),
      kid_mode: Boolean(features.kid_mode),
      mind_maps: Boolean(features.mind_maps),
      presentations: Boolean(features.presentations),
      coding: Boolean(features.coding),
    },
  };
}

export function requireFeature(entitlements: Entitlements, feature: EntitlementFeature) {
  if (entitlements.is_disabled) {
    throw new EntitlementError(
      'This account has been disabled. Contact an administrator.',
      403,
      'account_disabled',
    );
  }
  if (entitlements.maintenance_mode && !entitlements.is_admin) {
    throw new EntitlementError(
      'Sheyon Ai is in maintenance mode. Please try again later.',
      503,
      'maintenance',
    );
  }
  if (entitlements.features[feature]) return;
  throw new EntitlementError(
    UPGRADE_HINT[feature] ?? `Upgrade your plan to use ${FEATURE_LABEL[feature]}.`,
    402,
    'upgrade_required',
  );
}

export function chatFeatureForRequest(input: {
  subject?: string;
  mindMap?: boolean;
  presentation?: boolean;
  kindergartenMode?: string;
}): EntitlementFeature {
  if (input.mindMap) return 'mind_maps';
  if (input.presentation) return 'presentations';
  if (input.kindergartenMode) return 'kid_mode';
  if (input.subject === 'coding') return 'coding';
  if (input.subject === 'personal') return 'personal_tutor';
  if (input.subject) return 'subject_tutors';
  return 'general_chat';
}
