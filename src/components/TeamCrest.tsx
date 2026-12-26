/** A team's flag or logo from the server, with its short name on a tinted tile when there is no picture. */
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme/tokens';

export function TeamCrest({ name, shortName, color, url, size = 28 }: { name: string; shortName?: string; color?: string; url?: string | null; size?: number }) {
  const radius = Math.round(size * 0.29);
  if (url) {
    return (
      <View style={[styles.box, { width: size, height: size, borderRadius: radius, borderColor: color ?? colors.border }]}>
        <Image source={{ uri: url }} accessibilityIgnoresInvertColors accessibilityLabel={name} resizeMode="cover" style={{ width: size - 2, height: size - 2, borderRadius: radius - 1 }} />
      </View>
    );
  }
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius: radius, borderColor: color ?? colors.border }]}>
      <Text style={{ color: color ?? colors.text, fontSize: Math.max(9, size * 0.36), fontWeight: '800' }}>{shortName ?? name.slice(0, 3).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
