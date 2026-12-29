import { Billing } from '@/billing/Manage';
import { Screen, SignedIn } from '@/components/ui';
import { tr } from '@/i18n/tr';

/** What you pay and hold: your plan, invoices and purchases, codes. */
export default function BillingScreen() {
  return (
    <Screen title={tr('Billing and invoices')}>
      <SignedIn why={tr('Sign in to manage your plan.')}><Billing /></SignedIn>
    </Screen>
  );
}
