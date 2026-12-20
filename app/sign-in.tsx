import * as AppleAuthentication from 'expo-apple-authentication';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ApiError } from '@/api/http';
import {
  googleAvailable, resetPassword, sendMagicLink, signInWithApple, signInWithCode, signInWithGoogle, signInWithLink,
  signInWithPassword, signUp, startCode, startRecovery,
} from '@/auth/signIn';
import { Button, Field, leave, Muted, Problem, Screen } from '@/components/ui';
import { getSession, useSession } from '@/state/session';
import { interestsDue } from '@/state/welcome';
import { radius } from '@/theme/tokens';

export default function SignInScreen() {
  const { signedIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [apple, setApple] = useState(false);
  const [mode, setMode] = useState<'in' | 'up' | 'forgot' | 'reset' | 'code' | 'link'>('in');
  const [target, setTarget] = useState('');
  const [challenge, setChallenge] = useState('');
  const [sent, setSent] = useState(false);
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const switchTo = (to: typeof mode) => { setMode(to); setError(undefined); setNote(''); setPassword(''); setChallenge(''); setSent(false); setCode(''); setLink(''); };

  useEffect(() => { AppleAuthentication.isAvailableAsync().then(setApple).catch(() => undefined); }, []);
  // A first sign-in on this phone goes on to the interests step; after that, straight back.
  useEffect(() => {
    if (!signedIn) return;
    interestsDue(getSession().user!.userId)
      .then(due => (due ? router.replace('/welcome?step=preferences' as Href) : leave()))
      .catch(leave);
  }, [signedIn]);

  async function run(sign: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await sign();
    } catch (e) {
      if (e instanceof ApiError && e.detail === 'two_factor_required') {
        setNeedsCode(true);
        // The server changes the password before it asks for the code.
        if (mode === 'reset') { switchTo('in'); setNote('Password changed. Sign in with it and your authenticator code.'); }
      }
      else if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') setError(e);
    } finally {
      setBusy(false);
    }
  }

  const emailField = (
    <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" autoComplete="email" />
  );
  const newPassword = (
    <Field label="New password (at least 8 characters)" value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword" autoComplete="new-password" />
  );

  if (mode === 'up') {
    return (
      <Screen title="Create account">
        <Field label="Name" value={name} onChangeText={setName} maxLength={64} textContentType="name" autoComplete="name" />
        {emailField}
        {newPassword}
        <Field label="Date of birth (YYYY-MM-DD)" value={dob} onChangeText={setDob} keyboardType="numbers-and-punctuation" maxLength={10} />
        <Problem error={error} />
        <Button label="CREATE ACCOUNT" busy={busy} disabled={!name.trim() || !email || password.length < 8 || !/^\d{4}-\d{2}-\d{2}$/.test(dob)}
          onPress={() => run(() => signUp(name, email, password, dob))} />
        <Button secondary label="I HAVE AN ACCOUNT" onPress={() => switchTo('in')} />
      </Screen>
    );
  }

  if (mode === 'code') {
    return (
      <Screen title="Sign in with a code">
        <Field label="Email or phone (with country code)" value={target} onChangeText={t => { setTarget(t); setChallenge(''); }} autoCapitalize="none" keyboardType="email-address" />
        {challenge ? (
          <Field label="6-digit code we sent you" value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoFocus />
        ) : null}
        <Problem error={error} />
        {challenge ? (
          <Button label="SIGN IN" busy={busy} disabled={code.length !== 6} onPress={() => run(() => signInWithCode(challenge, code))} />
        ) : null}
        <Button secondary={!!challenge} label={challenge ? 'SEND A NEW CODE' : 'SEND ME A CODE'} busy={busy} disabled={!target.trim()}
          onPress={() => run(async () => { setChallenge((await startCode(target)).challengeId); setCode(''); })} />
        <Button secondary label="BACK TO SIGN IN" onPress={() => switchTo('in')} />
      </Screen>
    );
  }

  if (mode === 'link') {
    return (
      <Screen title="Sign in with a link">
        {emailField}
        {sent ? (
          <>
            <Muted>If that address has an account, we emailed it a link. Copy the link and paste it here.</Muted>
            <Field label="Link from the email" value={link} onChangeText={setLink} autoCapitalize="none" />
          </>
        ) : null}
        <Problem error={error} />
        {sent ? <Button label="SIGN IN" busy={busy} disabled={!link.trim()} onPress={() => run(() => signInWithLink(link))} /> : null}
        <Button secondary={sent} label="EMAIL ME A LINK" busy={busy} disabled={!email} onPress={() => run(async () => { await sendMagicLink(email); setSent(true); })} />
        <Button secondary label="BACK TO SIGN IN" onPress={() => switchTo('in')} />
      </Screen>
    );
  }

  if (mode === 'forgot' || mode === 'reset') {
    return (
      <Screen title="Reset password">
        {mode === 'forgot' ? (
          <>
            {emailField}
            <Problem error={error} />
            <Button label="EMAIL ME A RESET LINK" busy={busy} disabled={!email}
              onPress={() => run(async () => { await startRecovery(email); switchTo('reset'); })} />
          </>
        ) : (
          <>
            <Muted>If that address has an account, we emailed it a link. Copy the link and paste it here.</Muted>
            <Field label="Link from the email" value={link} onChangeText={setLink} autoCapitalize="none" />
            {newPassword}
            <Problem error={error} />
            <Button label="SET NEW PASSWORD" busy={busy} disabled={!link.trim() || password.length < 8}
              onPress={() => run(() => resetPassword(link, password))} />
          </>
        )}
        <Button secondary label="BACK TO SIGN IN" onPress={() => switchTo('in')} />
      </Screen>
    );
  }

  return (
    <Screen title="Sign in">
      <Muted>You can browse and watch without an account. Sign in to play, chat or buy.</Muted>
      {note ? <Muted>{note}</Muted> : null}
      {emailField}
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="password" />
      {needsCode ? (
        <Field label="6-digit code from your authenticator" value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoFocus />
      ) : null}
      <Problem error={error} />
      <Button
        label="SIGN IN" busy={busy}
        disabled={!email || !password || (needsCode && code.length !== 6)}
        onPress={() => run(() => signInWithPassword(email, password, needsCode ? code : undefined))}
      />
      <Button secondary label="EMAIL OR TEXT ME A CODE" onPress={() => switchTo('code')} />
      <Button secondary label="EMAIL ME A SIGN-IN LINK" onPress={() => switchTo('link')} />
      <Button secondary label="CREATE AN ACCOUNT" onPress={() => switchTo('up')} />
      <Button secondary label="FORGOT PASSWORD" onPress={() => switchTo('forgot')} />
      {apple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={radius.lg}
          style={{ height: 48 }}
          onPress={() => run(signInWithApple)}
        />
      ) : null}
      {googleAvailable ? <Button secondary label="CONTINUE WITH GOOGLE" busy={busy} onPress={() => run(signInWithGoogle)} /> : null}
    </Screen>
  );
}
