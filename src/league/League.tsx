/** Creator leagues: a creator's code is their own free league, and fans play against them on a table. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Image, Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, go, Heading, Loading, Muted, PlayerPhoto, Problem } from '@/components/ui';
import { rememberCreator, savedCreator } from '@/share/api';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export interface LeagueCard {
  code: string; title: string; creator: { userId: string; displayName: string; avatarUrl?: string | null };
  members: number; joined: boolean; isCreator: boolean; inAnotherLeague?: boolean; link?: string;
  tagline?: string | null; accent?: string | null; bannerUrl?: string | null;
  sponsor?: { name: string; logoUrl?: string | null; url?: string | null; label?: string; disclosure?: string } | null;
}
interface Joined extends LeagueCard { changed?: boolean; yourLeague?: { title?: string; code?: string } | string | null }
interface Row { rank: number; userId: string; displayName: string; avatarUrl?: string | null; points: number; isCreator?: boolean; isCurrentUser?: boolean }
type Period = 'weekly' | 'daily' | 'all';
const PERIODS: [Period, string][] = [['weekly', 'Weekly'], ['daily', 'Today'], ['all', 'All']];

export const useLeagueCard = (code?: string) => useQuery({ queryKey: ['league', code], enabled: !!code, retry: false, queryFn: () => api<LeagueCard>(`/leagues/${encodeURIComponent(code!)}`) });
/** The league this person plays in, or runs. */
export const useMyLeague = () => {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['my-league'], enabled: signedIn, retry: false, staleTime: 120_000, queryFn: async () => (await api<{ league: LeagueCard | null }>('/me/league')).league });
};

const where = (l: Joined['yourLeague']) => (typeof l === 'string' ? l : l?.title ?? '');

/** The Join button: signs you in first when you are not, and says so when you already play in another league. */
function JoinButton({ card }: { card: LeagueCard }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [said, setSaid] = useState('');
  const join = useMutation({
    mutationFn: () => api<Joined>(`/leagues/${encodeURIComponent(card.code)}/join`, { method: 'POST' }),
    onSuccess: r => {
      if (r.changed === false && r.yourLeague) setSaid(`${tr('You already play in')} ${where(r.yourLeague)}`);
      client.invalidateQueries({ queryKey: ['league'] }); client.invalidateQueries({ queryKey: ['my-league'] });
    },
  });
  if (card.joined || card.isCreator) return null;
  return (
    <>
      <Problem error={join.error} />
      {said ? <Text style={styles.note}>{said}</Text> : null}
      {card.inAnotherLeague && !said ? <Text style={styles.note}>{tr('You already play in another league. The first one you join stays.')}</Text> : null}
      <Button
        label={`${tr('JOIN')} ${card.creator.displayName.toUpperCase()}'S ${tr('LEAGUE')}`} busy={join.isPending}
        onPress={async () => {
          if (!signedIn) { await rememberCreator(card.code); go(`/sign-in?next=${encodeURIComponent(`/league/${card.code}`)}`); return; }
          join.mutate();
        }}
      />
    </>
  );
}

function Table({ code }: { code: string }) {
  const [period, setPeriod] = useState<Period>('weekly');
  const board = useQuery({ queryKey: ['league-board', code, period], retry: false, queryFn: () => api<{ items: Row[]; members: number }>(`/leagues/${encodeURIComponent(code)}/leaderboard?period=${period}`) });
  return (
    <>
      <View style={styles.tabs} accessibilityRole="tablist">
        {PERIODS.map(([p, label]) => (
          <Pressable key={p} accessibilityRole="tab" accessibilityState={{ selected: period === p }} onPress={() => setPeriod(p)} style={[styles.tab, period === p && styles.tabOn]}>
            <Text style={[styles.tabText, period === p && styles.tabTextOn]}>{tr(label)}</Text>
          </Pressable>
        ))}
      </View>
      {board.isLoading ? <Loading /> : null}
      <Problem error={board.error} />
      {board.data && !board.data.items.length ? <Muted>{tr('No points yet. Make a pick and you are on the table.')}</Muted> : null}
      <View style={styles.table}>
        {(board.data?.items ?? []).map(r => (
          <View key={r.userId} style={[styles.row, r.isCurrentUser && styles.me]}>
            <Text style={styles.rank}>{r.rank}</Text>
            <PlayerPhoto url={r.avatarUrl ?? undefined} name={r.displayName} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{r.displayName}</Text>
              {r.isCreator || r.isCurrentUser ? <Text style={styles.tag}>{[r.isCreator && tr('CREATOR'), r.isCurrentUser && tr('YOU')].filter(Boolean).join(' · ')}</Text> : null}
            </View>
            <Text style={styles.points}>{r.points}</Text>
          </View>
        ))}
      </View>
    </>
  );
}


