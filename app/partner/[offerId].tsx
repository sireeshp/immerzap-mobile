/** One partner perk: who it is from, what it costs in Play Points, the terms, and the button that unlocks the code or link. Points have no cash value. */
import { MaterialIcons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { apiBase } from '@/api/config';
import { Button, go, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Offer {
  offerId: string; brand: string; title: string; description?: string; category?: string; imageUrl?: string; discountText?: string; costPoints: number; costItem?: { itemId?: string; label?: string } | string | null;
  terms?: string; endsAt?: string | null; stockLeft?: number | null; unlocked: boolean; available: boolean; reason?: string | null;
  compliance?: { disclosure?: string; affiliateDisclosure?: string; promoter?: string };
  /** What the person really gets: a code, a deal, or only a link to the store (no discount promised). */
  benefit?: { type?: 'code' | 'deal' | 'link'; headline?: string; detail?: string }; blurb?: string; howItWorks?: string[]; cta?: string;
  pointsBalance?: number; canAfford?: boolean; pointsShort?: number; needsPoints?: boolean; earnMore?: { text?: string; route?: string; label?: string } | null;
  mine?: { code?: string; openUrl?: string; link?: string; codeExpiresAt?: string | null; pointsOnHold?: number; shieldsOnHold?: number; itemOnHold?: { itemId?: string; label?: string } | null; holdNote?: string } | null; similar?: Offer[];
}
interface Offers { pointsBalance?: number; disclosure?: string; notice?: string; items: Offer[] }
interface Got { code?: string; link?: string; pointsBalance?: number; terms?: string; codeExpiresAt?: string | null; pointsOnHold?: number; shieldsOnHold?: number; itemOnHold?: { itemId?: string; label?: string } | null; holdNote?: string; compliance?: { promoter?: string } }
export const absolute = (link: string) => (link.startsWith('/') ? `${apiBase()}${link}` : link);
const ICON: Record<string, keyof typeof MaterialIcons.glyphMap> = { travel: 'flight', food: 'restaurant', shopping: 'shopping-bag', tickets: 'confirmation-number', fashion: 'checkroom', tech: 'devices' };

function Body() {
  const { offerId } = useLocalSearchParams<{ offerId: string }>();
  const client = useQueryClient();
  const [got, setGot] = useState<Got | null>(null);
  const [copied, setCopied] = useState(false);
  const [sure, setSure] = useState(false);
  const list = useQuery({ queryKey: ['partner-perks', 'one', offerId], enabled: !!offerId, queryFn: () => api<Offer>(`/partner-perks/${encodeURIComponent(offerId!)}`), retry: false });
  const mine = useQuery({ queryKey: ['partner-perks', 'mine'], queryFn: () => api<{ items: (Got & { offerId: string })[] }>('/partner-perks/mine'), retry: false });
  const unlock = useMutation({
    mutationFn: () => api<Got>(`/partner-perks/${encodeURIComponent(offerId!)}/unlock`, { body: { idempotencyKey: `${offerId}-${Date.now()}` } }),
    onSuccess: r => { setGot(r); client.invalidateQueries({ queryKey: ['partner-perks'] }); client.invalidateQueries({ queryKey: ['points'] }); },
  });
  if (list.isLoading) return <Loading />;
  const o = list.data;
  if (!o) return <><Problem error={list.error} /><Muted>{tr('This offer is not available in your country right now.')}</Muted></>;
  const held = got ?? (o.mine ? { code: o.mine.code, link: o.mine.openUrl ?? o.mine.link, codeExpiresAt: o.mine.codeExpiresAt, pointsOnHold: o.mine.pointsOnHold, itemOnHold: (o.mine as Got).itemOnHold, holdNote: o.mine.holdNote } : null) ?? mine.data?.items.find(i => i.offerId === offerId) ?? null;
  const balance = got?.pointsBalance ?? o.pointsBalance;
  const itemLabel = typeof o.costItem === 'string' ? o.costItem : o.costItem?.label;
  const short = !held && (o.canAfford === false || (balance != null && o.costPoints > balance));
  const open = (l: string) => { WebBrowser.openBrowserAsync(absolute(l)).catch(() => undefined); };
  return (
    <View style={{ gap: spacing.l }}>
      <View style={styles.hero}>
        {o.imageUrl ? <Image source={{ uri: o.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" /> : (
          <LinearGradient colors={[colors.surfaceHi, colors.ink]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={[StyleSheet.absoluteFill, styles.fallback]}>
            <MaterialIcons name={ICON[o.category ?? ''] ?? 'local-offer'} size={56} color={colors.brand} />
            <Text style={styles.brandMark}>{o.brand}</Text>
          </LinearGradient>
        )}
        <Text style={styles.badge}>{tr('PARTNER PERK')}</Text>
      </View>
      <View style={{ gap: spacing.xs }}>
        <Text style={styles.brand}>{o.brand}</Text>
        <Text style={styles.title}>{o.title}</Text>
        {o.discountText ? <Text style={styles.deal}>{o.discountText}</Text> : null}
        {o.blurb || o.description ? <Text style={styles.body}>{o.blurb ?? o.description}</Text> : null}
      </View>
      {o.benefit ? <View style={styles.box2}><Text style={styles.statNum2}>{o.benefit.headline}</Text>{o.benefit.detail ? <Text style={styles.small}>{o.benefit.detail}</Text> : null}</View> : null}
      {o.howItWorks?.length ? <View style={{ gap: 4 }}><Text style={styles.statNum2}>{tr('How it works')}</Text>{o.howItWorks.map((t, i) => <Text key={i} style={styles.small}>{`${i + 1}. ${t}`}</Text>)}</View> : null}
      <View style={styles.row}>
        <View style={styles.stat}><Text style={styles.statNum}>{o.costPoints ? o.costPoints.toLocaleString() : tr('Free')}</Text><Text style={styles.small}>{o.costPoints ? tr('Play Points to unlock') : tr('No points needed')}</Text></View>
        {balance != null ? <View style={styles.stat}><Text style={styles.statNum}>{balance.toLocaleString()}</Text><Text style={styles.small}>{tr('Your Play Points')}</Text></View> : null}
      </View>
      {held ? (
        <View style={styles.box}>
          <Text style={styles.statNum}>{tr('Unlocked')}</Text>
          {held.code ? <Button secondary label={copied ? `\u2713 ${tr('COPIED')}` : `${tr('COPY CODE')} ${held.code}`} onPress={async () => { await Clipboard.setStringAsync(held.code!); setCopied(true); setTimeout(() => setCopied(false), 2000); }} /> : null}
          {held.code && held.codeExpiresAt ? <Muted>{`${tr('Code valid until')} ${new Date(held.codeExpiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}</Muted> : null}
          {(held.pointsOnHold || held.shieldsOnHold || held.itemOnHold) ? <Muted>{`${[held.pointsOnHold ? `${held.pointsOnHold.toLocaleString()} ${tr('Points')}` : '', held.shieldsOnHold ? `${held.shieldsOnHold} ${tr('shields')}` : '', held.itemOnHold?.label ?? ''].filter(Boolean).join(' + ')} ${tr('on hold')}${held.holdNote ? `. ${held.holdNote}` : ''}`}</Muted> : null}
          {held.link ? <Button label={tr('OPEN OFFER')} onPress={() => open(held.link!)} /> : null}
        </View>
      ) : (
        <>
          {itemLabel && sure ? <Muted>{`${tr('This uses your')} ${itemLabel}. ${tr('Tap again to confirm.')}`}</Muted> : null}
          <Button label={o.cta ? (o.costPoints ? `${o.cta} · ${o.costPoints.toLocaleString()} ${tr('pts')}` : o.cta) : o.costPoints ? `${tr('UNLOCK')} · ${o.costPoints.toLocaleString()} ${tr('pts')}` : tr('UNLOCK')} busy={unlock.isPending} disabled={!o.available || short} onPress={() => { if (itemLabel && !sure) { setSure(true); return; } unlock.mutate(); }} />
          {!o.available && o.reason ? <Muted>{o.reason}</Muted> : null}
          {short ? <Muted>{`${tr('You need more Play Points for this one.')}${o.pointsShort ? ` ${o.pointsShort.toLocaleString()} ${tr('more to go.')}` : ''}`}</Muted> : null}
          {short && o.earnMore?.route ? <Button secondary label={o.earnMore.label ?? tr('EARN POINTS')} onPress={() => go(o.earnMore!.route!)} /> : null}
          <Problem error={unlock.error} />
        </>
      )}
      {o.terms ? <Muted>{o.terms}</Muted> : null}
      <Muted>{o.compliance?.disclosure ?? tr('Points unlock a partner promotion. You pay the merchant. No cash value.')}</Muted>
      {o.compliance?.affiliateDisclosure ? <Muted>{o.compliance.affiliateDisclosure}</Muted> : null}
      {got?.compliance?.promoter ?? o.compliance?.promoter ? <Muted>{(got?.compliance?.promoter ?? o.compliance?.promoter)!}</Muted> : null}
      {o.similar?.length ? <View style={{ gap: spacing.s }}><Text style={styles.statNum2}>{tr('Similar perks')}</Text>{o.similar.slice(0, 4).map(x => <Button key={x.offerId} secondary label={`${x.brand} · ${x.title}`} onPress={() => go(`/partner/${encodeURIComponent(x.offerId)}`)} />)}</View> : null}
    </View>
  );
}

export default function PartnerPerk() {
  return (
    <Screen title={tr('Partner perk')} backTo="/perks">
      <SignedIn why={tr('Sign in to unlock partner perks.')}><Body /></SignedIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { height: 220, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  fallback: { alignItems: 'center', justifyContent: 'center', gap: spacing.s },
  brandMark: { color: colors.text, fontSize: sizes.xl, ...typography.title },
  badge: { position: 'absolute', top: spacing.m, left: spacing.m, backgroundColor: colors.brand, color: colors.textInverse, fontSize: sizes.xs, ...typography.eyebrow, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.sm, overflow: 'hidden' },
  brand: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700' },
  title: { color: colors.text, fontSize: sizes.xxl, ...typography.display },
  deal: { color: colors.win, fontSize: sizes.l, fontWeight: '800' },
  body: { color: colors.text, fontSize: sizes.l, lineHeight: 24 },
  row: { flexDirection: 'row', gap: spacing.m },
  stat: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.l, gap: 2 },
  statNum: { color: colors.text, fontSize: sizes.xl, ...typography.mono },
  small: { color: colors.textMuted, fontSize: sizes.s },
  box2: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.m, gap: 2 },
  statNum2: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.win, borderRadius: radius.lg, padding: spacing.l, gap: spacing.m },
});
