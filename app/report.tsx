/** Report a player. The server sends the form, so its reasons can change without an update. */
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Fragment, useState } from 'react';
import { api } from '@/api/http';
import { Button, Chip, Field, Heading, leave, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { tr } from '@/i18n/tr';

interface Form {
  title: string;
  submitLabel: string;
  fields: { id: string; type: string; label: string; required?: boolean; placeholder?: string; options?: { value: string; label: string }[] }[];
}

function ReportForm({ userId, name }: { userId: string; name: string }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const form = useQuery({ queryKey: ['report-form'], queryFn: () => api<Form>('/moderation/report-form') });
  const send = useMutation({ mutationFn: () => api(`/users/${encodeURIComponent(userId)}/report`, { body: values }) });
  const set = (id: string, value: string) => setValues(v => ({ ...v, [id]: value }));

  if (send.isSuccess) {
    return (
      <>
        <Muted>{tr('Thank you. Your report about')} {name} {tr('was sent.')}</Muted>
        <Button label={tr('DONE')} onPress={leave} />
      </>
    );
  }
  if (!form.data) return form.error ? <Problem error={form.error} /> : <Loading />;
  const missing = form.data.fields.some(f => f.required && !values[f.id]);

  return (
    <>
      <Muted>{tr('Reporting')} {name}</Muted>
      {form.data.fields.map(f => f.type === 'select' ? (
        <Fragment key={f.id}>
          <Heading>{f.label}</Heading>
          <Wrap>
            {f.options?.map(o => <Chip key={o.value} label={o.label} on={values[f.id] === o.value} onPress={() => set(f.id, o.value)} />)}
          </Wrap>
        </Fragment>
      ) : (
        <Field key={f.id} label={f.label} placeholder={f.placeholder} value={values[f.id] ?? ''} onChangeText={t => set(f.id, t)} multiline maxLength={2000} />
      ))}
      <Problem error={send.error} />
      <Button label={form.data.submitLabel.toUpperCase()} disabled={missing} busy={send.isPending} onPress={() => send.mutate()} />
    </>
  );
}

export default function ReportScreen() {
  const { userId, name } = useLocalSearchParams<{ userId: string; name?: string }>();
  return (
    <Screen title={tr('Report')}>
      <SignedIn why={tr('Sign in to report someone.')}><ReportForm userId={userId} name={name || 'this player'} /></SignedIn>
    </Screen>
  );
}
