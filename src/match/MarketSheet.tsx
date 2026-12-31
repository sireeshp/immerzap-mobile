/** One question from "Open in this match", drawn alone in the dialog so it can be answered without leaving the match. */
import { useRouteParams } from '@/components/sheetContext';
import { Loading, Muted, Screen } from '@/components/ui';
import { useMatchExperience } from '@/match/api';
import { tr } from '@/i18n/tr';
import { MarketBlock } from './PickRail';

export default function MarketSheet() {
  const { matchId = '', key = '', q = '' } = useRouteParams<{ matchId?: string; key?: string; q?: string }>();
  const data = useMatchExperience(matchId).data;
  // A "biggest call" names the question by its id; when that is not a market key, the wording finds it.
  const norm = (v?: string) => (v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const market = data?.markets.find(m => m.marketKey === key) ?? (q ? data?.markets.find(m => norm(m.name) === norm(q) || norm(m.event) === norm(q)) : undefined);
  return (
    <Screen title={market?.name ?? tr('Pick')} dialogTitle={market?.name ?? tr('Pick')}>
      {!data ? <Loading /> : null}
      {data && !market ? <Muted>{tr('This question has closed.')}</Muted> : null}
      {data && market ? <MarketBlock market={market} data={data} main startOpen /> : null}
    </Screen>
  );
}
