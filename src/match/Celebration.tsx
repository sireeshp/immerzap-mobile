/**
 * The moment a match ends: the winner's flag drops in with a glow, fireworks burst behind it and confetti falls.
 * The server says who won and what to celebrate (`winner`, `celebration`); this only draws it, once, and again when tapped.
 * A person who asked their device for less motion gets the same card with no moving parts.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { awardTitle, type Award, type Celebration as Cele, type SeriesLink, type Winner } from './finish';
import type { MatchExperience, Team } from './api';
import { tr } from '@/i18n/tr';

const NATIVE = Platform.OS !== 'web';
const TOTAL = 7000;
const PALETTE = ['#FFC857', '#FF3B57', '#00E0C7', '#5B8BFF', '#FFFFFF', '#FF8A3D', '#B26BFF'];

/** The same "random" every time, so the show does not change between renders. */
const rng = (seed: number) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; };

const BURSTS = [
  { x: 0.2, y: 0.28, at: 0.02 }, { x: 0.78, y: 0.22, at: 0.12 }, { x: 0.5, y: 0.18, at: 0.24 },
  { x: 0.14, y: 0.55, at: 0.38 }, { x: 0.86, y: 0.52, at: 0.5 }, { x: 0.5, y: 0.4, at: 0.64 },
];
const SPARKS = 16;

function Fireworks({ t, w, h, tint }: { t: Animated.Value; w: number; h: number; tint?: string }) {
  const parts = useMemo(() => {
    const r = rng(7);
    return BURSTS.flatMap((b, bi) => Array.from({ length: SPARKS }, (_, i) => {
      const a = (i / SPARKS) * Math.PI * 2 + bi;
      const d = 70 + r() * 60;
      return { key: `${bi}-${i}`, at: b.at, left: b.x * w, top: b.y * h, dx: Math.cos(a) * d, dy: Math.sin(a) * d + 16, color: i % 4 === 0 && tint ? tint : PALETTE[(i + bi) % PALETTE.length]!, size: 5 + Math.round(r() * 4) };
    }));
  }, [w, h, tint]);
  return (
    <>
      {parts.map(p => {
        const e = p.at + 0.15;
        return (
          <Animated.View
            key={p.key}
            style={{
              position: 'absolute', left: p.left, top: p.top, width: p.size, height: p.size, borderRadius: p.size, backgroundColor: p.color,
              opacity: t.interpolate({ inputRange: [0, p.at, p.at + 0.01, e - 0.05, e, 1], outputRange: [0, 0, 1, 1, 0, 0] }),
              transform: [
                { translateX: t.interpolate({ inputRange: [0, p.at, e, 1], outputRange: [0, 0, p.dx, p.dx] }) },
                { translateY: t.interpolate({ inputRange: [0, p.at, e, 1], outputRange: [0, 0, p.dy, p.dy] }) },
                { scale: t.interpolate({ inputRange: [0, p.at, e, 1], outputRange: [1, 1, 0.3, 0.3] }) },
              ],
            }}
          />
        );
      })}
    </>
  );
}

function Confetti({ t, w, h, tint }: { t: Animated.Value; w: number; h: number; tint?: string }) {
  const pieces = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 40 }, (_, i) => {
      const at = r() * 0.4;
      return { key: i, at, end: at + 0.3 + r() * 0.25, left: r() * w, sway: (r() - 0.5) * 60, spin: 360 * (1 + Math.floor(r() * 3)), w: 5 + r() * 5, h: 8 + r() * 6, color: i % 5 === 0 && tint ? tint : PALETTE[i % PALETTE.length]! };
    });
  }, [w, tint]);
  return (
    <>
      {pieces.map(p => (
        <Animated.View
          key={p.key}
          style={{
            position: 'absolute', left: p.left, top: 0, width: p.w, height: p.h, backgroundColor: p.color, borderRadius: 1,
            opacity: t.interpolate({ inputRange: [0, p.at, p.at + 0.02, p.end - 0.05, p.end, 1], outputRange: [0, 0, 1, 1, 0, 0] }),
            transform: [
              { translateY: t.interpolate({ inputRange: [0, p.at, p.end, 1], outputRange: [-20, -20, h + 10, h + 10] }) },
              { translateX: t.interpolate({ inputRange: [0, p.at, (p.at + p.end) / 2, p.end, 1], outputRange: [0, 0, p.sway, 0, 0] }) },
              { rotate: t.interpolate({ inputRange: [0, p.at, p.end, 1], outputRange: ['0deg', '0deg', `${p.spin}deg`, `${p.spin}deg`] }) },
            ],
          }}
        />
      ))}
    </>
  );
}