/** A league sponsor. The "Sponsored" label always sits next to it. */
function Sponsor({ sponsor }: { sponsor?: LeagueCard['sponsor'] }) {
  if (!sponsor) return null;
  const open = sponsor.url && /^https:\/\//.test(sponsor.url) ? () => Linking.openURL(sponsor.url!).catch(() => undefined) : undefined;
  return (
    <Pressable accessibilityRole={open ? 'link' : 'text'} onPress={open} style={styles.sponsor}>
      {sponsor.logoUrl ? <Image source={{ uri: sponsor.logoUrl }} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.tag}>{(sponsor.label ?? 'Sponsored').toUpperCase()}</Text>
        <Text style={styles.name}>{sponsor.disclosure ?? `${tr('Sponsored by')} ${sponsor.name}`}</Text>
      </View>
    </Pressable>
  );
}

/** Cities in this league, on points. Only shows when someone has a City Badge. */
function CityWars({ code }: { code: string }) {
  const wars = useQuery({ queryKey: ['league-city-wars', code], retry: false, queryFn: () => api<{ items: { rank: number; city: string; players: number; points: number }[] }>(`/leagues/${encodeURIComponent(code)}/city-wars?period=weekly`) });
  const items = wars.data?.items ?? [];
  if (!items.length) return null;
  return (
    <>
      <Heading>{tr('City Wars')}</Heading>
      <View style={styles.table}>
        {items.map(r => (
          <View key={r.city} style={styles.row}>
            <Text style={styles.rank}>{r.rank}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{r.city}</Text>
              <Text style={styles.note}>{`${r.players} ${tr('players')}`}</Text>
            </View>
            <Text style={styles.points}>{r.points}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

/** What can be played in this league. Planned ones are shown greyed, never as a button. */
function Challenges({ code }: { code: string }) {
  const list = useQuery({ queryKey: ['league-challenges', code], retry: false, queryFn: () => api<{ items: { id: string; title: string; blurb: string; status: 'live' | 'planned' }[] }>(`/leagues/${encodeURIComponent(code)}/challenges`) });
  const items = list.data?.items ?? [];
  if (!items.length) return null;
  return (
    <>
      <Heading>{tr('Challenges')}</Heading>
      {items.map(i => (
        <View key={i.id} style={[styles.box, i.status !== 'live' && { opacity: 0.55 }]}>
          <Text style={styles.name}>{i.title}</Text>
          <Text style={styles.note}>{i.blurb}</Text>
          <Text style={styles.tag}>{i.status === 'live' ? tr('LIVE') : tr('COMING SOON')}</Text>
        </View>
      ))}
    </>
  );
}

/** On a finished match: how many in the league beat the creator. Nothing until it settles. */
export function FansVersusCreator({ matchId }: { matchId: string }) {
  const mine = useMyLeague();
  const code = mine.data?.code;
  const v = useQuery({
    queryKey: ['league-versus', code, matchId], enabled: !!code, retry: false,
    queryFn: () => api<{ state: 'waiting' | 'settled'; fansBeatCreatorPercent: number | null; creatorPoints: number | null; fanAverage: number | null; fansPlayed: number; topFans: { userId: string; displayName: string; points: number }[] }>(`/leagues/${encodeURIComponent(code!)}/versus?matchId=${encodeURIComponent(matchId)}`),
  });
  const d = v.data;
  if (!mine.data || !d || d.state !== 'settled' || d.fansBeatCreatorPercent == null) return null;
  const name = mine.data.creator.displayName;
  return (
    <View style={styles.joinCard}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title}>{`${d.fansBeatCreatorPercent}% ${tr('of the league beat')} ${name}`}</Text>
        <Text style={styles.note}>{`${name}: ${d.creatorPoints ?? 0} ${tr('points')} · ${tr('fans average')} ${d.fanAverage ?? 0} · ${d.fansPlayed} ${tr('played')}`}</Text>
        {d.topFans.length ? <Text style={styles.note}>{`${tr('Top fans')}: ${d.topFans.slice(0, 3).map(f => `${f.displayName} ${f.points}`).join(' · ')}`}</Text> : null}
      </View>
    </View>
  );
}

/** What the creator shares: their code and link. */
function CreatorPanel({ card }: { card: LeagueCard }) {
  const link = card.link || `https://app.immerzap.com/join?creator=${encodeURIComponent(card.code)}`;
  const [copied, setCopied] = useState(false);
  return (
    <View style={styles.box}>
      <Text style={styles.eyebrow}>{tr('YOUR LEAGUE CODE')}</Text>
      <Text style={styles.code}>{card.code}</Text>
      <Text style={styles.note} selectable>{link}</Text>
      <Button label={copied ? tr('COPIED') : tr('COPY LINK')} onPress={async () => { await Clipboard.setStringAsync(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }} />
      <Button secondary label={tr('SHARE')} onPress={() => Share.share({ message: `${tr('Join my league on Immerzap')}: ${link}`, url: link }).catch(() => undefined)} />
      <Muted>{`${card.members} ${tr('members')}`}</Muted>
    </View>
  );
}

/** One league: who runs it, the join button, the table. */
export function LeagueView({ code }: { code: string }) {
  const card = useLeagueCard(code);
  if (card.isLoading) return <Loading />;
  if (!card.data) return <><Problem error={card.error} /><Muted>{tr('That league was not found.')}</Muted></>;
  const c = card.data;
  return (
    <>
      <View style={[styles.box, c.accent ? { borderColor: c.accent } : null]}>
        {c.bannerUrl ? <Image source={{ uri: c.bannerUrl }} style={styles.banner} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
        <View style={styles.head}>
          <PlayerPhoto url={c.creator.avatarUrl ?? undefined} name={c.creator.displayName} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, c.accent ? { color: c.accent } : null]}>{c.title}</Text>
            {c.tagline ? <Text style={styles.note}>{c.tagline}</Text> : null}
            <Text style={styles.note}>{`${tr('Run by')} ${c.creator.displayName} · ${c.members} ${tr('members')}`}</Text>
          </View>
        </View>
        <Sponsor sponsor={c.sponsor} />
        <JoinButton card={c} />
      </View>
      {c.isCreator ? <CreatorPanel card={c} /> : null}
      <Heading>{tr('Table')}</Heading>
      <Table code={c.code} />
      <CityWars code={c.code} />
      <Challenges code={c.code} />
    </>
  );
}

/** "Join {creator}'s league": for someone who came through a creator's link and has no league yet. */
export function LeagueJoinCard() {
  const { signedIn } = useSession();
  const [code, setCode] = useState('');
  const mine = useMyLeague();
  useEffect(() => { savedCreator().then(c => setCode(c ?? '')); }, [signedIn]);
  const card = useLeagueCard(code || undefined);
  const c = card.data;
  if (!code || !c || c.joined || c.isCreator || c.inAnotherLeague || mine.data) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => go(`/league/${encodeURIComponent(c.code)}`)} style={styles.joinCard}>
      <PlayerPhoto url={c.creator.avatarUrl ?? undefined} name={c.creator.displayName} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{`${tr('Join')} ${c.creator.displayName}${tr('’s league')}`}</Text>
        <Text style={styles.note}>{tr('Free. Play against them on the table.')}</Text>
      </View>
      <Text style={styles.joinText}>{tr('JOIN')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  note: { color: colors.textMuted, fontSize: sizes.s },
  eyebrow: { color: colors.textDim, fontSize: sizes.xs, ...typography.eyebrow },
  code: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  tabs: { flexDirection: 'row', gap: spacing.s },
  tab: { paddingVertical: spacing.s, paddingHorizontal: spacing.l, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  tabOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  tabText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  tabTextOn: { color: colors.textInverse },
  table: { backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingVertical: spacing.s, paddingHorizontal: spacing.m, borderBottomWidth: 1, borderBottomColor: colors.border },
  me: { backgroundColor: colors.surface },
  rank: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '800', width: 28, textAlign: 'center' },
  name: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  tag: { color: colors.brand, fontSize: 10, fontWeight: '800' },
  points: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  joinCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, margin: spacing.m, padding: spacing.m, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.brand, borderRadius: radius.md },
  banner: { width: '100%', height: 120, borderRadius: radius.md, backgroundColor: colors.surface },
  sponsor: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.s, borderRadius: radius.md, backgroundColor: colors.surface },
  logo: { width: 40, height: 40 },
  joinText: { color: colors.brand, fontSize: sizes.s, ...typography.eyebrow },
});
