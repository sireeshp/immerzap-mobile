/** One game: score, objectives, bans and every player's line. */
import { Pressable, Text, View } from 'react-native';
import { Heading, Loading, Muted, Problem, Screen } from '@/components/ui';
import { useRouteParams } from '@/components/sheetContext';
import { clock, Credit, lolPath, num, open, s, useLol, type GameDetail, type GamePlayer } from '@/esports/lol';
import { colors, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const ROWS: [string, keyof GameDetail['teams']['blue']][] = [
  ['Kills', 'kills'], ['Gold', 'totalgold'], ['Towers', 'towers'], ['Dragons', 'dragons'], ['Barons', 'barons'], ['Heralds', 'heralds'], ['Inhibitors', 'inhibitors'], ['First blood', 'firstblood'],
];
const ORDER = ['top', 'jng', 'jungle', 'mid', 'bot', 'adc', 'sup', 'support'];

export default function LolGame() {
  const { id } = useRouteParams<{ id: string }>();
  const q = useLol<GameDetail>(['game', id], id ? `/games/${encodeURIComponent(id)}` : null);
  const g = q.data;
  const side = (k: 'blue' | 'red') => (g?.players ?? []).filter(p => p.side === k).sort((a, b) => ORDER.indexOf(a.position) - ORDER.indexOf(b.position));
  return (
    <Screen title={g ? `${g.blue} v ${g.red}` : tr('Game')}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {g ? (
        <>
          <View style={[s.table, { padding: spacing.m, gap: spacing.s }]}>
            <Muted>{[g.league, g.year, g.split, g.playoffs ? tr('Playoffs') : null, g.game ? `${tr('Game')} ${g.game}` : null, g.patch ? `${tr('Patch')} ${g.patch}` : null, g.date].filter(Boolean).join(' · ')}</Muted>
            {(['blue', 'red'] as const).map(k => (
              <Pressable key={k} style={s.row} onPress={() => open(lolPath.team(k === 'blue' ? g.blueKey : g.redKey))} accessibilityRole="link">
                <Text style={[s.score, { minWidth: 44 }]}>{k === 'blue' ? g.blueKills : g.redKills}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.team}>{k === 'blue' ? g.blue : g.red}{g.winner === k ? `  ✓ ${tr('Won')}` : ''}</Text>
                  <Text style={s.side}>{tr(k === 'blue' ? 'Blue side' : 'Red side')}</Text>
                </View>
              </Pressable>
            ))}
            {g.seconds ? <Muted>{`${tr('Length')} ${clock(g.seconds)}`}</Muted> : null}
          </View>

          <Heading>{tr('Team numbers')}</Heading>
          <View style={s.table}>
            {ROWS.map(([label, k], i) => (
              <View key={k} style={[s.tr, i === 0 && { borderTopWidth: 0 }]}>
                <Text style={[s.td, { width: 70, textAlign: 'right' }]}>{num(g.teams.blue[k] as number)}</Text>
                <Text style={[s.td, { flex: 1, textAlign: 'center', color: colors.textMuted }]}>{tr(label)}</Text>
                <Text style={[s.td, { width: 70 }]}>{num(g.teams.red[k] as number)}</Text>
              </View>
            ))}
          </View>

          {(['blue', 'red'] as const).map(k => g.teams[k].bans ? <Muted key={k}>{`${k === 'blue' ? g.blue : g.red} ${tr('banned')}: ${g.teams[k].bans!.split(',').join(', ')}`}</Muted> : null)}

          {(['blue', 'red'] as const).map(k => (
            <View key={k} style={{ gap: spacing.s }}>
              <Heading>{k === 'blue' ? g.blue : g.red}</Heading>
              <View style={s.table}>
                {side(k).map((p, i) => <PlayerLine key={p.playerId + i} p={p} first={i === 0} />)}
              </View>
            </View>
          ))}
        </>
      ) : null}
      <Credit />
    </Screen>
  );
}

function PlayerLine({ p, first }: { p: GamePlayer; first: boolean }) {
  return (
    <Pressable onPress={() => open(lolPath.player(p.playerId))} accessibilityRole="link" style={[s.tr, first && { borderTopWidth: 0 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[s.td, { fontWeight: '700' }]}>{p.name}</Text>
        <Text style={[s.td, { color: colors.textMuted }]}>{`${p.position} · ${p.champion}`}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={s.td}>{`${p.kills}/${p.deaths}/${p.assists}`}</Text>
        <Text style={[s.td, { color: colors.textMuted }]}>{`${num(p.cs)} CS · ${num(p.damage)} ${tr('dmg')}`}</Text>
      </View>
    </Pressable>
  );
}
