/** Shared building blocks for the account and play screens. */
import { Image } from 'expo-image';
import { WebFooter } from '@/web/nav';
import { Seo } from '@/web/Seo';
import pages from '@/web/pages.json';
import { MaterialIcons } from '@expo/vector-icons';
import { usePathname, router, type Href } from 'expo-router';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text,
  TextInput, View, type TextInputProps, } from 'react-native';
import { column, COLUMN, useRoomy } from '@/theme/roomy';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '@/api/http';
import { refreshGeo, useGeoPermission } from '@/api/geo';
import { queryClient } from '@/api/queryClient';
import { useScreenText } from '@/api/screenText';
import { useSession } from '@/state/session';
import { CHIPS_NOTICE, POINTS_NOTICE } from '@/play/chips';
import { isPredict, useExperience } from '@/play/betMode';
import { LockableScroll } from './layout';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

/** A screen can float something over its corner, such as a help button, from deep inside its own content. */
const FloatingContext = createContext<(node: ReactNode) => void>(() => undefined);
export function useFloating(node: ReactNode) {
  const set = useContext(FloatingContext);
  useEffect(() => { set(node); });
  useEffect(() => () => set(null), [set]);
}

export const go = (path: string) => router.push(path as Href);
export const leave = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));

/** Guests can look; this opens sign-in the moment they try to do something. */
export function requireSignIn(signedIn: boolean): boolean {
  if (!signedIn) go('/sign-in');
  return signedIn;
}

/** A feature that is switched off or not allowed here: this screen should not be here at all. */
export function useLeaveIfDisabled(...errors: unknown[]) {
  const off = errors.some(e => e instanceof ApiError && e.leaves);
  useEffect(() => { if (off) leave(); }, [off]);
}

export function Screen({ title, children, chips, screenId, fill, center, wide, backTo }: {
  title: string; children: ReactNode;
  /** Play money is in use: say so. A string is the server's own wording. */
  chips?: boolean | string;
  /** The children lay out the whole body themselves, as a game board does. */
  fill?: boolean;
  /** For a screen that shows more than one server screen, such as two tabs. */
  screenId?: string;
  /** On a tablet or other large screen, also put the body in the middle from top to bottom. */
  center?: boolean;
  /** A full-body screen whose content is held to this width: the header lines up with it. */
  wide?: number;
  /** Where Back goes when the screen belongs to a parent (such as a match); otherwise it goes to the previous screen. */
  backTo?: Href;
}) {
  const path = usePathname();
  const server = useScreenText(screenId);
  const exp = useExperience();
  // On a large screen text and controls sit in a column instead of stretching across it.
  const { large } = useRoomy();
  // A website keeps its content under the top bar; only tablets and phones centre it from top to bottom.
  const [floating, setFloating] = useState<ReactNode>(null);
  const middle = center && large && Platform.OS !== 'web';
  const held = large && !fill ? column(center ? 560 : COLUMN) : undefined;
  const headHeld = held ?? (large && wide ? column(wide) : undefined);
  return (
    <FloatingContext.Provider value={setFloating}>
    <SafeAreaView style={styles.root}>
      {/* Only the pages listed for search engines are offered to them. */}
      <Seo title={pages[path as keyof typeof pages]?.[0] ?? title} description={pages[path as keyof typeof pages]?.[1]} index={path in pages} />
      <View style={[styles.header, headHeld]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={backTo ? () => router.replace(backTo) : leave} hitSlop={12}>
          <MaterialIcons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>{server?.title || title}</Text>
      </View>
      {chips ? <Text style={styles.chips}>{isPredict(exp) && /^\/(betting|predict|match)(\/|$)/.test(path) ? POINTS_NOTICE : typeof chips === 'string' ? chips : CHIPS_NOTICE}</Text> : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {fill ? children : (
          <LockableScroll contentStyle={middle ? { ...styles.body, ...styles.middle } : styles.body}>
            <View style={[styles.stack, held]}>
              {server?.description ? <Text style={styles.muted}>{server.description}</Text> : null}
              {children}
            </View>
            <WebFooter />
          </LockableScroll>
        )}
      </KeyboardAvoidingView>
      {floating ? <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>{floating}</View> : null}
    </SafeAreaView>
    </FloatingContext.Provider>
  );
}

/** A screen that needs an account: guests get a sign-in button instead. */
export function SignedIn({ children, why }: { children: ReactNode; why: string }) {
  const { signedIn, ready } = useSession();
  const path = usePathname();
  if (!ready) return <Loading />;
  if (signedIn) return <>{children}</>;
  return (
    <>
      <Muted>{why}</Muted>
      <Button label="SIGN IN" onPress={() => go(`/sign-in?next=${encodeURIComponent(path)}`)} />
    </>
  );
}

export function Button({ label, onPress, disabled, busy, secondary }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || busy}
      onPress={onPress}
      style={[styles.button, secondary && styles.buttonSecondary, (disabled || busy) && styles.off]}
    >
      <Text style={[styles.buttonText, secondary && { color: colors.text }]}>{busy ? 'PLEASE WAIT…' : label}</Text>
    </Pressable>
  );
}

