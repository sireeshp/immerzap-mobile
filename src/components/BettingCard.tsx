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
import { TeamCrest } from './TeamCrest';
import { PickFooter } from './PickFooter';
import { canPick } from './SignInPrompt';
import { api } from '@/api/http';
import { featureForPath, useGate } from '@/api/gate';
import { kickoff, lateBy } from '@/match/time';
import { useT } from '@/i18n/t';
import { tr } from '@/i18n/tr';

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
const lifecycleWord = (k?: string): string | undefined => k ? ({
  starting_soon: tr('STARTING SOON'),
  delayed: tr('DELAYED'),
  toss: tr('TOSS'),
  lineup_confirmed: tr('LINEUPS'),
  paused: tr('PAUSED'),
  innings_break: tr('INNINGS BREAK'),
  rain_delay: tr('RAIN DELAY'),
  interrupted: tr('INTERRUPTED'),
  postponed: tr('POSTPONED'),
  abandoned: tr('ABANDONED'),
  cancelled: tr('CANCELLED'),
  completed: tr('FT'),
  result_pending: tr('RESULT PENDING'),
  settled: tr('SETTLED'),
  corrected: tr('CORRECTED'),
} as Record<string, string>)[k] : undefined;

function Status({ status, label, color }: { status?: string; label?: string; color?: string }) {
  if (status === 'live') {
    return <View style={styles.live}><View style={styles.dot} /><Text style={styles.liveText}>{label || tr('LIVE')}</Text></View>;
  }
  return <View style={[styles.tag, color ? { borderColor: color } : null]}><Text style={[styles.tagText, color ? { color } : null]}>{label || (status === 'finished' ? tr('FT') : tr('UPCOMING'))}</Text></View>;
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
  const [noStream, setNoStream] = useState(false);
  const info = item.info ?? {};
  const betting = info.betting;
  const slip = useSlip();
  const exp = useExperience();
  const t = useT();
  if (!betting) return null;
  const predict = isPredict(exp);
  const tint = predict ? colors.predict : colors.betting;
  // One answer is not a choice (the server has dropped the other side), so such a market is not offered.
  const offered = betting.enabled === false ? [] : firstMarket(betting.markets);
  const choices = offered.length >= 2 ? offered : [];
  const line = statusLine(betting);
  const live = betting.status === 'live';
  const fantasyOn = useGate()(featureForPath('/fantasy'));
  const open = betting.status !== 'finished';
  const main = item.actions?.[0];
  const teams = betting.teams ?? [];
  const badge = info.badgeLabel === 'SOON' ? tr('UPCOMING') : info.badgeLabel || lifecycleWord(betting.lifecycle);
  const wait = useStartsIn(betting.startsInSeconds, betting.status !== 'live' && betting.status !== 'finished');
  // The real date and time in the viewer's zone, next to the countdown.
  const seriesId = (info as { seriesId?: string }).seriesId ?? (betting as { seriesId?: string }).seriesId;
  const when = betting.status === 'finished' || live ? '' : kickoff(info.startUtc ?? info.scheduledStart ?? betting.startTime);
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Status status={betting.status} label={badge} color={betting.lifecycle === 'delayed' ? '#FB8C00' : undefined} />
        {seriesId ? (
          <Pressable accessibilityRole="link" accessibilityLabel={`${info.subtitle ?? betting.league}, open the season`} onPress={() => go(`/season/${seriesId}`)} style={{ flex: 1 }}>
            <Text style={[styles.league, { textDecorationLine: 'underline' }]} numberOfLines={1}>{info.subtitle ?? betting.league}</Text>
          </Pressable>
        ) : <Text style={styles.league} numberOfLines={1}>{info.subtitle ?? betting.league}</Text>}
        {predict && choices.length ? <Text style={[styles.pts, { color: tint }]}>+{exp.rewardPoints} {tr('pts')}</Text> : null}
      </View>
      {info.featured?.reason ? <Text style={styles.why} numberOfLines={2}>{info.featured.reason}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${info.title}, ${line}`} onPress={() => openItem(item)} style={{ gap: 4 }}>
        {teams.length >= 2 ? (
          teams.slice(0, 2).map(t => (
            <View key={t.teamId ?? t.name} style={styles.team}>
              <TeamCrest name={t.name} shortName={t.shortName} color={t.color} url={t.flagUrl ?? t.logoUrl} />
              <Text style={[styles.teamName, t.isBatting && { fontWeight: '800' }]} numberOfLines={1}>{t.name}{t.isBatting ? '  ●' : ''}</Text>
              {/* A score of 0 arrives as a number: a bare 0 in a View crashes phones, so it is always drawn inside Text. */}
              {t.score != null && `${t.score}` !== '' ? <Text style={styles.teamScore}>{`${t.score}${t.overs ? ` (${t.overs})` : ''}`}</Text> : null}
            </View>
          ))
        ) : <Text style={styles.title} numberOfLines={2}>{info.title}</Text>}
        {betting.summary ? <Text style={[styles.line, live && styles.lineLive]}>{betting.summary}</Text>
          : (live || betting.status === 'finished') ? (line ? <Text style={[styles.line, live && styles.lineLive]}>{line}</Text> : null)
          : betting.lifecycle === 'delayed' ? <Text style={[styles.line, { color: '#FB8C00' }]}>{['Delayed', lateBy(betting.overdueSec), when].filter(Boolean).join(' · ')}</Text>
          : wait || line ? <Text style={styles.line}>{[wait || line, when].filter(Boolean).join(' · ')}</Text> : when ? <Text style={styles.line}>{when}</Text> : null}
        {(betting.videoAvailable || betting.aiAvailable || betting.statisticsAvailable) ? (
          <Text style={styles.extras}>{[betting.videoAvailable && t('app.card.video', 'Video'), betting.statisticsAvailable && t('app.card.stats', 'Stats'), betting.aiAvailable && t('app.card.ai', 'AI')].filter(Boolean).join(' · ')}</Text>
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
                  onPress={() => canPick() && toggleLeg({ selectionId: m.selectionId!, label: m.label ?? '', odds: m.decimalOdds!, matchId: betting.matchId ?? item.contentId ?? '', match: betting.match ?? info.title ?? '', market: m.marketType ?? '' })}
                >
                  <Text style={[styles.tileLabel, predict && styles.tileLabelPick]} numberOfLines={2}>{m.label}</Text>
                  {off ? <Text style={styles.unavailable}>{tr('Unavailable')}</Text> : exp.showOdds ? <Text style={styles.odds}>{m.odds}</Text> : null}
                  {on ? <View style={[styles.check, { backgroundColor: tint }, predict && styles.checkPick]}><MaterialIcons name="check" size={12} color={predict ? colors.text : colors.textInverse} /></View> : null}
                </Pressable>
              );
            })}
          </View>
          <PickFooter />
        </>
      ) : null}
      {noStream ? <Text style={styles.unavailable}>{tr('No stream to watch right now')}</Text> : null}
      <View style={styles.actions}>
        {/* An esports match with a known broadcast: straight to the match, where the player comes first. */}
        {info.watchNow && betting.matchId ? (
          <Pressable accessibilityRole="button" style={[styles.ghost, { borderColor: colors.live }]} onPress={async () => {
            // The card's "Watch now" is only a hint (it can be a few minutes old): ask for the streams before going.
            const id = encodeURIComponent(betting.matchId!);
            try {
              const r = await api<{ items?: unknown[] }>(`/sports/matches/${id}/streams`);
              if (!r.items?.length) { setNoStream(true); return; }
            } catch { /* could not check: let the match page decide */ }
            setNoStream(false);
            go(`/match/${id}`);
          }}>
            <Text style={[styles.ghostText, { color: colors.live }]}>▶ {info.watchNow.label ?? 'Watch now'}{info.watchNow.platform ? ` · ${info.watchNow.platform}` : ''}</Text>
          </Pressable>
        ) : null}
        {main ? (
          <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => openItem(item)}>
            <Text style={styles.ghostText}>{predict && main.actionId === 'view_odds' ? t('app.card.open_match', 'Open match') : main.label}</Text>
          </Pressable>
        ) : null}
        {betting.together || betting.matchPlayUrl ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('app.card.play_together', 'Play together')} style={styles.ghost} onPress={() => openItem(item)}>
            <Text style={styles.ghostText}>{betting.together?.aiRooms?.length ? t('app.card.play_together_ai', 'Play together · AI room') : t('app.card.play_together', 'Play together')}</Text>
          </Pressable>
        ) : null}
        {fantasyOn && betting.matchId && !live && open ? (
          <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => go(`/fantasy/${encodeURIComponent(betting.matchId!)}`)}>
            <Text style={styles.ghostText}>{t('app.card.create_fantasy', 'Create your fantasy team')}</Text>
          </Pressable>
        ) : null}
        {predict && betting.matchId && open ? (
          <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => go(`/betting/predict/${encodeURIComponent(betting.matchId!)}`)}>
            <Text style={[styles.ghostText, { color: tint }]}>{t('app.card.more_picks', 'More picks')}</Text>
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
  why: { color: colors.textMuted, fontSize: sizes.xs, fontStyle: 'italic' },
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
