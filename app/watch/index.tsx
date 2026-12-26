/** Join a friend's party by the six-digit code they read out. */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { leave } from '@/components/ui';
import { watch } from '@/watch/watchApi';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export default function JoinScreen() {
  const [code, setCode] = useState('');
  const { user } = useSession();
  const [name, setName] = useState(user?.displayName ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function join() {
    setBusy(true);
    setError('');
    try {
      await watch.join(code, name.trim() || 'Guest');
      router.replace(`/watch/${code}` as never);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.title}>{tr('Watch together')}</Text>
      <Text style={styles.body}>{tr('Enter the code shown on your friend\'s headset or phone.')}</Text>
      <TextInput
        style={[styles.input, styles.code]}
        value={code}
        onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        placeholder="000000"
        placeholderTextColor={colors.textDim}
      />
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        maxLength={40}
        placeholder={tr('Your name')}
        placeholderTextColor={colors.textDim}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={[styles.button, code.length !== 6 && styles.off]} disabled={code.length !== 6 || busy} onPress={join}>
        <Text style={styles.buttonText}>{busy ? 'JOINING…' : 'JOIN'}</Text>
      </Pressable>
      <Pressable onPress={leave}>
        <Text style={styles.body}>{tr('Cancel')}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void, padding: spacing.l, gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.l, ...typography.title },
  body: { color: colors.textMuted, fontSize: sizes.s, ...typography.body },
  input: {
    color: colors.text, backgroundColor: colors.surface, borderColor: colors.border,
    borderWidth: 1, borderRadius: radius.lg, padding: spacing.m,
  },
  code: { fontSize: 32, letterSpacing: 8, textAlign: 'center' },
  error: { color: colors.live, fontSize: sizes.s },
  button: { backgroundColor: colors.brand, borderRadius: radius.pill, padding: spacing.m, alignItems: 'center' },
  off: { opacity: 0.4 },
  buttonText: { color: colors.textInverse, ...typography.eyebrow },
});
