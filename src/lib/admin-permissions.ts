/**
 * Client-side admin permission helpers.
 * Server RPCs remain the source of truth; this only gates navigation/UX.
 */

/** Scopes assignable in Security UI (aligned with backend checks). */
export const ADMIN_PERMISSION_OPTIONS = [
  { id: '*', label: 'Full access' },
  { id: 'users.write', label: 'Users' },
  { id: 'conversations.write', label: 'Conversations' },
  { id: 'credits.write', label: 'Credits' },
  { id: 'billing.write', label: 'Subscriptions' },
  { id: 'payments.write', label: 'Payments' },
  { id: 'revenue.write', label: 'Revenue' },
  { id: 'coupons.write', label: 'Coupons' },
  { id: 'api.write', label: 'API' },
  { id: 'usage.read', label: 'Usage & Analytics' },
  { id: 'courses.write', label: 'Courses & Materials' },
  { id: 'activity.read', label: 'Activity logs' },
  { id: 'support.write', label: 'Support' },
  { id: 'notifications.write', label: 'Notifications' },
  { id: 'settings.write', label: 'Settings' },
  { id: 'security.write', label: 'Security' },
] as const;

export type AdminPermissionId = (typeof ADMIN_PERMISSION_OPTIONS)[number]['id'];

/** Path → any of these scopes grants access (write implies read on the server). */
export const ADMIN_PATH_PERMISSIONS: Record<string, string[]> = {
  '/admin': ['*'], // overview: any authenticated admin (hook treats empty path specially)
  '/admin/users': ['users.write', 'users.read'],
  '/admin/conversations': ['conversations.write', 'conversations.read', 'users.write'],
  '/admin/security': ['security.write'],
  '/admin/subscriptions': ['billing.write', 'billing.read'],
  '/admin/billing': ['billing.write', 'billing.read'],
  '/admin/credits': ['credits.write', 'credits.read'],
  '/admin/payments': ['payments.write', 'payments.read'],
  '/admin/revenue': ['revenue.write', 'revenue.read'],
  '/admin/coupons': ['coupons.write', 'coupons.read'],
  '/admin/analytics': ['usage.read', 'api.read', 'api.write'],
  '/admin/usage': ['usage.read', 'api.read', 'api.write'],
  '/admin/api': ['api.write', 'api.read'],
  '/admin/courses': ['courses.write', 'courses.read'],
  '/admin/content': ['courses.write', 'courses.read'],
  '/admin/activity': ['activity.read'],
  '/admin/audit': ['activity.read'],
  '/admin/support': ['support.write', 'support.read'],
  '/admin/notifications': ['notifications.write', 'notifications.read'],
  '/admin/announcements': ['notifications.write', 'notifications.read'],
  '/admin/settings': ['settings.write', 'settings.read'],
};

export function hasAdminPermission(
  granted: string[] | null | undefined,
  required: string | string[],
): boolean {
  if (!granted || granted.length === 0) return false;
  if (granted.includes('*')) return true;

  const needed = Array.isArray(required) ? required : [required];
  if (needed.includes('*')) {
    // Overview / any-admin routes
    return true;
  }

  for (const perm of needed) {
    if (granted.includes(perm)) return true;
    // Client mirror of server: foo.write implies foo.read
    if (perm.endsWith('.read')) {
      const write = `${perm.slice(0, -'.read'.length)}.write`;
      if (granted.includes(write)) return true;
    }
  }
  return false;
}

export function canAccessAdminPath(
  granted: string[] | null | undefined,
  path: string,
): boolean {
  if (!granted || granted.length === 0) return false;
  if (granted.includes('*')) return true;

  // Exact then prefix match for nested paths
  const keys = Object.keys(ADMIN_PATH_PERMISSIONS).sort((a, b) => b.length - a.length);
  const match = keys.find((key) => path === key || (key !== '/admin' && path.startsWith(key)));
  if (!match) return true; // unknown admin route: show (RPC will enforce)

  const required = ADMIN_PATH_PERMISSIONS[match]!;
  if (match === '/admin' && required.length === 1 && required[0] === '*') {
    // Overview visible to every admin (including scoped)
    return true;
  }
  return hasAdminPermission(granted, required);
}
