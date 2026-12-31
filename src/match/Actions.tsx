import { openAssistant } from '@/ai/Assistant';
/** What opens a dialog over the match (a fantasy team, your stream, a challenge, an invite). Predict, chat, rooms, merch and Ask AI are tabs already, so they are not repeated here. */
import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useGate, featureForPath } from '@/api/gate';
import { go } from '@/components/ui';
import { useCan } from '@/predict/api';
import { useLockedAction } from '@/components/UpgradeCard';
import { showInSheet } from './sheetOpener';
import { showTab } from './Tabs';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Action { feature?: string; id: string; label: string; icon: keyof typeof MaterialIcons.glyphMap; onPress: () => void }

export function MatchActions({ matchId, predictLabel, hasPlay, hasChat, over, inPlay = false }: { matchId: string; predictLabel: string; hasPlay: boolean; hasChat: boolean; over: boolean; inPlay?: boolean }) {
  const gate = useGate();
  const canChallenge = useCan('createPrediction');
  const enc = encodeURIComponent(matchId);
  const sheetOrGo = (path: string) => () => { if (!showInSheet(path)) go(path); };
  const actions: Action[] = [
    // A team is picked before the match starts: no Fantasy once it is on or over.
    ...(!over && !inPlay && gate(featureForPath('/fantasy')) ? [{ id: 'fantasy', label: 'Fantasy', icon: 'sports-cricket' as const, onPress: sheetOrGo(`/fantasy/${enc}`) }] : []),
    ...(!over ? [{ feature: 'bring_stream', id: 'stream', label: 'Bring your stream', icon: 'videocam' as const, onPress: sheetOrGo(`/sheet/stream/${enc}`) }] : []),
    ...(!over ? [{ id: 'rooms', label: 'Rooms', icon: 'meeting-room' as const, onPress: sheetOrGo(`/screen/screen_ai_rooms?matchId=${enc}`) }] : []),
    ...(canChallenge && !over ? [{ id: 'challenge', label: 'Challenge', icon: 'sports-kabaddi' as const, onPress: sheetOrGo(`/predict/create?matchId=${enc}`) }] : []),
    { feature: 'invite_code', id: 'invite', label: 'Invite', icon: 'person-add', onPress: sheetOrGo(`/invite?kind=match&target=${enc}`) },
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityLabel={tr('Things to do on this match')}>
      {actions.map(a => <ActionChip key={a.id} a={a} />)}
    </ScrollView>
  );
}

/** A locked one stays in the strip with a lock; tapping it shows the plan card (and the free trial) instead of failing. */
function ActionChip({ a }: { a: Action }) {
  const lock = useLockedAction(a.feature);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: lock.locked }} onPress={lock.guard(a.onPress)} style={[styles.chip, lock.locked && { opacity: 0.6 }]}>
        <MaterialIcons name={lock.locked ? 'lock' : a.icon} size={18} color={colors.brand} />
        <Text style={styles.text}>{a.label}</Text>
      </Pressable>
      {lock.node}
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.s, paddingVertical: 4, paddingRight: spacing.m },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill ?? 999, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: colors.ink },
  text: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
});
