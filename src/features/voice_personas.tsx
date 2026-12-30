/** Voice packs for the AI match host: buy a persona with Credits, and see which ones can be paired as a duo. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Body, Button, Card, Empty, go, Heading, Loading, Muted, Problem } from '@/components/ui';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { requireSignIn } from '@/components/ui';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Persona { id: string; name: string; description?: string; credits: number; free: boolean; owned: boolean; voiceLanguages: string[]; sample?: string | null }
interface Duo { available: boolean; tones: string[]; personas: Persona[]; maxMentionsPerPersonPerMatch?: number; note?: string }

export default function VoicePersonas(_: FeatureProps) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['personas'], queryFn: () => api<{ items: Persona[]; note?: string }>('/match-host/personas'), enabled: signedIn });
  const duo = useQuery({ queryKey: ['personas', 'duo'], queryFn: () => api<Duo>('/match-host/duo'), enabled: signedIn });
  const buy = useMutation({
    mutationFn: (id: string) => api(`/match-host/personas/${enc(id)}/buy`, { body: {} }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['personas'] }); client.invalidateQueries({ queryKey: ['wallet'] }); },
  });
  return (
    <>
      <Body>{tr('A voice pack is a commentator personality for the AI match host, with its own voice in several languages. Buy one once with Credits and use it in every session you host.')}</Body>
      <Problem error={list.error ?? duo.error ?? buy.error} />
      {list.isLoading ? <Loading /> : null}
      {list.data && !list.data.items.length ? <Empty>{tr('No voice packs yet.')}</Empty> : null}
      {(list.data?.items ?? []).map(p => (
        <Card key={p.id} icon="record-voice-over" title={p.name} detail={[p.free ? tr('Free') : `${p.credits.toLocaleString()} ${tr('Credits')}`, p.voiceLanguages.map(l => l.toUpperCase()).join(' ')].filter(Boolean).join(' · ')}>
          {p.description ? <Muted>{p.description}</Muted> : null}
          {p.sample ? <Muted>{`\u201C${p.sample}\u201D`}</Muted> : null}
          {p.owned ? <Muted>{`\u2713 ${p.free ? tr('Included') : tr('You own this')}`}</Muted>
            : <Button label={`${tr('BUY')} · ${p.credits.toLocaleString()} ${tr('CREDITS')}`} busy={buy.isPending && buy.variables === p.id} onPress={() => requireSignIn(signedIn) && buy.mutate(p.id)} />}
        </Card>
      ))}
      {duo.data ? (
        <>
          <Heading>{tr('Duo commentary')}</Heading>
          {!duo.data.available ? <Muted>{tr('Duo commentary is switched off right now.')}</Muted> : (
            <>
              <Muted>{duo.data.personas.length >= 2 ? `${tr('Two of your voices can commentate together.')} ${tr('Tones')}: ${duo.data.tones.join(', ')}.`
                : tr('Own two voices that allow duos to pair them as co-commentators.')}</Muted>
              {duo.data.personas.map(p => <Muted key={p.id}>{`\u2022 ${p.name}`}</Muted>)}
              {duo.data.note ? <Muted>{duo.data.note}</Muted> : null}
            </>
          )}
        </>
      ) : null}
      <Button secondary label={tr('START A MATCH HOST SESSION')} onPress={() => go('/host')} />
      <Button secondary label={tr('GET CREDITS')} onPress={() => go('/account/plans')} />
    </>
  );
}
