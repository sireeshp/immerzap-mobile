/** Analysis depth: pick how deep the match analysis goes. Levels, what each includes, your monthly allowance, packs and unlocking. Paid with Credits, your plan's allowance or a pack. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Heading, Loading, Muted, Problem } from '@/components/ui';
import { enc } from '@/social/api';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

interface Level { level: number; name: string; description?: string; sold?: boolean; unlocked?: boolean; priceCredits?: number | null; canUseAllowance?: boolean }
interface Grant { packId: string; grantId?: string; name?: string; unlimited?: boolean; remaining?: number | null; maxLevel: number; expiresAt?: string | number }
interface Pack { packId: string; name: string; priceCredits: number; unlocks: number; maxLevel: number; validHours: number }
interface Allowance { monthly: number; used: number; left: number; upToLevel: number }
interface Access {
  matchId: string; level: number; via?: string; levels: Level[]; allowance: Allowance; packs: Grant[]; offers: Pack[]; credits?: number | null; notice?: string | null;
  planUpsell?: { name?: string; display?: string } | null;
}
interface Usage { plan: string; includedLevel: number; allowance: Allowance; packs: Grant[]; credits?: number | null; creditsSpentTotal: number; recent: { matchId: string; level: number; source: string; credits?: number | null }[] }
interface Levels { enabled: boolean; levels: Level[]; notice?: string | null }

const SOURCE: Record<string, string> = { allowance: 'your plan allowance', credits: 'Credits', pack: 'a pack', unlock: 'an unlock' };
const left = (g: Grant) => (g.unlimited ? tr('unlimited until it ends') : `${g.remaining ?? 0} ${tr('matches left')}`);

function Match({ matchId }: { matchId: string }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ['depth', matchId], retry: false, queryFn: () => api<Access>(`/analysis/matches/${enc(matchId)}/access`) });
  const unlock = useMutation({
    mutationFn: (v: { level: number; payWith: string; packId?: string }) => api(`/analysis/matches/${enc(matchId)}/unlock`, { body: v }),
    onSuccess: () => { ['depth', 'match', 'depth-usage'].forEach(k => client.invalidateQueries({ queryKey: [k] })); },
  });
  if (q.isLoading) return <Loading />;
  const a = q.data;
  if (!a) return <Problem error={q.error} />;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{`${tr('This match')}: ${tr('level')} ${a.level}`}</Heading>
      {a.notice ? <Muted>{a.notice}</Muted> : null}
      {a.levels.map(l => {
        const grant = a.packs.find(g => !g.unlimited && g.maxLevel >= l.level && (g.remaining ?? 0) > 0);
        const buy = (payWith: string) => unlock.mutate({ level: l.level, payWith, packId: payWith === 'pack' ? grant?.grantId : undefined });
        return (
          <Card key={l.level} title={`${l.level}. ${l.name}${l.unlocked ? '  \u2713' : ''}`} detail={l.description}>
            {!l.unlocked && !l.sold ? <Muted>{tr('Not on sale for this match.')}</Muted> : null}
            {!l.unlocked && l.sold ? (
              <>
                {l.canUseAllowance ? <Button label={`${tr('USE ONE OF YOUR')} ${a.allowance.left} ${tr('INCLUDED')}`} busy={unlock.isPending} onPress={() => buy('allowance')} /> : null}
                {grant ? <Button secondary label={`${tr('USE MY PACK')}${grant.name ? `: ${grant.name}` : ''}`} busy={unlock.isPending} onPress={() => buy('pack')} /> : null}
                {l.priceCredits != null ? <Button secondary label={`${tr('UNLOCK FOR')} ${l.priceCredits} ${tr('CREDITS')}`} busy={unlock.isPending} onPress={() => buy('credits')} /> : null}
              </>
            ) : null}
          </Card>
        );
      })}
      {a.credits != null ? <Muted>{`${tr('Your Credits')}: ${a.credits}`}</Muted> : null}
      {a.planUpsell && a.levels.some(l => !l.unlocked && l.sold) ? <Muted>{`${tr('Included with')} ${a.planUpsell.name}${a.planUpsell.display ? ` (${a.planUpsell.display})` : ''}.`}</Muted> : null}
      {unlock.isSuccess ? <Muted>{tr('Unlocked. The deeper analysis is now on the match.')}</Muted> : null}
      <Problem error={unlock.error} />
    </View>
  );
}

function Packs() {
  const client = useQueryClient();
  const buyId = useRef(`b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);
  const q = useQuery({ queryKey: ['depth-packs'], retry: false, queryFn: () => api<{ packs: Pack[]; mine: Grant[] }>('/analysis/packs') });
  const buy = useMutation({
    mutationFn: (id: string) => api(`/analysis/packs/${enc(id)}/buy`, { body: { buyId: buyId.current } }),
    onSuccess: () => { buyId.current = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; ['depth-packs', 'depth-usage', 'depth'].forEach(k => client.invalidateQueries({ queryKey: [k] })); },
  });
  const p = q.data;
  if (!p?.packs.length) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Packs')}</Heading>
      <Muted>{tr('A pack opens several matches, or any number for a short time, up to the level shown. Paid with Credits.')}</Muted>
      {p.packs.map(k => (
        <Card key={k.packId} title={k.name} detail={`${k.unlocks ? `${k.unlocks} ${tr('matches')}` : tr('Any number of matches')} · ${tr('up to level')} ${k.maxLevel} · ${k.validHours}h`}>
          <Button secondary label={`${tr('BUY FOR')} ${k.priceCredits} ${tr('CREDITS')}`} busy={buy.isPending && buy.variables === k.packId} onPress={() => buy.mutate(k.packId)} />
        </Card>
      ))}
      <Problem error={buy.error} />
    </View>
  );
}

function Mine() {
  const q = useQuery({ queryKey: ['depth-usage'], retry: false, queryFn: () => api<Usage>('/analysis/me/usage') });
  const u = q.data;
  if (!u) return <Problem error={q.error} />;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Your allowance')}</Heading>
      <Muted>{u.allowance.monthly ? `${u.allowance.left} ${tr('of')} ${u.allowance.monthly} ${tr('deep matches left this month, up to level')} ${u.allowance.upToLevel}.` : tr('Your plan has no monthly allowance. Upgrade, or unlock with Credits or a pack.')}</Muted>
      <Muted>{`${tr('Every match includes level')} ${u.includedLevel}.`}</Muted>
      {u.packs.map(g => <Muted key={g.grantId ?? g.packId}>{`${g.name ?? g.packId}: ${left(g)}`}</Muted>)}
      {u.recent.length ? <Heading>{tr('Recent unlocks')}</Heading> : null}
      {u.recent.slice(0, 5).map((r, i) => <Muted key={i}>{`${tr('Level')} ${r.level} ${tr('with')} ${tr(SOURCE[r.source] ?? r.source)}${r.credits ? ` · ${r.credits} ${tr('Credits')}` : ''}`}</Muted>)}
    </View>
  );
}

/** Without a match: what each level includes. */
function Overview() {
  const q = useQuery({ queryKey: ['depth-levels'], retry: false, queryFn: () => api<Levels>('/analysis/levels') });
  if (q.isLoading) return <Loading />;
  if (!q.data) return <Problem error={q.error} />;
  return (
    <View style={{ gap: spacing.s }}>
      {q.data.notice ? <Muted>{q.data.notice}</Muted> : null}
      {q.data.levels.map(l => <Card key={l.level} title={`${l.level}. ${l.name}`} detail={`${l.description ?? ''}${l.level > 1 && l.priceCredits ? ` · ${l.priceCredits} ${tr('Credits')} ${tr('a match')}` : ''}`} />)}
      <Muted>{tr('Open a match to unlock a deeper level for it.')}</Muted>
    </View>
  );
}

export default function AnalysisDepth({ matchId }: FeatureProps) {
  return (
    <View style={{ gap: spacing.m }}>
      <Muted>{tr('Choose how deep the analysis goes. Level 1 is free on every match. Deeper levels add win chances, key matchups and more. Open a level with your plan\u2019s monthly allowance, a pack, or Credits.')}</Muted>
      {matchId ? <Match matchId={matchId} /> : <Overview />}
      <Mine />
      <Packs />
    </View>
  );
}