export function Chip({ label, on, onPress, disabled }: {
  label: string; on?: boolean; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: !!on, disabled: !!disabled }}
      disabled={disabled} onPress={onPress}
      style={[styles.chip, on && styles.chipOn, disabled && styles.off]}
    >
      <Text style={[styles.chipText, on && { color: colors.brand }]}>{label}</Text>
    </Pressable>
  );
}

export const Wrap = ({ children }: { children: ReactNode }) => <View style={styles.wrap}>{children}</View>;

export function Card({ title, detail, onPress, children, icon, image }: {
  title: string; detail?: string | null; onPress?: () => void; children?: ReactNode; icon?: keyof typeof MaterialIcons.glyphMap;
  /** A picture across the top, when the server has one. */
  image?: string | null;
}) {
  return (
    <Pressable style={styles.card} onPress={onPress} disabled={!onPress} // A browser does not allow a button inside a button.
      accessibilityRole={onPress && !(Platform.OS === 'web' && children) ? 'button' : undefined}>
      {image ? <Image source={image} style={styles.cardImage} contentFit="cover" /> : null}
      <View style={styles.cardRow}>
        {icon ? <MaterialIcons name={icon} size={22} color={colors.brand} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{title}</Text>
          {detail ? <Text style={styles.muted}>{detail}</Text> : null}
        </View>
        {onPress ? <MaterialIcons name="chevron-right" size={22} color={colors.textMuted} /> : null}
      </View>
      {children}
    </Pressable>
  );
}

export function Field({ label, ...input }: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text style={styles.muted}>{label}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textDim}
        autoCorrect={false}
        {...input}
        style={[styles.input, input.multiline && { minHeight: 80, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

export const Heading = ({ children }: { children: ReactNode }) => <Text style={styles.heading}>{children}</Text>;
export const Muted = ({ children }: { children: ReactNode }) => <Text style={styles.muted}>{children}</Text>;
export const Body = ({ children }: { children: ReactNode }) => <Text style={styles.text}>{children}</Text>;
export const Loading = () => <ActivityIndicator color={colors.brand} style={{ margin: spacing.xl }} />;

/** An empty list: the server's words for it, or `children` if it has none. */
export function Empty({ children, screenId }: { children: ReactNode; screenId?: string }) {
  const server = useScreenText(screenId);
  return <Muted>{server?.emptyMessage || children}</Muted>;
}

/** An error, with the way out of it when the server says there is one. */
export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  const reason = error instanceof ApiError ? error.reason : undefined;
  return (
    <>
      <Text style={styles.error} accessibilityRole="alert">{(error as Error).message ?? String(error)}</Text>
      <Remedy reason={reason} />
    </>
  );
}

function LocationRetry() {
  const granted = useGeoPermission() === 'granted';
  const retry = () => refreshGeo(true).then(() => queryClient.refetchQueries({ type: 'active' })).catch(() => undefined);
  return <Button secondary label={granted ? 'TRY AGAIN' : 'SHARE MY LOCATION'} onPress={() => { retry(); }} />;
}

export function Remedy({ reason }: { reason?: string | null }) {
  if (reason === 'verify_age') return <Button secondary label="VERIFY MY AGE" onPress={() => go('/account/verify')} />;
  if (reason === 'verify_identity') return <Button secondary label="VERIFY MY IDENTITY" onPress={() => go('/account/verify')} />;
  if (reason === 'sign_in') return <Button secondary label="SIGN IN" onPress={() => go('/sign-in')} />;
  if (reason === 'location_unknown' || reason === 'location_conflict') return <LocationRetry />;
  return null;
}

export const money = (minor: number, currency = 'USD') => `${(minor / 100).toFixed(2)} ${currency.toUpperCase()}`;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.l },
  title: { flex: 1, color: colors.text, fontSize: sizes.xl, ...typography.title },
  chips: { color: '#FFC857', textAlign: 'center', paddingVertical: 4, marginBottom: spacing.s, fontSize: sizes.s, fontWeight: '600' },
  body: { paddingHorizontal: spacing.l, paddingBottom: spacing.xxxl },
  stack: { gap: spacing.m },
  middle: { flexGrow: 1, justifyContent: 'center' },
  button: { backgroundColor: colors.brand, borderRadius: radius.pill, padding: spacing.m, alignItems: 'center' },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  buttonText: { color: colors.textInverse, fontSize: sizes.s, ...typography.eyebrow },
  off: { opacity: 0.45 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 8 },
  chipOn: { borderColor: colors.brand, backgroundColor: `${colors.brand}1A` },
  chipText: { color: colors.text, fontSize: sizes.s },
  card: { backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.m, gap: spacing.s },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  cardImage: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.md },
  cardTitle: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  input: { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: spacing.m },
  heading: { color: colors.textDim, fontSize: sizes.xs, marginTop: spacing.m, ...typography.eyebrow },
  muted: { color: colors.textMuted, fontSize: sizes.s },
  text: { color: colors.text, fontSize: sizes.m },
  error: { color: colors.live, fontSize: sizes.s },
});
