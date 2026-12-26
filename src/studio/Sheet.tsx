/** A panel over the screen: from the bottom on a phone, in the middle on a large screen. */
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRoomy } from '@/theme/roomy';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export function Sheet({ title, onClose, header, children }: {
  title: string; onClose: () => void; header?: ReactNode; children: ReactNode;
}) {
  const { large } = useRoomy();
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={[styles.back, large && styles.middle]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={tr('Close')} onPress={onClose} />
        <View style={[styles.panel, large && styles.dialog]} accessibilityViewIsModal>
          <View style={styles.head}>
            <Text style={styles.title} accessibilityRole="header">{title}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}><Text style={styles.close}>{tr('Close')}</Text></Pressable>
          </View>
          {header}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  middle: { justifyContent: 'center', alignItems: 'center' },
  panel: {
    maxHeight: '85%', backgroundColor: colors.ink, padding: spacing.l, gap: spacing.m, paddingBottom: spacing.xxl,
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderColor: colors.border,
  },
  dialog: { width: 560, maxWidth: '92%', borderRadius: radius.xl, paddingBottom: spacing.l },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: sizes.l, ...typography.title },
  close: { color: colors.textMuted, fontSize: sizes.m, ...typography.bodyStrong },
  body: { gap: spacing.s },
});
