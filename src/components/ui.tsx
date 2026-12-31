import { cash } from '@/play/cash';
/** Shared building blocks for the account and play screens. */
import { Image } from 'expo-image';
import { WebFooter } from '@/web/Footer';
import { Seo } from '@/web/Seo';
import pages from '@/web/pages.json';
import { MaterialIcons } from '@expo/vector-icons';
import { usePathname, router, type Href } from 'expo-router';
import { SheetContext } from '@/components/sheetContext';
import { closeSheet, stayInSheet } from '@/match/sheetOpener';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text,
  FlatList, TextInput, View, type TextInputProps, } from 'react-native';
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
import { useKyc } from '@/kyc/status';
import { tr } from '@/i18n/tr';
import { UpgradeNotice } from '@/components/UpgradeCard';

/** A screen can float something over its corner, such as a help button, from deep inside its own content. */
const FloatingContext = createContext<(node: ReactNode) => void>(() => undefined);
export function useFloating(node: ReactNode) {
  const set = useContext(FloatingContext);
  useEffect(() => { set(node); });
  useEffect(() => () => set(null), [set]);
}

/** Inside the match dialog, moving on stays in the dialog so the match never goes away; anywhere else it is a normal push. */
export const go = (path: string) => { if (!stayInSheet(path)) router.push(path as Href); };
/** Like `go`, but replaces the current page in the history. */
export const swap = (path: string) => { if (!stayInSheet(path)) router.replace(path as Href); };
/** Back: closes the match dialog when one is showing, otherwise goes back a page. */
export const leave = () => { if (closeSheet()) return; if (router.canGoBack()) router.back(); else router.replace('/' as Href); };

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

/** A long list on a screen: the rows are windowed (only those near the viewport are drawn) and more are asked for near the end. */
export interface ScreenList<T = any> {
  data: T[];
  render: (item: T, index: number) => ReactNode;
  key?: (item: T, index: number) => string;
  /** Called when the end is near, for a list the server pages (cursor or next page). */
  onEnd?: () => void;
  /** Shown under the header when the list is empty. */
  empty?: ReactNode;
  /** Shown after the last row, such as a "loading more" line. */
  footer?: ReactNode;
}

/** A long list that sits inside a block that already scrolls (a card, a tab, a column), where a FlatList cannot go: the first `step` rows are drawn and a button draws more.
 *  A screen whose whole body is a list uses `Screen list={...}` instead, which windows by scroll position. */
export function Windowed<T>({ items, render, step = 20, gap = spacing.s, noun = 'more' }: { items: T[]; render: (item: T, index: number) => ReactNode; step?: number; gap?: number; noun?: string }) {
  const [shown, setShown] = useState(step);
  const visible = items.slice(0, shown);
  return (
    <View style={{ gap }}>
      {visible.map((it, i) => render(it, i))}
      {items.length > shown ? <Button secondary label={`SHOW ${Math.min(step, items.length - shown)} ${noun.toUpperCase()}`} onPress={() => setShown(n => n + step)} /> : null}
    </View>
  );
}

