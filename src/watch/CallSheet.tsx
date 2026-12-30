/** Audio and video call for a party, shown from the server's call page. */

import { useEffect, useState } from 'react';
import { Modal, PermissionsAndroid, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView as RNWebView } from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { videoColors as colors, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

// react-native-webview 14 types don't resolve against RN 0.88 JSX typings yet.
const WebView = RNWebView as unknown as React.ComponentType<React.ComponentProps<typeof RNWebView>>;

export function CallSheet({ url, onClose }: { url: string | null; onClose: () => void }) {
  const [ready, setReady] = useState(Platform.OS !== 'android');

  // Android asks at run time; the page can only use what the app has been given.
  useEffect(() => {
    if (!url || Platform.OS !== 'android') return;
    PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      PermissionsAndroid.PERMISSIONS.CAMERA,
    ]).finally(() => setReady(true));
  }, [url]);

  return (
    <Modal visible={!!url} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <Pressable style={styles.close} onPress={onClose} accessibilityRole="button">
          <Text style={styles.closeText}>{tr('CLOSE CALL')}</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          {!!url && ready && (
            <WebView
              source={{ uri: url }}
              javaScriptEnabled
              domStorageEnabled
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              mediaCapturePermissionGrantType="grant"
              style={styles.root}
            />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.void },
  close: { alignSelf: 'flex-end', padding: spacing.m },
  closeText: { color: colors.textMuted, fontSize: sizes.s, ...typography.eyebrow },
});
