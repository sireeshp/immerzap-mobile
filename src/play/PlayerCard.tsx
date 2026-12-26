/** A sports player's card, from the server's sports data. */
import { Image, Text } from 'react-native';
import { Card, Muted } from '@/components/ui';
import { colors } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export interface Player {
  playerId: string; name: string; team?: string; sport?: string; position?: string; nationality?: string;
  born?: string; height?: string; photoUrl?: string; bio?: string | null; source?: string;
}

export function PlayerCard({ player: p }: { player: Player }) {
  return (
    <Card title={p.name} detail={[p.team, p.position, p.sport].filter(Boolean).join(' · ')}>
      {p.photoUrl ? <Image source={{ uri: p.photoUrl }} style={{ height: 180 }} resizeMode="contain" accessibilityLabel={p.name} /> : null}
      <Muted>{[p.nationality, p.born && `born ${p.born}`, p.height].filter(Boolean).join(' · ')}</Muted>
      {p.bio ? <Text style={{ color: colors.text }}>{p.bio}</Text> : null}
      {p.source === 'TheSportsDB' ? <Muted>{tr('Data: TheSportsDB')}</Muted> : null}
    </Card>
  );
}
