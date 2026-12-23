import { Alert, Platform } from 'react-native';

export function adminNotify(title: string, message: string) {
  if (Platform.OS === 'web') alert(`${title}: ${message}`);
  else Alert.alert(title, message);
}

export function formatCents(cents: number, currency = 'usd') {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isoDateInput(value: string | null | undefined) {
  if (!value) return '';
  return value.slice(0, 10);
}

export function toIsoOrNull(dateStr: string) {
  const t = dateStr.trim();
  if (!t) return null;
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}
