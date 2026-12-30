/** One league: pick a season, then see its games. */
import { View } from 'react-native';
import { Card, Chip, Empty, Loading, Muted, Problem, Screen, Windowed, Wrap } from '@/components/ui';
import { useRouteParams } from '@/components/sheetContext';
import { clock, Credit, lolPath, open, useLol, type GameRow, type LeagueRow } from '@/esports/lol';
import { router, type Href } from 'expo-router';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function LolLeague() {
  const { key, year } = useRouteParams<{ key: string; year?: string }>();
  const leagues = useLol<{ items: LeagueRow[] }>(['leagues'], '/leagues');
  const row = leagues.data?.items.find(l => l.key === key);
  const season = year ?? row?.latest;
  const games = useLol<{ items: GameRow[] }>(['games', key, season], key && season ? `/leagues/${encodeURIComponent(key)}/seasons/${encodeURIComponent(season)}/games` : null);
  return (
    <Screen title={(row?.league ?? key ?? '').toUpperCase()} backTo={'/esports/lol' as Href}>
      {leagues.isLoading ? <Loading /> : null}
      <Problem error={leagues.error} />
      {row ? <Wrap>{row.seasons.map(x => <Chip key={x.year} label={`${x.year} · ${x.games}`} on={x.year === season} onPress={() => router.setParams({ year: x.year })} />)}</Wrap> : null}
      {games.isLoading ? <Loading /> : null}
      <Problem error={games.error} />
      {games.data && !games.data.items.length ? <Empty>{tr('No games saved for this season.')}</Empty> : null}
      <View style={{ gap: spacing.s }}>
        <Windowed items={games.data?.items ?? []} noun="games" render={g => (
          <Card key={g.gameId} onPress={() => open(lolPath.game(g.gameId))}
            title={`${g.blue} ${g.blueKills ?? ''} – ${g.redKills ?? ''} ${g.red}`}
            detail={[g.date, g.split, g.playoffs ? tr('Playoffs') : null, g.winner ? `${tr('Won')} ${g.winner === 'blue' ? g.blue : g.red}` : null, clock(g.seconds)].filter(Boolean).join(' · ')} />
        )} />
      </View>
      <Muted>{tr('Kills are shown beside each team. Tap a game for the full scoreboard.')}</Muted>
      <Credit />
    </Screen>
  );
}
