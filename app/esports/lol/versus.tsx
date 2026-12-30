/** Two teams against each other: the record and their latest games. */
import { Text, View } from 'react-native';
import { Card, Heading, Loading, Muted, Problem, Screen, Windowed } from '@/components/ui';
import { useRouteParams } from '@/components/sheetContext';
import { clock, Credit, lolPath, open, s, useLol, type GameRow } from '@/esports/lol';
import { colors, radius, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface H2H { a: string; b: string; played: number; aWins: number; bWins: number; recent: (GameRow & { winnerKey?: string })[] }
const name = (k: string) => k.split('-').map(w => w.toUpperCase().length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)).join(' ');

export default function LolVersus() {
  const { a, b } = useRouteParams<{ a: string; b: string }>();
  const q = useLol<H2H>(['h2h', a, b], a && b ? `/head-to-head?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}` : null);
  const d = q.data;
  const share = d?.played ? (d.aWins / d.played) * 100 : 50;
  const nameOf = (k: string, g: GameRow) => (g.blueKey === k ? g.blue : g.redKey === k ? g.red : name(k));
  const an = d?.recent[0] ? nameOf(a!, d.recent[0]) : name(a ?? '');
  const bn = d?.recent[0] ? nameOf(b!, d.recent[0]) : name(b ?? '');
  return (
    <Screen title={`${an} v ${bn}`}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {d ? (
        <>
          <View style={[s.table, { padding: spacing.m, gap: spacing.s }]}>
            <View style={s.row}>
              <Text style={[s.score, { minWidth: 56 }]} onPress={() => open(lolPath.team(a!))}>{d.aWins}</Text>
              <Text style={[s.team, { flex: 1, textAlign: 'center' }]}>{`${d.played} ${tr('games')}`}</Text>
              <Text style={[s.score, { minWidth: 56, textAlign: 'right' }]} onPress={() => open(lolPath.team(b!))}>{d.bWins}</Text>
            </View>
            <View style={{ flexDirection: 'row', height: 8, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.border }}>
              <View style={{ width: `${share}%`, backgroundColor: colors.brand }} />
              <View style={{ flex: 1, backgroundColor: colors.predict }} />
            </View>
            <View style={s.row}><Muted>{an}</Muted><View style={{ flex: 1 }} /><Muted>{bn}</Muted></View>
          </View>
          {!d.played ? <Muted>{tr('These two teams have no games saved against each other.')}</Muted> : <Heading>{tr('Latest games')}</Heading>}
          <Windowed items={d.recent} noun="games" step={10} render={g => (
            <Card key={g.gameId} onPress={() => open(lolPath.game(g.gameId))}
              title={`${g.blue} v ${g.red}`} detail={`${tr('Won')} ${g.winner === 'blue' ? g.blue : g.red} · ${clock(g.seconds)} · ${g.date} · ${g.league}`} />
          )} />
        </>
      ) : null}
      <Credit />
    </Screen>
  );
}
