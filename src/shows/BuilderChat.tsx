/** A floating helper that writes the game with the person, in plain chat, then saves or hosts it when asked. */
import { MaterialIcons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Sheet } from '@/studio/Sheet';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { Template } from './builder';
import { instructionFor, intentOf, pickTemplate, wantedCount } from './chatPlan';
import { tr } from '@/i18n/tr';

export interface DraftResult { title: string; description: string; items: unknown[]; draftsLeftToday: number; note?: string }
interface Say { from: 'me' | 'ai'; text: string; chips?: { label: string; action: string }[] }

export function BuilderChat({ open, templates, template, available, left, maxLength, saved, canSave, onPick, onDraft, onSave, onHost, onClose }: {
  /** Kept mounted while closed, so the talk is still there when it is opened again. */
  open: boolean;
  templates: Template[];
  template?: Template;
  /** The server can write drafts at all. */
  available: boolean;
  left: number;
  maxLength: number;
  /** Saved and unchanged since: ready to host. */
  saved: boolean;
  /** There is a title and something to save. */
  canSave: boolean;
  onPick: (t: Template) => void;
  onDraft: (v: { templateId: string; instruction: string; count: number }) => Promise<DraftResult>;
  onSave: () => Promise<unknown>;
  onHost: () => Promise<unknown>;
  onClose: () => void;
}) {
  const [said, setSaid] = useState<Say[]>(() => [{
    from: 'ai',
    text: template
      ? `Hi! Tell me what your ${template.title} game should be about, and how many ${template.items.label}s you want. I will fill the form for you.`
      : 'Hi! I can help you make a game. What kind of game, and what should it be about? For example: a quiz about cricket history.',
    chips: template ? undefined : templates.map(t => ({ label: t.title, action: `format:${t.templateId}` })),
  }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // The first idea, kept so "make it harder" still knows what the game is.
  const idea = useRef('');
  const waiting = useRef('');
  const add = (...more: Say[]) => setSaid(now => [...now, ...more]);

  const write = async (t: Template, message: string) => {
    if (!available || left <= 0) {
      add({ from: 'ai', text: available ? 'You have used all your AI drafts for today. You can still fill the form in by hand, and I can save it when you are ready.' : 'AI writing is not switched on right now. You can fill the form in by hand.' });
      return;
    }
    setBusy(true);
    try {
      const count = wantedCount(message, t.items.min, t.items.max);
      const instruction = instructionFor(idea.current, message, maxLength);
      if (!idea.current) idea.current = message;
      const d = await onDraft({ templateId: t.templateId, instruction, count });
      add({
        from: 'ai',
        text: `I wrote “${d.title}” with ${d.items.length} ${t.items.label}s and put them in the form. Check them over. ${d.draftsLeftToday} AI drafts left today.${d.note ? ` ${d.note}` : ''}`,
        chips: [
          { label: 'Save it', action: 'save' }, { label: 'Make it harder', action: 'harder' },
          { label: 'Make it easier', action: 'easier' }, { label: 'Add more', action: 'more' },
        ],
      });
    } catch (e) {
      add({ from: 'ai', text: `That did not work: ${e instanceof ApiError || e instanceof Error ? e.message : 'try again'}.` });
    } finally {
      setBusy(false);
    }
  };

  const choose = async (t: Template) => {
    onPick(t);
    if (waiting.current) {
      const first = waiting.current;
      waiting.current = '';
      add({ from: 'ai', text: `Making a ${t.title} game.` });
      await write(t, first);
    } else {
      add({ from: 'ai', text: `${t.title} it is. What should it be about?` });
    }
  };

  const save = async () => {
    if (!canSave) { add({ from: 'ai', text: 'The game needs a title and at least one filled-in ' + (template?.items.label ?? 'item') + ' before I can save it.' }); return; }
    setBusy(true);
    try {
      await onSave();
      add({ from: 'ai', text: 'Saved. Do you want to open a room and play it now?', chips: [{ label: 'Open a room', action: 'host' }] });
    } catch (e) {
      add({ from: 'ai', text: `It could not be saved: ${e instanceof Error ? e.message : 'try again'}.` });
    } finally {
      setBusy(false);
    }
  };

  const host = async () => {
    if (!saved) { add({ from: 'ai', text: 'Save it first, then I can open a room.', chips: [{ label: 'Save it', action: 'save' }] }); return; }
    setBusy(true);
    try { await onHost(); onClose(); } catch (e) { add({ from: 'ai', text: `A room could not be opened: ${e instanceof Error ? e.message : 'try again'}.` }); setBusy(false); }
  };

  const act = async (action: string) => {
    if (busy) return;
    if (action === 'save') { add({ from: 'me', text: 'Save it' }); return save(); }
    if (action === 'host') { add({ from: 'me', text: 'Open a room' }); return host(); }
    if (action.startsWith('format:')) {
      const t = templates.find(x => x.templateId === action.slice(7));
      if (t) { add({ from: 'me', text: t.title }); return choose(t); }
      return;
    }
    const change = { harder: 'Make the questions harder', easier: 'Make them easier', more: 'Add more, with different topics' }[action];
    if (change && template) { add({ from: 'me', text: change }); return write(template, change); }
  };

  const send = async () => {
    const message = text.trim();
    if (!message || busy) return;
    setText('');
    add({ from: 'me', text: message });
    const intent = intentOf(message);
    if (intent === 'save') return save();
    if (intent === 'host') return host();
    if (intent === 'format') {
      add({ from: 'ai', text: 'Which kind of game?', chips: templates.map(t => ({ label: t.title, action: `format:${t.templateId}` })) });
      return;
    }
    const t = template ?? pickTemplate(message, templates);
    if (!t) {
      waiting.current = message;
      add({ from: 'ai', text: 'Which kind of game should it be?', chips: templates.map(x => ({ label: x.title, action: `format:${x.templateId}` })) });
      return;
    }
    if (!template) onPick(t);
    await write(t, message);
  };

  if (!open) return null;
  return (
    <Sheet title={tr('AI game helper')} onClose={onClose}>
      {said.map((m, i) => (
        <View key={i} style={[styles.row, m.from === 'me' && styles.mine]}>
          <View style={[styles.bubble, m.from === 'me' ? styles.bubbleMe : styles.bubbleAi]}>
            <Text style={styles.text} selectable>{m.text}</Text>
          </View>
          {m.chips && i === said.length - 1 ? (
            <View style={styles.chips}>
              {m.chips.map(c => (
                <Pressable key={c.action} accessibilityRole="button" disabled={busy} onPress={() => act(c.action)} style={styles.chip}>
                  <Text style={styles.chipText}>{c.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ))}
      {busy ? <Text style={styles.wait}>{tr('Working on it…')}</Text> : null}
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel={tr('Message to the AI helper')} value={text} onChangeText={setText} placeholder={tr('Describe your game…')}
          placeholderTextColor={colors.textDim} style={styles.input} onSubmitEditing={send} returnKeyType="send" editable={!busy}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={tr('Send')} disabled={busy || !text.trim()} onPress={send} style={[styles.send, (busy || !text.trim()) && { opacity: 0.4 }]}>
          <MaterialIcons name="arrow-upward" size={22} color={colors.ink} />
        </Pressable>
      </View>
    </Sheet>
  );
}

/** The round button in the bottom right corner. */
export function HelperButton({ onPress }: { onPress: () => void }) {
  return (
    <View pointerEvents="box-none" style={styles.corner}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('AI helper')} onPress={onPress} style={styles.fab}>
        <MaterialIcons name="auto-awesome" size={22} color={colors.ink} />
        <Text style={styles.fabText}>{tr('AI')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  corner: { flex: 1, alignItems: 'flex-end', justifyContent: 'flex-end', padding: spacing.l },
  fab: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, backgroundColor: colors.brand, borderRadius: 999, paddingVertical: spacing.m, paddingHorizontal: spacing.l },
  fabText: { color: colors.ink, fontSize: sizes.m, ...typography.bodyStrong },
  row: { gap: spacing.xs, alignItems: 'flex-start' },
  mine: { alignItems: 'flex-end' },
  bubble: { maxWidth: '88%', borderRadius: radius.lg, paddingVertical: spacing.s, paddingHorizontal: spacing.m },
  bubbleAi: { backgroundColor: colors.surface },
  bubbleMe: { backgroundColor: colors.brand },
  text: { color: colors.text, fontSize: sizes.m },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingVertical: spacing.xs, paddingHorizontal: spacing.m },
  chipText: { color: colors.text, fontSize: sizes.s },
  wait: { color: colors.textMuted, fontSize: sizes.s },
  inputRow: { flexDirection: 'row', gap: spacing.s, alignItems: 'center', marginTop: spacing.s },
  input: { flex: 1, color: colors.text, fontSize: sizes.m, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingVertical: spacing.s, paddingHorizontal: spacing.m },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
});
