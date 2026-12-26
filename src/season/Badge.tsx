import { Image, StyleSheet, Text, View } from 'react-native';

/** A team's logo, or its short name on its colour when the feed has none. */
export function TeamBadge({ name, shortName, color, url, size = 28 }: { name: string; shortName?: string; color?: string; url?: string | null; size?: number }) {
  if (url) return <Image source={{ uri: url }} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityLabel={name} />;
  const text = (shortName || name).slice(0, 3).toUpperCase();
  return (
    <View style={[styles.b, { width: size, height: size, borderRadius: size / 2, backgroundColor: color || '#5B8BFF' }]} accessibilityLabel={name}>
      <Text style={[styles.t, { fontSize: Math.max(8, size * 0.32) }]}>{text}</Text>
    </View>
  );
}
const styles = StyleSheet.create({ b: { alignItems: 'center', justifyContent: 'center' }, t: { color: '#fff', fontWeight: '800' } });
