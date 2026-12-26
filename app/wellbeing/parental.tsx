/** Parental controls. Once a PIN is set it is needed to open these settings. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError } from '@/api/http';
import { Button, Chip, Field, Heading, Loading, Muted, Problem, Screen, SignedIn, Wrap } from '@/components/ui';
import { tr } from '@/i18n/tr';

interface Controls {
  blocked_categories: string[]; daily_time_limit_minutes: number | null;
  daily_spend_limit_minor: number | null; currency: string | null; updated_at?: string;
}
interface Category { id: string; label: string; default_blocked: boolean }

const verify = (pin: string) => api<{ valid: boolean }>('/me/parental-controls/verify', { body: { pin } });

function Form({ saved, categories, current, onPin }: {
  saved: Controls; categories: Category[];
  /** The PIN that opened this screen; empty if none was set. */
  current: string; onPin: (pin: string) => void;
}) {
  const client = useQueryClient();
  const [blocked, setBlocked] = useState<string[]>(() =>
    saved.updated_at ? saved.blocked_categories : categories.filter(c => c.default_blocked).map(c => c.id));
  const [minutes, setMinutes] = useState(saved.daily_time_limit_minutes?.toString() ?? '');
  const [spend, setSpend] = useState(saved.daily_spend_limit_minor != null ? String(saved.daily_spend_limit_minor / 100) : '');
  const [currency, setCurrency] = useState(saved.currency ?? 'USD');
  const [pin, setPin] = useState('');

  const save = useMutation({
    mutationFn: () => api('/me/parental-controls', {
      body: {
        blocked_categories: blocked,
        daily_time_limit_minutes: minutes ? Math.round(Number(minutes)) : null,
        daily_spend_limit_minor: spend ? Math.round(Number(spend) * 100) : null,
        currency: spend ? currency.trim().toUpperCase() : null,
        pin: current || undefined,
      },
    }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['parental'] }),
  });
  const setNewPin = useMutation({
    mutationFn: () => api('/me/parental-controls/pin', { body: { pin, current_pin: current || undefined } }),
    onSuccess: () => { onPin(pin); setPin(''); },
  });
  const bad = [minutes, spend].some(v => v !== '' && !(Number(v) >= 0));

  return (
    <>
      <Heading>{tr('Block')}</Heading>
      <Wrap>
        {categories.map(c => (
          <Chip key={c.id} label={c.label} on={blocked.includes(c.id)}
            onPress={() => setBlocked(blocked.includes(c.id) ? blocked.filter(x => x !== c.id) : [...blocked, c.id])} />
        ))}
      </Wrap>
      <Field label={tr('Minutes a day (blank for no limit)')} value={minutes} onChangeText={setMinutes} keyboardType="number-pad" />
      <Field label={tr('Spending a day (blank for no limit)')} value={spend} onChangeText={setSpend} keyboardType="decimal-pad" />
      <Field label={tr('Currency')} value={currency} onChangeText={setCurrency} maxLength={3} autoCapitalize="characters" />
      <Problem error={save.error} />
      {save.isSuccess ? <Muted>{tr('Saved.')}</Muted> : null}
      <Button label={tr('SAVE')} busy={save.isPending} disabled={bad} onPress={() => save.mutate()} />
      <Heading>{tr('PIN')}</Heading>
      <Field label={tr('New PIN (at least 4 digits)')} value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={8} />
      <Problem error={setNewPin.error} />
      {setNewPin.isSuccess ? <Muted>{tr('PIN set.')}</Muted> : null}
      <Button secondary label={tr('SET PIN')} busy={setNewPin.isPending} disabled={!/^\d{4,}$/.test(pin)} onPress={() => setNewPin.mutate()} />
    </>
  );
}

function Parental() {
  const [pin, setPin] = useState('');
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const locked = useQuery({
    queryKey: ['parental', 'locked'],
    queryFn: () => verify('').then(() => true).catch(e => {
      if (e instanceof ApiError && e.status === 404) return false;
      throw e;
    }),
    gcTime: 0,
    staleTime: Infinity,
  });
  const unlock = useMutation({
    mutationFn: () => verify(pin),
    onSuccess: r => { setCurrent(r.valid ? pin : ''); setPin(''); setOpen(r.valid); },
  });
  const show = open || locked.data === false;
  const controls = useQuery({ queryKey: ['parental', 'controls'], queryFn: () => api<Controls>('/me/parental-controls'), enabled: show, gcTime: 0 });
  const categories = useQuery({ queryKey: ['parental', 'categories'], queryFn: () => api<{ items: Category[] }>('/compliance/parental/categories') });

  if (locked.isLoading) return <Loading />;
  if (!show) {
    return (
      <>
        <Field label={tr('Parental PIN')} value={pin} onChangeText={setPin} keyboardType="number-pad" secureTextEntry maxLength={8} />
        <Problem error={locked.error ?? unlock.error} />
        {unlock.data?.valid === false ? <Muted>{tr('That PIN is not right.')}</Muted> : null}
        <Button label={tr('UNLOCK')} busy={unlock.isPending} disabled={!pin} onPress={() => unlock.mutate()} />
      </>
    );
  }
  return (
    <>
      <Problem error={controls.error ?? categories.error} />
      {controls.data && categories.data ? <Form saved={controls.data} categories={categories.data.items} current={current} onPin={p => { setCurrent(p); setOpen(true); }} /> : <Loading />}
    </>
  );
}

export default function ParentalScreen() {
  return (
    <Screen title={tr('Parental controls')}>
      <Muted>{tr('These settings are saved to your account. Immerzap does not block anything because of them yet, so also use your phone\'s screen time controls.')}</Muted>
      <SignedIn why={tr('Sign in to set parental controls.')}><Parental /></SignedIn>
    </Screen>
  );
}
