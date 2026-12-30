/** Dark, Light or System. Dark is the default; the choice stays on this device. */
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { Card, Muted, Screen } from '@/components/ui';
import { pinWanted, setPinWanted } from '@/home/FloatingPin';
import { saveThemeMode, savedThemeMode, type ThemeMode } from '@/theme/tokens';
import { spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const CHOICES: { id: ThemeMode; title: string; detail: string }[] = [
  { id: 'dark', title: 'Dark', detail: 'Easy on the eyes at night. The default.' },
  { id: 'light', title: 'Light', detail: 'White backgrounds, for bright rooms.' },
  { id: 'system', title: 'System', detail: 'Follow your device: light by day, dark at night.' },
];

export default function Appearance() {
  const [mode, setMode] = useState<ThemeMode>(savedThemeMode());
  const [restart, setRestart] = useState(false);
  const [pin, setPin] = useState(pinWanted());
  const pick = (m: ThemeMode) => {
    setMode(m);
    // The web page redraws at once; a phone uses the choice the next time the app opens.
    if (saveThemeMode(m) === 'restart') setRestart(true);
  };
  return (
    <Screen title={tr('Appearance')}>
      <Muted>{tr('Video and live streams stay dark in every mode.')}</Muted>
      <View style={{ gap: spacing.s }}>
        {CHOICES.map(c => <Card key={c.id} title={`${mode === c.id ? '✓ ' : ''}${tr(c.title)}`} detail={tr(c.detail)} onPress={() => pick(c.id)} />)}
      </View>
      <Muted>{tr('Score pin')}</Muted>
      <Card title={`${pin ? '✓ ' : ''}${tr(pin ? 'Score pin is on' : 'Score pin is off')}`} detail={tr('A small card with the live score and one quick question, floating over other screens.')} onPress={() => { setPinWanted(!pin); setPin(!pin); }} />
      {restart && Platform.OS !== 'web' ? <Muted>{tr('Close and reopen the app to switch.')}</Muted> : null}
    </Screen>
  );
}
