/**
 * "Install app" for the website. Chrome, Edge and Android offer a real install prompt, which the browser hands over as an
 * event; iPhone and iPad Safari have none, so we say how to use Share → Add to Home Screen. The app is already installed
 * (or opened from the home screen) when it runs standalone, and then nothing is offered.
 */
import { MaterialIcons } from '@expo/vector-icons';
import { useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { tr } from '@/i18n/tr';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const SNOOZE = 'immerzap_install_snooze';
let deferred: Prompt | null = null;
let installed = false;
let help = false;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach(l => l()); };
let version = 0;

const standalone = (): boolean => isWeb && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
const ios = (): boolean => isWeb && /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
const snoozed = (): boolean => { try { return Number(localStorage.getItem(SNOOZE) ?? 0) > Date.now(); } catch { return false; } };

// The browser fires this once, early: it has to be caught at start-up, not when a screen draws.
if (isWeb) {
  installed = standalone();
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as Prompt; emit(); });
  window.addEventListener('appinstalled', () => { installed = true; deferred = null; emit(); });
}

export type Install = { available: boolean; ios: boolean; installed: boolean; snoozed: boolean; start: () => Promise<void>; later: () => void; help: boolean; closeHelp: () => void };

export function useInstall(): Install {
  useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => version, () => 0);
  return {
    available: !installed && (!!deferred || ios()),
    ios: ios() && !deferred,
    installed,
    snoozed: snoozed(),
    help,
    closeHelp: () => { help = false; emit(); },
    later: () => { try { localStorage.setItem(SNOOZE, String(Date.now() + 14 * 86400e3)); } catch { /* private mode */ } emit(); },
    start: async () => {
      if (deferred) {
        const d = deferred;
        await d.prompt();
        const { outcome } = await d.userChoice;
        // A prompt can be used once; if it was turned down the browser offers it again later.
        deferred = null;
        if (outcome === 'accepted') installed = true;
        emit();
      } else { help = true; emit(); }
    },
  };
}

/** A small card at the foot of the screen, once, until it is dismissed (and again after two weeks). */
export function InstallBanner() {
  const i = useInstall();
  if (!isWeb || !i.available || (i.snoozed && !i.help)) return null;
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.card} accessibilityRole="alert">
        <MaterialIcons name="install-mobile" size={26} color={colors.brandHi} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{tr('Install Immerzap')}</Text>
          <Text style={styles.hint}>{i.help
            ? tr('Tap Share, then Add to Home Screen.')
            : tr('Open it like an app, from your home screen, full screen and faster.')}</Text>
        </View>
        {i.help ? (
          <Pressable accessibilityRole="button" onPress={i.closeHelp} style={styles.ghost}><Text style={styles.ghostText}>{tr('OK')}</Text></Pressable>
        ) : (
          <>
            <Pressable accessibilityRole="button" onPress={i.later} style={styles.ghost}><Text style={styles.ghostText}>{tr('Not now')}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => void i.start()} style={styles.go}><Text style={styles.goText}>{tr('INSTALL')}</Text></Pressable>
          </>
        )}
      </View>
    </View>
  );
}

/** A plain "Install app" link for menus and footers; nothing when it cannot be installed here. */
export function InstallLink() {
  const i = useInstall();
  if (!isWeb || !i.available) return null;
  return <Pressable accessibilityRole="button" onPress={() => void i.start()}><Text style={styles.link}>{tr('Install app')}</Text></Pressable>;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 84, alignItems: 'center', zIndex: 40, paddingHorizontal: spacing.l },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: spacing.m, maxWidth: 560, width: '100%' },
  title: { color: colors.text, fontSize: sizes.m, ...typography.title },
  hint: { color: colors.textMuted, fontSize: sizes.s },
  ghost: { paddingHorizontal: spacing.s, paddingVertical: spacing.s },
  ghostText: { color: colors.textMuted, fontSize: sizes.s, ...typography.bodyStrong },
  go: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingHorizontal: spacing.l, paddingVertical: spacing.s },
  goText: { color: colors.textInverse, fontSize: sizes.s, ...typography.eyebrow },
  link: { color: colors.textMuted, fontSize: sizes.m },
});
