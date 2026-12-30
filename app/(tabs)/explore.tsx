/** Explore: your account, the shortcuts you use most, and every feature in groups. Phones fold each group open and shut; wide screens show them in columns. */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { api } from '@/api/http';
import { canOpen, pathForScreen } from '@/api/menu';
import { useScreens } from '@/api/screens';
import { go, Loading, Problem, requireSignIn } from '@/components/ui';
import { signOut } from '@/auth/signIn';
import { usePredictSummary } from '@/play/betMode';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Feature { featureId: string; label: string; description?: string; screenId?: string; requiresAuth?: boolean; locked?: boolean; badge?: string | null }
interface Group { groupId: string; title: string; description?: string; features: Feature[] }

interface Entry { label: string; detail: string; to: string; hub?: boolean; auth?: boolean }
/** What Explore lists up front. Everything else lives where it is used (a match, a sport, Play, Account) and is still found by search. */
const SECTIONS: { title: string; items: Entry[] }[] = [
  { title: 'Discover', items: [
    { label: 'Videos', detail: 'Highlights and replays', to: '/c/container_vod' },
    { label: 'TV channels', detail: 'What is on now', to: '/screen/screen_channels' },
    { label: 'Esports', detail: 'Teams and matches', to: '/matches' },
    { label: 'Leaderboard', detail: 'See where you rank', to: '/predict/leaderboard' },
  ] },
  { title: 'People', items: [
    { label: 'Friends & circles', detail: 'Your people', to: '/social/friends', auth: true },
    { label: 'Feed', detail: 'Posts and trending', to: '/social/feed' },
    { label: 'Invite friends', detail: 'Share your link', to: '/invite', auth: true },
  ] },
  { title: 'More', items: [
    { label: 'Create & earn', detail: 'Studio, streams, game builder', to: '/hub/creators', hub: true },
    { label: 'Shop & rewards', detail: 'Store, perks, codes', to: '/hub/shop', hub: true },
    { label: 'Academy', detail: 'Lessons and AI Coach', to: '/hub/learn', hub: true },
    { label: 'Help', detail: 'Guides and support', to: '/report' },
  ] },
];
const ACCOUNT = [
  { label: 'My account · wallet, security, settings', to: '/account' }, { label: 'Plans', to: '/account/plans' },
  { label: 'Billing and invoices', to: '/account/billing' }, { label: 'Usage', to: '/account/usage' },
];

function Profile() {
  const { signedIn, user } = useSession();
  const summary = usePredictSummary(signedIn).data;
  const credits = useQuery({ queryKey: ['wallet'], enabled: signedIn, retry: false, staleTime: 60_000, queryFn: () => api<{ ai_credits?: number }>('/wallet') }).data?.ai_credits;
  const name = user?.displayName || tr('Guest');
  const initials = name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const detail = signedIn ? [summary ? `${summary.totalPoints.toLocaleString()} ${tr('pts')}` : '', credits != null ? `${credits} ${tr('AI credits')}` : ''].filter(Boolean).join(' · ') : tr('You are browsing as a guest.');
  return (
    <View style={styles.card}>
      <View style={styles.who}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          <Text style={styles.small}>{detail}</Text>
        </View>
      </View>
      {(signedIn ? ACCOUNT : [{ label: 'Sign in', to: '/sign-in' }, { label: 'Plans', to: '/account/plans' }]).map(r => (
        <Pressable key={r.to} accessibilityRole="button" style={styles.row} onPress={() => go(r.to)}>
          <Text style={styles.rowText}>{tr(r.label)}</Text>
          <MaterialIcons name="chevron-right" size={18} color={colors.textMuted} />
        </Pressable>
      ))}
      {signedIn ? <Pressable accessibilityRole="button" style={styles.signOut} onPress={() => { signOut().catch(() => undefined); }}><Text style={styles.rowText}>{tr('Sign out')}</Text></Pressable> : null}
    </View>
  );
}

