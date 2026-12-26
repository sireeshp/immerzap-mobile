/** Apply to be a creator. The server sends the form. */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/api/http';
import { Body, Button, Field, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { useAct } from '@/social/api';
import { tr } from '@/i18n/tr';

interface Application {
  status: string; reason?: string | null; eligible: boolean;
  fields: { key: string; type: string; label: string; required?: boolean }[];
}

function Form() {
  const app = useQuery({ queryKey: ['creator-application'], queryFn: () => api<Application>('/creator/application') });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const send = useAct('creator-application');
  if (!app.data) return app.error ? <Problem error={app.error} /> : <Loading />;
  const { status, reason, eligible, fields } = app.data;

  return (
    <>
      {status !== 'none' ? <Body>{tr('Your application is')} {status}.</Body> : null}
      {reason ? <Muted>{reason}</Muted> : null}
      {eligible ? (
        <>
          {fields.map(f => (
            <Field key={f.key} label={f.label} value={answers[f.key] ?? ''} multiline={f.type === 'textarea'} maxLength={1000}
              onChangeText={t => setAnswers(a => ({ ...a, [f.key]: t }))} />
          ))}
          <Problem error={send.error} />
          <Button label={tr('SEND APPLICATION')} busy={send.isPending} disabled={fields.some(f => f.required && !answers[f.key]?.trim())}
            onPress={() => send.mutate(() => api('/creator/application', { body: { answers } }))} />
        </>
      ) : null}
    </>
  );
}

export default function CreatorScreen() {
  return (
    <Screen title={tr('Creator application')}>
      <SignedIn why={tr('Sign in to apply.')}><Form /></SignedIn>
    </Screen>
  );
}
