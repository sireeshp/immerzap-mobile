/** Approve a headset or TV sign-in by scanning its QR code or typing the code. */
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Field, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { radius } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Pending { deviceName?: string; platform?: string; region?: string }

/** The 8-letter code, from what was typed or from the QR's address. */
function userCode(text: string): string | undefined {
  const raw = text.match(/[?&]code=([A-Za-z-]+)/)?.[1] ?? text;
  const letters = raw.toUpperCase().replace(/[^A-Z]/g, '');
  return letters.length === 8 ? `${letters.slice(0, 4)}-${letters.slice(4)}` : undefined;
}

function Approve() {
  const [permission, askPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ code: string; device: Pending }>();
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try { await work(); } catch (e) { setError(e); } finally { setBusy(false); }
  }

  const lookUp = (code: string) => run(async () => {
    const device = await api<Pending>(`/auth/device/pending?userCode=${encodeURIComponent(code)}`);
    setDone('');
    setFound({ code, device });
  });

  const decide = (approve: boolean) => run(async () => {
    await api(`/auth/device/${approve ? 'approve' : 'deny'}`, { body: { userCode: found!.code } });
    setFound(undefined);
    setText('');
    setDone(approve ? 'Approved. The device signs in within a few seconds.' : 'Denied.');
  });

  if (found) {
    return (
      <>
        <Card
          icon="devices" title={found.device.deviceName || 'A device'}
          detail={[found.device.platform, found.device.region, `Code ${found.code}`].filter(Boolean).join(' · ')}
        />
        <Muted>{tr('Approve only if this is your device and it is showing this code. It will be signed in to your account.')}</Muted>
        <Problem error={error} />
        <Button label={tr('APPROVE')} busy={busy} onPress={() => decide(true)} />
        <Button secondary label={tr('DENY')} busy={busy} onPress={() => decide(false)} />
      </>
    );
  }

  return (
    <>
      {done ? <Muted>{done}</Muted> : null}
      {scanning && permission?.granted ? (
        <View style={{ height: 280, borderRadius: radius.lg, overflow: 'hidden' }}>
          <CameraView
            style={{ flex: 1 }} facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => {
              const code = /[?&]code=/.test(data) ? userCode(data) : undefined;
              if (!code) return;
              setScanning(false);
              lookUp(code);
            }}
          />
        </View>
      ) : (
        <Button
          secondary label={tr('SCAN THE QR CODE')}
          onPress={async () => {
            const result = permission?.granted ? permission : await askPermission();
            if (result.granted) setScanning(true);
            else setError(new Error('Allow camera access in Settings, or type the code below.'));
          }}
        />
      )}
      <Field label={tr('Or type the code on the screen')} value={text} onChangeText={setText} autoCapitalize="characters" placeholder={tr('BDKT-MRWX')} maxLength={9} />
      <Problem error={error} />
      <Button label={tr('CONTINUE')} busy={busy} disabled={!userCode(text)} onPress={() => lookUp(userCode(text)!)} />
    </>
  );
}

export default function LinkScreen() {
  return (
    <Screen title={tr('Sign in a headset or TV')}>
      <SignedIn why={tr('Sign in here first, then approve your headset or TV.')}><Approve /></SignedIn>
    </Screen>
  );
}
