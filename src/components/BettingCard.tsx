/** A match to bet on or predict, drawn as the v5-2 design: status, score line, one market as big tiles, and the way in. */
import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { toggleLeg, useSlip } from '@/play/betting';
import { isPredict, useExperience } from '@/play/betMode';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { BettingMarket, ContentItem } from '@/types/content';
import { CardActions } from './cardActions';
import { openItem } from './openItem';
import { go } from './ui';

/** "Starts in 5 min", "Starts in 2 h 10 min". */
export function startsIn(seconds: number): string {
  if (seconds <= 0) return 'Starting now';
  const min = Math.ceil(seconds / 60);
  if (min < 60) return `Starts in ${min} min`;
  const h = Math.floor(min / 60);
  return `Starts in ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
}

/** What is happening in the match, in the server's words. */
export function statusLine(b: { status?: string; score?: string; clock?: string; startsInSeconds?: number }): string {
  if (b.status === 'live') return [b.score, b.clock].filter(Boolean).join(' · ');
  if (b.status === 'finished') return b.score ? `Final ${b.score}` : 'Finished';
  return b.startsInSeconds != null ? startsIn(b.startsInSeconds) : '';
}

/** The first market the server lists, as every choice in it. */
export function firstMarket(markets: BettingMarket[] = []): BettingMarket[] {
  const type = markets[0]?.marketType;
  return markets.filter(m => m.marketType === type);
}

/** The server's lifecycle words for the badge when it sent none. */
const LIFECYCLE: Record<string, string> = {
  starting_soon: 'STARTING SOON', toss: 'TOSS', lineup_confirmed: 'LINEUPS', paused: 'PAUSED', innings_break: 'INNINGS BREAK', rain_delay: 'RAIN DELAY',
  interrupted: 'INTERRUPTED', postponed: 'POSTPONED', abandoned: 'ABANDONED', cancelled: 'CANCELLED', completed: 'FT', result_pending: 'RESULT PENDING', settled: 'SETTLED', corrected: 'CORRECTED',
};

function Status({ status, label }: { status?: string; label?: string }) {
  if (status === 'live') {
    return <View style={styles.live}><View style={styles.dot} /><Text style={styles.liveText}>{label || 'LIVE'}</Text></View>;
  }
  return <View style={styles.tag}><Text style={styles.tagText}>{label || (status === 'finished' ? 'FT' : 'UPCOMING')}</Text></View>;
}

/** "Starts in 5 min", counted down here from the seconds the server sent. */
function useStartsIn(seconds: number | undefined, on: boolean): string {
  const [from] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on || seconds == null) return;
    const t = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(t);
  }, [on, seconds]);
  if (!on || seconds == null) return '';
  return startsIn(Math.max(0, seconds - Math.round((Date.now() - from) / 1000)));
}

export function BettingCard({ item }: { item: ContentItem }) {
  const info = item.info ?? {};
  const betting = info.betting;
  const slip = useSlip();
  const exp = useExperience();
  if (!betting) return null;
  const predict = isPredict(exp);
  const tint = predict ? colors.predict : colors.betting;
  // One answer is not a choice (the server has dropped the other side), so such a market is not offered.
  const offered = betting.enabled === false ? [] : firstMarket(betting.markets);
  const choices = offered.length >= 2 ? offered : [];
  const line = statusLine(betting);
  const live = betting.status === 'live';
  const open = betting.status !== 'finished';
  const main = item.actions?.[0];
  const teams = betting.teams ?? [];
  const badge = info.badgeLabel === 'SOON' ? 'UPCOMING' : info.badgeLabel || (betting.lifecycle ? LIFECYCLE[betting.lifecycle] : undefined);
  const wait = useStartsIn(betting.startsInSeconds, betting.status !== 'live' && betting.status !== 'finished');
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Status status={betting.status} label={badge} />
        <Text style={styles.league} numberOfLines={1}>{info.subtitle ?? betting.league}</Text>
        {predict && choices.length ? <Text style={[styles.pts, { color: tint }]}>+{exp.rewardPoints} pts</Text> : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${info.title}, ${line}`} onPress={() => openItem(item)} style={{ gap: 4 }}>
        {teams.length >= 2 ? (
          teams.slice(0, 2).map(t => (
            <View key={t.teamId ?? t.name} style={styles.team}>
              <View style={[styles.crest, { borderColor: t.color ?? colors.border }]}><Text style={[styles.crestText, { color: t.color ?? colors.text }]}>{t.shortName ?? t.name.slice(0, 3).toUpperCase()}</Text></View>
              <Text style={[styles.teamName, t.isBatting && { fontWeight: '800' }]} numberOfLines={1}>{t.name}{t.isBatting ? '  ●' : ''}</Text>
              {t.score ? <Text style={styles.teamScore}>{t.score}{t.overs ? ` (${t.overs})` : ''}</Text> : null}
            </View>
          ))
        ) : <Text style={styles.title} numberOfLines={2}>{info.title}</Text>}
        {betting.summary ? <Text style={[styles.line, live && styles.lineLive]}>{betting.summary}</Text>
          : (live || betting.status === 'finished') ? (line ? <Text style={[styles.line, live && styles.lineLive]}>{line}</Text> : null)
          : wait ? <Text style={styles.line}>{wait}</Text> : line ? <Text style={styles.line}>{line}</Text> : null}
        {(betting.videoAvailable || betting.aiAvailable || betting.statisticsAvailable) ? (
          <Text style={styles.extras}>{[betting.videoAvailable && 'Video', betting.statisticsAvailable && 'Stats', betting.aiAvailable && 'AI'].filter(Boolean).join(' · ')}</Text>
        ) : null}
      </Pressable>
      {choices.length ? (
        <>
          <Text style={styles.market}>{choices[0]!.marketType}</Text>
          <View style={styles.tiles}>
            {choices.map(m => {
              const on = !!m.selectionId && slip.some(l => l.selectionId === m.selectionId);
              const off = m.isSuspended || !m.selectionId || !m.decimalOdds || !open;
              return (
                <Pressable
                  key={m.marketId ?? m.label} disabled={off}
                  accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }}
                  accessibilityLabel={`${m.label}${exp.showOdds ? `, odds ${m.odds}` : ''}${off ? ', unavailable' : ''}`}
                  style={[styles.tile, predict && styles.tilePick, on && { borderColor: tint, backgroundColor: `${tint}22`, borderWidth: 2 }]}
                  onPress={() => toggleLeg({ selectionId: m.selectionId!, label: m.label ?? '', odds: m.decimalOdds!, matchId: betting.matchId ?? item.contentId ?? '', match: betting.match ?? info.title ?? '', market: m.marketType ?? '' })}
                >
                  <Text style={[styles.tileLabel, predict && styles.tileLabelPick]} numberOfLines={2}>{m.label}</Text>
                  {off ? <Text style={styles.unavailable}>Unavailable</Text> : exp.showOdds ? <Text style={styles.odds}>{m.odds}</Text> : null}
                  {on ? <View style={[styles.check, { backgroundColor: tint }, predict && styles.checkPick]}><MaterialIcons name="check" size={12} color={predict ? colors.text : colors.textInverse} /></View> : null}
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      <View style={styles.actions}>
        {main ? (
          <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => openItem(item)}>
            <Text style={styles.ghostText}>{predict && main.actionId === 'view_odds' ? 'Open match' : main.label}</Text>
          </Pressable>
        ) : null}
        {predict && betting.matchId && open ? (
          <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => go(`/betting/predict/${encodeURIComponent(betting.matchId!)}`)}>
            <Text style={[styles.ghostText, { color: tint }]}>More picks</Text>
          </Pressable>
        ) : null}
      </View>
      {item.actions && item.actions.length > 1 ? <CardActions item={{ ...item, actions: item.actions.slice(1) }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.live, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.text },
  liveText: { color: colors.text, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 0.6 },
  tag: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700', letterSpacing: 0.6 },
  league: { color: colors.textMuted, fontSize: sizes.s, flex: 1 },
  pts: { fontSize: sizes.xs, ...typography.mono, backgroundColor: `${colors.predict}22`, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  title: { color: colors.text, fontSize: sizes.l, fontWeight: '700' },
  team: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, paddingVertical: 2 },
  crest: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  crestText: { fontSize: 10, fontWeight: '800' },
  teamName: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '600' },
  teamScore: { color: colors.text, fontSize: sizes.m, ...typography.mono },
  extras: { color: colors.textDim, fontSize: sizes.xs },
  line: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono },
  lineLive: { color: colors.text },
  market: { color: colors.textMuted, fontSize: sizes.s },
  tiles: { flexDirection: 'row', gap: spacing.s },
  tile: {
    flex: 1, minHeight: 68, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: spacing.s, paddingHorizontal: spacing.s,
    backgroundColor: colors.ink, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
  },
  tilePick: { alignItems: 'flex-start', paddingHorizontal: spacing.m, minHeight: 56 },
  tileLabel: { color: colors.textMuted, fontSize: sizes.s, textAlign: 'center' },
  tileLabelPick: { color: colors.text, fontSize: sizes.m, fontWeight: '700', textAlign: 'left' },
  odds: { color: colors.text, fontSize: sizes.xl, ...typography.mono },
  unavailable: { color: colors.warning, fontSize: sizes.s, fontWeight: '700' },
  check: { position: 'absolute', right: 6, bottom: 6, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  checkPick: { top: 6, bottom: undefined },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  ghost: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2 },
  ghostText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
});
