/** One player: photo, who they are, career numbers by format, and what milestone is next. */
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { api } from '@/api/http';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Body, Card, Empty, Heading, Loading, Muted, Problem, Screen } from '@/components/ui';
import { useRouteParams } from '@/components/sheetContext';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Profile {
  profileId: string; name: string; sport?: string; role?: string; nationality?: string; born?: string | null; teams?: string[]; bio?: string | null;
  photoUrl?: string | null; avatar?: { initials?: string; color?: string };
  stats?: { formats?: Record<string, Record<string, number | string | null>> };
  milestones?: { stat: string; format?: string; current: number; next: number; needs: number }[];
}

const LABEL: Record<string, string> = {
  matches: 'Matches', bInns: 'Innings', bRuns: 'Runs', bHigh: 'Highest', b4: 'Fours', b6: 'Sixes', wWkts: 'Wickets',
  battingAverage: 'Batting average', strikeRate: 'Strike rate', economy: 'Economy', bowlingAverage: 'Bowling average', bestBowling: 'Best bowling',
};

export default function PlayerProfile() {
  const { profileId } = useRouteParams<{ profileId: string }>();
  const q = useQuery({ queryKey: ['profile', profileId], enabled: !!profileId, queryFn: () => api<Profile>(`/stats/profiles/${encodeURIComponent(profileId!)}`) });
  const p = q.data;
  const formats = Object.entries(p?.stats?.formats ?? {});
  return (
    <Screen title={p?.name ?? 'Player'}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {p ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.m }}>
            <PlayerAvatar name={p.name} url={p.photoUrl} color={p.avatar?.color} initials={p.avatar?.initials} size={72} />
            <View style={{ flex: 1 }}>
              <Heading>{p.name}</Heading>
              <Muted>{[p.role, p.nationality, p.born ? `Born ${p.born}` : null].filter(Boolean).join(' · ')}</Muted>
              {p.teams?.length ? <Muted>{p.teams.join(' · ')}</Muted> : null}
            </View>
          </View>
          {p.bio ? <Body>{p.bio}</Body> : null}
          {formats.map(([fmt, row]) => (
            <Card key={fmt} title={fmt.toUpperCase()} detail={Object.entries(row).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${LABEL[k] ?? k}: ${v}`).join(' · ')} />
          ))}
          {p.milestones?.length ? <Heading>{tr('Next milestones')}</Heading> : null}
          {p.milestones?.map((m, i) => (
            <Card key={i} title={`${m.next} ${LABEL[m.stat] ?? m.stat}${m.format ? ` (${m.format})` : ''}`} detail={`${m.current} so far, ${m.needs} to go`} />
          ))}
          {!formats.length && !p.bio ? <Empty>{tr('No career numbers for this player yet.')}</Empty> : null}
        </>
      ) : null}
    </Screen>
  );
}
