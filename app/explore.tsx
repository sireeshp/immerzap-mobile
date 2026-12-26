/** Explore: every feature, grouped, exactly as the server's catalogue lists it. Switched-off features and empty groups are not drawn. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { api } from '@/api/http';
import { canOpen, pathForScreen } from '@/api/menu';
import { useScreens } from '@/api/screens';
import { Empty, go, Heading, Loading, Muted, Problem, requireSignIn, Screen } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Feature { featureId: string; label: string; description?: string; screenId?: string; requiresAuth?: boolean; locked?: boolean; badge?: string | null; matchRoute?: string }
interface Group { groupId: string; title: string; description?: string; features: Feature[] }

export default function Explore() {
  const { signedIn } = useSession();
  const [q, setQ] = useState('');
  const cat = useQuery({ queryKey: ['features-catalogue'], staleTime: 300_000, retry: false, queryFn: () => api<{ groups: Group[] }>('/features/catalogue') });
  const screens = useScreens().data ?? [];
  const byId = new Map(screens.map(x => [x.screenId, x]));
  const needle = q.trim().toLowerCase();
  const groups = (cat.data?.groups ?? [])
    .map(g => ({ ...g, features: g.features.filter(f => !!f.screenId && canOpen(f.screenId, byId.get(f.screenId))).filter(f => !needle || `${f.label} ${f.description ?? ''}`.toLowerCase().includes(needle)) }))
    .filter(g => g.features.length);
  const open = (f: Feature) => {
    // `locked` only ever means "sign in to open" (never a plan gate): a plan or level gate answers 402 when the feature is used.
    if (f.requiresAuth && !requireSignIn(signedIn)) return;
    if (f.screenId) go(pathForScreen(f.screenId));
  };
  return (
    <Screen title={tr('Explore')} wide={960}>
      <TextInput accessibilityLabel={tr('Search features')} placeholder={tr('Search features')} placeholderTextColor={colors.textMuted} value={q} onChangeText={setQ} style={styles.search} />
      {cat.isLoading ? <Loading /> : null}
      <Problem error={cat.error} />
      {groups.map(g => (
        <View key={g.groupId} style={{ gap: spacing.s }}>
          <Heading>{g.title}</Heading>
          {g.description ? <Muted>{g.description}</Muted> : null}
          <View style={styles.grid}>
            {g.features.map(f => (
              <Pressable key={f.featureId} accessibilityRole="button" style={styles.tile} onPress={() => open(f)}>
                <Text style={styles.t}>{f.label}{f.badge ? `  · ${f.badge}` : ''}</Text>
                {f.description ? <Text style={styles.small} numberOfLines={2}>{f.description}</Text> : null}
                {f.requiresAuth && !signedIn ? <Text style={styles.small}>{tr('Sign in to open')}</Text> : null}
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      {cat.data && !groups.length ? <Empty>{needle ? 'No feature matches that.' : 'Nothing to explore right now.'}</Empty> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.l, color: colors.text, backgroundColor: colors.surface },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  tile: { flexGrow: 1, flexBasis: 220, minHeight: 72, padding: spacing.m, gap: 2, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
});
