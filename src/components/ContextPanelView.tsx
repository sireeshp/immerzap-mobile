/**
 * Renders the heterogeneous `payload` of a ContextPanel based on its panelType.
 *
 * The detail endpoint returns a mix of:
 *   - panelType="stats"   → payload is a single ContainerModule with items[0].info.stats
 *   - panelType="betting" → payload is a single ContainerModule with items[0].info.betting
 *   - panelType="fantasy" → payload is a List<ContainerModule>
 *   - panelType="merch"   → payload is a List<ContainerModule>
 *
 * We normalise to "always a list of modules" and render each.
 */

import { Linking, StyleSheet, Text, View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import * as WebBrowser from 'expo-web-browser';
import { ContentCard } from './ContentCard';
import { Badge } from './Badge';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { iconFor } from '@/theme/icons';
import { MaterialIcons } from '@expo/vector-icons';
import type {
  ContainerModule,
  ContentItem,
  ContextPanel,
} from '@/types/content';

interface ContextPanelViewProps {
  panel: ContextPanel;
}

export function ContextPanelView({ panel }: ContextPanelViewProps) {
  const modules = normalisePayload(panel.payload);
  const accent = panel.badgeColor ?? colors.brand;

  return (
    <View style={styles.panel}>
      <View style={styles.panelHeader}>
        <View style={[styles.iconChip, { backgroundColor: `${accent}22` }]}>
          <MaterialIcons name={iconFor(panel.iconName)} size={18} color={accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.panelTitle}>{panel.title}</Text>
          {panel.panelType && (
            <Text style={[styles.panelSubtitle, { color: accent }]}>
              {panel.panelType.toUpperCase()}
            </Text>
          )}
        </View>
        {panel.badge && (
          <Badge label={panel.badge} color={accent} variant="soft" />
        )}
      </View>

      <View style={styles.panelBody}>
        {modules.map((mod, i) => (
          <ModulePanelBlock
            key={`${mod.moduleId}-${i}`}
            module={mod}
            panelType={panel.panelType}
            accent={accent}
          />
        ))}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Per-module renderer (specialised by panel type)
// ─────────────────────────────────────────────────────────────────────────────

interface ModulePanelBlockProps {
  module: ContainerModule;
  panelType?: string;
  accent: string;
}

function ModulePanelBlock({ module, panelType, accent }: ModulePanelBlockProps) {
  const items = module.items ?? [];
  if (items.length === 0) return null;
  const type = (panelType ?? '').toLowerCase();

  if (type === 'stats') {
    return <StatsBlock item={items[0]} accent={accent} />;
  }
  if (type === 'betting') {
    return <BettingBlock item={items[0]} accent={accent} />;
  }
  if (type === 'fantasy') {
    return <FantasyBlock module={module} accent={accent} />;
  }
  if (type === 'merch' || type === 'shop') {
    return <ShopBlock module={module} />;
  }
  // Fallback: render items as standard list cards
  return (
    <View style={{ gap: spacing.s }}>
      {items.slice(0, 6).map((item, i) => (
        <ContentCard key={`${item.contentId}-${i}`} item={item} variant="list" />
      ))}
    </View>
  );
}

// ── Stats ────────────────────────────────────────────────────────────────────

function StatsBlock({ item, accent }: { item: ContentItem; accent: string }) {
  const stats = item?.info?.stats;
  const score = stats?.scoreline;
  if (!score) return <Text style={styles.fallbackText}>No stats available</Text>;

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

function BettingBlock({ item, accent }: { item: ContentItem; accent: string }) {
  const betting = item?.info?.betting;
  if (!betting) return null;
  const markets = betting.markets ?? [];

  return (
    <View style={{ gap: spacing.s }}>
      <View style={styles.marketHeader}>
        <Text style={styles.marketMatch}>{betting.match}</Text>
        <Text style={styles.marketProvider}>via {betting.provider}</Text>
      </View>
      <View style={styles.marketGrid}>
        {markets.slice(0, 6).map((m, i) => (
          <TouchableOpacity
            key={`${m.marketId}-${i}`}
            style={[styles.marketChip, { borderColor: `${accent}55` }]}
            onPress={() =>
              m.actionUrl && WebBrowser.openBrowserAsync(m.actionUrl).catch(() => undefined)
            }
            activeOpacity={0.7}
          >
            <Text style={styles.marketLabel}>{m.label}</Text>
            <Text style={[styles.marketOdds, { color: accent }]}>{m.odds}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {betting.footer && <Text style={styles.marketFooter}>{betting.footer}</Text>}
    </View>
  );
}

// ── Fantasy ──────────────────────────────────────────────────────────────────

function FantasyBlock({ module, accent }: { module: ContainerModule; accent: string }) {
  return (
    <View>
      <Text style={styles.subTitle}>{module.title}</Text>
      <View style={{ gap: spacing.s }}>
        {(module.items ?? []).slice(0, 4).map((item, i) => (
          <ContentCard key={`${item.contentId}-${i}`} item={item} variant="list" />
        ))}
      </View>
    </View>
  );
}

// ── Shop ─────────────────────────────────────────────────────────────────────

function ShopBlock({ module }: { module: ContainerModule }) {
  const items = module.items ?? [];
  return (
    <View>
      {module.title && <Text style={styles.subTitle}>{module.title}</Text>}
      <View style={styles.shopGrid}>
        {items.slice(0, 8).map((item, i) => (
          <View key={`${item.contentId}-${i}`} style={styles.shopCell}>
            <ContentCard item={item} variant="tile" width="auto" />
          </View>
        ))}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Payload normaliser
// ─────────────────────────────────────────────────────────────────────────────

function normalisePayload(payload: any): ContainerModule[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload as ContainerModule[];
  // Single ContainerModule with .items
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
  panelTitle: {
    color: colors.text,
    fontSize: sizes.l,
    ...typography.bodyStrong,
  },
  panelSubtitle: {
    fontSize: sizes.xs,
    ...typography.eyebrow,
    marginTop: 1,
  },
  panelBody: {
    padding: spacing.l,
    gap: spacing.m,
  },
  subTitle: {
    color: colors.textMuted,
    fontSize: sizes.s,
    ...typography.eyebrow,
    marginBottom: spacing.s,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
  },
  team: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
  },
  teamName: {
    color: colors.text,
    fontSize: sizes.m,
    ...typography.bodyStrong,
    textAlign: 'center',
  },
  teamScore: {
    fontSize: sizes.xxxl,
    ...typography.display,
  },
  vsBlock: {
    alignItems: 'center',
    paddingHorizontal: spacing.s,
  },
  vsLabel: {
    color: colors.textMuted,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  vsClock: {
    color: colors.text,
    fontSize: sizes.l,
    ...typography.mono,
  },

  // Betting markets
  marketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  marketMatch: {
    color: colors.text,
    fontSize: sizes.m,
    ...typography.bodyStrong,
  },
  marketProvider: {
    color: colors.textDim,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  marketGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.s,
  },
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
  marketLabel: {
    color: colors.text,
    fontSize: sizes.s,
    ...typography.body,
  },
  marketOdds: {
    fontSize: sizes.l,
    ...typography.mono,
  },
  marketFooter: {
    color: colors.textDim,
    fontSize: sizes.xs,
    marginTop: spacing.s,
  },

  // Shop grid
  shopGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.s,
  },
  shopCell: {
    width: '48%',
  },

  fallbackText: {
    color: colors.textMuted,
    fontSize: sizes.s,
  },
});
