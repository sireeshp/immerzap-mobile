/** The Bet / Predict hub as designed: matches on the left, your selection on the right (above them on a phone). */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api/http';
import { BettingCard } from '@/components/BettingCard';
import { ContentCard } from '@/components/ContentCard';
import { Chip, go } from '@/components/ui';
import { useT } from '@/i18n/t';
import { cash, compact } from '@/play/cash';
import { POINTS_NOTICE } from '@/play/chips';
import { isPredict, useExperience, usePredictSummary } from '@/play/betMode';
import { useReceipt } from '@/play/quote';
import { usePicksReceipt } from '@/play/pickReceipt';
import { BetSlip } from '@/play/BetSlip';
import { ServerPanels } from '@/predict/Panels';
import { useCan } from '@/predict/api';
import { useSlip } from '@/play/betting';
import { useSession } from '@/state/session';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { ContainerModule, ServerPanel } from '@/types/content';
import { tr } from '@/i18n/tr';

export const hasBetting = (modules: ContainerModule[]) => modules.some(m => m.moduleType === 'BettingGrid');

function Wallet() {
  const exp = useExperience();
  const { signedIn } = useSession();
  const predict = isPredict(exp);
  const points = usePredictSummary(signedIn && predict).data;
  const account = useQuery({ queryKey: ['betting', 'account'], queryFn: () => api<{ balanceMinorUnits: number; currency: string }>('/betting/account'), enabled: signedIn && !predict && !exp.legacy && !exp.wallet });
  let text = '';
  if (exp.wallet?.kind === 'cash') text = cash(exp.wallet.balanceMinorUnits, exp.wallet.currency);
  else if (predict) text = points ? `${compact(points.totalPoints)} pts` : exp.wallet?.kind === 'points' ? `${compact(exp.wallet.balance)} pts` : '';
  else if (account.data) text = cash(account.data.balanceMinorUnits, account.data.currency);
  if (!signedIn || !text) return null;
  return <View style={styles.pill}><Text style={styles.pillText}>{predict ? text : `${exp.labels.walletTitle} ${text}`}</Text></View>;
}

/** The right-hand side while nothing is chosen yet. */
function EmptyRail() {
  const exp = useExperience();
  const tint = isPredict(exp) ? colors.predict : colors.betting;
  return (
    <View style={[styles.empty, { borderColor: `${tint}55` }]}>
      <Text style={styles.emptyTitle}>{exp.labels.slip}</Text>
      <Text style={styles.emptyText}>{isPredict(exp) ? 'Choose who you think wins and lock your pick.' : 'Tap a result on a match to add it to your slip.'}</Text>
    </View>
  );
}

const CARD_W = 340;
type Item = NonNullable<ContainerModule['items']>[number];

/** A section's cards in one row that scrolls sideways, so every sport and group is in view at once. */
function CardRow({ items }: { items: Item[] }) {
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(item, i) => `${item.contentId}-${i}`}
      renderItem={({ item }) => (
        <View style={{ width: CARD_W }}>
          {item.contentType === 'betting.event' ? <BettingCard item={item} /> : <ContentCard item={item} variant="list" />}
        </View>
      )}
      ItemSeparatorComponent={() => <View style={{ width: spacing.m }} />}
      showsHorizontalScrollIndicator
      initialNumToRender={4}
      windowSize={5}
    />
  );
}

/** What a person can search a match by: teams, league and title. */
const words = (i: Item) => [i.info?.title, i.info?.subtitle, i.info?.betting?.league, ...(i.info?.betting?.teams ?? []).map(t => t.name)].filter(Boolean).join(' ').toLowerCase();

