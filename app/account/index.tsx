import { can } from '@/predict/api';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { api } from '@/api/http';
import { getEnvironment, ENVIRONMENTS, saveEnvironment } from '@/api/config';
import { useMenu } from '@/api/menu';
import { useGate, featureForPath } from '@/api/gate';
import { pathForScreen } from '@/api/menu';
import { APP_ONLY } from '@/account/appOnly';
import { useExperience } from '@/play/betMode';
import { iconFor } from '@/theme/icons';
import * as WebBrowser from 'expo-web-browser';
import { useScreenText } from '@/api/screenText';
import { SyncHint } from '@/components/SyncHint';
import { signOut } from '@/auth/signIn';
import { Button, Card, Chip, go, Heading, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { endLocalSession, forgetResponses, useSession } from '@/state/session';
import { resetWelcome } from '@/state/welcome';

function ServerMenu() {
  const sections = useMenu();
  return (
    <>
      {sections.map(section => (
        <View key={section.sectionId} style={{ gap: spacing.s }}>
          <Heading>{section.title}</Heading>
          {section.items.map(item => (
            <Card
              key={item.itemId} icon={iconFor(item.iconName)} title={item.label}
              detail={item.action === 'ShowValue' ? item.value : item.badgeText}
              onPress={item.action === 'OpenScreen' && item.screenId ? () => go(pathForScreen(item.screenId!))
                : item.action === 'OpenUrl' && item.url ? () => { WebBrowser.openBrowserAsync(item.url!).catch(() => undefined); }
                : undefined}
            />
          ))}
        </View>
      ))}
    </>
  );
}

/** What the server's menu does not list yet; each still follows the server's on/off for its feature. */
function AppOnlyEntries() {
  const { signedIn } = useSession();
  const gate = useGate();
  const exp = useExperience();
  const shown = APP_ONLY
    .filter(e => (signedIn || !e.signedIn) && gate(featureForPath(e.path.split('?')[0]!)))
    // Limits and the account check are for real money only.
    .filter(e => !['/betting/responsible', '/betting/eligibility'].includes(e.path) || (exp.mode === 'bet' && exp.money))
    .filter(e => { const cap = PREDICT_CAP[e.path]; return !cap || can(exp, cap); })
    .filter(e => e.path !== '/betting/wallet' || (!exp.legacy && exp.mode !== 'off'))
    .map(e => (e.path === '/betting/bets' ? { ...e, title: exp.labels.history } : e));
  if (!shown.length) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>More</Heading>
      {shown.map(e => <Card key={e.path + e.title} icon={e.icon} title={e.title} detail={e.detail} onPress={() => go(e.path)} />)}
    </View>
  );
}

/** Predict-only entries and the capability the server must grant for each. */
const PREDICT_CAP: Record<string, string> = { '/predict/leaderboard': 'leaderboards', '/predict/achievements': 'badges', '/predict/challenges': 'challengeFriends', '/predict/community': 'communityPredictions' };

export default function AccountScreen() {
  const { signedIn, user, tier } = useSession();
  // The server writes this screen's words only when it can hold a conversation.
  const voice = useScreenText('screen_voice');
  const [environment, setEnvironment] = useState(getEnvironment());
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<unknown>();

  async function deleteAccount() {
    setDeleting(true);
    setError(undefined);
    try {
      const { purgeAt } = await api<{ purgeAt: string }>('/me/delete', { method: 'POST' });
      await signOut();
      Alert.alert('Account deletion requested', `Your account will be deleted on ${new Date(purgeAt).toLocaleDateString()}.`);
    } catch (e) {
      setError(e);
    } finally {
      setDeleting(false);
    }
  }

  const confirmDelete = () => Alert.alert(
    'Delete your account?',
    'Your account and its data are deleted after 30 days. You will be signed out on this phone now.',
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: deleteAccount }],
  );

  return (
    <Screen title="Account">
      <ServerMenu />
      <AppOnlyEntries />
      {signedIn ? (
        <>
          <Card icon="person" title={user?.displayName || user?.email || 'Signed in'} detail={`${tier.toUpperCase()} plan`} />
          {voice ? <Card icon="mic" title={voice.title || 'Talk to Immerzap'} detail={voice.description} onPress={() => go('/voice')} /> : null}
          <Button
            secondary label="SIGN OUT" busy={busy}
            onPress={() => { setBusy(true); signOut().finally(() => setBusy(false)); }}
          />
          <Button secondary label="DELETE ACCOUNT" busy={deleting} onPress={confirmDelete} />
          <Problem error={error} />
        </>
      ) : (
        <>
          <Muted>You are browsing as a guest.</Muted>
          <SyncHint />
        </>
      )}
      <Card icon="slideshow" title="Welcome tour" detail="See the welcome screens again" onPress={() => go('/welcome')} />
      {/* TESTING ONLY: remove with resetWelcome in src/state/welcome.ts. */}
      <Card icon="bug-report" title="TEST: show welcome on next launch" detail="Opens it now and resets the first-launch flag" onPress={() => { resetWelcome().catch(() => undefined).then(() => go('/welcome')); }} />

      {__DEV__ && ENVIRONMENTS.qa ? (
        <>
          <Heading>API (development builds only)</Heading>
          <Wrap>
            {(['live', 'qa'] as const).map(name => (
              <Chip
                key={name} label={name.toUpperCase()} on={environment === name}
                onPress={async () => {
                  if (name === environment) return;
                  // A token from one server means nothing to the other.
                  await endLocalSession();
                  await saveEnvironment(name);
                  setEnvironment(name);
                  forgetResponses();
                }}
              />
            ))}
          </Wrap>
          <Muted>{ENVIRONMENTS[environment]}</Muted>
        </>
      ) : null}
    </Screen>
  );
}
