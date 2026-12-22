import { useState } from 'react';
import { Alert } from 'react-native';
import { api } from '@/api/http';
import { getEnvironment, ENVIRONMENTS, saveEnvironment } from '@/api/config';
import { useFeatures } from '@/api/client';
import { useScreenText } from '@/api/screenText';
import { SyncHint } from '@/components/SyncHint';
import { signOut } from '@/auth/signIn';
import { Button, Card, Chip, go, Heading, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { endLocalSession, forgetResponses, useSession } from '@/state/session';
import { resetWelcome } from '@/state/welcome';

export default function AccountScreen() {
  const { signedIn, user, tier } = useSession();
  const features = useFeatures();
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
      {signedIn ? (
        <>
          <Card icon="person" title={user?.displayName || user?.email || 'Signed in'} detail={`${tier.toUpperCase()} plan`} />
          {voice ? <Card icon="mic" title={voice.title || 'Talk to Immerzap'} detail={voice.description} onPress={() => go('/voice')} /> : null}
          <Card icon="person-outline" title="My profile" onPress={() => go('/people/me')} />
          <Card icon="face" title="Profile picture" onPress={() => go('/account/avatar')} />
          <Card icon="lock" title="Sign-in security" detail="Second step and recovery codes" onPress={() => go('/account/security')} />
          <Card icon="alternate-email" title="Email and phone" onPress={() => go('/account/details')} />
          <Card icon="tune" title="My interests" onPress={() => go('/welcome?step=preferences')} />
          <Card icon="stars" title="Play points" onPress={() => go('/points')} />
          <Card icon="military-tech" title="Badges" detail="Earned by playing" onPress={() => go('/badges')} />
          <Card icon="checkroom" title="Wardrobe" onPress={() => go('/wardrobe')} />
          <Card icon="stadium" title="My stadium" onPress={() => go('/stadium')} />
          <Card icon="payments" title="Earnings" onPress={() => go('/account/earnings')} />
          {features.social ? <Card icon="group" title="Friends online" onPress={() => go('/social/friends')} /> : null}
          {features.social ? <Card icon="mail" title="Messages" onPress={() => go('/social/messages')} /> : null}
          <Card icon="history" title="History and favourites" onPress={() => go('/people/history')} />
          <Card icon="account-balance-wallet" title="Wallet" onPress={() => go('/people/wallet')} />
          <Card icon="receipt-long" title="Billing" detail="Plan, receipts, family and codes" onPress={() => go('/billing')} />
          <Card icon="lock" title="Privacy" detail="Consent, blocked people and your data" onPress={() => go('/account/privacy')} />
          <Card icon="link" title="Connected accounts" onPress={() => go('/account/connected')} />
          <Card icon="security" title="Two-step verification" onPress={() => go('/people/security')} />
          <Card icon="health-and-safety" title="Safer play" detail="Self-exclusion, parental controls, support" onPress={() => go('/wellbeing')} />
          {features.subscriptions !== false ? <Card icon="star" title="Plans" onPress={() => go('/account/plans')} /> : null}
          <Card icon="notifications" title="Alerts and purchase requests" onPress={() => go('/account/alerts')} />
          <Card icon="qr-code-scanner" title="Sign in a headset or TV" onPress={() => go('/account/link')} />
          <Card icon="view-in-ar" title="Continue from headset" detail="Enter the code your headset shows" onPress={() => go('/account/handoff')} />
          <Card icon="devices" title="Signed-in devices" onPress={() => go('/account/devices')} />
          <Card icon="verified-user" title="Identity check" detail={user?.age_verified ? 'Verified adult' : null} onPress={() => go('/account/verify')} />
          <Card icon="confirmation-number" title="My passes" onPress={() => go('/passes')} />
          {features.shop !== false ? <Card icon="redeem" title="Claim a coupon drop" detail="Enter a drop code or link" onPress={() => go('/shop/coupons')} /> : null}
          <Card icon="home" title="Proof of address" onPress={() => go('/account/address')} />
          <Card icon="place" title="Confirm your location" onPress={() => go('/account/location')} />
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
          <Card icon="lock" title="Privacy" onPress={() => go('/account/privacy')} />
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