export function BetHub({ modules, notice, panels }: { modules: ContainerModule[]; notice?: string; panels?: ServerPanel[] }) {
  const exp = useExperience();
  const { width, gutter } = useRoomy();
  const desktop = width >= 1000;
  const legs = useSlip();
  const receipt = useReceipt();
  const locked = usePicksReceipt();
  const chosen = legs.length > 0 || !!receipt || !!locked;
  const create = useCan('createPrediction');
  const t = useT();
  const [find, setFind] = useState('');
  const [section, setSection] = useState<string>();
  const [liveOnly, setLiveOnly] = useState(false);
  const shelves = modules.filter(m => m.moduleType === 'BettingGrid' || m.items?.some(i => i.contentType === 'betting.event'));
  const q = find.trim().toLowerCase();
  const shown = shelves
    .filter(m => !section || m.moduleId === section)
    .map(m => ({ m, items: (m.items ?? []).filter(i => (!q || words(i).includes(q)) && (!liveOnly || i.info?.betting?.status === 'live')) }))
    .filter(x => x.items.length);
  const list = (
    <View style={{ flex: 1, gap: spacing.l, minWidth: 0 }}>
      <View style={{ gap: spacing.s }}>
        <TextInput
          value={find} onChangeText={setFind} placeholder={t('app.search.placeholder', 'Search teams, leagues or matches')} placeholderTextColor={colors.textDim}
          accessibilityLabel={tr('Search matches')} autoCapitalize="none" style={styles.search}
        />
        <FlatList
          horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.s }}
          data={[{ id: '', label: t('app.filter.all', 'All') }, { id: '__live', label: t('app.filter.live', 'Live now') }, ...shelves.filter(m => m.title).map(m => ({ id: m.moduleId!, label: m.title! }))]}
          keyExtractor={c => c.id || 'all'}
          renderItem={({ item: c }) => (
            <Chip label={c.label} on={c.id === '__live' ? liveOnly : c.id === '' ? !section && !liveOnly : section === c.id}
              onPress={() => { if (c.id === '__live') setLiveOnly(v => !v); else { setSection(c.id || undefined); if (!c.id) setLiveOnly(false); } }} />
          )}
        />
      </View>
      {shown.map(({ m, items }) => (
        <View key={m.moduleId} style={{ gap: spacing.m }}>
          {m.title ? <Text style={styles.section}>{m.title}  <Text style={styles.count}>{items.length}</Text></Text> : null}
          <CardRow items={items} />
        </View>
      ))}
      {!shown.length ? <Text style={styles.notice}>{t('app.search.none', 'No matches fit. Clear the search or the filter.')}</Text> : null}
    </View>
  );
  return (
    <View style={{ paddingHorizontal: gutter, gap: spacing.l }}>
      <View style={styles.bar}>
        {notice || isPredict(exp) ? <Text style={styles.notice}>{isPredict(exp) ? POINTS_NOTICE : notice}</Text> : <View style={{ flex: 1 }} />}
        {create ? <Pressable accessibilityRole="button" style={[styles.button, styles.create]} onPress={() => go('/predict/create')}><Text style={styles.buttonText}>{tr('Create a challenge')}</Text></Pressable> : null}
        <Pressable accessibilityRole="button" style={styles.button} onPress={() => go('/betting/bets')}><Text style={styles.buttonText}>{exp.labels.history}</Text></Pressable>
        <Wallet />
      </View>
      {desktop ? (
        <View style={styles.cols}>
          {list}
          <View style={[styles.rail, { gap: spacing.m }]}>{chosen ? <BetSlip simulated={!exp.money} /> : <EmptyRail />}<ServerPanels panels={panels} /></View>
        </View>
      ) : (
        <>
          {chosen ? <BetSlip simulated={!exp.money} /> : null}
          {list}
          <ServerPanels panels={panels} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.s, flexWrap: 'wrap' },
  notice: { flex: 1, color: colors.textMuted, fontSize: sizes.s },
  button: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, backgroundColor: colors.surface },
  buttonText: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  create: { borderColor: colors.brand, backgroundColor: `${colors.brand}1A` },
  pill: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, backgroundColor: colors.surface },
  pillText: { color: colors.text, fontSize: sizes.s, ...typography.mono },
  section: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  cols: { flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-start' },
  rail: { width: 360 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  emptyTitle: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  emptyText: { color: colors.textMuted, fontSize: sizes.s },
  search: { borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s + 2, color: colors.text, backgroundColor: colors.surface },
  count: { color: colors.textDim, fontSize: sizes.s, fontWeight: '600' },
});
