/** Esports Teams tab: rosters, standings and head to head. Parts the server leaves empty are not drawn. */
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Muted } from '@/components/ui';
import { enc } from '@/social/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Player = { id?: string | number; name?: string; role?: string; active?: boolean; imageUrl?: string | null; image?: string | null };
type Row = { rank?: number; teamId?: string | number; team?: string; wins?: number; losses?: number; ties?: number };
type Info = { available?: boolean; rosters?: { home?: Player[]; away?: Player[] }; standings?: Row[]; headToHead?: { played?: number; homeWins?: number; awayWins?: number; recent?: Array<{ at?: string; winner?: string; score?: { home?: number; away?: number }; tournament?: string; bestOf?: number }> }; teams?: { home?: { name?: string }; away?: { name?: string } } };

export function TeamsTab({ matchId }: { matchId: string }) {
  const q = useQuery({ queryKey: ['esports', matchId], retry: false, queryFn: () => api<Info>(`/sports/matches/${enc(matchId)}/esports`) });
  const d = q.data;
  if (q.isLoading) return <Muted>{tr('Loading teams…')}</Muted>;
  const home = d?.rosters?.home ?? [];
  const away = d?.rosters?.away ?? [];
  const table = d?.standings ?? [];
  const h2h = d?.headToHead;
  const hasH2h = !!h2h?.played;
  if (!d || d.available === false || (!home.length && !away.length && !table.length && !hasH2h)) return <Muted>{tr('Team details are not available for this match yet.')}</Muted>;
  const hn = d.teams?.home?.name ?? 'Home';
  const an = d.teams?.away?.name ?? 'Away';
  const who = (p: Player) => [p.name, p.role].filter(Boolean).join(' · ');
  return (
    <View style={styles.wrap}>
      {hasH2h ? (
        <View style={styles.card}>
          <Text style={styles.title}>{tr('Head to head')}</Text>
          <Text style={styles.line}>{hn} {h2h!.homeWins ?? 0} – {h2h!.awayWins ?? 0} {an} · {h2h!.played} {tr('played')}</Text>
          {(h2h!.recent ?? []).slice(0, 5).map((r, i) => <Text key={i} style={styles.sub}>{[r.at?.slice(0, 10), r.tournament, r.score ? `${r.score.home ?? 0}–${r.score.away ?? 0}` : undefined].filter(Boolean).join(' · ')}</Text>)}
        </View>
      ) : null}
      {home.length || away.length ? (
        <View style={styles.card}>
          <Text style={styles.title}>{tr('Rosters')}</Text>
          {[[hn, home], [an, away]].map(([n, list]) => (list as Player[]).length ? (
            <View key={n as string} style={styles.block}>
              <Text style={styles.team}>{n as string}</Text>
              {(list as Player[]).map((p, i) => <View key={String(p.id ?? i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><PlayerAvatar name={p.name} url={p.imageUrl ?? p.image} size={26} /><Text style={[styles.line, { flex: 1 }]}>{who(p)}</Text></View>)}
            </View>
          ) : null)}
        </View>
      ) : null}
      {table.length ? (
        <View style={styles.card}>
          <Text style={styles.title}>{tr('Standings')}</Text>
          {table.map((r, i) => (
            <Text key={i} style={styles.line}>{r.rank ?? i + 1}. {r.team}{r.wins != null ? ` · ${r.wins}-${r.losses ?? 0}${r.ties ? `-${r.ties}` : ''}` : ''}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.m },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  team: { color: colors.text, fontWeight: '700' },
  block: { gap: 2 },
  line: { color: colors.text },
  sub: { color: colors.textMuted },
});
