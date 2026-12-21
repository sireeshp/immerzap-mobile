/** The sign-in pages: one narrow column, one main button, the rest quieter. */
import { MaterialIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

export const AuthBox = ({ children }: { children: ReactNode }) => <View style={styles.box}>{children}</View>;

export function Primary({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy) }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [styles.primary, pressed && styles.pressed, (disabled || busy) && styles.off]}>
      <Text style={styles.primaryText}>{busy ? 'Please wait…' : label}</Text>
    </Pressable>
  );
}

/** A second way in: outlined, and happy to sit two to a row. */
export function Option({ label, icon, onPress, disabled }: {
  label: string; icon: keyof typeof MaterialIcons.glyphMap; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && styles.pressed, disabled && styles.off]}>
      <MaterialIcons name={icon} size={18} color={colors.text} />
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );
}

export function TextLink({ label, lead, onPress, end }: { label: string; lead?: string; onPress: () => void; end?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={[styles.link, end && styles.end]}>
      <Text style={styles.lead}>
        {lead ? `${lead} ` : ''}<Text style={styles.linkText}>{label}</Text>
      </Text>
    </Pressable>
  );
}

export const Divider = ({ label }: { label: string }) => (
  <View style={styles.divider}>
    <View style={styles.rule} />
    <Text style={styles.lead}>{label}</Text>
    <View style={styles.rule} />
  </View>
);

export const Pair = ({ children }: { children: ReactNode }) => <View style={styles.pair}>{children}</View>;

const styles = StyleSheet.create({
  box: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: spacing.m },
  primary: { height: 48, borderRadius: radius.md, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  primaryText: { color: colors.textInverse, fontSize: sizes.m, fontWeight: '700' },
  option: { flexGrow: 1, flexBasis: 150, height: 44, flexDirection: 'row', gap: spacing.s, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.m },
  optionText: { color: colors.text, fontSize: sizes.s, fontWeight: '600' },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  link: { alignSelf: 'center', paddingVertical: spacing.xs },
  end: { alignSelf: 'flex-end' },
  lead: { color: colors.textMuted, fontSize: sizes.s },
  linkText: { color: colors.brand, fontWeight: '600' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, marginVertical: spacing.xs },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
  pressed: { opacity: 0.75 },
  off: { opacity: 0.45 },
});
