/**
 * Home's shelves, each drawn as its own kind: series pills, the live hero (or the next match counting down),
 * the match-day strip, the banner, the battle pass; anything else is an ordinary shelf. The server sends them
 * in the admin's order and leaves out the ones with nothing to show.
 */
import { matchTab } from '@/match/tabName';
import { Image } from 'expo-image';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { appRoute } from '@/api/navigation';
import { BettingCard } from '@/components/BettingCard';
import { ModuleRow } from '@/components/ModuleRow';
import { go } from '@/components/ui';
import { tr } from '@/i18n/tr';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { CardAction, ContainerModule, ContentItem, ItemAction } from '@/types/content';

type Act = ItemAction | CardAction;

/** The app's address for what an action opens, with the tab it names. */
function target(a: Act): string | undefined {
  if (!a.route) return undefined;
  const path = appRoute(a.route);
  return a.tab && path.startsWith('/match/') ? `${path}?tab=${encodeURIComponent(matchTab(a.tab))}` : path;
}

function useRun() {
  const qc = useQueryClient();
  return async (a: Act, done?: () => void) => {
    if (a.type === 'Call' && a.route) {
      await api(a.route, { method: (a.method as 'POST') ?? 'POST' }).catch(() => undefined);
      done?.();
      qc.invalidateQueries({ queryKey: ['container'] }).catch(() => undefined);
      qc.invalidateQueries({ queryKey: ['predictions'] }).catch(() => undefined);
      return;
    }
    const to = target(a);
    if (to) go(to);
  };
}

const info = (i: ContentItem) => (i.info ?? {}) as Record<string, any>;

/** Tournament pills: one per competition, tap opens its season. */
function SeriesPills({ module }: { module: ContainerModule }) {
  const { gutter } = useRoomy();
  const run = useRun();
  return (
    <FlatList
      horizontal data={module.items ?? []} keyExtractor={(i, n) => `${i.contentId}-${n}`} showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.s }}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" style={styles.pill} onPress={() => (item.action ? run(item.action) : go(`/season/${item.contentId}`))}>
          {info(item).thumbnailUrl ? <Image source={{ uri: info(item).thumbnailUrl }} style={styles.pillImg} contentFit="contain" /> : null}
          <View>
            <Text style={styles.pillTitle} numberOfLines={1}>{info(item).title}</Text>
            {info(item).subtitle ? <Text style={styles.sub} numberOfLines={1}>{info(item).subtitle}</Text> : null}
          </View>
          {info(item).badgeLabel ? <Text style={[styles.tag, info(item).badgeLabel === 'LIVE' && styles.tagLive]}>{info(item).badgeLabel}</Text> : null}
        </Pressable>
      )}
    />
  );
}

