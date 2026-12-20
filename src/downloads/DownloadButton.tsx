import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { cancelDownload, removeDownload, startDownload, useDownloadState } from './offline';
import { noteDownload } from './saved';

export function DownloadButton({ id, url, title, thumbnailUrl }: { id: string; url: string; title?: string; thumbnailUrl?: string }) {
  const s = useDownloadState(id);
  const item = { contentId: id, title, thumbnailUrl };

  // Noted on the account when a download started here finishes.
  const started = useRef(false);
  useEffect(() => {
    if (s.status !== 'done' || !started.current) return;
    started.current = false;
    noteDownload(item, true);
  }, [s.status]);

  function onPress() {
    if (s.status === 'downloading') cancelDownload(id);
    else if (s.status === 'done') {
      Alert.alert('Remove download?', 'You will need a connection to watch this again.', [
        { text: 'Keep', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => { removeDownload(id); noteDownload(item, false); } },
      ]);
    } else {
      started.current = true;
      startDownload(id, url);
    }
  }

  const label =
    s.status === 'downloading'
      ? `DOWNLOADING ${s.progress}% · TAP TO CANCEL`
      : s.status === 'done'
        ? `DOWNLOADED · ${Math.round(s.bytes / 1e6)} MB`
        : s.status === 'error'
          ? 'DOWNLOAD FAILED · RETRY'
          : 'DOWNLOAD';

  return (
    <Pressable accessibilityRole="button" style={styles.button} onPress={onPress}>
      <MaterialIcons
        name={s.status === 'done' ? 'download-done' : s.status === 'downloading' ? 'close' : 'download'}
        size={20}
        color={colors.text}
      />
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
    paddingVertical: spacing.m,
    marginTop: spacing.m,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: { color: colors.text, fontSize: sizes.s, ...typography.eyebrow },
});
