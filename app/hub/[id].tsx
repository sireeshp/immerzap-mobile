/** A hub opened from Explore (Create & earn, Shop & rewards, Academy): the catalogue group's features, each with what it does. */
import { MaterialIcons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { canOpen, pathForScreen } from '@/api/menu';
import { useScreens } from '@/api/screens';
import { go, Loading, Problem, requireSignIn, Screen } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Feature { featureId: string; label: string; description?: string; screenId?: string; requiresAuth?: boolean; badge?: string | null }
interface Group { groupId: string; title: string; description?: string; features: Feature[] }
const TITLES: Record<string, string> = { creators: 'Create & earn', shop: 'Shop & rewards', learn: 'Academy' };

export default function Hub() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const cat = useQuery({ queryKey: ['features-catalogue'], staleTime: 300_000, retry: false, queryFn: () => api<{ groups: Group[] }>('/features/catalogue') });
  const screens = useScreens().data ?? [];
  const byId = new Map(screens.map(x => [x.screenId, x]));
  const group = cat.data?.groups.find(g => g.groupId === id);
  const items = (group?.features ?? []).filter(f => !!f.screenId && canOpen(f.screenId, byId.get(f.screenId)));
  return (
    <Screen title={tr(TITLES[id ?? ''] ?? group?.title ?? 'Explore')} wide={720}>
      {cat.isLoading ? <Loading /> : null}
      <Problem error={cat.error} />
      <View style={{ gap: spacing.s }}>
        {items.map(f => (
          <Pressable key={f.featureId} accessibilityRole="button" style={styles.row} onPress={() => { if (f.requiresAuth && !requireSignIn(signedIn)) return; go(pathForScreen(f.screenId!)); }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.t}>{f.label}{f.badge ? ` · ${f.badge}` : ''}</Text>
              {f.description ? <Text style={styles.small}>{f.description}</Text> : null}
            </View>
            <MaterialIcons name="chevron-right" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, minHeight: 64, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.l, paddingVertical: spacing.s },
  t: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.s },
});
