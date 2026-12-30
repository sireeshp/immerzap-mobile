/** Game royalties: Credits a fan earns when other people play a game they built, in a room somebody else hosts. Rules and my earnings. */
import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Empty, go, Heading, Loading, Muted, Problem, Wrap } from '@/components/ui';
import { day } from '@/shop/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Rules { enabled: boolean; creditsPerPlay: number; minPlayers: number; maxPlaysPerGamePerDay: number; maxCreditsPerAuthorPerDay: number; maxPlaysPerHostPerGamePerDay: number; notice?: string }
interface Earnings {
  enabled?: boolean; notice?: string; totalCredits: number; todayCredits: number; last7DaysCredits: number; totalPlays: number; creditsLeftToday: number;
  games: { gameId: string; title: string; plays: number; paidPlays: number; creditsEarned: number }[];
  recent: { playId: string; gameId: string; title: string; players: number; credits: number; status: 'paid' | 'capped' | string; reason?: string; at: string }[];
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={{ flex: 1, minWidth: 100, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.m, gap: 2 }}>
      <Text style={{ color: colors.text, fontSize: sizes.xl, fontWeight: '800' }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' }}>{label.toUpperCase()}</Text>
    </View>
  );
}

export default function GameRoyalties(_: FeatureProps) {
  const rules = useQuery({ queryKey: ['game-royalty-rules'], queryFn: () => api<Rules>('/creators/games/royalty-rules'), retry: false });
  const mine = useQuery({ queryKey: ['game-royalty-earnings'], queryFn: () => api<Earnings>('/creators/games/earnings'), retry: false });
  const r = rules.data, e = mine.data;
  const off = (r && !r.enabled) || (e && e.enabled === false);
  return (
    <>
      <Muted>{tr('Build a game, then earn Credits when other people play it in rooms that they host. Credits are for use in the app and are never cash.')}</Muted>
      {off ? <Muted>{tr('Game royalties are switched off right now.')}</Muted> : null}
      <Problem error={rules.error ?? mine.error} />

      <Heading>{tr('Your royalties')}</Heading>
      {mine.isLoading ? <Loading /> : null}
      {e ? (
        <>
          <Wrap><Stat label={tr('Today')} value={e.todayCredits} /><Stat label={tr('Last 7 days')} value={e.last7DaysCredits} /><Stat label={tr('All time')} value={e.totalCredits} /></Wrap>
          <Muted>{`${e.totalPlays} ${tr('qualifying plays')} · ${e.creditsLeftToday} ${tr('Credits still possible today')}`}</Muted>
          {!e.games.length ? <Empty>{tr('No plays of your games yet. Build a game and share it; royalties start when others host it.')}</Empty> : null}
          {e.games.map(g => <Card key={g.gameId} title={g.title || tr('Your game')} detail={`${g.plays} ${tr('plays')} · ${g.paidPlays} ${tr('paid')} · ${g.creditsEarned} ${tr('Credits')}`} />)}
          {e.recent.length ? <Heading>{tr('Recent plays')}</Heading> : null}
          {e.recent.map(p => (
            <Card key={p.playId} title={p.title || tr('Your game')}
              detail={[`${p.players} ${tr('players')}`, p.status === 'paid' ? `+${p.credits} ${tr('Credits')}` : tr('Not paid'), p.status === 'paid' ? undefined : p.reason, day(p.at)].filter(Boolean).join(' · ')} />
          ))}
        </>
      ) : null}
      <Button label={tr('BUILD A GAME')} onPress={() => go('/games/create')} />

      <Heading>{tr('How it works')}</Heading>
      {r ? (
        <Card title={`${r.creditsPerPlay} ${tr('Credits per qualifying play')}`}>
          <Muted>{`${tr('A play counts when at least')} ${r.minPlayers} ${tr('people take part.')}`}</Muted>
          <Muted>{`${tr('Caps')}: ${r.maxPlaysPerGamePerDay} ${tr('paid plays per game a day')}, ${r.maxPlaysPerHostPerGamePerDay} ${tr('per host per game a day')}, ${r.maxCreditsPerAuthorPerDay} ${tr('Credits per author a day')}.`}</Muted>
          {r.notice ? <Muted>{r.notice}</Muted> : null}
        </Card>
      ) : rules.isLoading ? <Loading /> : null}
    </>
  );
}
