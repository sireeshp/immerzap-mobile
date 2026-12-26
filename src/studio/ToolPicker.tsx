/** Every tool the server offers, searchable, with its price. */
import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { Pill } from './Fields';
import { Sheet } from './Sheet';
import { CATEGORIES, findTools, type Category, type Tool } from './tools';
import { tr } from '@/i18n/tr';

export function ToolPicker({ tools, chosen, onPick, onClose }: {
  tools: Tool[]; chosen?: string; onPick: (id?: string) => void; onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const found = findTools(tools, category, search);
  const count = findTools(tools, 'all', '').length;
  const row = (key: string, title: string, detail: string, on: boolean, id?: string, price?: number) => (
    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onPick(id)} style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.name}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      {price === undefined ? null : <Text style={styles.price}>{price}</Text>}
      {on ? <MaterialIcons name="check" size={20} color={colors.brand} /> : null}
    </Pressable>
  );
  return (
    <Sheet
      title={tr('Tools')} onClose={onClose}
      header={(
        <View style={{ gap: spacing.s }}>
          <TextInput
            accessibilityLabel={tr('Search tools')} style={styles.search} value={search} onChangeText={setSearch}
            placeholder={`Search ${count} tools`} placeholderTextColor={colors.textDim}
          />
          <View style={styles.tabs}>
            {CATEGORIES.map(c => <Pill key={c.id} label={c.label} on={category === c.id} onPress={() => setCategory(c.id)} />)}
          </View>
        </View>
      )}
    >
      {category === 'all' && !search ? row('auto', 'Auto', 'Picks a tool from what you type', !chosen) : null}
      {found.map(t => row(t.id, t.title, t.description, chosen === t.id, t.id, t.credits_cost))}
      {found.length ? null : <Text style={styles.detail}>{tr('No tool matches that.')}</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: {
    minHeight: 44, paddingHorizontal: spacing.m, borderRadius: radius.md, backgroundColor: colors.surface,
    color: colors.text, fontSize: sizes.m,
  },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingVertical: spacing.m,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  name: { color: colors.text, fontSize: sizes.m, ...typography.bodyStrong },
  detail: { color: colors.textMuted, fontSize: sizes.s },
  price: { color: colors.textMuted, fontSize: sizes.m, ...typography.mono },
});
