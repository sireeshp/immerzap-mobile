/** Sports Buddy: a spoken line about the match every so often, in the fan's language and style. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useGate } from '@/api/gate';
import { api, ApiError } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, Heading, Muted, Problem, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

interface Prefs { language: string; mode: string; team: string; voice: boolean }
interface Options { languages: string[]; modes: string[]; voice: boolean; creditsPerLine: number; preferences: Prefs }
interface Line { lineId: string; isNew: boolean; text: string; audioUrl?: string | null; refreshSec: number }

export function Buddy({ matchId }: { matchId: string }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const offered = useGate()('sports_buddy');
  const options = useQuery({ queryKey: ['buddy'], queryFn: () => api<Options>('/buddy'), enabled: signedIn && offered });
  const [on, setOn] = useState(false);
  const [team, setTeam] = useState<string>();
  const player = useVideoPlayer(null);

  // Each new line costs credits, so it stops when nobody is listening.
  useFocusEffect(useCallback(() => () => setOn(false), []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state === 'background') setOn(false); });
    return () => sub.remove();
  }, []);
  const listening = useRef(false);
  useEffect(() => {
    listening.current = on;
    if (!on) player.pause();
  }, [on, player]);

  const prefs = options.data?.preferences;
  const save = useMutation({
    mutationFn: (change: Partial<Prefs>) => api('/buddy/preferences', { method: 'PUT', body: change }),
    onSettled: () => client.invalidateQueries({ queryKey: ['buddy'] }),
  });
  const line = useQuery({
    queryKey: ['buddy-line', matchId, prefs],
    queryFn: () => api<Line>(`/buddy/matches/${encodeURIComponent(matchId)}/commentary`, { method: 'POST' }),
    enabled: on && !!prefs,
    gcTime: 0,
    retry: false,
    refetchInterval: q => {
      const status = (q.state.error as ApiError | null)?.status;
      // No credits or no plan will not fix itself; "nothing happened yet" will.
      return status === 402 || status === 403 ? false : (q.state.data?.refreshSec ?? 30) * 1000;
    },
  });

  const said = line.data;
  useEffect(() => {
    if (!on || !said?.isNew || !said.audioUrl?.startsWith('https://')) return;
    player.replaceAsync(said.audioUrl).then(() => { if (listening.current) player.play(); }).catch(() => undefined);
  }, [on, said?.lineId]);

  if (!offered) return null;
  if (!options.data || !prefs) return <Problem error={options.error} />;
  const o = options.data;
  const status = (line.error as ApiError | null)?.status;

  return (
    <>
      <Heading>{tr('Sports Buddy')}</Heading>
      <Wrap>{o.languages.map(l => <Chip key={l} label={l.toUpperCase()} on={prefs.language === l} onPress={() => save.mutate({ language: l })} />)}</Wrap>
      <Wrap>
        {o.modes.map(m => <Chip key={m} label={m} on={prefs.mode === m} onPress={() => save.mutate({ mode: m })} />)}
        {o.voice ? <Chip label={tr('Voice')} on={prefs.voice} onPress={() => save.mutate({ voice: !prefs.voice })} /> : null}
      </Wrap>
      <Field label={tr('Your team (optional)')} value={team ?? prefs.team} onChangeText={setTeam} maxLength={60}
        onEndEditing={() => { if (team !== undefined && team !== prefs.team) save.mutate({ team }); }} />
      <Problem error={save.error} />
      <Button secondary={on} label={on ? 'STOP' : `START COMMENTARY (${o.creditsPerLine} AI CREDIT A LINE)`} onPress={() => setOn(!on)} />
      {on && said ? <Card title={tr('Now')}><Body>{said.text}</Body></Card> : null}
      {on && status === 404 ? <Muted>{tr('Waiting for something to happen in the match.')}</Muted> : <Problem error={on ? line.error : null} />}
      {on && (status === 402 || status === 403) ? <Button secondary label={tr('SEE PLANS')} onPress={() => go('/account/plans')} /> : null}
    </>
  );
}
