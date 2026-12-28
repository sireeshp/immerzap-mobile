/** The Majority Trap daily challenge. */
import { Screen, SignedIn } from '@/components/ui';
import { DailyScreen } from '@/shows/Daily';
import { tr } from '@/i18n/tr';

export default function DailyRoute() {
  return <Screen title={tr('Daily challenge')}><SignedIn why={tr('Sign in to play the daily challenge.')}><DailyScreen /></SignedIn></Screen>;
}
