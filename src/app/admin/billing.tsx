import { Redirect } from 'expo-router';

export default function AdminBillingRedirect() {
  return <Redirect href="/admin/subscriptions" />;
}
