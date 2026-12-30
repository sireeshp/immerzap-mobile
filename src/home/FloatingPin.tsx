/**
 * The score pin: a small card that floats over games, videos and every other screen, with the score of a live match
 * and one quick question at a time. Tap it to open; answer to get the next question. Not drawn on the match page itself.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { useChannel } from '@/api/realtime';
import { go, Problem, requireSignIn } from '@/components/ui';
import { pickRefusal } from '@/play/submitPick';
import { useSession } from '@/state/session';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { Crest } from './Cards';
import { tr } from '@/i18n/tr';

interface Team { name?: string; short?: string; imageUrl?: string | null; score?: string | number | null }
interface Next { question: string; market?: string; quick?: boolean; rewardPoints?: number; options: { optionId: string; label: string }[] }
interface Pin {
  matchId: string; state?: string; isLive?: boolean; sportLabel?: string; competition?: string; teams: Team[]; score?: string; overs?: string; clock?: string;
  summary?: string; realtime?: { channel?: string }; next: Next | null; remaining?: number;
}
interface PinReply { pins: Pin[]; refreshSec?: number }

const PREF = 'immerzap.pin';
/** Whether the pin is wanted: on unless the person turned it off in Appearance. Kept on this device. */
export function pinWanted(): boolean {
  try {
    const v = Platform.OS === 'web' ? (typeof localStorage !== 'undefined' ? localStorage.getItem(PREF) : null)
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      : (require('expo-secure-store') as { getItem: (k: string) => string | null }).getItem(PREF);
    return v !== 'off';
  } catch { return true; }
}
export function setPinWanted(on: boolean) {
  try {
    if (Platform.OS === 'web') localStorage.setItem(PREF, on ? 'on' : 'off');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    else (require('expo-secure-store') as { setItem: (k: string, v: string) => void }).setItem(PREF, on ? 'on' : 'off');
  } catch { /* not kept */ }
}

/** The match a game or video screen is about, when its address says so. */
function matchOf(path: string): string | undefined {
  const m = path.match(/^\/(?:betting|fantasy|hitormiss|squad|momentum|billboards|tactics|coach)\/([^/?]+)/);
  return m && m[1] !== 'bets' ? decodeURIComponent(m[1]!) : undefined;
}

const HIDDEN = /^\/(match\/|sign-in|welcome)/;
const enc = encodeURIComponent;

