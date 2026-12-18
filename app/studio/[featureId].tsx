/** One AI feature: the server describes the fields, the app draws them. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { api } from '@/api/http';
import { Button, Chip, Field, leave, Loading, Muted, Problem, requireSignIn, Screen, useLeaveIfDisabled, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';

interface Input {
  id: string; type: string; label: string; required?: boolean; placeholder?: string;
  options?: { value: string; label: string }[]; min?: number; max?: number; default?: string | number;
}
interface Feature { id: string; title: string; description: string; credits_cost: number; input_fields: Input[] }

export default function FeatureScreen() {
  const { featureId } = useLocalSearchParams<{ featureId: string }>();
  const { signedIn } = useSession();
  const client = useQueryClient();
  const feature = useQuery({ queryKey: ['ai-feature', featureId], queryFn: () => api<Feature>(`/ai/features/${encodeURIComponent(featureId)}`) });
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  // The same key for a retry of the same request, so credits are never taken twice.
  const attempt = useRef({ inputs: '', key: '' });
  useLeaveIfDisabled(feature.error, error);

  const f = feature.data;
  const value = (i: Input) => values[i.id] ?? String(i.default ?? '');
  const set = (id: string, v: string) => setValues(all => ({ ...all, [id]: v }));
  const ready = !!f && f.input_fields.every(i => !i.required || value(i).trim() !== '');

  async function create() {
    setBusy(true);
    setError(undefined);
    const inputs = Object.fromEntries(f!.input_fields
      .filter(i => value(i).trim() !== '')
      .map(i => [i.id, i.type === 'slider' ? Number(value(i)) : value(i).trim()]));
    const serialised = JSON.stringify(inputs);
    if (attempt.current.inputs !== serialised) attempt.current = { inputs: serialised, key: Crypto.randomUUID() };
    try {
      await api('/ai/jobs', { body: { feature_id: f!.id, inputs }, headers: { 'Idempotency-Key': attempt.current.key } });
      await client.invalidateQueries({ queryKey: ['ai-jobs'] });
      leave();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  return (
    <Screen title={f?.title ?? 'AI Studio'}>
      {feature.isLoading ? <Loading /> : null}
      <Problem error={feature.error} />
      {f ? <Muted>{f.description} {f.credits_cost} credits; longer video costs more.</Muted> : null}
      {f?.input_fields.map(i => i.type === 'select' ? (
        <Wrap key={i.id}>
          {i.options?.map(o => <Chip key={o.value} label={o.label} on={value(i) === o.value} onPress={() => set(i.id, o.value)} />)}
        </Wrap>
      ) : (
        <Field
          key={i.id}
          label={`${i.label}${i.type.endsWith('_upload') ? ' (public https link)' : ''}${i.type === 'slider' ? ` (${i.min} to ${i.max})` : ''}${i.required ? '' : ' (optional)'}`}
          value={value(i)} onChangeText={t => set(i.id, t)}
          placeholder={i.type.endsWith('_upload') ? 'https://' : i.placeholder}
          multiline={i.type === 'text'}
          autoCapitalize={i.type === 'text' ? 'sentences' : 'none'}
          keyboardType={i.type === 'slider' ? 'decimal-pad' : i.type.endsWith('_upload') ? 'url' : 'default'}
        />
      ))}
      <Problem error={error} />
      {f ? <Button label="CREATE" busy={busy} disabled={signedIn && !ready} onPress={() => requireSignIn(signedIn) && create()} /> : null}
    </Screen>
  );
}