function EntryRow({ e, onPress }: { e: Entry; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={styles.entry} onPress={onPress}>
      <View style={{ flex: 1 }}>
        <Text style={styles.itemText}>{tr(e.label)}</Text>
        <Text style={styles.small2}>{tr(e.detail)}</Text>
      </View>
      <MaterialIcons name={e.hub ? 'add' : 'chevron-right'} size={e.hub ? 20 : 18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function Explore() {
  const { signedIn } = useSession();
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const [q, setQ] = useState('');
  const cat = useQuery({ queryKey: ['features-catalogue'], staleTime: 300_000, retry: false, queryFn: () => api<{ groups: Group[] }>('/features/catalogue') });
  const screens = useScreens().data ?? [];
  const byId = new Map(screens.map(x => [x.screenId, x]));
  const needle = q.trim().toLowerCase();
  // Search looks through every feature, so nothing is lost by the short list.
  const found = useMemo(() => !needle ? [] : (cat.data?.groups ?? []).flatMap(g => g.features)
    .filter(f => !!f.screenId && canOpen(f.screenId, byId.get(f.screenId)) && `${f.label} ${f.description ?? ''}`.toLowerCase().includes(needle)), [cat.data, screens.length, needle]);
  const open = (f: Feature) => {
    // `locked` only ever means "sign in to open" (never a plan gate): a plan or level gate answers 402 when the feature is used.
    if (f.requiresAuth && !requireSignIn(signedIn)) return;
    if (f.screenId) go(pathForScreen(f.screenId));
  };
  const entry = (e: Entry) => <EntryRow key={e.label} e={e} onPress={() => (e.auth && !requireSignIn(signedIn) ? undefined : go(e.to))} />;
  const sections = SECTIONS.map(sec => <View key={sec.title} style={[styles.group, wide && { flex: 1 }]}><Text style={styles.groupTitle}>{tr(sec.title)}</Text>{sec.items.map(entry)}</View>);

  const main = (
    <View style={{ gap: spacing.m, flex: 1 }}>
      <Text style={styles.h1}>{tr('Explore')}</Text>
      <TextInput accessibilityLabel={tr('Search all features')} placeholder={tr('Search all features')} placeholderTextColor={colors.textMuted} value={q} onChangeText={setQ} style={styles.search} />
      {wide ? null : <Profile />}
      {needle ? (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>{tr('Results')}</Text>
          {cat.isLoading ? <Loading /> : null}
          {found.map(f => <EntryRow key={f.featureId} e={{ label: f.label, detail: f.description ?? '', to: '' }} onPress={() => open(f)} />)}
          {cat.data && !found.length ? <Text style={styles.small}>{tr('No feature matches that.')}</Text> : null}
        </View>
      ) : wide ? <View style={{ flexDirection: 'row', gap: spacing.m, alignItems: 'flex-start' }}>{sections}</View> : sections}
      <Problem error={cat.error} />
    </View>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.void }} contentContainerStyle={{ padding: spacing.l, paddingBottom: 120, flexDirection: 'row', gap: spacing.l, width: '100%', maxWidth: 1500, alignSelf: 'center', alignItems: 'flex-start' }}>
      {wide ? <View style={{ width: 340 }}><Profile /></View> : null}
      {main}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { color: colors.text, fontSize: sizes.display, ...typography.display },
  search: { minHeight: 52, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.xl, color: colors.text, backgroundColor: colors.ink, fontSize: sizes.l },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.s },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingBottom: spacing.s },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  name: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surfaceHi, borderRadius: radius.md, paddingHorizontal: spacing.l, minHeight: 52 },
  rowText: { color: colors.text, fontSize: sizes.l, fontWeight: '700' },
  signOut: { alignItems: 'center', justifyContent: 'center', minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderHi },
  quick: { flexDirection: 'row', gap: spacing.s },
  tile: { flex: 1, minHeight: 84, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: 2 },
  tileText: { color: colors.text, fontSize: sizes.s, fontWeight: '700', textAlign: 'center' },
  group: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.m, gap: spacing.s },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingHorizontal: spacing.s, paddingVertical: spacing.s },
  dot: { width: 12, height: 12, borderRadius: 6 },
  groupTitle: { paddingHorizontal: spacing.s, paddingVertical: spacing.xs,  color: colors.text, fontSize: sizes.xl, ...typography.title },
  count: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono },
  twoCol: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  entry: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, minHeight: 64, backgroundColor: colors.surfaceHi, borderRadius: radius.md, paddingHorizontal: spacing.l, paddingVertical: spacing.s },
  small2: { color: colors.textMuted, fontSize: sizes.s },
  item: { minHeight: 56, justifyContent: 'center', backgroundColor: colors.surfaceHi, borderRadius: radius.md, paddingHorizontal: spacing.l },
  itemText: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
});
