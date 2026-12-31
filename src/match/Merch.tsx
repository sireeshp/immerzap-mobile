/** Merchandise inside the match: what is on sale, opening each item in a dialog so the score stays in view. */
import { Image } from 'expo-image';
import { View } from 'react-native';
import { Card, go, Loading, Muted, Problem } from '@/components/ui';
import { productId, useProducts } from '@/shop/api';
import { spacing } from '@/theme/tokens';
import { showInSheet } from './sheetOpener';
import { tr } from '@/i18n/tr';

export function MatchMerch() {
  const products = useProducts();
  const items = products.data?.items ?? [];
  return (
    <View style={{ gap: spacing.s }}>
      {products.isLoading ? <Loading /> : null}
      <Problem error={products.error} />
      {products.data && !items.length ? <Muted>{tr('Nothing on sale right now.')}</Muted> : null}
      {items.map(p => {
        const path = `/shop/${encodeURIComponent(productId(p))}`;
        return (
          <Card key={p.contentId} title={p.info.title} detail={p.info.commerce.priceLabel} onPress={() => (showInSheet(path) ? undefined : go(path))}>
            {p.info.thumbnailUrl ? <Image source={p.info.thumbnailUrl} style={{ height: 160 }} contentFit="contain" /> : null}
          </Card>
        );
      })}
    </View>
  );
}
