import { can } from '@/predict/api';
import { OfferSlot } from '@/offers/OfferSlot';
import { FeatureUpgrade } from '@/components/UpgradeCard';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { spacing } from '@/theme/tokens';
import { api } from '@/api/http';
import { getEnvironment, ENVIRONMENTS, saveEnvironment } from '@/api/config';
import { useMenu } from '@/api/menu';
import { openNavItem, useNavigation, type AccountMenu } from '@/api/navigation';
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
import { tr } from '@/i18n/tr';

/** Words the app keeps in step with the product: no cash, prize or coupon wording. */
const RENAME: Record<string, string> = { 'Points perks': 'Spend points', Winnings: 'Rewards earned', 'Claim a coupon drop': 'Redeem a code' };

/** Everything the first group already shows, so the server's menu does not repeat it. */
const TOP_PATHS = new Set(APP_ONLY.filter(e => e.top).map(e => e.path));
const TOP_SCREENS = new Set(['screen_notifications', 'screen_perks', 'screen_friends']);

function ServerMenu() {
  const seen = new Set<string>();
  const sections = useMenu()
    .map(sec => ({
      ...sec,
      items: sec.items.filter(item => {
        if (item.screenId && (TOP_SCREENS.has(item.screenId) || TOP_PATHS.has(pathForScreen(item.screenId)))) return false;
        // Two entries for one screen (Earnings and Winnings) show once.
        const key = item.screenId ? pathForScreen(item.screenId) : item.itemId;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }),
    }))
    .filter(sec => sec.items.length > 0);
  return (
    <>
      {sections.map(section => (
        <View key={section.sectionId} style={{ gap: spacing.s }}>
          <Heading>{section.title}</Heading>
          {section.items.map(item => (
            <Card
              key={item.itemId} icon={iconFor(item.iconName)} title={RENAME[item.label] ?? item.label}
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
function AppOnlyEntries({ top }: { top: boolean }) {
  const { signedIn } = useSession();
  const gate = useGate();
  const exp = useExperience();
  const shown = APP_ONLY
    .filter(e => !!e.top === top)
    .filter(e => (signedIn || !e.signedIn) && gate(featureForPath(e.path.split('?')[0]!)))
    // Limits and the account check are for real money only.
    .filter(e => !['/betting/responsible', '/betting/eligibility'].includes(e.path) || (exp.mode === 'bet' && exp.money))
    .filter(e => { const cap = PREDICT_CAP[e.path]; return !cap || can(exp, cap); })
    .filter(e => e.path !== '/betting/wallet' || (!exp.legacy && exp.mode !== 'off'))
    .map(e => (e.path === '/betting/bets' && e.title === 'My picks' ? { ...e, title: exp.labels.history } : e.path === '/betting' ? { ...e, title: exp.mode === 'bet' ? 'Picks slip' : 'Points balance' } : e));
  if (!shown.length) return null;
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{top ? 'Quick access' : 'More'}</Heading>
      {shown.map(e => <Card key={e.path + e.title} icon={e.icon} title={tr(e.title)} detail={e.detail ? tr(e.detail) : undefined} onPress={() => go(e.path)} />)}
    </View>
  );
}

/** Predict-only entries and the capability the server must grant for each. */
const PREDICT_CAP: Record<string, string> = { '/predict/leaderboard': 'leaderboards', '/predict/achievements': 'badges', '/predict/challenges': 'challengeFriends', '/predict/community': 'communityPredictions' };

/** The account menu exactly as the server sends it: who this is, its sections, the footer and the buttons. */
function ServerAccount({ menu }: { menu: AccountMenu }) {
  return (
    <Screen title={menu.title ?? tr('Account')}>
      <FeatureUpgrade feature="video_call" />
      <OfferSlot surface="account" />
      {menu.header?.signedIn ? <Card icon={iconFor(menu.header.icon ?? 'person')} title={menu.header.title ?? ''} detail={menu.header.subtitle} /> : menu.header?.note ? <Muted>{menu.header.note}</Muted> : null}
      {(menu.sections ?? []).map(sec => (
        <View key={sec.id} style={{ gap: spacing.s }}>
          {sec.title ? <Heading>{sec.title}</Heading> : null}
          {sec.items.map(i => <Card key={i.id} icon={iconFor(i.icon)} title={i.label} detail={i.kind === 'value' ? i.value : i.badge ? String(i.badge) : i.detail} onPress={i.kind === 'value' ? undefined : () => openNavItem(i)} />)}
        </View>
      ))}
      {(menu.footer ?? []).map(i => <Card key={i.id} icon={iconFor(i.icon)} title={i.label} detail={i.detail} onPress={() => openNavItem(i)} />)}
      {(menu.buttons ?? []).map(i => <Button key={i.id} secondary label={i.label.toUpperCase()} onPress={() => openNavItem(i)} />)}
    </Screen>
  );
}

export default function AccountScreen() {
  const serverMenu = useNavigation()?.menus?.account;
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

  if (serverMenu) return <ServerAccount menu={serverMenu} />;
  return (
    <Screen title={tr('Account')}>
      <FeatureUpgrade feature="video_call" />
      <OfferSlot surface="account" />
      <AppOnlyEntries top />
      <ServerMenu />
      <AppOnlyEntries top={false} />
      {signedIn ? (
        <>
          <Card icon="person" title={user?.displayName || user?.email || 'Signed in'} detail={`${tier.toUpperCase()} plan`} />
          {voice ? <Card icon="mic" title={voice.title || 'Talk to Immerzap'} detail={voice.description} onPress={() => go('/voice')} /> : null}
          <Button
            secondary label={tr('SIGN OUT')} busy={busy}
            onPress={() => { setBusy(true); signOut().finally(() => setBusy(false)); }}
          />
          <Button secondary label={tr('DELETE ACCOUNT')} busy={deleting} onPress={confirmDelete} />
          <Problem error={error} />
        </>
      ) : (
        <>
          <Muted>{tr('You are browsing as a guest.')}</Muted>
          <SyncHint />
        </>
      )}
      <Card icon="slideshow" title={tr('Welcome tour')} detail={tr('See the welcome screens again')} onPress={() => go('/welcome')} />
      {/* TESTING ONLY: remove with resetWelcome in src/state/welcome.ts. */}
      <Card icon="bug-report" title={tr('TEST: show welcome on next launch')} detail={tr('Opens it now and resets the first-launch flag')} onPress={() => { resetWelcome().catch(() => undefined).then(() => go('/welcome')); }} />

      {__DEV__ && ENVIRONMENTS.qa ? (
        <>
          <Heading>{tr('API (development builds only)')}</Heading>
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
