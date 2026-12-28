/** A team's members, from the server's roster for the team (`GET /sports/teams/roster`). */
import { useQuery } from '@tanstack/react-query';
import { Image, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Card, Empty, Loading, Muted, Problem, Screen } from '@/components/ui';
import { useRouteParams } from '@/components/sheetContext';
import { TeamBadge } from '@/season/Badge';
import { colors, radius, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

type Member = { id: string; name: string; role?: string | null; number?: number | string | null; nationality?: string | null; photoUrl?: string | null; captain?: boolean };
type Roster = { team?: string; sport?: string; members: Member[]; count?: number; source?: string; note?: string | null };

export default function TeamScreen() {
  const { url, sport, team } = useRouteParams<{ url?: string; sport?: string; team?: string }>();
  // The server names the address; otherwise it is built from the sport and the team's name.
  const path = url ? decodeURIComponent(String(url)) : `/sports/teams/roster?sport=${encodeURIComponent(String(sport ?? ''))}&team=${encodeURIComponent(String(team ?? ''))}`;
  const q = useQuery({ queryKey: ['team-roster', path], enabled: !!(url || team), queryFn: () => api<Roster>(path), staleTime: 5 * 60_000 });
  const r = q.data;
  return (
    <Screen title={r?.team ?? (team ? String(team) : tr('Team'))}>
      {q.isLoading ? <Loading /> : null}
      <Problem error={q.error} />
      {r && !r.members?.length ? <Empty>{r.note ?? tr('No team members listed yet.')}</Empty> : null}
      {(r?.members ?? []).map(m => (
        <Card key={m.id} title={`${m.name}${m.captain ? ' (C)' : ''}`} detail={[m.role, m.number != null ? `#${m.number}` : undefined, m.nationality].filter(Boolean).join(' · ') || undefined}
          icon={undefined}>
          {m.photoUrl ? <Image source={{ uri: m.photoUrl }} style={styles.photo} accessibilityLabel={m.name} /> : null}
        </Card>
      ))}
      {r?.members?.length && r.note ? <Muted>{r.note}</Muted> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ photo: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: colors.surface } });
