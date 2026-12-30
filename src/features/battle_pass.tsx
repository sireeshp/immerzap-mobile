/** Battle Pass: earn XP by playing, level up, and take the free and premium reward of each level. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Chip, Empty, go, Heading, Loading, Muted, Problem, Windowed, Wrap } from '@/components/ui';
import { enc } from '@/social/api';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Summary {
  seasonId: string; title: string; tag?: string; sport?: string; endAt: string; active: boolean; levels: number; xp: number; level: number;
  xpIntoLevel: number; xpForNext: number | null; maxed: boolean; premium: boolean; premiumSource?: string | null; premiumCredits: number; premiumIncludedPlans?: string[];
}
interface Reward { type: string; amount?: number; name?: string; claimed: boolean; claimable: boolean; locked: boolean }
interface Level { level: number; xpToReach: number; reached: boolean; free: Reward | null; premium: Reward | null }
interface Current { enabled: boolean; items: Summary[]; xpSources?: { prediction?: number; daily?: number; game_show?: number; dailyXpCap?: number } }
interface SeasonView extends Summary { track: Level[] }

const day = (iso: string) => new Date(iso).toLocaleDateString();

function Bar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 100;
  return (
    <View style={{ height: 8, borderRadius: radius.sm, backgroundColor: colors.border, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: 8, backgroundColor: colors.brand }} />
    </View>
  );
}

function RewardLine({ r, track, level, onClaim, busy }: { r: Reward | null; track: 'free' | 'premium'; level: number; onClaim: (l: number, t: 'free' | 'premium') => void; busy: boolean }) {
  if (!r) return null;
  const state = r.claimed ? tr('Taken') : r.claimable ? '' : r.locked ? tr('Premium only') : tr('Not reached');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.s, justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.textMuted, fontSize: sizes.xs, fontWeight: '800' }}>{(track === 'free' ? tr('FREE') : tr('PREMIUM'))}</Text>
        <Text style={{ color: colors.text, fontSize: sizes.m }}>{r.name || r.type}</Text>
      </View>
      {r.claimable ? <Chip label={tr('TAKE')} on onPress={() => !busy && onClaim(level, track)} /> : <Text style={{ color: r.claimed ? colors.win : colors.textMuted, fontSize: sizes.s }}>{state}</Text>}
    </View>
  );
}

function Season({ s }: { s: Summary }) {
  const client = useQueryClient();
  const [all, setAll] = useState(false);
  const view = useQuery({ queryKey: ['battle-pass', s.seasonId], queryFn: () => api<SeasonView>(`/battle-pass/seasons/${enc(s.seasonId)}`) });
  const refresh = () => { client.invalidateQueries({ queryKey: ['battle-pass'] }); client.invalidateQueries({ queryKey: ['points'] }); };
  const claim = useMutation({ mutationFn: (v: { level: number; track: string }) => api(`/battle-pass/seasons/${enc(s.seasonId)}/claim`, { body: v }), onSuccess: refresh });
  const claimAll = useMutation({ mutationFn: () => api(`/battle-pass/seasons/${enc(s.seasonId)}/claim-all`, { body: {} }), onSuccess: refresh });
  const premium = useMutation({ mutationFn: () => api(`/battle-pass/seasons/${enc(s.seasonId)}/premium`, { body: {} }), onSuccess: refresh });
  const v = view.data ?? s;
  const track = view.data?.track ?? [];
  const waiting = track.filter(l => l.free?.claimable || l.premium?.claimable).length;
  const shown = all ? track : track.filter(l => l.free?.claimable || l.premium?.claimable || (!l.reached && l.level <= v.level + 3));
  return (
    <Card title={s.title} detail={[s.tag, `${tr('Ends')} ${day(s.endAt)}`].filter(Boolean).join(' · ')}>
      <Text style={{ color: colors.text, fontSize: sizes.xl, fontWeight: '800' }}>{`${tr('Level')} ${v.level} / ${s.levels}`}</Text>
      {v.maxed ? <Muted>{tr('Top level reached.')}</Muted> : (
        <>
          <Bar value={v.xpIntoLevel} max={v.xpForNext ?? 0} />
          <Muted>{`${v.xpIntoLevel.toLocaleString()} / ${(v.xpForNext ?? 0).toLocaleString()} XP ${tr('to level')} ${v.level + 1}`}</Muted>
        </>
      )}
      {v.premium ? <Muted>{`\u2713 ${tr('Premium track open')}${v.premiumSource === 'plan' ? ` (${tr('included in your plan')})` : ''}`}</Muted> : (
        <Button secondary label={`${tr('OPEN PREMIUM')} · ${s.premiumCredits} ${tr('CREDITS')}`} busy={premium.isPending} onPress={() => premium.mutate()} />
      )}
      {!v.premium && s.premiumIncludedPlans?.length ? <Muted>{`${tr('Free with')} ${s.premiumIncludedPlans.join(', ')}.`}</Muted> : null}
      {waiting ? <Button label={`${tr('TAKE ALL REWARDS')} (${waiting})`} busy={claimAll.isPending} onPress={() => claimAll.mutate()} /> : null}
      <Problem error={view.error ?? claim.error ?? claimAll.error ?? premium.error} />
      {view.isLoading ? <Loading /> : null}
      <Heading>{tr('Rewards')}</Heading>
      {!shown.length && view.data ? <Muted>{tr('Nothing to take yet. Keep playing to level up.')}</Muted> : null}
      <Windowed items={shown} noun="levels" gap={spacing.s} render={l => (
        <View key={l.level} style={{ gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.s }}>
          <Text style={{ color: colors.text, fontWeight: '800' }}>{`${tr('Level')} ${l.level}`}</Text>
          <RewardLine r={l.free} track="free" level={l.level} busy={claim.isPending} onClaim={(lv, t) => claim.mutate({ level: lv, track: t })} />
          <RewardLine r={l.premium} track="premium" level={l.level} busy={claim.isPending} onClaim={(lv, t) => claim.mutate({ level: lv, track: t })} />
        </View>
      )} />
      {track.length > shown.length || all ? <Wrap><Chip label={all ? tr('SHOW LESS') : tr('SHOW EVERY LEVEL')} onPress={() => setAll(!all)} /></Wrap> : null}
    </Card>
  );
}

export default function BattlePass(_: FeatureProps) {
  const cur = useQuery({ queryKey: ['battle-pass'], queryFn: () => api<Current>('/battle-pass') });
  const x = cur.data?.xpSources;
  return (
    <>
      <Body>{tr('Play to earn XP. Every level unlocks a free reward, and the premium track adds more. Rewards are Points, streak shields, badges and collectables. Points have no cash value.')}</Body>
      <Problem error={cur.error} />
      {cur.isLoading ? <Loading /> : null}
      {cur.data && (!cur.data.enabled || !cur.data.items.length) ? <Empty>{tr('No Battle Pass season is running right now. Check back soon.')}</Empty> : null}
      {(cur.data?.items ?? []).map(s => <Season key={s.seasonId} s={s} />)}
      {x ? (
        <Card title={tr('How to earn XP')}>
          {x.prediction ? <Muted>{`${x.prediction} XP ${tr('for each prediction')}`}</Muted> : null}
          {x.daily ? <Muted>{`${x.daily} XP ${tr('for your daily challenge')}`}</Muted> : null}
          {x.game_show ? <Muted>{`${x.game_show} XP ${tr('for a game show')}`}</Muted> : null}
          {x.dailyXpCap ? <Muted>{`${tr('Up to')} ${x.dailyXpCap} XP ${tr('a day')}.`}</Muted> : null}
          <Wrap><Chip label={tr('MAKE A PREDICTION')} onPress={() => go('/matches')} /></Wrap>
        </Card>
      ) : null}
    </>
  );
}
