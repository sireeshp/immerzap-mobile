import { MaterialIcons } from '@expo/vector-icons';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { cancelDownload, removeDownload, startDownload, useDownloadState } from './offline';

export function DownloadButton({ id, url }: { id: string; url: string }) {
  const s = useDownloadState(id);

  function onPress() {
    if (s.status === 'downloading') cancelDownload(id);
    else if (s.status === 'done') {
      Alert.alert('Remove download?', 'You will need a connection to watch this again.', [
        { text: 'Keep', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => removeDownload(id) },
      ]);
    } else startDownload(id, url);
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
