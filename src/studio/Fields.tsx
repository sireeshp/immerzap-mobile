/** One server field: choices as pills, everything else as a box to type in. */
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { fileKind, type Input } from './tools';
import { UploadButton } from './UploadButtons';
import { tr } from '@/i18n/tr';

export function Pill({ label, on, price, onPress }: { label: string; on?: boolean; price?: number; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={({ pressed }) => [styles.pill, on && styles.pillOn, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.pillText, on && { color: colors.brandHi }]}>{label}</Text>
      {price === undefined ? null : <Text style={styles.price}>{price}</Text>}
    </Pressable>
  );
}

export function FieldInput({ input, value, onChange }: { input: Input; value: string; onChange: (v: string) => void }) {
  const file = input.type.endsWith('_upload');
  const range = input.type === 'slider' ? ` (${input.min} to ${input.max})` : '';
  const label = `${input.label}${range}${input.required ? '' : ' · optional'}`;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {file && value.includes('/ai-uploads/') ? (
        <View style={styles.choices}>
          <Pill label={tr('File added')} on onPress={() => undefined} />
          <Pill label={tr('Remove')} onPress={() => onChange('')} />
        </View>
      ) : null}
      {file && !value.includes('/ai-uploads/') ? <UploadButton kinds={[fileKind(input)]} onDone={onChange} /> : null}
      {file && value.includes('/ai-uploads/') ? null : input.type === 'select' ? (
        <View style={styles.choices}>
          {input.options?.map(o => <Pill key={o.value} label={o.label} on={value === o.value} onPress={() => onChange(o.value)} />)}
        </View>
      ) : (
        <TextInput
          accessibilityLabel={input.label} style={styles.box} value={value} onChangeText={onChange}
          placeholder={file ? 'Or paste a link that starts with https://' : input.placeholder} placeholderTextColor={colors.textDim}
          autoCapitalize={input.type === 'text' ? 'sentences' : 'none'} autoCorrect={input.type === 'text'}
          keyboardType={input.type === 'slider' ? 'decimal-pad' : file ? 'url' : 'default'}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.s, minHeight: 36, paddingHorizontal: spacing.m,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderHi,
  },
  pillOn: { borderColor: colors.brand, backgroundColor: colors.glassMed },
  pillText: { color: colors.text, fontSize: sizes.s, ...typography.bodyStrong },
  price: { color: colors.textMuted, fontSize: sizes.s, ...typography.mono },
  field: { gap: 6 },
  label: { color: colors.textMuted, fontSize: sizes.s, ...typography.bodyStrong },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  box: {
    minHeight: 44, paddingHorizontal: spacing.m, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.void, color: colors.text, fontSize: sizes.m,
  },
});
