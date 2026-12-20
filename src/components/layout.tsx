/**
 * The game layout: the thing you play on top, history and rules in tabs, and the
 * controls in a sheet at the bottom (beside the game when the phone is on its side).
 */
import { MaterialIcons } from '@expo/vector-icons';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

/** A drag on a game surface holds the page still while it lasts. */
export const ScrollLock = createContext<(locked: boolean) => void>(() => undefined);
export const useScrollLock = () => useContext(ScrollLock);

/** A page that stops scrolling while a finger is aiming or looking around. */
export function LockableScroll({ children, contentStyle }: { children: ReactNode; contentStyle?: object }) {
  const [locked, setLocked] = useState(false);
  return (
    <ScrollLock.Provider value={setLocked}>
      <ScrollView scrollEnabled={!locked} contentContainerStyle={contentStyle} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </ScrollLock.Provider>
  );
}

export interface Tab { id: string; title: string; content: ReactNode }

export function Tabs({ tabs }: { tabs: (Tab | false | null | undefined)[] }) {
  const list = tabs.filter(Boolean) as Tab[];
  const [open, setOpen] = useState(list[0]?.id);
  const current = list.find(t => t.id === open) ?? list[0];
  if (!current) return null;
  return (
    <View style={{ gap: spacing.m }}>
      <View style={styles.tabs} accessibilityRole="tablist">
        {list.map(t => (
          <Pressable key={t.id} accessibilityRole="tab" accessibilityState={{ selected: t === current }}
            onPress={() => setOpen(t.id)} style={[styles.tab, t === current && styles.tabOn]}>
            <Text style={[styles.tabText, t === current && { color: colors.brand }]}>{t.title}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: spacing.s }}>{current.content}</View>
    </View>
  );
}

/**
 * A panel docked at the bottom. Closing it hides `children`; `footer` (the main
 * button) stays where the thumb is.
 */
export function Sheet({ title, children, footer, startOpen = true, share = 0.42, side }: {
  title: string; children: ReactNode; footer?: ReactNode; startOpen?: boolean;
  /** The most of the screen's height the open sheet may take. */
  share?: number;
  /** Docked at the side, full height, for a phone held sideways. */
  side?: boolean;
}) {
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState(startOpen);
  const shown = side || open;
  return (
    <View style={side ? styles.side : styles.sheet}>
      <Pressable accessibilityRole="button" accessibilityLabel={shown ? `Hide ${title}` : `Show ${title}`}
        accessibilityState={{ expanded: shown }} disabled={side} onPress={() => setOpen(!open)} style={styles.handle}>
        <Text style={styles.handleText}>{title}</Text>
        {side ? null : <MaterialIcons name={open ? 'expand-more' : 'expand-less'} size={22} color={colors.textMuted} />}
      </Pressable>
      {shown ? (
        <View style={side ? { flex: 1 } : { maxHeight: height * share }}>
          <LockableScroll contentStyle={styles.sheetBody}>{children}</LockableScroll>
        </View>
      ) : null}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

export function GameBoard({ surface, controlsTitle, controls, action }: {
  surface: ReactNode; controlsTitle: string; controls: ReactNode; action?: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const side = width > height;
  return (
    <View style={{ flex: 1, flexDirection: side ? 'row' : 'column' }}>
      <View style={{ flex: 1 }}>
        <LockableScroll contentStyle={styles.surface}>{surface}</LockableScroll>
      </View>
      <Sheet title={controlsTitle} footer={action} side={side}>{controls}</Sheet>
    </View>
  );
}

/** Lets the screen turn with the phone until the returned function is called. */
export function allowLandscape(): (() => void) | undefined {
  let screen: typeof import('expo-screen-orientation');
  try { screen = require('expo-screen-orientation'); } catch { return undefined; }
  screen.unlockAsync().catch(() => undefined);
  return () => { screen.lockAsync(screen.OrientationLock.PORTRAIT_UP).catch(() => undefined); };
}

/** For a game screen; everything else stays upright. */
export function useLandscape() {
  useEffect(() => allowLandscape(), []);
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.border },
  tab: { flex: 1, alignItems: 'center', paddingVertical: spacing.m, borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: colors.brand },
  tabText: { color: colors.textMuted, fontSize: sizes.xs, ...typography.eyebrow },
  sheet: { backgroundColor: colors.ink, borderTopWidth: 1, borderColor: colors.border, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  side: { width: '42%', maxWidth: 420, backgroundColor: colors.ink, borderLeftWidth: 1, borderColor: colors.border },
  handle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.l, paddingVertical: spacing.s },
  handleText: { color: colors.textDim, fontSize: sizes.xs, ...typography.eyebrow },
  sheetBody: { paddingHorizontal: spacing.l, paddingBottom: spacing.m, gap: spacing.m },
  footer: { paddingHorizontal: spacing.l, paddingVertical: spacing.s, gap: spacing.s },
  surface: { paddingHorizontal: spacing.l, paddingBottom: spacing.xl, gap: spacing.m },
});
