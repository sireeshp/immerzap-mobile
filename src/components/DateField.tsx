/** A date (or date and time) the person picks, never types. The browser's own picker on the web, the system picker on a phone. */
import DateTimePicker from '@react-native-community/datetimepicker';
import { createElement, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';

const pad = (n: number) => String(n).padStart(2, '0');
/** `2027-01-31` or `2027-01-31T18:00`, in the person's own time. */
export const toValue = (d: Date, time: boolean) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}${time ? `T${pad(d.getHours())}:${pad(d.getMinutes())}` : ''}`;
export const fromValue = (v: string): Date | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/.exec(v);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0)) : undefined;
};

export function DateField({ label, value, onChange, time = false, min, max }: {
  label?: string; value: string; onChange: (v: string) => void;
  /** Also ask for a time of day. */
  time?: boolean;
  min?: Date; max?: Date;
}) {
  const [open, setOpen] = useState(false);
  const d = fromValue(value);
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      {Platform.OS === 'web' ? createElement('input', {
        type: time ? 'datetime-local' : 'date', value, 'aria-label': label,
        min: min ? toValue(min, time) : undefined, max: max ? toValue(max, time) : undefined,
        onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        style: { backgroundColor: colors.void, color: colors.text, border: `1px solid ${colors.borderHi}`, borderRadius: radius.md, padding: spacing.m, fontSize: sizes.m, colorScheme: 'dark', fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif', minHeight: 44, boxSizing: 'border-box', width: '100%' },
      }) : (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={label} style={s.box} onPress={() => setOpen(true)}>
            <Text style={[s.text, !d && { color: colors.textDim }]}>{d ? (time ? d.toLocaleString() : d.toLocaleDateString()) : time ? 'Choose date and time' : 'Choose a date'}</Text>
          </Pressable>
          {open ? (
            <DateTimePicker value={d ?? max ?? new Date()} mode={time ? 'datetime' : 'date'} minimumDate={min} maximumDate={max} themeVariant="dark"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={(e, picked) => { if (Platform.OS !== 'ios') setOpen(false); if (e.type === 'set' && picked) onChange(toValue(picked, time)); }} />
          ) : null}
          {open && Platform.OS === 'ios' ? <Text style={s.done} onPress={() => setOpen(false)}>Done</Text> : null}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  label: { color: colors.textMuted, fontSize: sizes.s },
  box: { backgroundColor: colors.void, borderWidth: 1, borderColor: colors.borderHi, borderRadius: radius.md, padding: spacing.m, minHeight: 44, justifyContent: 'center' },
  text: { color: colors.text, fontSize: sizes.m },
  done: { color: colors.brand, fontWeight: '700', fontSize: sizes.m, textAlign: 'right' },
});
