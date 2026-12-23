export type PaidPlanId = 'premium' | 'pro';
export type BillingPeriod = 'monthly' | 'yearly';

export const PLAN_PRICES = {
  premium: { monthly: 9.99, yearly: 79.99 },
  pro: { monthly: 19.99, yearly: 159.99 },
} as const;

export const PLAN_DETAILS: Record<
  PaidPlanId,
  {
    name: string;
    tagline: string;
    badge?: string;
    highlights: string[];
  }
> = {
  premium: {
    name: 'Premium',
    tagline: 'Full study toolkit for everyday learning',
    badge: 'Most popular',
    highlights: [
      'All subject tutors',
      'Vision homework help',
      'Image generation + library',
      'Research libraries + Ask AI',
      'Personal Tutor toolkit',
      'Learning levels Kindergarten–Doctorate',
    ],
  },
  pro: {
    name: 'Pro',
    tagline: 'Everything in Premium, plus advanced labs',
    highlights: [
      'Everything in Premium',
      'Mind maps and presentations',
      'Coding workspace modes',
      'Priority responses',
      'Early access to new labs',
      'Priority support',
    ],
  },
};

export function formatPlanPrice(plan: PaidPlanId, period: BillingPeriod): string {
  return `$${PLAN_PRICES[plan][period].toFixed(2)}`;
}

export function planPeriodLabel(period: BillingPeriod): string {
  return period === 'monthly' ? 'Monthly' : 'Yearly';
}

export function planPriceHint(period: BillingPeriod): string {
  return period === 'monthly' ? 'per month' : 'per year';
}

/** Approximate monthly equivalent when paying yearly. */
export function yearlyMonthlyEquivalent(plan: PaidPlanId): string {
  return `$${(PLAN_PRICES[plan].yearly / 12).toFixed(2)}`;
}

export function yearlySavingsPercent(plan: PaidPlanId): number {
  const monthlyCost = PLAN_PRICES[plan].monthly * 12;
  const saved = monthlyCost - PLAN_PRICES[plan].yearly;
  return Math.round((saved / monthlyCost) * 100);
}

export function parsePaidPlan(value: string | string[] | undefined): PaidPlanId | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'premium' || raw === 'pro' ? raw : null;
}

export function parseBillingPeriod(value: string | string[] | undefined): BillingPeriod {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'monthly' ? 'monthly' : 'yearly';
}
