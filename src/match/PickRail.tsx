/** The pick or bet beside the match: the main market as big tiles, other markets under it, then your slip. */
import { showInSheet } from '@/match/sheetOpener';
import { BoostChips, CardBuilder, TailFeed } from './Extras';
import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { toggleLeg, useSlip } from '@/play/betting';
import { appRoute } from '@/api/navigation';
import { UpgradeNotice } from '@/components/UpgradeCard';
import { pickRefusal, pickUpgrade, setShield, useShieldPref, useSubmitPick } from '@/play/submitPick';
import { useSession } from '@/state/session';
import { go, Windowed } from '@/components/ui';
import { isPredict, resultWords, useExperience, usePredictSummary } from '@/play/betMode';
import { useCan } from '@/predict/api';
import { BetSlip } from '@/play/BetSlip';
import { useReceipt } from '@/play/quote';
import { useMatchPicks, usePlacedPicks } from '@/play/pickReceipt';
import { OpenBets } from '@/play/OpenBets';
import { PickFooter } from '@/components/PickFooter';
import { canPick } from '@/components/SignInPrompt';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { isOver, type LockOption, type Market, type MatchExperience } from './api';
import { tr } from '@/i18n/tr';

/** The server says quick markets are paused (`freshness.quickMarketsPaused`); the same markets also come back suspended. */
export const quickPausedOf = (d: MatchExperience) => !!d.freshness?.quickMarketsPaused;

/** Why a question pays nothing for this viewer, with the server's upgrade card and the Season Pass button. */
function EarnCard({ earn, picked }: { earn: NonNullable<Market['earn']>; picked: boolean }) {
  const u = earn.upgrade;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={styles.small}>{picked ? tr('Picked for fun. No points on this question.') : (earn.reason ?? tr('You can pick for fun. Points need a paid plan or the Season Pass.'))}</Text>
      {u && !picked ? (
        <Pressable accessibilityRole="button" onPress={() => go(`${appRoute(u.action?.route ?? '/account/plans')}${u.action?.planId ? `?plan=${encodeURIComponent(u.action.planId)}` : ''}`)}>
          <Text style={[styles.small, { color: colors.brandHi, fontWeight: '800' }]}>{`${u.button ?? tr('Upgrade')} · ${tr('earn up to')} ${earn.normalPoints} ${tr('pts')} ›`}</Text>
        </Pressable>
      ) : null}
      {u && picked ? <UpgradeNotice card={{ title: u.title || `${tr('Earn')} +${earn.normalPoints} ${tr('pts')}`, body: u.body, button: u.button, requiredPlanName: u.requiredPlanName, priceMinorUnits: u.priceMinorUnits, currency: u.currency, action: u.action }} /> : null}
      {u?.passButton && u.passAction?.route ? <Pressable accessibilityRole="button" onPress={() => go(`${u.passAction!.route}${u.passAction!.passId ? `?pass=${encodeURIComponent(u.passAction!.passId)}` : ''}`)}><Text style={[styles.small, { color: colors.brandHi, fontWeight: '800' }]}>{u.passButton}</Text></Pressable> : null}
    </View>
  );
}

