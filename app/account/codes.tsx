import { CodesAndId } from '@/billing/Manage';
import { Screen, SignedIn } from '@/components/ui';
import { tr } from '@/i18n/tr';

/** Gift cards, vouchers, product codes and your user ID. */
export default function CodesScreen() {
  return <Screen title={tr('Gift cards and codes')}><SignedIn why={tr('Sign in to redeem a code.')}><CodesAndId /></SignedIn></Screen>;
}
