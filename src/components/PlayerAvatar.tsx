/** A player's photo from the server, or their initials on the team colour when there is none. */
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/tokens';

const initials = (name?: string | null) => {
  const w = (name ?? '').trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? '?') + (w.length > 1 ? w[w.length - 1]![0]! : '')).toUpperCase();
};

export function PlayerAvatar({ name, url, color, initials: given, size = 32 }: { name?: string | null; url?: string | null; color?: string; initials?: string; size?: number }) {
  const tone = color ?? colors.brand;
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius: size / 2, borderColor: tone }]}>
      {url
        ? <Image source={{ uri: url }} accessibilityIgnoresInvertColors accessibilityLabel={name ?? undefined} resizeMode="cover" style={{ width: size, height: size }} />
        : <Text style={{ color: tone, fontSize: Math.max(9, size * 0.38), fontWeight: '800' }}>{given || initials(name)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1.5, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