export function Screen({ title, children, chips, screenId, fill, center, wide, backTo, list, dialogTitle }: {
  title: string; children?: ReactNode;
  /** The body is one long list: draws only the rows near the viewport. `children` become the part above the list. */
  list?: ScreenList;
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
  /** What a dialog over the match says in its heading (the action), when `title` is the match. */
  dialogTitle?: string;
}) {
  const path = usePathname();
  const server = useScreenText(screenId);
  const exp = useExperience();
  // On a large screen text and controls sit in a column instead of stretching across it.
  const { large } = useRoomy();
  // A website keeps its content under the top bar; only tablets and phones centre it from top to bottom.
  const [floating, setFloating] = useState<ReactNode>(null);
  const middle = center && large && Platform.OS !== 'web';
  const sheet = useContext(SheetContext);
  const held = large && !fill ? column(center ? 560 : COLUMN) : undefined;
  const headHeld = held ?? (large && wide ? column(wide) : undefined);
  // In a dialog over the match: a short heading with a close button, then the body.
  if (sheet) {
    return (
      <View style={{ flex: 1 }}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>{dialogTitle || server?.title || title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={tr('Close')} onPress={sheet.close} hitSlop={12}>
            <MaterialIcons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        <LockableScroll contentStyle={styles.body}>
          <View style={styles.stack}>
            {dialogTitle && title !== dialogTitle ? <Text style={styles.muted}>{title}</Text> : null}
            {children}
            {list ? list.data.map((it, i) => <View key={list.key ? list.key(it, i) : String((it as { id?: unknown })?.id ?? i)}>{list.render(it, i)}</View>) : null}
            {list && !list.data.length ? list.empty : null}
            {list?.footer}
          </View>
        </LockableScroll>
      </View>
    );
  }
  return (
    <FloatingContext.Provider value={setFloating}>
    <SafeAreaView style={styles.root}>
      {/* Only the pages listed for search engines are offered to them. */}
      <Seo title={pages[path as keyof typeof pages]?.[0] ?? title} description={pages[path as keyof typeof pages]?.[1]} index={path in pages} />
      <View style={[styles.header, headHeld]}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Back')} onPress={backTo ? () => router.replace(backTo) : leave} hitSlop={12}>
          <MaterialIcons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>{server?.title || title}</Text>
      </View>
      {chips ? <Text style={styles.chips}>{isPredict(exp) && /^\/(betting|predict|match)(\/|$)/.test(path) ? POINTS_NOTICE : typeof chips === 'string' ? chips : CHIPS_NOTICE}</Text> : null}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {fill ? children : list ? (
          <FlatList
            data={list.data}
            keyExtractor={(it, i) => (list.key ? list.key(it, i) : String((it as { id?: unknown })?.id ?? i))}
            renderItem={({ item, index }) => <View style={[styles.row, held]}>{list.render(item, index)}</View>}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={5}
            removeClippedSubviews={Platform.OS !== 'web'}
            onEndReached={list.onEnd}
            onEndReachedThreshold={1.5}
            ListHeaderComponent={
              <View style={[styles.stack, held, { marginBottom: spacing.m }]}>
                {server?.description ? <Text style={styles.muted}>{server.description}</Text> : null}
                {children}
                {!list.data.length ? list.empty : null}
              </View>
            }
            ListFooterComponent={<>{list.footer ? <View style={[styles.stack, held]}>{list.footer}</View> : null}<WebFooter /></>}
          />
        ) : (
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
      <Button label={tr('SIGN IN')} onPress={() => go(`/sign-in?next=${encodeURIComponent(path)}`)} />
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

/** A small round picture of a player. If it does not load, the player's initials are drawn in the circle instead. */
export function PlayerPhoto({ url, name, size = 30 }: { url?: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (!url || failed) {
    return <View style={[round, { backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: colors.text, fontSize: size * 0.4, fontWeight: '800' }}>{initials}</Text></View>;
  }
  return <Image source={{ uri: url }} style={round} contentFit="cover" accessibilityIgnoresInvertColors onError={() => setFailed(true)} />;
}

export function Chip({ label, on, onPress, disabled, photo, photoName }: {
  label: string; on?: boolean; onPress: () => void; disabled?: boolean;
  /** A player's picture, drawn to the left of the name; `photoName` makes the initials if it will not load. */
  photo?: string | null; photoName?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityState={{ selected: !!on, disabled: !!disabled }}
      disabled={disabled} onPress={onPress}
      style={[styles.chip, photoName !== undefined && { flexDirection: 'row', alignItems: 'center', gap: spacing.s, paddingVertical: 5, paddingLeft: 6 }, on && styles.chipOn, disabled && styles.off]}
    >
      {photoName !== undefined ? <PlayerPhoto url={photo} name={photoName} size={30} /> : null}
      <Text style={[styles.chipText, on && { color: colors.brand }]}>{label}</Text>
    </Pressable>
  );
}

export const Wrap = ({ children }: { children: ReactNode }) => <View style={styles.wrap}>{children}</View>;

export function Card({ title, detail, onPress, children, icon, image, avatar }: {
  title: string; detail?: string | null; onPress?: () => void; children?: ReactNode; icon?: keyof typeof MaterialIcons.glyphMap;
  /** A picture across the top, when the server has one. */
  image?: string | null;
  /** A small picture beside the title, such as a player. */
  avatar?: ReactNode;
}) {
  const { large } = useRoomy();
  return (
    <Pressable style={styles.card} onPress={onPress} disabled={!onPress} // A browser does not allow a button inside a button.
      accessibilityRole={onPress && !(Platform.OS === 'web' && children) ? 'button' : undefined}>
      {image ? <Image source={image} style={styles.cardImage} contentFit="cover" /> : null}
      <View style={styles.cardRow}>
        {icon ? <MaterialIcons name={icon} size={22} color={colors.brand} /> : null}
        {avatar}
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, large && { fontSize: Math.round(sizes.l * READ) }]}>{title}</Text>
          {detail ? <Text style={[styles.muted, large && { fontSize: Math.round(sizes.m * READ) }]}>{detail}</Text> : null}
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
// Reading text grows on a tablet or desktop; a phone keeps the base size.
const READ = 1.2;
export const Muted = ({ children }: { children: ReactNode }) => { const { large } = useRoomy(); return <Text style={[styles.muted, large && { fontSize: Math.round(sizes.m * READ), lineHeight: Math.round(sizes.m * READ * 1.45) }]}>{children}</Text>; };
export const Body = ({ children }: { children: ReactNode }) => { const { large } = useRoomy(); return <Text style={[styles.text, large && { fontSize: Math.round(sizes.l * READ), lineHeight: Math.round(sizes.l * READ * 1.45) }]}>{children}</Text>; };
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
  // A plan that lacks the feature: the server's words and its ready card, not a plain error.
  const d = error instanceof ApiError && error.status === 402 ? (error.detail as { code?: string; message?: string } | undefined) : undefined;
  if (d && typeof d === 'object' && d.code === 'upgrade_required') return <UpgradeNotice message={d.message} card={d as any} />;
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
  const kyc = useKyc();
  // Already sent: say so, and open the page that shows where it stands.
  if ((reason === 'verify_age' || reason === 'verify_identity') && kyc.inProgress) return <><Muted>{tr('Verification in progress. We will tell you when it is done.')}</Muted><Button secondary label={tr('CHECK VERIFICATION STATUS')} onPress={() => go('/account/verify')} /></>;
  if (reason === 'verify_age') return <Button secondary label={tr('VERIFY MY AGE')} onPress={() => go('/account/verify')} />;
  if (reason === 'verify_identity') return <Button secondary label={tr('VERIFY MY IDENTITY')} onPress={() => go('/account/verify')} />;
  if (reason === 'sign_in') return <Button secondary label={tr('SIGN IN')} onPress={() => go('/sign-in')} />;
  if (reason === 'location_unknown' || reason === 'location_conflict') return <LocationRetry />;
  return null;
}

/** Whole units x100 in every currency (yen too); written in the viewer's locale. */
export const money = (minor: number, currency = 'USD') => (currency ? cash(minor, currency) : (minor / 100).toFixed(2));

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, padding: spacing.l },
  title: { flex: 1, color: colors.text, fontSize: sizes.xl, ...typography.title },
  chips: { color: '#FFC857', textAlign: 'center', paddingVertical: 4, marginBottom: spacing.s, fontSize: sizes.s, fontWeight: '600' },
  body: { paddingHorizontal: spacing.l, paddingBottom: spacing.xxxl },
  stack: { gap: spacing.m },
  row: { marginBottom: spacing.m },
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
  cardTitle: { color: colors.text, fontSize: sizes.l, fontWeight: '700' },
  input: { color: colors.text, backgroundColor: colors.void, borderColor: colors.borderHi, borderWidth: 1, borderRadius: radius.md, padding: spacing.m },
  heading: { color: colors.textDim, fontSize: sizes.xs, marginTop: spacing.m, ...typography.eyebrow },
  muted: { color: colors.textMuted, fontSize: sizes.m, lineHeight: 20 },
  text: { color: colors.text, fontSize: sizes.l, lineHeight: 22 },
  error: { color: colors.live, fontSize: sizes.s },
});
