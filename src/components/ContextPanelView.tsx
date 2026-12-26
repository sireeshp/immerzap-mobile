/**
 * Renders the heterogeneous `payload` of a ContextPanel based on its panelType.
 *
 * Adds:
 *   - refreshSec timer via usePanelData (polls panel.dataUrl)
 *   - affiliate code + trackingId appended to betting click URLs
 *   - analytics events for clicks
 *   - typed payloads instead of `any` on info accesses
 *
 * Normalises payload shapes:
 *   - panelType="stats"   → payload is a single ContainerModule
 *   - panelType="betting" → payload is a single ContainerModule
 *   - panelType="fantasy" → payload is List<ContainerModule>
 *   - panelType="merch"   → payload is List<ContainerModule>
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { ContentCard } from './ContentCard';
import { BetSlip } from '@/play/BetSlip';
import { toggleLeg, useSlip } from '@/play/betting';
import { useExperience } from '@/play/betMode';
import { FLAT_PANELS, FlatPanel } from './LivePanels';
import { Badge } from './Badge';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { iconFor } from '@/theme/icons';
import { MaterialIcons } from '@expo/vector-icons';
import { usePanelData } from '@/api/client';
import { track } from '@/analytics/tracker';
import type {
  BettingPayload,
  ContainerModule,
  ContentItem,
  ContextPanel,
  StatsPayload,
} from '@/types/content';
import { tr } from '@/i18n/tr';

interface ContextPanelViewProps {
  panel: ContextPanel;
  /** Inside a tab, which already names it. */
  bare?: boolean;
}

export function ContextPanelView({ panel, bare }: ContextPanelViewProps) {
  // Live poll if server gave us a dataUrl + refreshSec
  const { data: refreshed } = usePanelData(panel.dataUrl, panel.refreshSec);
  const effectivePayload = refreshed ?? panel.payload;
  const modules = normalisePayload(effectivePayload);
  const accent = panel.badgeColor ?? colors.brand;
  const type = (panel.panelType ?? '').toLowerCase();
  const flat = FLAT_PANELS.includes(type) && modules.length === 0 ? (effectivePayload as any) : undefined;

  // The TOGETHER button on the video page starts a real party, so skip this one.
  if (type === 'watch_together') return null;

  return (
    <View style={styles.panel}>
      {bare ? null : (
        <View style={styles.panelHeader}>
          <View style={[styles.iconChip, { backgroundColor: `${accent}22` }]}>
            <MaterialIcons name={iconFor(panel.iconName)} size={18} color={accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.panelTitle}>{panel.title}</Text>
            {!!panel.panelType && (
              <Text style={[styles.panelSubtitle, { color: accent }]}>
                {panel.panelType.toUpperCase()}
              </Text>
            )}
          </View>
          {!!panel.badge && <Badge label={panel.badge} color={accent} variant="soft" />}
        </View>
      )}

      <View style={styles.panelBody}>
        {!!flat && <FlatPanel type={type} data={flat} accent={accent} />}
        {modules.map((mod, i) => (
          <ModulePanelBlock
            key={`${mod.moduleId}-${i}`}
            module={mod}
            panel={panel}
            accent={accent}
          />
        ))}
      </View>
    </View>
  );
}

interface ModulePanelBlockProps {
  module: ContainerModule;
  panel: ContextPanel;
  accent: string;
}

function ModulePanelBlock({ module, panel, accent }: ModulePanelBlockProps) {
  const items = module.items ?? [];
  if (items.length === 0) return null;
  const type = (panel.panelType ?? '').toLowerCase();

  if (type === 'stats') {
    return <StatsBlock item={items[0]} accent={accent} />;
  }
  if (type === 'betting') {
    return <BettingBlock item={items[0]} panel={panel} accent={accent} />;
  }
  if (type === 'fantasy') {
    return <FantasyBlock module={module} accent={accent} />;
  }
  if (type === 'merch' || type === 'shop') {
    return <ShopBlock module={module} />;
  }
  return (
    <SideBySide items={items.slice(0, 6)} />
  );
}

