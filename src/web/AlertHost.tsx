/** The website's dialog: a title, what it means, and one button for each choice, drawn like the rest of the app. */
import { useEffect, useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { attachDialogHost, closeDialog, currentDialog, watchDialogs } from './alert';
import { tr } from '@/i18n/tr';

export function AlertHost() {
  useEffect(() => attachDialogHost(), []);
  const d = useSyncExternalStore(watchDialogs, currentDialog, currentDialog);
  if (!d) return null;
  const cancel = d.buttons.find(b => b.style === 'cancel');
  const actions = d.buttons.filter(b => b !== cancel);
  const finish = (b?: (typeof d.buttons)[number]) => { closeDialog(d.id); b?.onPress?.(); };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => finish(cancel)}>
      <Pressable style={styles.scrim} accessibilityLabel={tr('Close')} onPress={() => finish(cancel)}>
        {/* A press inside the card must not reach the scrim. */}
        <Pressable testID="alert-dialog" accessibilityRole="alert" style={styles.card} onPress={() => undefined}>
          <Text style={styles.title}>{d.title}</Text>
          {d.message ? <Text style={styles.message}>{d.message}</Text> : null}
          <View style={styles.buttons}>
            {actions.map((b, i) => (
              <Pressable key={`${b.text}-${i}`} accessibilityRole="button" style={[styles.button, b.style === 'destructive' ? styles.destructive : i === 0 || actions.length === 1 ? styles.primary : styles.plain]} onPress={() => finish(b)}>
                <Text style={[styles.buttonText, b.style !== 'destructive' && i > 0 && actions.length > 1 && { color: colors.text }]}>{b.text}</Text>
              </Pressable>
            ))}
            {cancel ? (
              <Pressable accessibilityRole="button" style={[styles.button, styles.ghost]} onPress={() => finish(cancel)}>
                <Text style={[styles.buttonText, { color: colors.textMuted }]}>{cancel.text ?? 'Cancel'}</Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center', padding: spacing.l },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderHi, padding: spacing.xl, gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  message: { color: colors.textMuted, fontSize: sizes.m, lineHeight: 21 },
  buttons: { gap: spacing.s, marginTop: spacing.s },
  button: { minHeight: 46, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.l },
  primary: { backgroundColor: colors.brand },
  plain: { backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.border },
  destructive: { backgroundColor: colors.live },
  ghost: { backgroundColor: 'transparent' },
  buttonText: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
});
