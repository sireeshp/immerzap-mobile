/** Player momentum for one match, as a dialog over the match or its own page. */
import { useRouteParams } from '@/components/sheetContext';
import { Screen, SignedIn } from '@/components/ui';
import { MomentumMarket } from '@/match/Momentum';
import { tr } from '@/i18n/tr';

export default function MomentumMatch() {
  const { matchId } = useRouteParams<{ matchId: string }>();
  return (
    <Screen title={tr('Player momentum')}>
      <SignedIn why={tr('Sign in to trade player shares with Play Points.')}><MomentumMarket matchId={decodeURIComponent(matchId ?? '')} /></SignedIn>
    </Screen>
  );
}