/** Counts down to a start, from the seconds the server sent. */
function Countdown({ seconds }: { seconds: number }) {
  const [from] = useState(() => Date.now());
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, seconds - Math.round((Date.now() - from) / 1000));
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return <Text style={styles.count}>{h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`}</Text>;
}

/** The one live match, full width; with nothing live, the next match counting down. */
function Hero({ item, soon }: { item: ContentItem; soon: boolean }) {
  const { gutter } = useRoomy();
  const run = useRun();
  const i = info(item);
  const hero = i.hero ?? {};
  const actions = item.actions ?? [];
  return (
    <View style={[styles.hero, { marginHorizontal: gutter }]}>
      <View style={styles.row}>
        <Text style={[styles.tag, !soon && styles.tagLive]}>{i.badgeLabel ?? (soon ? tr('STARTING SOON') : tr('LIVE'))}</Text>
        {i.subtitle ? <Text style={styles.sub} numberOfLines={1}>{i.subtitle}</Text> : null}
        {hero.viewers ? <Text style={[styles.sub, { marginLeft: 'auto' }]}>{`${Number(hero.viewers).toLocaleString()} ${tr('watching')}`}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" onPress={() => { const a = item.action ?? actions[0]; if (a) run(a); }}>
        <Text style={styles.heroTitle} numberOfLines={2}>{i.title}</Text>
        {hero.score ? <Text style={styles.heroScore}>{hero.score}{hero.clock ? `  ·  ${hero.clock}` : ''}</Text> : null}
        {soon && typeof i.countdownSeconds === 'number' ? <Countdown seconds={i.countdownSeconds} /> : null}
        {Array.isArray(hero.batters) && hero.batters.length ? <Text style={styles.sub}>{hero.batters.map((b: any) => (typeof b === 'string' ? b : [b.name, b.runs != null ? `${b.runs}${b.balls != null ? ` (${b.balls})` : ''}` : ''].filter(Boolean).join(' '))).join('  ·  ')}</Text> : null}
        {hero.aiSummary ? <Text style={styles.ai}>{hero.aiSummary}</Text> : null}
      </Pressable>
      <View style={styles.row}>
        {actions.map((a, n) => (
          <Pressable key={a.actionId ?? n} accessibilityRole="button" style={[styles.btn, n === 0 && styles.btnMain]} onPress={() => run(a)}>
            <Text style={[styles.btnText, n === 0 && { color: colors.textInverse }]}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Your match day at a glance: live picks, challenges, your rival, today's streak. */
function Matchday({ module }: { module: ContainerModule }) {
  const { gutter } = useRoomy();
  const run = useRun();
  const [gone, setGone] = useState<string[]>([]);
  const items = (module.items ?? []).filter(i => !gone.includes(i.contentId ?? ''));
  if (!items.length) return null;
  return (
    <FlatList
      horizontal data={items} keyExtractor={(i, n) => `${i.contentId}-${n}`} showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.s }}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" style={styles.strip} onPress={() => item.action && run(item.action, item.action.removeWhenDone ? () => setGone(g => [...g, item.contentId ?? '']) : undefined)}>
          <Text style={styles.pillTitle} numberOfLines={1}>{info(item).title}</Text>
          {info(item).subtitle ? <Text style={styles.sub} numberOfLines={1}>{info(item).subtitle}</Text> : null}
        </Pressable>
      )}
    />
  );
}

/** A wide offer with a picture, e.g. the season pass. */
function Banner({ module }: { module: ContainerModule }) {
  const { gutter } = useRoomy();
  const run = useRun();
  return (
    <View style={{ gap: spacing.s, paddingHorizontal: gutter }}>
      {(module.items ?? []).map((item, n) => (
        <Pressable key={`${item.contentId}-${n}`} accessibilityRole="button" style={styles.banner} onPress={() => (item.action ? run(item.action) : item.actions?.[0] ? run(item.actions[0]) : undefined)}>
          {info(item).thumbnailUrl || info(item).posterUrl ? <Image source={{ uri: info(item).thumbnailUrl ?? info(item).posterUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View style={styles.bannerText}>
            <Text style={styles.heroTitle}>{info(item).title}</Text>
            {info(item).subtitle ? <Text style={styles.sub}>{info(item).subtitle}</Text> : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** Level and progress to the next one. */
function BattlePass({ module }: { module: ContainerModule }) {
  const { gutter } = useRoomy();
  const run = useRun();
  return (
    <View style={{ gap: spacing.s, paddingHorizontal: gutter }}>
      {(module.items ?? []).map((item, n) => {
        const i = info(item);
        const pct = Math.max(0, Math.min(1, Number(i.progress ?? 0)));
        return (
          <Pressable key={`${item.contentId}-${n}`} accessibilityRole="button" style={styles.strip} onPress={() => (item.action ? run(item.action) : undefined)}>
            <Text style={styles.pillTitle}>{i.title}{i.level != null ? `  ·  ${tr('Level')} ${i.level}${i.levels ? ` / ${i.levels}` : ''}` : ''}</Text>
            <View style={styles.bar}><View style={[styles.fill, { width: `${Math.round(pct * 100)}%` }]} /></View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Matches to pick on, in one row that scrolls sideways. */
function Matches({ module }: { module: ContainerModule }) {
  const { gutter } = useRoomy();
  return (
    <FlatList
      horizontal data={module.items ?? []} keyExtractor={(i, n) => `${i.contentId}-${n}`} showsHorizontalScrollIndicator
      contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.m }}
      renderItem={({ item }) => <View style={{ width: 340 }}>{item.contentType === 'betting.event' ? <BettingCard item={item} /> : null}</View>}
    />
  );
}

function Heading({ title, viewAll }: { title?: string; viewAll?: ContainerModule['viewAll'] }) {
  const { gutter } = useRoomy();
  if (!title) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter }}>
      <Text style={[styles.head, { flexShrink: 1 }]}>{title}</Text>
      {viewAll?.route ? (
        <Pressable accessibilityRole="link" onPress={() => go(appRoute(viewAll.route!))}>
          <Text style={styles.sub}>{viewAll.label || 'View all'}{viewAll.count ? ` (${viewAll.count})` : ''} ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One shelf of Home. */
export function Shelf({ module }: { module: ContainerModule }) {
  const items = module.items ?? [];
  if (!items.length) return null;
  const type = module.moduleType;
  let body;
  let title = module.title;
  if (type === 'SeriesPills') { body = <SeriesPills module={module} />; title = undefined; }
  else if (type === 'LiveHero' || type === 'StartingSoonHero') { body = <Hero item={items[0]!} soon={type === 'StartingSoonHero'} />; title = undefined; }
  else if (type === 'MatchdayStrip') body = <Matchday module={module} />;
  else if (type === 'Banner') { body = <Banner module={module} />; title = undefined; }
  else if (type === 'BattlePassStrip') { body = <BattlePass module={module} />; title = undefined; }
  else if (type === 'BettingGrid' || items.every(i => i.contentType === 'betting.event')) body = <Matches module={module} />;
  else if (module.viewAll?.route) {
    return (
      <View style={{ gap: spacing.xs }}>
        <ModuleRow module={module} />
        <Pressable accessibilityRole="link" style={{ alignSelf: 'flex-end', paddingHorizontal: 16 }} onPress={() => go(appRoute(module.viewAll!.route!))}>
          <Text style={styles.sub}>{module.viewAll.label || 'View all'} ›</Text>
        </Pressable>
      </View>
    );
  } else return <ModuleRow module={module} />;
  return <View style={{ marginTop: spacing.l, gap: spacing.s }}><Heading title={title} viewAll={module.viewAll} />{body}</View>;
}

const styles = StyleSheet.create({
  head: { color: colors.text, fontSize: sizes.xl, ...typography.title },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  sub: { color: colors.textMuted, fontSize: sizes.s },
  tag: { color: colors.text, fontSize: sizes.xs, fontWeight: '800', borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  tagLive: { backgroundColor: colors.live, borderColor: colors.live },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: spacing.s, paddingHorizontal: spacing.m },
  pillImg: { width: 28, height: 28 },
  pillTitle: { color: colors.text, fontWeight: '700', fontSize: sizes.m },
  strip: { minWidth: 160, maxWidth: 260, gap: 2, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.m },
  hero: { gap: spacing.s, borderWidth: 1, borderColor: colors.borderHi, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.l },
  heroTitle: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  heroScore: { ...typography.mono, color: colors.text, fontSize: sizes.l },
  count: { ...typography.mono, color: colors.text, fontSize: sizes.xl },
  ai: { color: colors.textMuted, fontSize: sizes.s, fontStyle: 'italic' },
  btn: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2 },
  btnMain: { backgroundColor: colors.brand, borderColor: colors.brand },
  btnText: { color: colors.text, fontWeight: '800', fontSize: sizes.s },
  banner: { minHeight: 110, borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: colors.surface },
  bannerText: { padding: spacing.l, backgroundColor: 'rgba(0,0,0,0.45)' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden', marginTop: 6 },
  fill: { height: 6, backgroundColor: colors.brand },
});