export function MarketBlock({ market, data, main, startOpen = true }: { market: Market; data: MatchExperience; main?: boolean; startOpen?: boolean }) {
  const exp = useExperience();
  // Markets below the main one are compact rows that fold open and shut, so a long list stays scannable.
  const [folded, setFolded] = useState(!main && !startOpen);
  const slip = useSlip();
  const predict = isPredict(exp);
  const tint = predict ? colors.predict : colors.betting;
  const title = data.match.title;
  const placed = usePlacedPicks(data.matchId);
  const chosen = market.selections.find(s => slip.some(l => l.selectionId === s.selectionId)) ?? market.selections.find(s => placed.some(p => p.selectionId === s.selectionId || (p.market === market.name && p.label === s.label)));
  const lockAt = slip.find(l => l.selectionId === chosen?.selectionId)?.lockAt;
  // A pick whose lock time has passed can no longer change: its tile shows a lock instead of a tick.
  const heldLocked = !!chosen && placed.some(p => p.selectionId === chosen.selectionId && !!p.lockAt && Date.parse(p.lockAt) <= Date.now());
  const submit = useSubmitPick();
  // A question that earns only on a paid plan or the Season Pass: free viewers can still pick for fun, at 0 points.
  const earns = market.earn ?? { points: exp.rewardPoints, normalPoints: exp.rewardPoints, locked: false };
  const earnsText = earns.locked ? `0 ${tr('pts')} · ${tr('for fun')}` : `+${earns.points} ${tr('pts')}`;
  // A refusal is a moment's news (such as a pause after a wicket): it clears itself, and when the market list updates.
  useEffect(() => {
    // An upgrade card stays until it is dealt with; a plain refusal clears itself.
    if (!submit.error || pickUpgrade(submit.error)) return;
    const t = setTimeout(submit.reset, 6000);
    return () => clearTimeout(t);
  }, [submit.error, submit.reset]);
  useEffect(() => { if (submit.error && !pickUpgrade(submit.error)) submit.reset(); }, [data.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  // A delayed feed pauses picking: the server's own freshness says when, so nothing is sent on old numbers.
  const delayed = data.feed ? !!data.feed.predictionsPaused : !!data.freshness?.stale;
  // Quick markets (next ball, this over) pause on their own when the feed is older than the server allows.
  const quickPaused = !!market.flash && quickPausedOf(data);
  // A pick is final: once a market has one, its tiles are read-only and show what was picked.
  const readOnly = predict && !!chosen;
  const open = !isOver(data.match.status) && !market.suspended && !delayed && !quickPaused && !readOnly;
  const firstOpen = market.lockOptions.find(o => o.available)?.at;
  const [lockPick, setLockPick] = useState<string | undefined>(undefined);
  const lockWhen = lockPick && market.lockOptions.some(o => o.at === lockPick && o.available) ? lockPick : firstOpen;
  const pick = (sel: Market['selections'][number], at?: string) =>
    toggleLeg({ selectionId: sel.selectionId, label: sel.label, odds: sel.odds, matchId: data.matchId, match: title, market: market.name, lockAt: at });
  const pickLock = (o: LockOption) => chosen && pick({ ...chosen }, o.at) ;
  return (
    <View style={[styles.card, !main && styles.cardRow, main && { borderColor: tint }]}>
      {main ? (
        <>
          <View style={styles.head}>
            <Text style={styles.small}>{isOver(data.match.status) ? 'Closed' : 'Closes when the match ends'}</Text>
            {predict ? <Text style={[styles.pts, { color: earns.locked ? colors.textMuted : tint }]}>{earnsText}</Text> : null}
          </View>
          <Text style={styles.title}>{market.event ?? market.name}</Text>
        </>
      ) : (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: !folded }} accessibilityLabel={market.name} style={styles.head} onPress={() => setFolded(f => !f)}>
          <Text style={styles.rowTitle}>{market.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.s }}>
            {predict ? <Text style={[styles.pts, { color: earns.locked ? colors.textMuted : tint }]}>{earnsText}</Text> : null}
            <MaterialIcons name={folded ? 'expand-more' : 'expand-less'} size={22} color={colors.textMuted} />
          </View>
        </Pressable>
      )}
      {folded ? null : <>
      {predict && market.lockOptions.filter(o => o.available).length > 1 ? (
        <View style={{ gap: 4 }}>
          <Text style={styles.small}>{tr('Lock time')}</Text>
          <View style={styles.tiles}>
            {market.lockOptions.map(o => (
              <Pressable key={o.at} disabled={!o.available} accessibilityRole="button" accessibilityState={{ selected: lockWhen === o.at }} style={[styles.lock, lockWhen === o.at && { borderColor: tint, backgroundColor: `${tint}22` }, !o.available && { opacity: 0.4 }]} onPress={() => setLockPick(o.at)}>
                <Text style={styles.lockText}>{o.text}</Text>
                {!o.available ? <Text style={styles.small}>{tr('Passed')}</Text> : null}
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.tiles}>
        {market.selections.map((sel, i) => {
          const on = chosen?.selectionId === sel.selectionId;
          return (
            <Pressable
              key={`${sel.selectionId ?? sel.label}-${i}`} disabled={!open} accessibilityRole="button" accessibilityState={{ selected: on, disabled: !open }}
              accessibilityLabel={`${sel.label}${exp.showOdds ? `, odds ${sel.odds}` : ''}`}
              style={[styles.tile, !main && styles.tileRow, submit.pending && submit.pendingId === sel.selectionId && { opacity: 0.6 }, on && { borderColor: tint, backgroundColor: `${tint}22`, borderWidth: 2 }, !open && !(readOnly && on) && { opacity: 0.5 }]}
              onPress={() => { if (!canPick()) return; predict ? submit.send({ selectionId: sel.selectionId, matchId: data.matchId, lockAt: lockWhen }) : pick(sel, firstOpen); }}
            >
              <Text style={[styles.tileLabel, !main && { fontSize: sizes.s, paddingRight: 0, flexShrink: 1 }]}>{sel.label}</Text>
              {exp.showOdds ? <Text style={[styles.odds, !main && { fontSize: sizes.m, color: colors.betting }]}>{sel.odds.toFixed(2)}</Text> : null}
              {on ? <View style={[styles.check, { backgroundColor: tint }]}><MaterialIcons name={heldLocked || readOnly ? 'lock' : 'check'} size={14} color={predict ? colors.text : colors.textInverse} /></View> : null}
            </Pressable>
          );
        })}
      </View>
      {earns.locked && !folded ? <EarnCard earn={earns} picked={!!chosen} /> : null}
      {!readOnly && submit.error && submit.pendingId && market.selections.some(x => x.selectionId === submit.pendingId)
        ? (pickUpgrade(submit.error) ? <UpgradeNotice message={pickUpgrade(submit.error)!.message} card={pickUpgrade(submit.error)!.card as never} /> : <Text style={styles.err}>{pickRefusal(submit.error)}</Text>) : null}
      </>}
    </View>
  );
}

/** The heading a market sits under when the server groups them (Match result, Toss, Days and sessions...); none when it does not. */
const groupOf = (m: Market): string | undefined => m.groupLabel ?? (typeof m.group === 'string' ? m.group : m.group?.label ?? m.group?.id);

/** A long list (a Test match has dozens of questions) in folded sections: only the first is open, each lists ten at a time. */
function Grouped({ markets, data }: { markets: Market[]; data: MatchExperience }) {
  const groups = new Map<string, Market[]>();
  for (const m of markets) { const g = groupOf(m)!; groups.set(g, [...(groups.get(g) ?? []), m]); }
  const [open, setOpen] = useState<string | undefined>([...groups.keys()][0]);
  return (
    <>
      {[...groups.entries()].map(([g, list]) => (
        <View key={g} style={{ gap: spacing.s }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === g }} style={styles.create} onPress={() => setOpen(o => (o === g ? undefined : g))}>
            <Text style={styles.createText}>{g} ({list.length}) {open === g ? '▴' : '▾'}</Text>
          </Pressable>
          {open === g ? <Windowed items={list} step={10} noun="questions" render={m => <MarketBlock key={m.marketKey} market={m} data={data} startOpen />} /> : null}
        </View>
      ))}
    </>
  );
}

/** `between` sits under the main pick and above the other markets, so a long market list does not push it off screen. */
export function PickRail({ data, between, flash: flashAllowed = true, mode }: { data: MatchExperience; between?: React.ReactNode; flash?: boolean; mode?: 'open' | 'all' | 'picked' }) {
  const [main, ...rest] = data.markets;
  // Markets the server marks as fast-changing (every ball or over) sit together under their own heading.
  // A market with a single answer is not a choice (the server has dropped the other side), so it is not offered.
  const playable = (m: Market) => m.selections.length >= 2;
  // Where the server says the sport has no flash picks, those markets are not drawn as a section.
  const flash = flashAllowed ? rest.filter(m => m.flash && playable(m)) : [];
  const others = rest.filter(m => (!m.flash || !flashAllowed) && playable(m));
  const slipLegs = useSlip();
  const slipReceipt = useReceipt();
  const placed = usePlacedPicks(data.matchId);
  const slipPicks = placed.length > 0;
  const slip = slipLegs.length > 0 || !!slipReceipt || !!slipPicks;
  const exp = useExperience();
  const { signedIn } = useSession();
  const summary = usePredictSummary(signedIn && isPredict(exp)).data;
  const shield = useShieldPref();
  const history = useMatchPicks(data.matchId);
  const [view, setView] = useState<'open' | 'picked'>('open');
  const [more, setMore] = useState(false);
  if (!main) return null;
  const predict = isPredict(exp);
  // A market is "picked" once one of its answers is in the person's open picks.
  const picked = (m: Market) => placed.some(p => m.selections.some(s => s.selectionId === p.selectionId || (p.market === m.name && p.label === s.label)));
  const all = [main, ...rest];
  const pickedMarkets = all.filter(picked);
  // The Picked tab lists every pick on this match, including ones whose market has since moved on or been decided.
  const total = Math.max(history.length, pickedMarkets.length);
  // `mode` is the page's own pills (Open now / All markets / My picks); without it the rail has its own two-way switch.
  const tab = mode ? (mode === 'picked' ? 'picked' : 'open') : total || slip ? view : 'open';
  const open = tab === 'open';
  // Live (flash) markets come first; the main market and the rest follow, and anything already picked moves to its own tab.
  const flashOpen = flash.filter(m => !picked(m));
  const mainOpen = !picked(main) && playable(main);
  const othersOpen = others.filter(m => !picked(m));
  // The next few questions are drawn in full under the main one (winner, then next map, total maps, correct score); only the rest sit behind "More markets".
  const INLINE = mode === 'all' ? 999 : 3;
  const inline = othersOpen.slice(0, INLINE);
  const rest2 = othersOpen.slice(INLINE);
  const flashName = predict ? 'Flash Predict' : 'Flash bets';
  return (
    <View style={{ gap: spacing.m }}>
      {data.feed ? (data.feed.status !== 'ok' && (data.feed.message || data.feed.reason) ? <Text style={styles.notice}>{[data.feed.message, data.feed.reason].filter(Boolean).join(' · ')}{data.feed.predictionsPaused ? ' · Picks are paused until it catches up.' : ''}</Text> : null)
        : predict && data.freshness?.stale ? <Text style={styles.notice}>{tr('The feed is delayed, so picks are paused until it catches up.')}</Text> : null}
      {predict && signedIn && summary?.shields ? (
        <Pressable accessibilityRole="button" accessibilityState={{ selected: shield }} style={[styles.create, shield && { borderColor: colors.predict, backgroundColor: `${colors.predict}22` }]} onPress={() => setShield(!shield)}>
          <Text style={styles.createText}>{shield ? 'Shield on for your next pick' : `Use a shield on your next pick (${summary.shields} left)`}</Text>
        </Pressable>
      ) : null}
      {!mode && (total || slip) ? (
        <View style={styles.switch}>
          {([['open', predict ? 'To predict' : 'To bet on'], ['picked', `Picked (${total})`]] as const).map(([id, label]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} style={[styles.switchItem, tab === id && { backgroundColor: `${colors.predict}33`, borderColor: colors.predict }]} onPress={() => setView(id)}>
              <Text style={styles.switchText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {open ? (
        <>
          {flashOpen.length ? <Text style={styles.section}>{flashName}</Text> : null}
          {flashOpen.length && quickPausedOf(data) ? <Text style={styles.notice}>{tr('Quick')} {predict ? 'picks' : 'bets'} {tr('are paused while the live feed catches up.')}</Text> : null}
          {flashOpen.map(m => <MarketBlock key={m.marketKey} market={m} data={data} startOpen />)}
          {mainOpen ? <MarketBlock market={main} data={data} main /> : null}
          {between}
          {inline.map(m => <MarketBlock key={m.marketKey} market={m} data={data} startOpen />)}
          {rest2.length ? (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} style={styles.create} onPress={() => setMore(v => !v)}>
              <Text style={styles.createText}>{more ? 'Hide more markets' : `More markets (${rest2.length})`}</Text>
            </Pressable>
          ) : null}
          {more && new Set(rest2.map(groupOf)).size > 1 ? <Grouped markets={rest2.map(m => (groupOf(m) ? m : { ...m, groupLabel: 'More' }))} data={data} /> : null}
          {more && !(new Set(rest2.map(groupOf)).size > 1) ? <Windowed items={rest2} step={10} noun="markets" render={(m, i) => <MarketBlock key={m.marketKey} market={m} data={data} startOpen={i < 3} />} /> : null}
          <PickFooter />
          {!flashOpen.length && !mainOpen && !othersOpen.length ? <Text style={styles.notice}>{tr('You have picked every open market. See them under Picked.')}</Text> : null}
        </>
      ) : (
        <>
          {predict ? <Windowed items={history} step={20} noun="picks" render={p => (
            <View key={p.pickId} style={styles.pickRow}>
              <MaterialIcons name={p.result === 'pending' ? 'lock' : p.result === 'correct' ? 'check-circle' : 'cancel'} size={20} color={p.result === 'correct' ? '#31C48D' : p.result === 'pending' ? colors.predict : colors.live} />
              <View style={{ flex: 1 }}>
                <Text style={styles.pickLabel}>{p.label}</Text>
                <Text style={styles.small}>{p.market}</Text>
                <BoostChips pick={p} matchId={data.matchId} />
              </View>
              <Text style={[styles.small, { textAlign: 'right' }]}>{p.earn?.locked ? tr('For fun') : resultWords(exp.labels, p.result)}{!p.earn?.locked && p.result !== 'pending' && p.pointsEarned ? ` ${p.pointsEarned > 0 ? '+' : '−'}${Math.abs(p.pointsEarned)}` : ''}</Text>
            </View>
          )} /> : <Windowed items={pickedMarkets} step={10} noun="markets" render={m => <MarketBlock key={m.marketKey} market={m} data={data} main={m === main} />} />}
          {/* The picked markets above already show each answer and its lock, so Predict adds only a link to the full list; cash keeps its slip and open bets. */}
          {predict ? (
            <>
              <CardBuilder picks={history} matchId={data.matchId} />
              <Pressable accessibilityRole="button" style={styles.create} onPress={() => { if (!showInSheet('/betting/bets')) go('/betting/bets'); }}><Text style={styles.createText}>{tr('View my picks')}</Text></Pressable>
            </>
          ) : (
            <>
              {slip ? <BetSlip simulated={!data.experience.money} matchId={data.matchId} /> : null}
              <OpenBets data={data} />
            </>
          )}
        </>
      )}
      <TailFeed matchId={data.matchId} on={predict && signedIn && !isOver(data.match.status)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  cardRow: { padding: spacing.m, gap: spacing.s },
  rowTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '800', flex: 1 },
  tileRow: { flexBasis: 110, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.s, gap: spacing.s },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  pickLabel: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  switch: { flexDirection: 'row', gap: spacing.s },
  switchItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  switchText: { color: colors.text, fontSize: sizes.s, fontWeight: '800' },
  section: { color: colors.text, fontSize: sizes.l, fontWeight: '800', marginTop: spacing.s },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
  pts: { fontSize: sizes.xs, ...typography.mono, backgroundColor: `${colors.predict}22`, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  tile: { flexGrow: 1, flexBasis: 120, minHeight: 64, justifyContent: 'center', gap: 4, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink },
  tileLabel: { color: colors.text, fontSize: sizes.m, fontWeight: '700', paddingRight: 22 },
  odds: { color: colors.text, fontSize: sizes.xl, ...typography.mono },
  check: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  lock: { flexGrow: 1, flexBasis: 140, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, gap: 2 },
  err: { color: colors.warning, fontSize: sizes.s },
  notice: { color: colors.warning, fontSize: sizes.s, padding: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.warning, backgroundColor: `${colors.warning}14` },
  create: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  createText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  lockText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
});
