/** A shared game link (immerzap.com/g/{id} or immerzap://g/{id}): open the match it belongs to, on the Games tab. */
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { api } from '@/api/http';
import { Loading, Muted, Problem, Screen } from '@/components/ui';
import { showTab } from '@/match/Tabs';
import { tr } from '@/i18n/tr';

export default function SharedGame() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    api<{ game: { matchId: string }; match?: { matchId?: string } }>(`/g/${encodeURIComponent(String(id))}`)
      .then(r => { router.replace(`/match/${encodeURIComponent(r.match?.matchId ?? r.game.matchId)}` as Href); setTimeout(() => showTab('games'), 50); })
      .catch(setError);
  }, [id]);
  return <Screen title={tr('Opening game')}>{error ? <><Problem error={error} /><Muted>{tr('This game may have been removed.')}</Muted></> : <Loading />}</Screen>;
}
