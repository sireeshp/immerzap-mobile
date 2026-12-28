/** Everything about how you are doing in games, in one place: ranks and leagues, results per game, collectables and the daily challenge. */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, go, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { DailyCard } from '@/shows/Daily';
import { RankCard, RANKED_GAMES, useRank } from '@/shows/Rank';
import { label } from '@/shows/api';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

interface Stats { played: number; won: number; points: number; games: { gameId: string; title?: string; played?: number; won?: number; points?: number; best?: number }[] }
interface Collectable { collectableId: string; name: string; rarity: string; how: string; imageUrl?: string; owned?: boolean; earnedAt?: string | null }

const Ranked = ({ gameId }: { gameId: string }) => {
  const rank = useRank(gameId);
  return rank.data ? <RankCard rank={rank.data} title={label(gameId)} ladder={false} /> : null;
};

function Body() {
  const stats = useQuery({ queryKey: ['my-show-stats'], queryFn: () => api<Stats>('/game-shows/me/stats') });
  const col = useQuery({ queryKey: ['badges'], queryFn: () => api<{ items: Collectable[] }>('/me/collectables') });
  const owned = (col.data?.items ?? []).filter(c => c.owned);
  const locked = (col.data?.items ?? []).filter(c => !c.owned);
  const st = stats.data;
  return (
    <>
      <Problem error={stats.error ?? col.error} />
      {stats.isLoading ? <Loading /> : null}
      <DailyCard />
      <Heading>{tr('Ranks and leagues')}</Heading>
      {RANKED_GAMES.map(g => <Ranked key={g} gameId={g} />)}
      <Heading>{tr('Your results')}</Heading>
      {st ? (
        <View style={s.card}>
          <View style={s.row}>
            {[[st.played, 'played'], [st.won, 'won'], [st.points, 'points']].map(([n, l]) => <View key={String(l)} style={s.stat}><Text style={s.big}>{n}</Text><Text style={s.hint}>{tr(String(l))}</Text></View>)}
          </View>
          {!st.games.length ? <Muted>{tr('Play a game and it shows here.')}</Muted> : st.games.map(g => (
            <View key={g.gameId} style={s.line}>
              <Text style={[s.bold, { flex: 1 }]}>{g.title ?? label(g.gameId)}</Text>
              <Text style={s.hint}>{g.played ?? 0} {tr('played')} · {g.won ?? 0} {tr('won')} · {g.points ?? 0} {tr('pts')}{g.best ? ` · ${tr('best')} ${g.best}` : ''}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Heading>{`${tr('Collection')} · ${owned.length}/${(col.data?.items ?? []).length}`}</Heading>
      <View style={s.grid}>
        {[...owned, ...locked].map(c => (
          <View key={c.collectableId} style={[s.badge, !c.owned && { opacity: 0.5 }]}>
            {c.imageUrl ? <Image source={{ uri: c.imageUrl }} style={s.img} contentFit="cover" /> : null}
            <Text style={s.bold}>{c.name}</Text>
            <Text style={s.hint}>{c.owned ? c.rarity : c.how}</Text>
          </View>
        ))}
      </View>
      <Button secondary label={tr('SEASON LEADERBOARD')} onPress={() => go('/shows/leaderboard')} />
    </>
  );
}

export default function ResultsScreen() {
  return <Screen title={tr('My games')}><SignedIn why={tr('Sign in to see your ranks and results.')}><Body /></SignedIn></Screen>;
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, backgroundColor: colors.surface, padding: spacing.l, gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center' },
  big: { color: colors.text, fontSize: 30, fontWeight: '900' },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  bold: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '47%', flexGrow: 1, gap: 4, padding: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  img: { width: '100%', aspectRatio: 1.6, borderRadius: radius.md },
});
