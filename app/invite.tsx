/** Invite friends by email or phone. They need no account yet; when they join with a verified number, you earn points. */
import * as Clipboard from 'expo-clipboard';
import { useRouteParams } from '@/components/sheetContext';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '@/api/http';
import { Button, Field, go, Heading, Loading, Muted, Problem, Screen, SignedIn, Windowed } from '@/components/ui';
import { ShareChannels } from '@/share/channels';
import { ContactsInvite } from '@/share/ContactsInvite';
import { contactOf, dialFor, maskContact, sendInvites, useInvites, useInviteSummary, useRefreshInvites, worth, type InviteResult } from '@/auth/invite';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

const SAYS: Record<string, string> = {
  sent: 'Invite sent', already_invited: 'Already invited', already_member: 'Already on Immerzap', invalid: 'Not a valid email or number', limit: 'Daily limit reached',
};
const STATUS: Record<string, { label: string; color: string }> = { joined: { label: 'Joined', color: colors.win }, sent: { label: 'Waiting', color: colors.textMuted }, expired: { label: 'Expired', color: colors.textDim } };

/** What the invite is for: the match, game room or watch party the friend should land in. */
const FOR: Record<string, string> = { match: 'this match', game: 'this game room', watch: 'this watch party', challenge: 'this challenge' };

function Body() {
  const { kind, target } = useRouteParams<{ kind?: string; target?: string }>();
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
  // What you typed, in the order it was sent, so your own results show the full address.
  const [typed, setTyped] = useState<string[]>([]);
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
    setTyped(added.map(c => c.value));
    try { setResults(await sendInvites(added.map(c => (c.kind === 'email' ? { email: c.value } : { phone: c.value })), context ? (context.kind === 'match' ? { matchId: context.target } : { roomId: context.target, kind: context.kind }) : {})); setAdded([]); refresh(); } catch (e) { setError(e); } finally { setBusy(false); }
  };

  if (summary.isLoading) return <Loading />;
  if (unavailable) return <Muted>{tr('Invites are not available yet. Check back soon.')}</Muted>;
  return (
    <>
      <View style={styles.hero}>
        <Text style={styles.big}>{s?.pointsEarned ?? 0}</Text>
        <Text style={styles.sub}>{tr('points earned from invites')}</Text>
        <View style={styles.row}>
          <Text style={styles.stat}><Text style={styles.n}>{s?.joined ?? 0}</Text> {tr('joined')}</Text>
          <Text style={styles.stat}><Text style={styles.n}>{s?.pending ?? 0}</Text> {tr('waiting')}</Text>
          {s?.remainingToday != null ? <Text style={styles.stat}><Text style={styles.n}>{s.remainingToday}</Text> {tr('left today')}</Text> : null}
        </View>
        {worth(s) ? <Text style={styles.fine}>{tr('You earn')} {worth(s)} {tr('for each friend who joins. Real people only: each number counts once.')}</Text> : null}
      </View>

      {s?.link ? (
        <View style={styles.card}>
          <Heading>{tr('Share your link')}</Heading>
          <Text style={styles.link} selectable>{s.link}</Text>
          {s.code ? <Muted>{tr('Your code:')} {s.code}</Muted> : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }}><Button label={copied ? 'COPIED' : 'COPY LINK'} secondary onPress={() => { Clipboard.setStringAsync(s.link).then(() => setCopied(true)).catch(() => undefined); }} /></View>
            <View style={{ flex: 1 }}><Button label={tr('SHARE')} onPress={() => { Share.share({ message: `Join me on Immerzap: ${s.link}`, url: s.link }).catch(() => undefined); }} /></View>
          </View>
          <ShareChannels link={{ url: s.link, text: `Join me on Immerzap: ${s.link}`, title: 'Join me on Immerzap' }} />
        </View>
      ) : null}

      {s?.link ? <ContactsInvite link={s.link} context={context ? (context.kind === 'match' ? { matchId: context.target } : { roomId: context.target, kind: context.kind }) : undefined} /> : null}

      <View style={styles.card}>
        <Heading>{tr('Invite by email or phone')}</Heading>
        <Muted>{tr('They do not need an account')}{context ? `, and the link takes them to ${FOR[context.kind] ?? 'it'}` : ''}{tr('. Add as many as you like, with the country code for numbers.')}</Muted>
        <Field label={tr('Email or mobile number')} value={text} onChangeText={setText} autoCapitalize="none" keyboardType="email-address" onSubmitEditing={add} />
        <Button secondary label={tr('ADD')} disabled={!text.trim()} onPress={add} />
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
        {results.map(r => (
          <View key={r.to} style={{ gap: spacing.s }}>
            <Text style={[styles.result, r.status === 'sent' ? { color: colors.win } : null]}>{typed.find(t => maskContact(t) === maskContact(r.to) || t === r.to) ?? maskContact(r.to)}: {r.status === 'already_member' && r.person ? `Already on Immerzap as ${r.person.displayName ?? (r.person.handle ? `@${r.person.handle}` : 'a fan')}` : SAYS[r.status] ?? r.status}</Text>
            {/* The profile has follow and message; the server only names people who allow it. */}
            {r.status === 'already_member' && r.person ? <Button secondary label={tr('VIEW PROFILE AND FOLLOW')} onPress={() => go(`/people/${encodeURIComponent(r.person!.userId)}`)} /> : null}
            {/* A challenge is a question about a match, so it is offered only when this screen was opened for one. */}
            {r.status === 'already_member' && r.person && context?.kind === 'match' ? <Button label={tr('CHALLENGE THEM')} onPress={() => go(`/predict/create?matchId=${encodeURIComponent(context.target)}&invite=${encodeURIComponent(r.person!.userId)}&inviteName=${encodeURIComponent(r.person!.displayName ?? (r.person!.handle ? `@${r.person!.handle}` : ''))}`)} /> : null}
          </View>
        ))}
      </View>

      {list.data?.length ? (
        <View style={styles.card}>
          <Heading>{tr('Your invites')}</Heading>
          <Windowed items={list.data} noun="invites" gap={spacing.m} render={i => {
            const st = STATUS[i.status] ?? { label: i.status, color: colors.textMuted };
            return (
              <View key={i.inviteId} style={styles.invite}>
                <Text style={styles.to}>{i.to.includes('*') ? i.to : maskContact(i.to)}</Text>
                <Text style={[styles.state, { color: st.color }]}>{st.label}{i.status === 'joined' && i.points ? `  +${i.points}` : ''}</Text>
              </View>
            );
          }} />
        </View>
      ) : null}
    </>
  );
}

export default function InviteScreen() {
  return (
    <Screen title={tr('Invite friends')} wide={720}>
      <SignedIn why={tr('Sign in to invite friends and earn points.')}><Body /></SignedIn>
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
