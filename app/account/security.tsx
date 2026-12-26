/** The second step at sign-in: authenticator app, text message or email, plus recovery codes. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking } from 'react-native';
import { api } from '@/api/http';
import { Body, Button, Card, Field, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { confirm } from '@/shop/api';
import { tr } from '@/i18n/tr';

type Type = 'totp' | 'sms' | 'email';
interface Security {
  twoFactorEnabled: boolean; hasPhone?: boolean; recoveryCodesLeft?: number;
  methods: { type: string; enabled: boolean; title?: string; detail?: string }[];
  passkeys?: { id: string; name: string }[];
}

function Codes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <Card title={tr('Save your recovery codes')}>
      <Muted>{tr('Each works once if you lose your phone. They are shown only now.')}</Muted>
      {codes.map(c => <Body key={c}>{c}</Body>)}
      <Button secondary label={tr('COPY')} onPress={() => Clipboard.setStringAsync(codes.join('\n'))} />
      <Button label={tr('I HAVE SAVED THEM')} onPress={onDone} />
    </Card>
  );
}

function Setup({ type, hasPhone, onDone }: { type: Type; hasPhone?: boolean; onDone: (codes?: string[]) => void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const start = useMutation({
    mutationFn: () => api<{ secret?: string; otpauthUri?: string }>(`/me/security/${type}/start`, { body: type === 'sms' && !hasPhone ? { phone: phone.trim() } : {} }),
  });
  const confirmIt = useMutation({
    mutationFn: () => api<{ recoveryCodes?: string[] }>(`/me/security/${type}/confirm`, { body: { code: code.trim() } }),
    onSuccess: r => onDone(r.recoveryCodes),
  });
  const started = start.isSuccess;
  return (
    <Card title={type === 'totp' ? 'Authenticator app' : type === 'sms' ? 'Text message' : 'Email'}>
      {!started ? (
        <>
          {type === 'sms' && !hasPhone ? <Field label={tr('Phone, with country code')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" /> : null}
          <Button label={tr('CONTINUE')} busy={start.isPending} disabled={type === 'sms' && !hasPhone && phone.trim().length < 8} onPress={() => start.mutate()} />
        </>
      ) : (
        <>
          {type === 'totp' && start.data?.secret ? (
            <>
              <Muted>{tr('Add this key to your authenticator app, then type the 6-digit code it shows.')}</Muted>
              <Body>{start.data.secret}</Body><Button secondary label={tr('COPY KEY')} onPress={() => Clipboard.setStringAsync(start.data!.secret!)} />
              {start.data.otpauthUri ? <Button secondary label={tr('OPEN IN AUTHENTICATOR')} onPress={() => Linking.openURL(start.data!.otpauthUri!).catch(() => undefined)} /> : null}
            </>
          ) : <Muted>{tr('We sent you a code.')}</Muted>}
          <Field label={tr('6-digit code')} value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" />
          <Button label={tr('TURN ON')} busy={confirmIt.isPending} disabled={code.length !== 6} onPress={() => confirmIt.mutate()} />
        </>
      )}
      <Problem error={start.error ?? confirmIt.error} />
    </Card>
  );
}

function Body2() {
  const client = useQueryClient();
  const sec = useQuery({ queryKey: ['security'], queryFn: () => api<Security>('/me/security') });
  const [setup, setSetup] = useState<Type>();
  const [codes, setCodes] = useState<string[]>();
  const [offCode, setOffCode] = useState('');
  const reload = () => client.invalidateQueries({ queryKey: ['security'] });
  const off = useMutation({
    mutationFn: (type: string) => api(`/me/security/${type}`, { method: 'DELETE', body: { code: offCode.trim() } }),
    onSuccess: () => { setOffCode(''); return reload(); },
  });
  const again = useMutation({
    mutationFn: () => api<{ codes: string[] }>('/me/security/recovery-codes', { body: { code: offCode.trim() } }),
    onSuccess: r => { setCodes(r.codes); setOffCode(''); return reload(); },
  });
  const removePasskey = useMutation({ mutationFn: (id: string) => api(`/me/security/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' }), onSuccess: reload });
  const d = sec.data;
  const on = (t: string) => d?.methods.find(m => m.type === t)?.enabled;
  const anyOn = !!d?.twoFactorEnabled;

  return (
    <>
      {sec.isLoading ? <Loading /> : null}
      <Problem error={sec.error ?? off.error ?? again.error ?? removePasskey.error} />
      {codes ? <Codes codes={codes} onDone={() => setCodes(undefined)} /> : null}
      {d ? (
        <>
          <Muted>{anyOn ? 'Signing in asks for a code after your password.' : 'Add a second step so a stolen password is not enough.'}</Muted>
          {(['totp', 'sms', 'email'] as Type[]).map(t => {
            const m = d.methods.find(x => x.type === t);
            if (setup === t) return <Setup key={t} type={t} hasPhone={d.hasPhone} onDone={c => { setSetup(undefined); if (c?.length) setCodes(c); reload(); }} />;
            return (
              <Card key={t} title={m?.title ?? (t === 'totp' ? 'Authenticator app' : t === 'sms' ? 'Text message' : 'Email')} detail={on(t) ? `On${m?.detail ? ` · ${m.detail}` : ''}` : 'Off'}>
                {on(t) ? (
                  <Button secondary label={tr('TURN OFF')} busy={off.isPending} disabled={offCode.trim().length < 6}
                    onPress={() => confirm('Turn this off?', 'You will need a code from a step that stays on.', () => off.mutate(t))} />
                ) : <Button label={tr('TURN ON')} onPress={() => setSetup(t)} />}
              </Card>
            );
          })}
          {anyOn ? (
            <>
              <Heading>{tr('Recovery codes')}</Heading>
              <Muted>{`${d.recoveryCodesLeft ?? 0} left. Type a code from one of your steps to turn a step off or to make new recovery codes.`}</Muted>
              <Field label={tr('A code from a step that is on')} value={offCode} onChangeText={setOffCode} autoCapitalize="none" />
              <Button secondary label={tr('MAKE NEW RECOVERY CODES')} busy={again.isPending} disabled={offCode.trim().length < 6} onPress={() => again.mutate()} />
            </>
          ) : null}
          {d.passkeys?.length ? (
            <>
              <Heading>{tr('Passkeys')}</Heading>
              {d.passkeys.map(p => (
                <Card key={p.id} title={p.name || 'Passkey'}>
                  <Button secondary label={tr('REMOVE')} busy={removePasskey.isPending} onPress={() => confirm('Remove this passkey?', p.name, () => removePasskey.mutate(p.id))} />
                </Card>
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </>
  );
}

export default function SecurityScreen() {
  return (
    <Screen title={tr('Sign-in security')}>
      <SignedIn why={tr('Sign in to protect your account.')}><Body2 /></SignedIn>
    </Screen>
  );
}