/** List cards: one under another on a phone, two to a row on a larger screen. */
function SideBySide({ items }: { items: ContentItem[] }) {
  const { large } = useRoomy();
  return (
    <View style={[{ gap: spacing.s }, large && { flexDirection: 'row', flexWrap: 'wrap' }]}>
      {items.map((item, i) => (
        <View key={`${item.contentId}-${i}`} style={large ? { width: '48%', flexGrow: 1 } : undefined}>
          <ContentCard item={item} variant="list" />
        </View>
      ))}
    </View>
  );
}

// ── Stats ────────────────────────────────────────────────────────────────────

function StatsBlock({ item, accent }: { item: ContentItem; accent: string }) {
  const stats: StatsPayload | undefined = item?.info?.stats;
  const score = stats?.scoreline;
  if (!score) return <Text style={styles.fallbackText}>{tr('No stats available')}</Text>;

  return (
    <View style={styles.statsRow}>
      <View style={styles.team}>
        <Text style={styles.teamName}>{score.home}</Text>
        <Text style={[styles.teamScore, { color: accent }]}>
          {score.homeScore ?? '–'}
        </Text>
      </View>
      <View style={styles.vsBlock}>
        <Text style={styles.vsLabel}>{score.period}</Text>
        <Text style={styles.vsClock}>{score.clock}</Text>
      </View>
      <View style={styles.team}>
        <Text style={styles.teamName}>{score.away}</Text>
        <Text style={[styles.teamScore, { color: accent }]}>
          {score.awayScore ?? '–'}
        </Text>
      </View>
    </View>
  );
}

// ── Betting ──────────────────────────────────────────────────────────────────

function appendAffiliate(rawUrl: string, betting: BettingPayload | undefined): string {
  if (!betting) return rawUrl;
  const code = betting.affiliateCode;
  const trackingId = betting.trackingId;
  if (!code && !trackingId) return rawUrl;

  try {
    const u = new URL(rawUrl);
    if (code) u.searchParams.set('aff', code);
    if (trackingId) u.searchParams.set('tid', trackingId);
    return u.toString();
  } catch {
    // Fallback for non-URL strings (RN doesn't always have global URL on older engines)
    const sep = rawUrl.includes('?') ? '&' : '?';
    const parts: string[] = [];
    if (code) parts.push(`aff=${encodeURIComponent(code)}`);
    if (trackingId) parts.push(`tid=${encodeURIComponent(trackingId)}`);
    return parts.length ? `${rawUrl}${sep}${parts.join('&')}` : rawUrl;
  }
}

function BettingBlock({
  item,
  panel,
  accent,
}: {
  item: ContentItem;
  panel: ContextPanel;
  accent: string;
}) {
  const betting: BettingPayload | undefined = item?.info?.betting;
  if (!betting) return null;
  const markets = betting.markets ?? [];

  const slip = useSlip();
  const exp = useExperience();
  const playable = markets.some(m => m.selectionId);
  function onChipPress(marketId: string | undefined, label: string | undefined, odds: string | undefined, actionUrl: string | undefined) {
    if (!actionUrl) return;
    const url = appendAffiliate(actionUrl, betting);
    track({
      type: 'odds_click',
      panelId: panel.panelId,
      contentId: item.contentId,
      trackingId: betting?.trackingId,
      meta: {
        marketId,
        label,
        odds,
        provider: betting?.provider,
        affiliateCode: betting?.affiliateCode,
      },
    });
    WebBrowser.openBrowserAsync(url).catch(() => undefined);
  }

  return (
    <View style={{ gap: spacing.s }}>
      <View style={styles.marketHeader}>
        <Text style={styles.marketMatch}>{betting.match}</Text>
        {!!betting.provider && (
          <Text style={styles.marketProvider}>{tr('via')} {betting.provider}</Text>
        )}
      </View>
      <View style={styles.marketGrid}>
        {markets.slice(0, 6).map((m, i) => (
          <Pressable
            key={`${m.marketId}-${i}`}
            style={({ pressed }) => [
              styles.marketChip,
              { borderColor: `${accent}55` },
              pressed && { opacity: 0.7 },
              m.isSuspended && { opacity: 0.5 },
              !!m.selectionId && slip.some(l => l.selectionId === m.selectionId) && { backgroundColor: `${accent}33` },
            ]}
            onPress={() => {
              if (m.isSuspended) return;
              // Play chips: the server takes the bet, so it goes on the slip below.
              if (m.selectionId && m.decimalOdds) toggleLeg({ selectionId: m.selectionId, label: m.label ?? '', odds: m.decimalOdds, matchId: item.contentId ?? "", match: betting.match ?? '', market: m.marketType ?? '' });
              else onChipPress(m.marketId, m.label, m.odds, m.actionUrl);
            }}
            disabled={m.isSuspended}
            accessibilityRole="button"
            accessibilityLabel={`${m.label}, odds ${m.odds}${m.isSuspended ? ', suspended' : ''}`}
          >
            <Text style={styles.marketLabel}>{m.label}</Text>
            {exp.showOdds ? <Text style={[styles.marketOdds, { color: accent }]}>{m.odds}</Text> : null}
          </Pressable>
        ))}
      </View>
      {!!betting.footer && <Text style={styles.marketFooter}>{betting.footer}</Text>}
      {playable ? <BetSlip simulated /> : null}
    </View>
  );
}

