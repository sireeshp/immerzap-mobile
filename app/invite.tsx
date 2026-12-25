/** Invite friends by email or phone. They need no account yet; when they join with a verified number, you earn points. */
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Button, Field, Heading, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { contactOf, dialFor, maskContact, sendInvites, useInvites, useInviteSummary, useRefreshInvites, worth, type InviteResult } from '@/auth/invite';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';

const SAYS: Record<string, string> = {
  sent: 'Invite sent', already_invited: 'Already invited', already_member: 'Already on Immerzap', invalid: 'Not a valid email or number', limit: 'Daily limit reached',
};
const STATUS: Record<string, { label: string; color: string }> = { joined: { label: 'Joined', color: '#2BD576' }, sent: { label: 'Waiting', color: colors.textMuted }, expired: { label: 'Expired', color: colors.textDim } };

/** What the invite is for: the match, game room or watch party the friend should land in. */
const FOR: Record<string, string> = { match: 'this match', game: 'this game room', watch: 'this watch party', challenge: 'this challenge' };

function Body() {
  const { kind, target } = useLocalSearchParams<{ kind?: string; target?: string }>();
  const context = kind && target ? { kind: String(kind), target: String(target) } : null;
  const summary = useInviteSummary();
  const list = useInvites();
  const refresh = useRefreshInvites();
  const [text, setText] = useState('');
  const [added, setAdded] = useState<{ kind: 'email' | 'phone'; value: string }[]>([]);
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [results, setResults] = useState<InviteResult[]>([]);
  const [copied, setCopied] = useState(false);
  const s = summary.data;
  const unavailable = summary.error instanceof ApiError && (summary.error.status === 404 || summary.error.status === 405);

  // Several can be pasted at once, split by commas, spaces or new lines.
  const add = () => {
    const parts = text.split(/[\n,;\s]+/).map(p => p.trim()).filter(Boolean);
    const ok = [...added]; const no: string[] = [];
    for (const p of parts) { const c = contactOf(p, dialFor(Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1])); if (!c) no.push(p); else if (!ok.some(x => x.value === c.value)) ok.push(c); }
    setAdded(ok.slice(0, 20)); setText(no.join(' ')); setBad(no.length ? `Not valid: ${no.join(', ')}` : '');
  };
  const send = async () => {
    setBusy(true); setError(undefined);
    try { setResults(await sendInvites(added.map(c => (c.kind === 'email' ? { email: c.value } : { phone: c.value })), context ? (context.kind === 'match' ? { matchId: context.target } : { roomId: context.target, kind: context.kind }) : {})); setAdded([]); refresh(); } catch (e) { setError(e); } finally { setBusy(false); }
  };

  if (summary.isLoading) return <Loading />;
  if (unavailable) return <Muted>Invites are not available yet. Check back soon.</Muted>;
  return (
    <>
      <View style={styles.hero}>
        <Text style={styles.big}>{s?.pointsEarned ?? 0}</Text>
        <Text style={styles.sub}>points earned from invites</Text>
        <View style={styles.row}>
          <Text style={styles.stat}><Text style={styles.n}>{s?.joined ?? 0}</Text> joined</Text>
          <Text style={styles.stat}><Text style={styles.n}>{s?.pending ?? 0}</Text> waiting</Text>
          {s?.remainingToday != null ? <Text style={styles.stat}><Text style={styles.n}>{s.remainingToday}</Text> left today</Text> : null}
        </View>
        {worth(s) ? <Text style={styles.fine}>You earn {worth(s)} for each friend who joins. Real people only: each number counts once.</Text> : null}
      </View>

      {s?.link ? (
        <View style={styles.card}>
          <Heading>Share your link</Heading>
          <Text style={styles.link} selectable>{s.link}</Text>
          {s.code ? <Muted>Your code: {s.code}</Muted> : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button label={copied ? 'COPIED' : 'COPY LINK'} secondary onPress={() => { Clipboard.setStringAsync(s.link).then(() => setCopied(true)).catch(() => undefined); }} /></View>
            <View style={{ flex: 1 }}><Button label="SHARE" onPress={() => { Share.share({ message: `Join me on Immerzap: ${s.link}`, url: s.link }).catch(() => undefined); }} /></View>
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <Heading>Invite by email or phone</Heading>
        <Muted>They do not need an account{context ? `, and the link takes them to ${FOR[context.kind] ?? 'it'}` : ''}. Add as many as you like, with the country code for numbers.</Muted>
        <Field label="Email or mobile number" value={text} onChangeText={setText} autoCapitalize="none" keyboardType="email-address" onSubmitEditing={add} />
        <Button secondary label="ADD" disabled={!text.trim()} onPress={add} />
        {bad ? <Text style={styles.bad}>{bad}</Text> : null}
        {added.length ? (
          <View style={styles.chips}>
            {added.map(c => (
              <Pressable key={c.value} accessibilityRole="button" accessibilityLabel={`Remove ${c.value}`} style={styles.chip} onPress={() => setAdded(a => a.filter(x => x.value !== c.value))}>
                <Text style={styles.chipText}>{c.kind === 'email' ? '✉' : '☎'} {c.value}  ✕</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Problem error={error} />
        <Button label={`SEND ${added.length || ''} INVITE${added.length === 1 ? '' : 'S'}`.replace('  ', ' ')} busy={busy} disabled={!added.length} onPress={send} />
        {results.map(r => <Text key={r.to} style={[styles.result, r.status === 'sent' ? { color: '#2BD576' } : null]}>{maskContact(r.to)}: {SAYS[r.status] ?? r.status}</Text>)}
      </View>

      {list.data?.length ? (
        <View style={styles.card}>
          <Heading>Your invites</Heading>
          {list.data.map(i => {
            const st = STATUS[i.status] ?? { label: i.status, color: colors.textMuted };
            return (
              <View key={i.inviteId} style={styles.invite}>
                <Text style={styles.to}>{i.to.includes('*') ? i.to : maskContact(i.to)}</Text>
                <Text style={[styles.state, { color: st.color }]}>{st.label}{i.status === 'joined' && i.points ? `  +${i.points}` : ''}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </>
  );
}

export default function InviteScreen() {
  return (
    <Screen title="Invite friends" wide={720}>
      <SignedIn why="Sign in to invite friends and earn points."><Body /></SignedIn>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.xl, alignItems: 'center', gap: spacing.s },
  big: { color: colors.text, fontSize: 48, ...typography.mono },
  sub: { color: colors.textMuted, fontSize: sizes.m, fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.m, flexWrap: 'wrap', alignItems: 'center' },
  stat: { color: colors.textMuted, fontSize: sizes.s },
  n: { color: colors.text, fontWeight: '800', fontSize: sizes.m },
  fine: { color: colors.textDim, fontSize: sizes.xs, textAlign: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.l, gap: spacing.m },
  link: { color: colors.brandHi, fontSize: sizes.m, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  chip: { backgroundColor: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: spacing.m, paddingVertical: 6 },
  chipText: { color: colors.text, fontSize: sizes.s },
  bad: { color: colors.live, fontSize: sizes.s },
  result: { color: colors.textMuted, fontSize: sizes.s },
  invite: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  to: { color: colors.text, fontSize: sizes.m },
  state: { fontSize: sizes.s, fontWeight: '800' },
});
