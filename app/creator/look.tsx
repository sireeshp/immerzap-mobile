import { Screen, SignedIn } from '@/components/ui';
import { LookEditor } from '@/league/Creator';
import { tr } from '@/i18n/tr';

export default function CreatorLook() {
  return <Screen title={tr('League look')}><SignedIn why={tr('Sign in to edit your league.')}><LookEditor /></SignedIn></Screen>;
}
