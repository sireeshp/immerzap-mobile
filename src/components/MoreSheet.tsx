/** The tabs that did not fit: a sheet that comes up from the bottom, one row for each. */
import { MaterialIcons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { iconFor } from '@/theme/icons';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { NavItem } from '@/types/content';
import { tr } from '@/i18n/tr';

export interface MoreEntry { item: NavItem; path: string; section?: string }

export function MoreSheet({ open, entries, here, onClose, onPick }: {
  open: boolean; entries: MoreEntry[]; here?: string; onClose: () => void; onPick: (path: string) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={tr('Close')} accessibilityRole="button" />
      <View style={[styles.sheet, { paddingBottom: spacing.l + insets.bottom }]} accessibilityViewIsModal>
        <View style={styles.grip} />
        <Text style={styles.title}>{tr('Explore')}</Text>
        <ScrollView>
          {entries.map(({ item, path, section }, n) => {
            const on = path === here;
            const head = section && section !== entries[n - 1]?.section ? <Text key={`h:${section}`} style={styles.group}>{section}</Text> : null;
            return (
              <View key={item.itemId ?? path}>{head}
              <Pressable
                accessibilityRole="button" accessibilityState={{ selected: on }}
                style={[styles.row, on && styles.rowOn]} onPress={() => onPick(path)}
              >
                <MaterialIcons name={iconFor(item.iconName)} size={24} color={on ? colors.brand : colors.text} />
                <Text style={styles.label}>{item.label}</Text>
                {item.badgeCount ? <Text style={styles.badge}>{String(item.badgeCount)}</Text> : null}
                <MaterialIcons name="chevron-right" size={22} color={colors.textMuted} />
              </Pressable>
              </View>
            );
          })}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  group: { color: colors.textDim, fontSize: sizes.xs, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', paddingTop: spacing.m, paddingBottom: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
  sheet: {
    backgroundColor: colors.ink, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.l, paddingTop: spacing.s, maxHeight: '70%', borderTopWidth: 1, borderColor: colors.border,
  },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: spacing.m },
  title: { color: colors.text, fontSize: sizes.l, marginBottom: spacing.s, ...typography.display },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, paddingVertical: spacing.m, paddingHorizontal: spacing.s, borderRadius: radius.md },
  rowOn: { backgroundColor: colors.surface },
  label: { flex: 1, color: colors.text, fontSize: sizes.m },
  badge: { color: colors.brand, fontSize: sizes.xs, ...typography.eyebrow },
});
