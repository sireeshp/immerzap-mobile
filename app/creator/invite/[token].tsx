import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui';
import { InviteView } from '@/league/Creator';
import { tr } from '@/i18n/tr';

/** A creator invite link: shows the terms, and accepting needs a signed-in account. */
export default function CreatorInvite() {
  const { token = '' } = useLocalSearchParams<{ token?: string }>();
  return <Screen title={tr('Creator invite')}><InviteView token={String(token)} /></Screen>;
}
