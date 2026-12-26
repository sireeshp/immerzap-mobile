import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, Heading, Loading, Problem, useLeaveIfDisabled, Empty, Windowed, Wrap } from '@/components/ui';
import { languageName, type HostMatch, type HostOptions, type HostSession } from '@/host/api';
import { enc } from '@/social/api';
import { tr } from '@/i18n/tr';

/** Start a hosted session for a match, or join a friend's with their code. */
export function StartHost({ watchCode, onOpen }: { watchCode?: string; onOpen: (s: HostSession) => void }) {
  const [code, setCode] = useState('');
  const [language, setLanguage] = useState('en');
  const [pace, setPace] = useState('normal');
  const options = useQuery({ queryKey: ['host-options'], queryFn: () => api<HostOptions>('/match-host/options') });
  const matches = useQuery({ queryKey: ['host-matches'], queryFn: () => api<{ items: HostMatch[] }>('/match-host/matches'), refetchInterval: 30_000 });
  const start = useMutation({
    mutationFn: (matchId: string) => api<HostSession>('/match-host/sessions', { body: { matchId, language, pace, delaySeconds: 0, watchCode: watchCode ?? '' } }),
    onSuccess: onOpen,
  });
  const join = useMutation({
    mutationFn: () => api<HostSession>(`/match-host/sessions/${enc(code.trim().toUpperCase())}/join`, { body: { language } }),
    onSuccess: onOpen,
  });
  useLeaveIfDisabled(options.error, matches.error);

  return (
    <>
      <Problem error={options.error ?? matches.error ?? start.error ?? join.error} />
      <Heading>{tr('Your language')}</Heading>
      <Wrap>{options.data?.languages.map(l => <Chip key={l} label={languageName(l)} on={language === l} onPress={() => setLanguage(l)} />)}</Wrap>

      <Heading>{tr('Join friends')}</Heading>
      <Field label={tr('Their code')} value={code} onChangeText={v => { setCode(v); join.reset(); }} autoCapitalize="characters" maxLength={12} />
      <Button secondary label={tr('JOIN')} disabled={!code.trim()} busy={join.isPending} onPress={() => join.mutate()} />

      <Heading>{tr('Start one')}</Heading>
      <Wrap>{options.data?.paces.map(p => <Chip key={p} label={p} on={pace === p} onPress={() => setPace(p)} />)}</Wrap>
      {matches.isLoading ? <Loading /> : null}
      {matches.data && !matches.data.items.length ? <Empty>{tr('No matches to host right now.')}</Empty> : null}
      {matches.data ? <Windowed items={matches.data.items} noun="matches" render={m => (
        <Card key={m.matchId} title={`${m.home} v ${m.away}`} detail={`${m.sport === 'soccer' ? 'Football' : 'Cricket'}${m.simulated ? ' · Simulated' : ''}`}
          onPress={start.isPending ? undefined : () => start.mutate(m.matchId)} />
      )} /> : null}
    </>
  );
}
