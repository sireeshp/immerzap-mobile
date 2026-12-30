/** League of Legends history: find a player, or pick a league and season. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Card, Empty, Field, Heading, Loading, Muted, Problem, Screen, Windowed } from '@/components/ui';
import { Credit, lolPath, open, useLol, type LeagueRow } from '@/esports/lol';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Hit { playerId: string; name: string; team?: string; league?: string; position?: string; lastDate?: string }

export default function LolHome() {
  const [text, setText] = useState('');
  const term = text.trim();
  const leagues = useLol<{ items: LeagueRow[] }>(['leagues'], '/leagues');
  const found = useQuery({ queryKey: ['lol', 'search', term], enabled: term.length >= 2, staleTime: 60_000, queryFn: () => api<{ items: Hit[] }>(`/stats/esports/lol/players/search?q=${encodeURIComponent(term)}`) });
  return (
    <Screen title={tr('League of Legends history')}>
      <Muted>{tr('Every pro game since 2014: leagues, players, teams and how they have met.')}</Muted>
      <Field label={tr('Find a player')} placeholder={tr('For example Faker')} value={text} onChangeText={setText} autoCapitalize="none" returnKeyType="search" />
      {term.length >= 2 ? (
        <View style={{ gap: spacing.s }}>
          {found.isLoading ? <Loading /> : null}
          <Problem error={found.error} />
          {found.data && !found.data.items.length ? <Empty>{tr('No player with that name.')}</Empty> : null}
          {(found.data?.items ?? []).map(p => (
            <Card key={p.playerId} title={p.name} detail={[p.position, p.team, p.league, p.lastDate?.slice(0, 4)].filter(Boolean).join(' · ')} onPress={() => open(lolPath.player(p.playerId))} />
          ))}
        </View>
      ) : null}
      <Heading>{tr('Leagues')}</Heading>
      {leagues.isLoading ? <Loading /> : null}
      <Problem error={leagues.error} />
      <Windowed items={leagues.data?.items ?? []} noun="leagues" render={l => (
        <Card key={l.key} title={l.league.toUpperCase()} detail={`${l.games.toLocaleString()} ${tr('games')} · ${l.seasons.length} ${tr('seasons')} · ${tr('latest')} ${l.latest}`} onPress={() => open(lolPath.league(l.key, l.latest))} />
      )} />
      <Credit />
    </Screen>
  );
}
