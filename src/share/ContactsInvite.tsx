/** Invite from the phone's contacts: pick people, then Immerzap sends the invite, or you text or email them yourself. Phones only; the contacts stay on the phone unless you send. */
import * as Contacts from 'expo-contacts';
import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Field, Heading, Muted, Problem } from '@/components/ui';
import { contactOf, dialFor, sendInvites, useRefreshInvites, type InviteResult } from '@/auth/invite';
import { emailTo, textTo } from './channels';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

interface Person { id: string; name: string; email?: string; phone?: string }
const SAYS: Record<string, string> = { sent: 'Invited', already_invited: 'Already invited', already_member: 'Already on Immerzap', invalid: 'Not valid', limit: 'Daily limit reached' };

export function ContactsInvite({ link, context }: { link: string; context?: { matchId?: string; roomId?: string; kind?: string } }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [results, setResults] = useState<InviteResult[]>([]);
  const refresh = useRefreshInvites();
  const region = Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1];

  const load = async () => {
    setError(undefined);
    try {
      const ask = await Contacts.requestPermissionsAsync();
      if (ask.status !== 'granted') { setDenied(true); return; }
      const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.Name, Contacts.Fields.Emails, Contacts.Fields.PhoneNumbers] });
      const list = data.map(c => ({
        id: String(c.id), name: c.name ?? '',
        email: c.emails?.[0]?.email?.trim(),
        phone: c.phoneNumbers?.[0]?.number ? contactOf(c.phoneNumbers[0].number, dialFor(region))?.value : undefined,
      })).filter(p => p.name && (p.email || p.phone)).sort((a, b) => a.name.localeCompare(b.name));
      setPeople(list);
    } catch (e) { setError(e); }
  };

  const shown = useMemo(() => (people ?? []).filter(p => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 60), [people, q]);
  const chosen = (people ?? []).filter(p => picked.includes(p.id));
  const text = `Join me on Immerzap: ${link}`;
  const toggle = (id: string) => setPicked(l => (l.includes(id) ? l.filter(x => x !== id) : [...l, id].slice(0, 20)));
  const send = async () => {
    setBusy(true); setError(undefined);
    try { setResults(await sendInvites(chosen.map(p => (p.email ? { email: p.email } : { phone: p.phone })), context ?? {})); setPicked([]); refresh(); } catch (e) { setError(e); } finally { setBusy(false); }
  };

  if (Platform.OS === 'web') return null;
  return (
    <View style={styles.card}>
      <Heading>{tr('Invite from your contacts')}</Heading>
      {!people ? (
        <>
          <Muted>{denied ? tr('Allow contacts in Settings to invite from them. You can still type an email or number below.') : tr('Pick friends from your phone. Contacts are not uploaded unless you send an invite.')}</Muted>
          <Button secondary label={tr('CHOOSE FROM CONTACTS')} onPress={load} />
        </>
      ) : (
        <>
          <Field label={tr('Search contacts')} value={q} onChangeText={setQ} autoCapitalize="none" />
          <View style={{ gap: 2 }}>
            {shown.map(p => (
              <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: picked.includes(p.id) }} style={[styles.row, picked.includes(p.id) && styles.on]} onPress={() => toggle(p.id)}>
                <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                <Text style={styles.small} numberOfLines={1}>{p.email ?? p.phone}</Text>
              </Pressable>
            ))}
            {!shown.length ? <Muted>{tr('No contacts with a number or email.')}</Muted> : null}
          </View>
          {chosen.length ? (
            <View style={{ gap: spacing.s }}>
              <Muted>{`${chosen.length} ${tr('chosen')}`}</Muted>
              <Button label={tr('SEND INVITES FROM IMMERZAP')} busy={busy} onPress={send} />
              {chosen.some(p => p.phone) ? <Button secondary label={tr('TEXT THEM MYSELF')} onPress={() => { textTo(chosen.map(p => p.phone).filter(Boolean) as string[], text); }} /> : null}
              {chosen.some(p => p.email) ? <Button secondary label={tr('EMAIL THEM MYSELF')} onPress={() => { emailTo(chosen.map(p => p.email).filter(Boolean) as string[], 'Join me on Immerzap', text); }} /> : null}
            </View>
          ) : null}
        </>
      )}
      {results.map(r => <Text key={r.to} style={[styles.small, r.status === 'sent' && { color: colors.win }]}>{`${r.to.includes('@') ? r.to.replace(/^(.).*(@.*)$/, '$1***$2') : r.to.replace(/\d(?=\d{2})/g, '•')}: ${tr(SAYS[r.status] ?? r.status)}`}</Text>)}
      <Problem error={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.s, paddingVertical: 10, paddingHorizontal: spacing.s, borderRadius: radius.md },
  on: { backgroundColor: `${colors.brand}22` },
  name: { flex: 1, color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  small: { color: colors.textMuted, fontSize: sizes.xs },
});
