/** Choose a file from the device and upload it. */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import type { Kind } from './tools';
import { upload, type Picked } from './upload';

async function choose(kinds: Kind[]): Promise<Picked | undefined> {
  if (kinds[0] === 'audio') {
    const found = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
    const a = found.assets?.[0];
    return a && { uri: a.uri, kind: 'audio', name: a.name, mimeType: a.mimeType, size: a.size };
  }
  const found = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: kinds.map(k => (k === 'video' ? 'videos' as const : 'images' as const)), quality: 0.8,
  });
  const a = found.assets?.[0];
  return a && { uri: a.uri, kind: a.type === 'video' ? 'video' : 'image', name: a.fileName, mimeType: a.mimeType, size: a.fileSize };
}

const LABEL = (kinds: Kind[]) =>
  kinds[0] === 'audio' ? 'Choose a sound' : kinds.length > 1 ? 'Photo or video' : kinds[0] === 'video' ? 'Choose a video' : 'Choose a photo';

/** `kinds` is either pictures and/or video, from the photo library, or sound, from files. */
export function UploadButton({ kinds, onDone }: { kinds: Kind[]; onDone: (url: string, kind: Kind, name?: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function run() {
    setProblem('');
    try {
      const file = await choose(kinds);
      if (!file) return;
      setBusy(true);
      onDone(await upload(file), file.kind, file.name ?? undefined);
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button" accessibilityState={{ busy }} disabled={busy}
        onPress={() => { run().catch(() => undefined); }} style={styles.button}
      >
        {busy ? <ActivityIndicator size="small" color={colors.brand} /> : null}
        <Text style={styles.label}>{busy ? 'Uploading…' : LABEL(kinds)}</Text>
      </Pressable>
      {problem ? <Text style={styles.problem} accessibilityLiveRegion="polite">{problem}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, alignItems: 'flex-start' },
  button: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.s, minHeight: 40, paddingHorizontal: spacing.l,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.brand,
  },
  label: { color: colors.brandHi, fontSize: sizes.s, ...typography.bodyStrong },
  problem: { color: colors.warning, fontSize: sizes.s },
});
