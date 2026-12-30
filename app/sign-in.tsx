import { DateField } from '@/components/DateField';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '@/api/http';
import {
  googleAvailable, resetPassword, sendMagicLink, signInWithApple, signInWithCode, signInWithGoogle, signInWithLink,
  signInWithPassword, signUp, startCode, startRecovery, secondSteps, sendSecondCode, type SecondStep,
} from '@/auth/signIn';
import { AuthBox, Divider, Option, Pair, Primary, TextLink } from '@/components/auth';
import { Chip, Field, leave, Muted, Problem, Screen, Wrap } from '@/components/ui';
import { getSession, useSession } from '@/state/session';
import { interestsDue } from '@/state/welcome';
import { radius } from '@/theme/tokens';
import { dialFor, savedInvite, toE164, useInviter } from '@/auth/invite';
import { tr } from '@/i18n/tr';

export default function SignInScreen() {
  const { signedIn } = useSession();
  const { next, via } = useLocalSearchParams<{ next?: string; via?: string }>();
  // A link from an email opens a page that needs an account: after signing in, go on to that page.
  const back = () => (next && next.startsWith('/') && !next.startsWith('//') ? router.replace(next as Href) : leave());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [steps, setSteps] = useState<SecondStep[]>([]);
  const [method, setMethod] = useState<SecondStep['type']>('totp');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [apple, setApple] = useState(false);
  // A phone number is how people sign in: one step makes the account the first time and signs in after.
  const [mode, setMode] = useState<'phone' | 'in' | 'up' | 'forgot' | 'reset' | 'code' | 'link'>(via === 'email' ? 'in' : 'phone');
  const [dial, setDial] = useState(() => dialFor(Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1]));
  const [national, setNational] = useState('');
  const [ref, setRef] = useState<string | null>(null);
  useEffect(() => { savedInvite().then(setRef).catch(() => undefined); }, []);
  const inviter = useInviter(ref).data;
  const number = toE164(dial, national);
  const [target, setTarget] = useState('');
  const [challenge, setChallenge] = useState('');
  const [sent, setSent] = useState(false);
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const STEP: Record<string, string> = { totp: 'Authenticator', sms: 'Text message', email: 'Email', recovery: 'Recovery code' };
  const switchTo = (to: typeof mode) => { setMode(to); setError(undefined); setNote(''); setPassword(''); setChallenge(''); setSent(false); setCode(''); setLink(''); };

  useEffect(() => { AppleAuthentication.isAvailableAsync().then(setApple).catch(() => undefined); }, []);
  // A first sign-in on this phone goes on to the interests step; after that, straight back.
  useEffect(() => {
    if (!signedIn) return;
    interestsDue(getSession().user!.userId)
      .then(due => (due ? router.replace(`/welcome?step=preferences${next ? `&next=${encodeURIComponent(next)}` : ''}` as Href) : back()))
      .catch(back);
  }, [signedIn]);

  // Text and email codes are only sent when asked for.
  async function sendCode(via: 'sms' | 'email') {
    try {
      const sent = await sendSecondCode(email, password, via);
      setNote(sent.sentTo ? `We sent a code to ${sent.sentTo}.` : 'We sent you a code.');
    } catch (e) { setError(e); }
  }

  async function run(sign: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await sign();
    } catch (e) {
      if (e instanceof ApiError && e.detail === 'two_factor_required') {
        setNeedsCode(true);
        if (mode === 'in') {
          secondSteps(email, password).then(r => {
            const usable = r.methods.filter(m => m.type !== 'passkey');
            setSteps(r.methods);
            if (usable.length && !usable.some(m => m.type === 'totp')) {
              setMethod(usable[0]!.type);
              if (usable[0]!.type === 'sms' || usable[0]!.type === 'email') sendCode(usable[0]!.type as 'sms' | 'email');
            }
          }).catch(() => undefined);
        }
        // The server changes the password before it asks for the code.
        if (mode === 'reset') { switchTo('in'); setNote('Password changed. Sign in with it and your authenticator code.'); }
      }
      else if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') setError(e);
    } finally {
      setBusy(false);
    }
  }

  const emailField = (
    <Field label={tr('Email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
  );
  const newPassword = (
    <Field label={tr('New password (at least 8 characters)')} value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword" autoComplete="new-password" />
  );

  if (mode === 'phone') {
    const again = () => run(async () => { setChallenge((await startCode(number!)).challengeId); setCode(''); });
    return (
      <Screen title={tr('Sign in or join')} center>
        <AuthBox>
          <Muted>{tr('Enter your mobile number. We text you a code. New here? That makes your account.')}</Muted>
          {ref ? <Muted>{inviter?.inviterName ? `${inviter.inviterName} invited you.` : 'A friend invited you.'}{inviter?.welcomePoints ? ` Join now and you start with ${inviter.welcomePoints} points.` : ' You both earn points once you join.'}</Muted> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ width: 92 }}><Field label={tr('Code')} value={dial} onChangeText={t => { setDial(`+${t.replace(/[^\d]/g, '').slice(0, 4)}`); setChallenge(''); }} keyboardType="phone-pad" autoComplete="tel-country-code" /></View>
            <View style={{ flex: 1 }}><Field label={tr('Mobile number')} value={national} onChangeText={t => { setNational(t.replace(/[^\d\s-]/g, '').slice(0, 15)); setChallenge(''); }} keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" /></View>
          </View>
          {challenge ? (
            <Field label={`6-digit code sent to ${dial} ${national}`} value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" autoFocus />
          ) : null}
          <Problem error={error} />
          {challenge ? (
            <>
              <Primary label={tr('Continue')} busy={busy} disabled={code.length !== 6} onPress={() => run(() => signInWithCode(challenge, code))} />
              <TextLink label={tr('Send a new code')} onPress={again} />
            </>
          ) : <Primary label={tr('Send me a code')} busy={busy} disabled={!number} onPress={again} />}
          <Divider label="or" />
          {apple ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={radius.md} style={{ height: 48 }} onPress={() => run(signInWithApple)} />
          ) : null}
          {googleAvailable ? <Option icon="account-circle" label={tr('Continue with Google')} disabled={busy} onPress={() => run(signInWithGoogle)} /> : null}
          <Pair>
            <Option icon="mail" label={tr('Use email and password')} onPress={() => switchTo('in')} />
            <Option icon="link" label={tr('Email me a link')} onPress={() => switchTo('link')} />
          </Pair>
        </AuthBox>
      </Screen>
    );
  }

  if (mode === 'up') {
    return (
      <Screen title={tr('Create account')} center>
        <AuthBox>
          <Field label={tr('Name')} value={name} onChangeText={setName} maxLength={64} textContentType="name" autoComplete="name" />
          {emailField}
          {newPassword}
          <DateField label={tr('Date of birth')} value={dob} onChange={setDob} min={new Date(1900, 0, 1)} max={new Date()} />
          <Problem error={error} />
          <Primary label={tr('Create account')} busy={busy} disabled={!name.trim() || !email || password.length < 8 || !/^\d{4}-\d{2}-\d{2}$/.test(dob)}
            onPress={() => run(() => signUp(name, email, password, dob))} />
          <TextLink lead="Already have an account?" label={tr('Sign in')} onPress={() => switchTo('in')} />
        </AuthBox>
      </Screen>
    );
  }

  if (mode === 'code') {
    return (
      <Screen title={tr('Sign in with a code')} center>
        <AuthBox>
          <Field label={tr('Email or phone (with country code)')} value={target} onChangeText={t => { setTarget(t); setChallenge(''); }} autoCapitalize="none" keyboardType="email-address" />
          {challenge ? (
            <Field label={tr('6-digit code we sent you')} value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoFocus />
          ) : null}
          <Problem error={error} />
          {challenge ? (
            <Primary label={tr('Sign in')} busy={busy} disabled={code.length !== 6} onPress={() => run(() => signInWithCode(challenge, code))} />
          ) : null}
          {challenge ? (
            <TextLink label={tr('Send a new code')} onPress={() => run(async () => { setChallenge((await startCode(target)).challengeId); setCode(''); })} />
          ) : (
            <Primary label={tr('Send me a code')} busy={busy} disabled={!target.trim()}
              onPress={() => run(async () => { setChallenge((await startCode(target)).challengeId); setCode(''); })} />
          )}
          <TextLink label={tr('Back to sign in')} onPress={() => switchTo('phone')} />
        </AuthBox>
      </Screen>
    );
  }

  if (mode === 'link') {
    return (
      <Screen title={tr('Sign in with a link')} center>
        <AuthBox>
          {emailField}
          {sent ? (
            <>
              <Muted>{tr('If that address has an account, we emailed it a link. Copy the link and paste it here.')}</Muted>
              <Field label={tr('Link from the email')} value={link} onChangeText={setLink} autoCapitalize="none" />
            </>
          ) : null}
          <Problem error={error} />
          {sent ? (
            <>
              <Primary label={tr('Sign in')} busy={busy} disabled={!link.trim()} onPress={() => run(() => signInWithLink(link))} />
              <TextLink label={tr('Email me another link')} onPress={() => run(async () => { await sendMagicLink(email); setSent(true); })} />
            </>
          ) : <Primary label={tr('Email me a link')} busy={busy} disabled={!email} onPress={() => run(async () => { await sendMagicLink(email); setSent(true); })} />}
          <TextLink label={tr('Back to sign in')} onPress={() => switchTo('phone')} />
        </AuthBox>
      </Screen>
    );
  }

  if (mode === 'forgot' || mode === 'reset') {
    return (
      <Screen title={tr('Reset password')} center>
        <AuthBox>
          {mode === 'forgot' ? (
            <>
              {emailField}
              <Problem error={error} />
              <Primary label={tr('Email me a reset link')} busy={busy} disabled={!email}
                onPress={() => run(async () => { await startRecovery(email); switchTo('reset'); })} />
            </>
          ) : (
            <>
              <Muted>{tr('If that address has an account, we emailed it a link. Copy the link and paste it here.')}</Muted>
              <Field label={tr('Link from the email')} value={link} onChangeText={setLink} autoCapitalize="none" />
              {newPassword}
              <Problem error={error} />
              <Primary label={tr('Set new password')} busy={busy} disabled={!link.trim() || password.length < 8}
                onPress={() => run(() => resetPassword(link, password))} />
            </>
          )}
          <TextLink label={tr('Back to sign in')} onPress={() => switchTo('phone')} />
        </AuthBox>
      </Screen>
    );
  }

  return (
    <Screen title={tr('Sign in')} center>
      <AuthBox>
        <Muted>{tr('You can browse and watch without an account. Sign in to play, chat or buy.')}</Muted>
        {note ? <Muted>{note}</Muted> : null}
        {emailField}
        <Field label={tr('Password')} value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="password"
          onSubmitEditing={() => { if (email && password && !busy && !needsCode) run(() => signInWithPassword(email, password)); }} />
        <TextLink end label={tr('Forgot password?')} onPress={() => switchTo('forgot')} />
        {needsCode ? (
          <>
            {steps.length > 1 ? (
              <Wrap>{steps.filter(m => m.type !== 'passkey').map(m => (
                <Chip key={m.type} on={method === m.type} label={STEP[m.type] ?? m.type}
                  onPress={() => { setMethod(m.type); setCode(''); setError(undefined); setNote(''); if (m.type === 'sms' || m.type === 'email') sendCode(m.type); }} />
              ))}</Wrap>
            ) : null}
            {note ? <Muted>{note}</Muted> : null}
            <Field label={method === 'recovery' ? 'Recovery code (like ab12-cd34)' : method === 'totp' ? '6-digit code from your authenticator' : '6-digit code'}
              value={code} onChangeText={t => setCode(method === 'recovery' ? t.trim().toLowerCase().slice(0, 12) : t.replace(/\D/g, '').slice(0, 6))}
              keyboardType={method === 'recovery' ? 'default' : 'number-pad'} autoCapitalize="none" textContentType="oneTimeCode" autoFocus />
          </>
        ) : null}
        <Problem error={error} />
        <Primary
          label={tr('Sign in')} busy={busy}
          disabled={!email || !password || (needsCode && (method === 'recovery' ? code.length < 8 : code.length !== 6))}
          onPress={() => run(() => signInWithPassword(email, password, needsCode ? code : undefined, needsCode ? method : undefined))}
        />
        <Divider label="or" />
        {apple ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={radius.md}
            style={{ height: 48 }}
            onPress={() => run(signInWithApple)}
          />
        ) : null}
        {googleAvailable ? <Option icon="account-circle" label={tr('Continue with Google')} disabled={busy} onPress={() => run(signInWithGoogle)} /> : null}
        <Pair>
          <Option icon="pin" label={tr('Get a code')} onPress={() => switchTo('code')} />
          <Option icon="link" label={tr('Email me a link')} onPress={() => switchTo('link')} />
        </Pair>
        <TextLink lead="New to Immerzap?" label={tr('Create an account')} onPress={() => switchTo('up')} />
        <TextLink label={tr('Use my mobile number instead')} onPress={() => switchTo('phone')} />
      </AuthBox>
    </Screen>
  );
}
