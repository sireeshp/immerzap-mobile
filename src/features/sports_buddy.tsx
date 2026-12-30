/** Sports Buddy: a personal commentator who speaks a short line about the match in your language and style. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Field, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { Buddy } from '@/play/Buddy';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Prefs { language: string; mode: string; team: string; voice: boolean }
interface Options { languages: string[]; modes: string[]; voice: boolean; minTier?: string; creditsPerLine: number; preferences: Prefs }

export default function SportsBuddy({ matchId }: FeatureProps) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const options = useQuery({ queryKey: ['buddy'], queryFn: () => api<Options>('/buddy'), enabled: signedIn });
  const [team, setTeam] = useState<string>();
  const save = useMutation({
    mutationFn: (change: Partial<Prefs>) => api('/buddy/preferences', { method: 'PUT', body: change }),
    onSettled: () => client.invalidateQueries({ queryKey: ['buddy'] }),
  });
  const o = options.data;
  const p = o?.preferences;
  return (
    <>
      <Body>{tr('Your own commentator for the match. Pick a language and a style, and it speaks a short line whenever something happens.')}</Body>
      {options.isLoading ? <Loading /> : null}
      <Problem error={options.error} />
      {o && p ? (
        <Card title={tr('Your commentator')} detail={`${o.creditsPerLine} ${tr('AI Credit a line')}${o.minTier && o.minTier !== 'free' ? ` · ${tr('needs the')} ${o.minTier} ${tr('plan')}` : ''}`}>
          <Heading>{tr('Language')}</Heading>
          <Wrap>{o.languages.map(l => <Chip key={l} label={l.toUpperCase()} on={p.language === l} onPress={() => save.mutate({ language: l })} />)}</Wrap>
          <Heading>{tr('Style')}</Heading>
          <Wrap>{o.modes.map(m => <Chip key={m} label={m} on={p.mode === m} onPress={() => save.mutate({ mode: m })} />)}</Wrap>
          {o.voice ? <Wrap><Chip label={p.voice ? tr('Spoken: on') : tr('Spoken: off')} on={p.voice} onPress={() => save.mutate({ voice: !p.voice })} /></Wrap> : null}
          <Field label={tr('Your team (optional)')} value={team ?? p.team} onChangeText={setTeam} maxLength={60}
            onEndEditing={() => { if (team !== undefined && team !== p.team) save.mutate({ team }); }} />
          <Problem error={save.error} />
          {save.isSuccess ? <Muted>{`\u2713 ${tr('Saved')}`}</Muted> : null}
        </Card>
      ) : null}
      {matchId ? <Buddy matchId={matchId} /> : (
        <>
          <Muted>{tr('Commentary starts from a match. Open a live match and start your Sports Buddy there.')}</Muted>
          <Button label={tr('FIND A LIVE MATCH')} onPress={() => go('/matches')} />
        </>
      )}
    </>
  );
}
