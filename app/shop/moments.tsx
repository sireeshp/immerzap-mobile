/** Shop the moment: what a match is offering right now, some only for a few seconds. */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, go, Loading, Muted, Problem, Screen, useLeaveIfDisabled, Windowed } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Placement { placementId: string; creative: { title?: string; text?: string; imageUrl?: string }; productId?: string; showSeconds: number; firedAt?: string }
interface Match { matchId: string; home: string | { name: string }; away: string | { name: string }; league: string }
const nm = (s: string | { name: string }) => (typeof s === 'string' ? s : s.name);
const sides = (m: Match) => `${nm(m.home)} v ${nm(m.away)}`;

function Offers({ matchId }: { matchId: string }) {
  const { signedIn } = useSession();
  const [now, setNow] = useState(Date.now());
  const seen = useRef(new Set<string>());
  const offers = useQuery({
    queryKey: ['placements', matchId],
    queryFn: () => api<{ items: Placement[] }>(`/matches/${encodeURIComponent(matchId)}/placements`),
    refetchInterval: 5_000,
  });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const count = (id: string, kind: 'impression' | 'click') => {
    if (signedIn) api(`/placements/${encodeURIComponent(id)}/${kind}`, { method: 'POST' }).catch(() => undefined);
  };
  const left = (p: Placement) => (p.firedAt ? Math.ceil((Date.parse(p.firedAt) + p.showSeconds * 1000 - now) / 1000) : null);
  const items = offers.data?.items.filter(p => (left(p) ?? 1) > 0) ?? [];
  useEffect(() => {
    for (const p of items) {
      if (!seen.current.has(p.placementId)) { seen.current.add(p.placementId); count(p.placementId, 'impression'); }
    }
  });

  return (
    <>
      {offers.isLoading ? <Loading /> : null}
      <Problem error={offers.error} />
      {offers.data && !items.length ? <Muted>{tr('No drops for this match right now. Stay on this screen to catch the next one.')}</Muted> : null}
      <Windowed gap={12} items={items} noun="drops" render={p => (
        <Card key={p.placementId} title={p.creative.title ?? 'Match drop'} detail={[p.creative.text, left(p) !== null && `${left(p)}s left`].filter(Boolean).join('\n')}>
          {p.creative.imageUrl ? <Image source={p.creative.imageUrl} style={{ height: 180 }} contentFit="contain" /> : null}
          {p.productId ? <Button label={tr('SHOP IT')} onPress={() => { count(p.placementId, 'click'); go(`/shop/${encodeURIComponent(p.productId!)}`); }} /> : null}
        </Card>
      )} />
    </>
  );
}

export default function MomentsScreen() {
  const param = useLocalSearchParams<{ matchId?: string }>().matchId;
  const [picked, setPicked] = useState('');
  const matches = useQuery({ queryKey: ['fantasy'], queryFn: () => api<{ items: Match[] }>('/fantasy/matches'), enabled: !param });
  const matchId = param ?? picked;
  useLeaveIfDisabled(matches.error);

  return (
    <Screen
      title={tr('Match drops')}
      list={{
        data: matches.data?.items ?? [],
        key: m => m.matchId,
        render: m => <Card icon={m.matchId === matchId ? 'radio-button-checked' : 'radio-button-unchecked'} title={sides(m)} detail={m.league} onPress={() => setPicked(m.matchId)} />,
      }}
    >
      {matchId ? <Offers key={matchId} matchId={matchId} /> : <Body>{tr('Pick a match.')}</Body>}
      {!param ? <Problem error={matches.error} /> : null}
    </Screen>
  );
}
