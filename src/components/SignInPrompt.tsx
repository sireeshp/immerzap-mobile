/** "Sign in to pick": a guest who taps a pick is asked to sign in, and nothing is ticked until they do. */
import { useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { go } from '@/components/ui';
import { getSession } from '@/state/session';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

let open = false;
const watchers = new Set<() => void>();
const set = (v: boolean) => { open = v; watchers.forEach(w => w()); };
const use = () => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => open, () => open);

/** True when someone is signed in; otherwise opens the prompt and returns false. */
export function canPick(): boolean {
  if (getSession().token) return true;
  set(true);
  return false;
}

export function SignInPromptHost() {
  const on = use();
  return (
    <Modal visible={on} transparent animationType="fade" onRequestClose={() => set(false)}>
      <Pressable style={styles.scrim} onPress={() => set(false)} accessibilityLabel={tr('Close')}>
        <Pressable style={styles.card} onPress={() => undefined} accessibilityViewIsModal>
          <Text style={styles.title} accessibilityRole="header">{tr('Sign in to pick')}</Text>
          <Text style={styles.body}>{tr('Sign in or create a free account to lock in your pick and earn points.')}</Text>
          <Pressable accessibilityRole="button" style={styles.primary} onPress={() => { set(false); go('/sign-in'); }}>
            <Text style={styles.primaryText}>{tr('SIGN IN')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.ghost} onPress={() => set(false)}>
            <Text style={styles.ghostText}>{tr('Not now')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: spacing.l },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  body: { color: colors.textMuted, fontSize: sizes.m },
  primary: { minHeight: 48, borderRadius: radius.pill, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.void, fontSize: sizes.m, fontWeight: '800' },
  ghost: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700' },
});
