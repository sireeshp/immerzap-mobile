/** Who else is behind something: a sponsor, co-brand, co-host or influencer. Paid ones say so. */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { colors, sizes, spacing } from '@/theme/tokens';
import type { Collaboration, SponsorBadge } from '@/types/content';

export function Credits({ list, badge }: { list?: Collaboration[]; badge?: SponsorBadge }) {
  // The badge already names the sponsor or event.
  const rest = (list ?? []).filter(c => !badge || (c.kind !== 'sponsor' && c.kind !== 'event'));
  const paid = (list ?? []).find(c => c.label)?.label;
  if (!badge && !rest.length) return null;
  return (
    <View style={styles.row}>
      {badge ? (
        <View style={styles.one}>
          {badge.logoUrl ? <Image source={{ uri: badge.logoUrl }} style={styles.logo} contentFit="contain" /> : null}
          <Text style={[styles.text, badge.colorHex ? { color: badge.colorHex } : null]} numberOfLines={1}>{badge.label}</Text>
        </View>
      ) : null}
      {rest.map(c => (
        <View key={c.id ?? c.name} style={styles.one}>
          {c.logoUrl ? <Image source={{ uri: c.logoUrl }} style={styles.logo} contentFit="contain" /> : null}
          <Text
            style={[styles.text, c.linkUrl ? styles.link : null]} numberOfLines={1}
            accessibilityRole={c.linkUrl ? 'link' : 'text'}
            onPress={c.linkUrl ? () => { WebBrowser.openBrowserAsync(c.linkUrl!).catch(() => undefined); } : undefined}
          >
            {c.name}
          </Text>
        </View>
      ))}
      {paid ? <Text style={styles.paid}>{paid}</Text> : null}
    </View>
  );
}

/** For things that are not drawn from a screen: a watch party, a game show. */
export function CreditsFor({ target }: { target?: string }) {
  const found = useQuery({
    queryKey: ['collaborations', target],
    queryFn: () => api<{ items: Collaboration[] }>(`/experience/collaborations?target=${encodeURIComponent(target!)}`),
    enabled: !!target,
    retry: false, // a server without the route has no credits to give
  });
  return <Credits list={found.data?.items} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.s },
  one: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  logo: { width: 16, height: 16 },
  text: { color: colors.textMuted, fontSize: sizes.xs, flexShrink: 1 },
  link: { textDecorationLine: 'underline' },
  paid: { color: colors.textDim, fontSize: sizes.xs },
});
