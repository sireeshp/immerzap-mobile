/** One input of a server-described form. */
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Chip, Field as Input, Muted, Wrap } from '@/components/ui';
import { colors, sizes, spacing } from '@/theme/tokens';
import type { Field, Values } from './builder';
import { tr } from '@/i18n/tr';

export function FieldInput({ field, values, fields, onChange, name }: {
  field: Field; values: Values; fields: Field[]; onChange: (value: unknown) => void;
  /** Tells apart the same field on several items, for screen readers. */
  name?: string;
}) {
  const value = values[field.key];
  const label = name ? `${field.label} ${name}` : field.label;

  if (field.type === 'text' || field.type === 'textarea') {
    return <Input label={label} value={String(value ?? '')} onChangeText={onChange} maxLength={field.maxLength} multiline={field.type === 'textarea'} />;
  }
  if (field.type === 'text_list') {
    const list = (value as string[]) ?? [];
    return (
      <>
        {list.map((text, i) => (
          <Input key={i} label={`${label}, choice ${i + 1}`} value={text} maxLength={field.maxLength}
            onChangeText={next => onChange(list.map((x, j) => (j === i ? next : x)))} />
        ))}
        {list.length < (field.max ?? 4) ? <Button secondary label={tr('ADD AN ANSWER')} onPress={() => onChange([...list, ''])} /> : null}
      </>
    );
  }
  if (field.type === 'option_index') {
    const answers = (values[fields.find(f => f.type === 'text_list')?.key ?? ''] as string[] | undefined) ?? [];
    return (
      <>
        <Muted>{label}</Muted>
        <Wrap>
          {answers.map((a, i) => (a.trim() ? <Chip key={i} label={a} on={value === i} onPress={() => onChange(i)} /> : null))}
        </Wrap>
      </>
    );
  }
  if (field.type === 'select') {
    return (
      <>
        <Muted>{label}</Muted>
        <Wrap>{field.options?.map(o => <Chip key={o.value} label={o.label} on={value === o.value} onPress={() => onChange(o.value)} />)}</Wrap>
      </>
    );
  }
  if (field.type === 'toggle') {
    return (
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>{label}</Text>
          {field.help ? <Muted>{field.help}</Muted> : null}
        </View>
        <Switch accessibilityLabel={label} value={!!value} onValueChange={onChange} />
      </View>
    );
  }
  const count = Number(value ?? 0);
  return (
    <>
      <Muted>{`${label}: ${count}`}</Muted>
      <Wrap>
        <Chip label="−" disabled={count <= (field.min ?? 0)} onPress={() => onChange(count - 1)} />
        <Chip label="+" disabled={count >= (field.max ?? 99)} onPress={() => onChange(count + 1)} />
      </Wrap>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  label: { color: colors.text, fontSize: sizes.m },
});