// ── Fantasy ──────────────────────────────────────────────────────────────────

function FantasyBlock({ module, accent: _accent }: { module: ContainerModule; accent: string }) {
  return (
    <View>
      {!!module.title && <Text style={styles.subTitle}>{module.title}</Text>}
      <SideBySide items={(module.items ?? []).slice(0, 4)} />
    </View>
  );
}

// ── Shop ─────────────────────────────────────────────────────────────────────

function ShopBlock({ module }: { module: ContainerModule }) {
  const { large } = useRoomy();
  const items = module.items ?? [];
  return (
    <View>
      {!!module.title && <Text style={styles.subTitle}>{module.title}</Text>}
      <View style={styles.shopGrid}>
        {items.slice(0, 8).map((item, i) => (
          <View key={`${item.contentId}-${i}`} style={[styles.shopCell, large && { width: '31%' }]}>
            <ContentCard item={item} variant="tile" width="auto" />
          </View>
        ))}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function normalisePayload(payload: any): ContainerModule[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as ContainerModule[];
  if ((payload as ContainerModule).items) return [payload as ContainerModule];
  return [];
}

const styles = StyleSheet.create({
  panel: {
    marginHorizontal: spacing.l,
    marginBottom: spacing.l,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconChip: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelTitle: { color: colors.text, fontSize: sizes.l, ...typography.bodyStrong },
  panelSubtitle: { fontSize: sizes.xs, ...typography.eyebrow, marginTop: 1 },
  panelBody: { padding: spacing.l, gap: spacing.m },
  subTitle: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.eyebrow,
    marginBottom: spacing.s,
  },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  team: { flex: 1, alignItems: 'center', gap: spacing.xs },
  teamName: {
    color: colors.text,
    fontSize: sizes.m,
    ...typography.bodyStrong,
    textAlign: 'center',
  },
  teamScore: { fontSize: sizes.xxxl, ...typography.display },
  vsBlock: { alignItems: 'center', paddingHorizontal: spacing.s },
  vsLabel: { color: colors.textMuted, fontSize: sizes.xs, ...typography.eyebrow },
  vsClock: { color: colors.text, fontSize: sizes.l, ...typography.mono },
  marketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  marketMatch: { color: colors.text, fontSize: sizes.m, ...typography.bodyStrong },
  marketProvider: { color: colors.textDim, fontSize: sizes.xs, ...typography.eyebrow },
  marketGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  marketChip: {
    flexBasis: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.s,
    paddingHorizontal: spacing.m,
    backgroundColor: colors.surface,
    gap: 2,
  },
  marketLabel: { color: colors.text, fontSize: sizes.s, ...typography.body },
  marketOdds: { fontSize: sizes.l, ...typography.mono },
  marketFooter: { color: colors.textDim, fontSize: sizes.xs, marginTop: spacing.s },
  shopGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  shopCell: { width: '48%' },
  fallbackText: { color: colors.textMuted, fontSize: sizes.s },
});
