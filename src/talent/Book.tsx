/** Book a call or a shout-out, paid from the wallet. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';
import { api, ApiError } from '@/api/http';
import { Button, Chip, Field, go, Heading, money, Muted, Problem, requireSignIn, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { when } from '@/social/api';
import { PeoplePicker, personName, type Person } from '@/social/PeoplePicker';
import { tr } from '@/i18n/tr';

export interface Bookable {
  talentId: string; displayName: string; languages: string[]; ratePerMinute: number; groupRatePerMinute: number;
  languageRates?: Record<string, number> | null;
  availability?: { slotId: string; windows: { start: string; end: string }[] }[];
}

const LENGTHS = [15, 30, 45, 60];
const STEP = 30 * 60_000;

/** Start times on offer: every half hour of a free window that still fits the call. */
function starts(t: Bookable, minutes: number) {
  const found: { slotId: string; start: string }[] = [];
  for (const slot of t.availability ?? []) {
    for (const w of slot.windows) {
      const begin = Math.max(Date.parse(w.start), Date.now() + 5 * 60_000);
      // Keep the window's own start when it is still ahead, then round later ones to the half hour.
      let at = begin === Date.parse(w.start) ? begin : Math.ceil(begin / STEP) * STEP;
      for (let n = 0; n < 8 && at + minutes * 60_000 <= Date.parse(w.end); n++, at += STEP) {
        found.push({ slotId: slot.slotId, start: new Date(at).toISOString() });
      }
    }
  }
  return found;
}

export function Book({ talent }: { talent: Bookable }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const [kind, setKind] = useState<'call' | 'shoutout' | ''>('');
  const [minutes, setMinutes] = useState(15);
  const [language, setLanguage] = useState(talent.languages[0]);
  const [at, setAt] = useState<{ slotId: string; start: string }>();
  const [guests, setGuests] = useState<Person[]>([]);
  const [message, setMessage] = useState('');

  // The same sum the server does.
  const price = kind === 'call'
    ? (talent.languageRates?.[language] ?? (guests.length ? talent.groupRatePerMinute : talent.ratePerMinute)) * minutes
    : talent.ratePerMinute;

  const book = useMutation({
    mutationFn: () => kind === 'call'
      ? api('/bookings', {
          body: {
            talentId: talent.talentId, slotId: at!.slotId, start: at!.start, minutes, language,
            guestIds: guests.map(g => g.userId), message: message.trim() || undefined, method: 'wallet',
          },
        })
      : api(`/talent/${encodeURIComponent(talent.talentId)}/shoutouts`, { body: { message: message.trim(), method: 'wallet' } }),
    onSuccess: () => {
      setKind('');
      setMessage('');
      setAt(undefined);
      Promise.all(['bookings', 'talent', 'wallet'].map(key => client.invalidateQueries({ queryKey: [key] }))).catch(() => undefined);
    },
  });

  const choose = (next: 'call' | 'shoutout') => {
    book.reset();
    if (requireSignIn(signedIn)) setKind(kind === next ? '' : next);
  };
  const confirm = () => Alert.alert(`Pay ${money(price)}?`, `It comes out of your wallet. ${talent.displayName} can accept or decline; a declined booking is refunded.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Book', onPress: () => book.mutate() },
  ]);
  const times = starts(talent, minutes);
  const ready = kind === 'call' ? !!at : !!message.trim();

  return (
    <>
      <Heading>{tr('Book')}</Heading>
      <Wrap>
        <Chip label={`Call · ${money(talent.ratePerMinute)} a minute`} on={kind === 'call'} onPress={() => choose('call')} />
        <Chip label={`Shout-out · ${money(talent.ratePerMinute)}`} on={kind === 'shoutout'} onPress={() => choose('shoutout')} />
      </Wrap>
      {kind === 'call' ? (
        <>
          <Wrap>{LENGTHS.map(m => <Chip key={m} label={`${m} min`} on={minutes === m} onPress={() => { setMinutes(m); setAt(undefined); }} />)}</Wrap>
          {talent.languages.length > 1 ? <Wrap>{talent.languages.map(l => <Chip key={l} label={l.toUpperCase()} on={language === l} onPress={() => setLanguage(l)} />)}</Wrap> : null}
          {!times.length ? <Muted>{tr('No free time long enough.')}</Muted> : null}
          <Wrap>{times.map(s => <Chip key={s.start} label={when(s.start)} on={at?.start === s.start} onPress={() => setAt(s)} />)}</Wrap>
          <PeoplePicker label={`Bring friends (${money(talent.groupRatePerMinute)} a minute)`} picked={guests.map(g => g.userId)}
            onPick={p => setGuests(all => (all.some(g => g.userId === p.userId) ? all.filter(g => g.userId !== p.userId) : [...all, p].slice(0, 24)))} />
          {guests.length ? <Muted>{tr('With')} {guests.map(personName).join(', ')}</Muted> : null}
        </>
      ) : null}
      {kind ? (
        <>
          <Field label={kind === 'call' ? 'Message (optional)' : 'What should they say?'} value={message} onChangeText={setMessage} multiline maxLength={200} />
          <Problem error={book.error} />
          {book.error instanceof ApiError && book.error.status === 402 ? <Button secondary label={tr('OPEN WALLET')} onPress={() => go('/people/wallet')} /> : null}
          <Button label={`BOOK FOR ${money(price)}`} busy={book.isPending} disabled={!ready} onPress={confirm} />
        </>
      ) : null}
      {book.isSuccess ? <Button secondary label={tr('BOOKED · VIEW MY BOOKINGS')} onPress={() => go('/talent/bookings')} /> : null}
    </>
  );
}
