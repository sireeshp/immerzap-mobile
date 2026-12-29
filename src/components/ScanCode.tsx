/** A small QR button: opens the camera, reads one code, hands back the text to put in a code field. */
import { MaterialIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

/** A gift card QR is either the bare code or a link that carries it. */
export function codeFromScan(data: string): string {
  const text = data.trim();
  if (!/^https?:\/\//i.test(text)) return text;
  try {
    const url = new URL(text);
    for (const key of ['code', 'voucher', 'gift', 'giftcard', 'promo', 'c']) {
      const v = url.searchParams.get(key);
      if (v) return v.trim();
    }
    return url.pathname.split('/').filter(Boolean).pop() ?? text;
  } catch { return text; }
}

export function ScanCode({ onCode }: { onCode: (code: string) => void }) {
  const [permission, ask] = useCameraPermissions();
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState('');
  const handled = useRef(false);

  const start = async () => {
    setProblem('');
    const result = permission?.granted ? permission : await ask();
    if (!result.granted) { setProblem(tr('Allow camera access in your settings, or type the code.')); return; }
    handled.current = false;
    setOpen(true);
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Scan a QR code')} onPress={start} style={styles.icon}>
        <MaterialIcons name="qr-code-scanner" size={26} color={colors.brand} />
      </Pressable>
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.title}>{tr('Scan the QR code on your gift card')}</Text>
            <View style={styles.camera}>
              <CameraView
                style={{ flex: 1 }} facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => {
                  if (handled.current) return;
                  const code = codeFromScan(data);
                  if (!code) return;
                  handled.current = true;
                  setOpen(false);
                  onCode(code);
                }}
              />
            </View>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.cancel}>
              <Text style={styles.cancelText}>{tr('CANCEL')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  icon: { width: 52, height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  problem: { color: colors.textMuted, fontSize: sizes.s },
  backdrop: { flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: spacing.l },
  sheet: { width: '100%', maxWidth: 480, backgroundColor: colors.ink, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  title: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  camera: { height: 320, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.void },
  cancel: { alignItems: 'center', paddingVertical: spacing.s },
  cancelText: { color: colors.textMuted, fontWeight: '700' },
});
