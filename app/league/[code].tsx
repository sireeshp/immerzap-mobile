import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui';
import { LeagueView } from '@/league/League';
import { tr } from '@/i18n/tr';

/** A creator's league: opened from their link. */
export default function LeagueScreen() {
  const { code = '' } = useLocalSearchParams<{ code?: string }>();
  return <Screen title={tr('League')}><LeagueView code={String(code)} /></Screen>;
}