export function FloatingPin() {
  const path = usePathname();
  const { signedIn } = useSession();
  const { width } = useRoomy();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [gone, setGone] = useState<string[]>([]);
  const on = pinWanted() && !HIDDEN.test(path);
  const matchId = matchOf(path);
  const key = ['pin', matchId ?? '', signedIn] as const;
  const q = useQuery({
    queryKey: key, enabled: on, retry: false,
    queryFn: () => api<PinReply>(`/sports/me/pin?limit=3${matchId ? `&matchId=${enc(matchId)}` : ''}`),
    refetchInterval: query => Math.max(5, query.state.data?.refreshSec ?? 20) * 1000,
  });
  const pins = (q.data?.pins ?? []).filter(p => !gone.includes(`${p.matchId}:${p.state}`));
  const pin = pins[Math.min(at, Math.max(0, pins.length - 1))];
  // Told by the match itself when something happens, so the score is not a poll behind.
  useChannel(pin?.realtime?.channel, () => { q.refetch().catch(() => undefined); });
  const answer = useMutation({
    mutationFn: (optionId: string) => api('/betting/bets', { body: { selections: [{ selectionId: optionId }] } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['predictions'] }); client.invalidateQueries({ queryKey: ['me', 'play'] }); q.refetch().catch(() => undefined); },
  });
  if (!on || !pin) return null;
  const [a, b] = pin.teams;
  const wide = Platform.OS === 'web' && width >= 900;
  const title = pin.score ?? [a?.score, b?.score].filter(x => x != null && x !== '').join(' - ');
  const status = pin.isLive ? tr('LIVE') : pin.state === 'finished' ? tr('FT') : tr('SOON');
  const base = [styles.wrap, { bottom: wide ? spacing.xl : 88 }];

  if (!open) {
    return (
      <View pointerEvents="box-none" style={base}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Open the score pin')} style={styles.pill} onPress={() => setOpen(true)}>
          <View style={[styles.state, { backgroundColor: pin.isLive ? colors.live : colors.surfaceHi }]}><Text style={[styles.stateText, { color: pin.isLive ? colors.textInverse : colors.textMuted }]}>{status}</Text></View>
          {a ? <Crest team={a} size={22} /> : null}
          <Text style={styles.pillScore}>{title || [a?.short, b?.short].filter(Boolean).join(' v ')}</Text>
          {b ? <Crest team={b} size={22} /> : null}
          {pin.next ? <View style={styles.ask}><Text style={styles.askText}>?</Text></View> : null}
        </Pressable>
      </View>
    );
  }
  return (
    <View pointerEvents="box-none" style={base}>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={[styles.state, { backgroundColor: pin.isLive ? colors.live : colors.surfaceHi }]}><Text style={[styles.stateText, { color: pin.isLive ? colors.textInverse : colors.textMuted }]}>{status}</Text></View>
          <Text style={styles.small} numberOfLines={1}>{[pin.sportLabel, pin.competition].filter(Boolean).join(' · ')}</Text>
          <View style={{ flex: 1 }} />
          {pins.length > 1 ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Previous match')} hitSlop={8} onPress={() => setAt((at + pins.length - 1) % pins.length)}><MaterialIcons name="chevron-left" size={22} color={colors.textMuted} /></Pressable>
              <Text style={styles.small}>{Math.min(at, pins.length - 1) + 1}/{pins.length}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={tr('Next match')} hitSlop={8} onPress={() => setAt((at + 1) % pins.length)}><MaterialIcons name="chevron-right" size={22} color={colors.textMuted} /></Pressable>
            </>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Make it small')} hitSlop={8} onPress={() => setOpen(false)}><MaterialIcons name="remove" size={20} color={colors.textMuted} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Close the pin')} hitSlop={8} onPress={() => { setGone(g => [...g, `${pin.matchId}:${pin.state}`]); setOpen(false); }}><MaterialIcons name="close" size={20} color={colors.textMuted} /></Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Open the match')} onPress={() => go(`/match/${enc(pin.matchId)}`)} style={{ gap: spacing.xs }}>
          {[a, b].map((t, i) => t ? (
            <View key={i} style={styles.row}>
              <Crest team={t} size={24} />
              <Text style={styles.team} numberOfLines={1}>{t.name}</Text>
              {t.score != null && t.score !== '' ? <Text style={styles.score}>{String(t.score)}</Text> : null}
            </View>
          ) : null)}
          {pin.summary || pin.overs || pin.clock ? <Text style={styles.small} numberOfLines={2}>{[pin.clock, pin.overs && `${pin.overs} ov`, pin.summary].filter(Boolean).join(' · ')}</Text> : null}
        </Pressable>
        {pin.next ? (
          <View style={styles.q}>
            <View style={styles.row}>
              <Text style={styles.question}>{pin.next.question}</Text>
              {pin.next.rewardPoints ? <Text style={styles.pts}>+{pin.next.rewardPoints}</Text> : null}
            </View>
            <View style={styles.options}>
              {pin.next.options.map(o => (
                <Pressable key={o.optionId} accessibilityRole="button" disabled={answer.isPending} style={[styles.option, answer.isPending && answer.variables === o.optionId && { opacity: 0.6 }]}
                  onPress={() => requireSignIn(signedIn) && answer.mutate(o.optionId)}>
                  <Text style={styles.optionText}>{o.label}</Text>
                </Pressable>
              ))}
            </View>
            {pin.remaining && pin.remaining > 1 ? <Text style={styles.small}>{pin.remaining - 1} {tr('more after this')}</Text> : null}
            {answer.error ? <Text style={styles.err}>{pickRefusal(answer.error)}</Text> : null}
          </View>
        ) : null}
        <Problem error={q.error && !q.data ? q.error : null} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.m, zIndex: 50, maxWidth: 340 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, paddingVertical: 8, paddingHorizontal: spacing.m, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  pillScore: { color: colors.text, fontSize: sizes.m, ...typography.mono },
  state: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  stateText: { fontSize: sizes.xs, fontWeight: '900', letterSpacing: 0.6 },
  ask: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.predict, alignItems: 'center', justifyContent: 'center' },
  askText: { color: colors.textInverse, fontSize: sizes.s, fontWeight: '900' },
  card: { width: 320, maxWidth: '100%', gap: spacing.s, padding: spacing.m, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  small: { color: colors.textMuted, fontSize: sizes.xs, flexShrink: 1 },
  team: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  score: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  q: { gap: spacing.s, paddingTop: spacing.s, borderTopWidth: 1, borderTopColor: colors.border },
  question: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  pts: { color: colors.predict, fontSize: sizes.xs, ...typography.mono, borderWidth: 1, borderColor: colors.predict, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  option: { flexGrow: 1, minHeight: 40, paddingHorizontal: spacing.m, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderHi, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  optionText: { color: colors.text, fontSize: sizes.s, fontWeight: '800' },
  err: { color: colors.warning, fontSize: sizes.xs },
});
