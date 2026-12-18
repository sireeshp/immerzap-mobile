/** One person for hire. Paid calls and shout-outs have no store product, so they are not sold here. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { api } from '@/api/http';
import { Body, Button, Card, go, Heading, Loading, money, Muted, Problem, Screen, useLeaveIfDisabled } from '@/components/ui';
import { enc, when } from '@/social/api';
import { talentLine, type Talent } from '.';

export default function TalentProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
          <Card title="One-to-one call" detail={`${money(t.ratePerMinute)} a minute · Not sold in the app yet`} />
          <Card title="Group call" detail={`${money(t.groupRatePerMinute)} a minute · Not sold in the app yet`} />
          <Card title="Shout-out on air" detail={`${money(t.ratePerMinute)} · Not sold in the app yet`} />
          <Heading>Free times</Heading>
          {!windows.length ? <Muted>None published.</Muted> : null}
          {windows.map(w => <Muted key={w.start}>{when(w.start)} to {when(w.end)}</Muted>)}
          <Button secondary label="VIEW PROFILE" onPress={() => go(`/people/${enc(t.talentId)}`)} />
          {channel.data ? <Button secondary label="OPEN CHANNEL" onPress={() => go(`/talent/channel/${enc(t.talentId)}`)} /> : null}
        </>
      ) : null}
    </Screen>
  );
}
