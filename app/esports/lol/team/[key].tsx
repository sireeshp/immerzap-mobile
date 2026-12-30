/** One team: form, recent games, record by season, and head to head against a recent opponent. */
import { Text, View } from 'react-native';
import { Card, Chip, Heading, Loading, Muted, Problem, Screen, Windowed, Wrap } from '@/components/ui';
import { useRouteParams } from '@/components/sheetContext';
import { clock, Credit, FormDots, lolPath, num, open, s, useLol, type TeamForm, type TeamPage } from '@/esports/lol';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function LolTeam() {
  const { key } = useRouteParams<{ key: string }>();
  const t = useLol<TeamPage>(['team', key], key ? `/teams/${encodeURIComponent(key)}` : null);
  const f = useLol<TeamForm>(['teamform', key], key ? `/teams/${encodeURIComponent(key)}/form` : null);
  const d = t.data;
  const opps = [...new Map((f.data?.recent ?? []).map(g => [g.oppKey, g.opp])).entries()];
  return (
    <Screen title={d?.team ?? tr('Team')}>
      {t.isLoading ? <Loading /> : null}
      <Problem error={t.error} />
      {d ? (
        <>
          <Muted>{[d.lastLeague, d.firstDate && d.lastDate ? `${d.firstDate.slice(0, 4)}–${d.lastDate.slice(0, 4)}` : null].filter(Boolean).join(' · ')}</Muted>
          {f.data ? (
            <>
              <Heading>{`${tr('Last')} ${f.data.last}`}</Heading>
              <FormDots form={f.data.form} />
              <Windowed items={f.data.recent} noun="games" step={10} render={g => (
                <Card key={g.gameId} onPress={() => open(lolPath.game(g.gameId))}
                  title={`${g.won ? tr('Won') : tr('Lost')} v ${g.opp}`} detail={`${g.kills}–${g.deaths} · ${clock(g.seconds)} · ${g.date} · ${g.league}`} />
              )} />
              {opps.length ? (
                <>
                  <Heading>{tr('Head to head')}</Heading>
                  <Muted>{tr('Pick a team they have played lately.')}</Muted>
                  <Wrap>{opps.map(([k, n]) => <Chip key={k} label={n} onPress={() => open(lolPath.versus(d.teamKey, k))} />)}</Wrap>
                </>
              ) : null}
            </>
          ) : null}
          <Heading>{tr('Record by season')}</Heading>
          <View style={s.table}>
            {d.seasons.map((x, i) => (
              <View key={`${x.year}${x.league}${i}`} style={[s.tr, i === 0 && { borderTopWidth: 0 }]}>
                <Text style={[s.td, { flex: 1, fontWeight: '700' }]}>{`${x.year} ${x.league}`}</Text>
                <Text style={s.td}>{`${x.wins}–${x.games - x.wins}`}</Text>
                <Text style={[s.td, { width: 56, textAlign: 'right', color: colors.textMuted }]}>{`${num(x.games ? (x.wins / x.games) * 100 : 0)}%`}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      <Credit />
    </Screen>
  );
}
