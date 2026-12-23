import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { edgeFunctionHeaders } from '@/lib/edge-fetch';
import { functionsUrl, supabase } from '@/lib/supabase';

export type CheckoutPlan = 'premium' | 'pro';
export type CheckoutPeriod = 'monthly' | 'yearly';

type CheckoutResponse = {
  url?: string;
  action?: string;
  error?: { code?: string; message?: string };
};

async function invokeBilling(body: Record<string, unknown>): Promise<CheckoutResponse> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('You must be signed in to manage billing.');
  }
  if (!functionsUrl) {
    throw new Error('Supabase is not configured.');
  }
  const response = await fetch(`${functionsUrl}/create-checkout-session`, {
    method: 'POST',
    headers: edgeFunctionHeaders(session.access_token),
    body: JSON.stringify(body),
  });
  let payload: CheckoutResponse = {};
  try {
    payload = (await response.json()) as CheckoutResponse;
  } catch {
    payload = {};
  }
  if (!response.ok) {
    throw new Error(
      payload.error?.message ??
        (response.status === 503
          ? 'Stripe is not configured yet. Add the Stripe secrets in Supabase.'
          : `Billing request failed (${response.status}).`),
    );
  }
  return payload;
}

export async function startCheckout(plan: CheckoutPlan, period: CheckoutPeriod): Promise<void> {
  const successUrl = Linking.createURL('/billing', {
    queryParams: { plan, period, checkout: 'success' },
  });
  const cancelUrl = Linking.createURL('/billing', {
    queryParams: { plan, period, checkout: 'cancel' },
  });
  const payload = await invokeBilling({
    action: 'checkout',
    plan,
    period,
    successUrl,
    cancelUrl,
  });
  if (!payload.url) {
    throw new Error('Stripe did not return a checkout URL.');
  }
  await openBillingUrl(payload.url);
}

export async function startCustomerPortal(): Promise<void> {
  const returnUrl = Linking.createURL('/premium');
  const payload = await invokeBilling({
    action: 'portal',
    returnUrl,
  });
  if (!payload.url) {
    throw new Error('Stripe did not return a billing portal URL.');
  }
  await openBillingUrl(payload.url);
}

async function openBillingUrl(url: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.assign(url);
    return;
  }
  await WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.FULL_SCREEN,
  });
}
