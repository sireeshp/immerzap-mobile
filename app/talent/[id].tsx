/** One person for hire: book a call or a shout-out, or send a tip. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api/http';
import { Body, Button, go, Heading, Loading, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { enc, when } from '@/social/api';
import { Tip } from '@/components/Tip';
import { useSession } from '@/state/session';
import { Book } from '@/talent/Book';
import { talentLine, type Talent } from '.';
import { tr } from '@/i18n/tr';

export default function TalentProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const talent = useQuery({ queryKey: ['talent', 'one', id], queryFn: () => api<Talent>(`/talent/${enc(id)}`) });
  // Not everyone has a channel; the button only shows when they do.
  const channel = useQuery({ queryKey: ['channel', id], queryFn: () => api(`/athletes/${enc(id)}/channel`), retry: false });
  useLeaveIfDisabled(talent.error);
  const t = talent.data;
  const windows = t?.availability?.flatMap(s => s.windows) ?? [];

  return (
    <Screen title={t?.displayName ?? 'Talent'}>
      {talent.isLoading ? <Loading /> : null}
      <Problem error={talent.error} />
      {t ? (
        <>
          <Muted>{talentLine(t)}</Muted>
          {t.bio ? <Body>{t.bio}</Body> : null}
          {t.sports?.length ? <Muted>{t.sports.join(', ')}</Muted> : null}
          {t.talentId === user?.userId ? <Muted>{tr('This is you.')}</Muted> : <Book key={t.talentId} talent={t} />}
          <Heading>{tr('Free times')}</Heading>
          {!windows.length ? <Muted>{tr('None published.')}</Muted> : null}
          {windows.map(w => <Muted key={w.start}>{when(w.start)} {tr('to')} {when(w.end)}</Muted>)}
          {t.talentId === user?.userId ? null : <Tip recipientId={t.talentId} name={t.displayName} />}
          <Button secondary label={tr('VIEW PROFILE')} onPress={() => go(`/people/${enc(t.talentId)}`)} />
          {channel.data ? <Button secondary label={tr('OPEN CHANNEL')} onPress={() => go(`/talent/channel/${enc(t.talentId)}`)} /> : null}
        </>
      ) : null}
    </Screen>
  );
}
