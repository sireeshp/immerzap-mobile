/** One player: recent form, career, each season, and every game played. */
import { Pressable, Text, View } from 'react-native';
import { Card, Heading, Loading, Muted, Problem, Screen, Windowed } from '@/components/ui';
import { useRouteParams } from '@/components/sheetContext';
import { clock, Credit, FormDots, lolPath, num, open, rollupStats, s, Stats, useLol, type PlayerForm, type PlayerGame, type PlayerProfile } from '@/esports/lol';
import { colors, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function LolPlayer() {
  const { id } = useRouteParams<{ id: string }>();
  const p = useLol<PlayerProfile>(['player', id], id ? `/players/${encodeURIComponent(id)}` : null);
  const f = useLol<PlayerForm>(['form', id], id ? `/players/${encodeURIComponent(id)}/form?n=5` : null);
  const gl = useLol<{ items: PlayerGame[] }>(['games', id], id ? `/players/${encodeURIComponent(id)}/games` : null);
  const d = p.data;
  return (
    <Screen title={d?.name ?? tr('Player')}>
      {p.isLoading ? <Loading /> : null}
      <Problem error={p.error} />
      {d ? (
        <>
          <Muted>{[d.position, d.lastTeam, d.lastLeague, d.firstDate && d.lastDate ? `${d.firstDate.slice(0, 4)}–${d.lastDate.slice(0, 4)}` : null].filter(Boolean).join(' · ')}</Muted>

          {f.data ? (
            <View style={{ gap: spacing.s }}>
              <Heading>{`${tr('Last')} ${f.data.last}`}</Heading>
              <FormDots form={f.data.form} />
              <Muted>{`${f.data.kills}/${f.data.deaths}/${f.data.assists} · KDA ${num(f.data.kda, 2)}${f.data.champions?.length ? ` · ${f.data.champions.join(', ')}` : ''}`}</Muted>
            </View>
          ) : null}

          <Heading>{tr('Career')}</Heading>
          <Stats rows={rollupStats(d.career)} />
          <Muted>{`${num(d.career.kills)} ${tr('kills')} · ${num(d.career.deaths)} ${tr('deaths')} · ${num(d.career.assists)} ${tr('assists')}`}</Muted>

          <Heading>{tr('Seasons')}</Heading>
          <View style={s.table}>
            {d.seasons.map((x, i) => (
              <View key={`${x.year}${x.league}${x.split}${i}`} style={[s.tr, i === 0 && { borderTopWidth: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.td, { fontWeight: '700' }]}>{`${x.year} ${x.league}${x.split ? ` ${x.split}` : ''}`}</Text>
                  <Text style={[s.td, { color: colors.textMuted }]}>{x.teams}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.td}>{`${x.games} ${tr('games')} · ${num(x.winRate, 1)}%`}</Text>
                  <Text style={[s.td, { color: colors.textMuted }]}>{`KDA ${num(x.kda, 2)} · ${num(x.csPerMin, 2)} CS/m`}</Text>
                </View>
              </View>
            ))}
          </View>

          <Heading>{tr('Game log')}</Heading>
          {gl.isLoading ? <Loading /> : null}
          <Windowed items={gl.data?.items ?? []} noun="games" step={15} render={g => (
            <Card key={g.gameId + g.champion} onPress={() => open(lolPath.game(g.gameId))}
              title={`${g.won ? tr('Won') : tr('Lost')} v ${g.opp} · ${g.champion}`}
              detail={`${g.kills}/${g.deaths}/${g.assists} · ${num(g.cs)} CS · ${clock(g.seconds)} · ${g.date} · ${g.league}`} />
          )} />
          <Pressable onPress={() => d.lastTeam && gl.data?.items[0] && open(lolPath.team(gl.data.items[0].teamKey))}>
            <Muted>{d.lastTeam ? `${tr('Team page')}: ${d.lastTeam} ›` : ''}</Muted>
          </Pressable>
        </>
      ) : null}
      <Credit />
    </Screen>
  );
}
