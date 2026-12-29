import { Screen, SignedIn } from '@/components/ui';
import { Dashboard } from '@/league/Creator';
import { tr } from '@/i18n/tr';

export default function CreatorDashboard() {
  return <Screen title={tr('Creator dashboard')}><SignedIn why={tr('Sign in to see your creator dashboard.')}><Dashboard /></SignedIn></Screen>;
}
