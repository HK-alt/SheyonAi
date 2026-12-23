import type { EntitlementFeature } from '@/lib/entitlements';

type UpgradePromptHandler = (feature: EntitlementFeature | null) => void;

const PRO_FEATURES: EntitlementFeature[] = ['mind_maps', 'presentations', 'coding'];

let handler: UpgradePromptHandler | null = null;

/** Registered by `UpgradePromptHost` so callers can open the modal imperatively. */
export function setUpgradePromptHandler(next: UpgradePromptHandler | null) {
  handler = next;
}

export function isProFeature(feature: EntitlementFeature): boolean {
  return PRO_FEATURES.includes(feature);
}

/** Primary CTA label for locked-feature upgrade prompts. */
export function upgradeCtaLabel(feature: EntitlementFeature): string {
  return isProFeature(feature) ? 'Go Pro' : 'Go Premium';
}

/** Show the professional Cancel / upgrade dialog for a locked feature. */
export function promptUpgrade(feature: EntitlementFeature) {
  if (handler) {
    handler(feature);
    return;
  }
  // Host not mounted yet — no-op rather than falling back to system alerts.
  if (__DEV__) {
    console.warn('[promptUpgrade] UpgradePromptHost is not mounted');
  }
}

/**
 * Returns true when the feature is allowed. Otherwise opens the upgrade modal
 * and returns false.
 */
export function requireFeatureOrUpgrade(
  canUse: (feature: EntitlementFeature) => boolean,
  feature: EntitlementFeature,
): boolean {
  if (canUse(feature)) return true;
  promptUpgrade(feature);
  return false;
}