const sideScore = (d: MatchExperience, team: Team) => {
  const s = d.scoreboard;
  if (!s || s.runs == null) return null;
  const now = team.teamId === s.battingTeamId;
  const i = now ? { runs: s.runs, wickets: s.wickets } : s.firstInnings;
  return i ? `${i.runs}/${i.wickets ?? 0}` : null;
};

export function CelebrationCard({ data, winner, celebration, awards, series, potm }: {
  data: MatchExperience; winner?: Winner | null; celebration?: Cele | null; awards?: Record<string, Award> | null; series?: SeriesLink | null; potm?: Award | null;
}) {
  const t = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const [box, setBox] = useState({ w: 340, h: 300 });
  const [still, setStill] = useState<boolean | null>(null);
  // Reduced motion starts the card calm; a tap is a clear ask for the show.
  const [asked, setAsked] = useState(false);
  const quiet = !!still && !asked;
  const won = !!winner && celebration?.outcome !== 'no_winner';
  const tint = winner?.color ?? celebration?.color;
  const result = celebration?.subheadline ?? data.scoreboard?.summary;

  useEffect(() => {
    let live = true;
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled?.()).then(v => { if (live) setStill(!!v); }, () => { if (live) setStill(false); });
    return () => { live = false; };
  }, []);

  const play = useCallback(() => {
    t.setValue(0); pop.setValue(0); glow.setValue(0);
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 70, useNativeDriver: NATIVE }),
      Animated.loop(Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
        Animated.timing(glow, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE }),
      ]), { iterations: 4 }),
      ...(won ? [Animated.timing(t, { toValue: 1, duration: TOTAL, easing: Easing.linear, useNativeDriver: NATIVE })] : []),
    ]).start();
  }, [t, pop, glow, won]);

  useEffect(() => {
    if (still === null) return;
    if (still) { pop.setValue(1); return; }
    play();
    return () => { t.stopAnimation(); pop.stopAnimation(); glow.stopAnimation(); };
  }, [still, play, t, pop, glow]);

  const home = data.match.teams.find(x => x.side === 'home');
  const away = data.match.teams.find(x => x.side === 'away');
  const prizes = Object.entries(awards ?? {}).filter(([, a]) => a?.name);
  if (potm?.name && !prizes.some(([k]) => /match/i.test(k))) prizes.unshift(['manOfTheMatch', potm]);
  const flag = winner?.flagUrl ?? celebration?.flagUrl;

  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={won ? `${winner?.name} won. Tap to replay the celebration` : 'Match over'}
      onPress={() => { setAsked(true); play(); }}
      onLayout={e => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[styles.card, { borderColor: won && tint ? tint : colors.borderHi }]}
    >
      {won && tint ? <><View style={[styles.blob, { backgroundColor: tint, left: -60, top: -80 }]} /><View style={[styles.blob, { backgroundColor: tint, right: -80, bottom: -100, opacity: 0.12 }]} /></> : null}
      {won && !quiet ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Fireworks t={t} w={box.w} h={box.h} tint={tint} />
          <Confetti t={t} w={box.w} h={box.h} tint={tint} />
        </View>
      ) : null}
      <Text style={styles.eyebrow}>{tr('FULL TIME')}</Text>
      {won ? (
        <Animated.View style={[styles.flagWrap, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }, { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '0deg'] }) }] }]}>
          {tint ? <Animated.View style={[styles.ring, { borderColor: tint, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.7] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }] }]} /> : null}
          {flag ? <Animated.Image source={{ uri: flag }} accessibilityIgnoresInvertColors style={styles.flag} resizeMode="cover" /> : <Text style={styles.flagEmoji}>{winner?.flag ?? celebration?.flag ?? '🏆'}</Text>}
        </Animated.View>
      ) : <Text style={styles.flagEmoji}>🤝</Text>}
      <Text style={styles.headline}>{celebration?.headline ?? (won ? `${winner?.name} win!` : result ?? 'Match over')}</Text>
      {result && result !== celebration?.headline ? <Text style={styles.sub}>{result}</Text> : null}
      <View style={styles.scores}>
        {[home, away].map(tm => tm ? (
          <View key={tm.teamId} style={[styles.side, won && tm.teamId === winner?.teamId && { borderColor: tint ?? colors.brand, backgroundColor: `${tint ?? colors.brand}22` }]}>
            <Text style={styles.sideName}>{tm.shortName || tm.name}</Text>
            <Text style={styles.sideScore}>{sideScore(data, tm) ?? '–'}</Text>
            {won && tm.teamId === winner?.teamId ? <Text style={styles.winTag}>{tr('WON')}</Text> : null}
          </View>
        ) : null)}
      </View>
      {prizes.length || series?.headline ? (
        <View style={styles.chips}>
          {prizes.map(([k, a]) => <View key={k} style={styles.chip}><Text style={styles.chipLabel}>{awardTitle(k).toUpperCase()}</Text><Text style={styles.chipValue}>{a.name}{a.team ? ` · ${a.team}` : ''}</Text></View>)}
          {series?.headline ? <View style={styles.chip}><Text style={styles.chipLabel}>{(series.name ?? 'SERIES').toUpperCase()}</Text><Text style={styles.chipValue}>{series.headline}</Text></View> : null}
        </View>
      ) : null}
      {won ? <Text style={styles.replay}>{quiet ? 'Reduced motion is on. Tap to play the celebration.' : 'Tap to celebrate again'}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1.5, padding: spacing.xl, alignItems: 'center', gap: spacing.s, overflow: 'hidden', minHeight: 300 },
  blob: { position: 'absolute', width: 220, height: 220, borderRadius: 110, opacity: 0.16 },
  eyebrow: { ...typography.eyebrow, color: colors.textMuted, fontSize: sizes.xs },
  flagWrap: { width: 132, height: 92, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.s },
  ring: { position: 'absolute', width: 140, height: 100, borderRadius: 14, borderWidth: 3 },
  flag: { width: 120, height: 80, borderRadius: 10, backgroundColor: colors.surfaceHi },
  flagEmoji: { fontSize: 64, lineHeight: 80 },
  headline: { color: colors.text, fontSize: sizes.xxxl, fontWeight: '900', letterSpacing: -0.5, textAlign: 'center' },
  sub: { color: colors.textMuted, fontSize: sizes.m, textAlign: 'center', fontWeight: '600' },
  scores: { flexDirection: 'row', gap: spacing.m, marginTop: spacing.s },
  side: { minWidth: 112, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, paddingVertical: spacing.s, paddingHorizontal: spacing.l, alignItems: 'center', gap: 2 },
  sideName: { color: colors.textMuted, fontSize: sizes.s, fontWeight: '800', letterSpacing: 1 },
  sideScore: { color: colors.text, fontSize: sizes.xl, ...typography.mono },
  winTag: { color: '#FFC857', fontSize: sizes.xs, fontWeight: '900', letterSpacing: 1.2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s, justifyContent: 'center', marginTop: spacing.s },
  chip: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.ink, paddingVertical: 6, paddingHorizontal: spacing.m, alignItems: 'center' },
  chipLabel: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1 },
  chipValue: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  replay: { color: colors.textDim, fontSize: sizes.xs, marginTop: spacing.s },
});
