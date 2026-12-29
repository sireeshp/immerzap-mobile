import { Button, go, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { LeagueView, useMyLeague } from '@/league/League';
import { tr } from '@/i18n/tr';

function Mine() {
  const mine = useMyLeague();
  if (mine.isLoading) return <Loading />;
  if (!mine.data) return <><Problem error={mine.error} /><Muted>{tr('You are not in a league yet. Open a creator’s link to join theirs.')}</Muted><Button secondary label={tr('GO TO HOME')} onPress={() => go('/')} /></>;
  return <LeagueView code={mine.data.code} />;
}

/** The league you play in, or run. */
export default function MyLeague() {
  return <Screen title={tr('My league')}><SignedIn why={tr('Sign in to see your league.')}><Mine /></SignedIn></Screen>;
}
