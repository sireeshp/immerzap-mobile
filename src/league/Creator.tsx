/** The creator side of leagues: accepting an invite, the dashboard, and the league's look. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '@/api/http';
import { Button, Field, go, Heading, Loading, money, Muted, Problem } from '@/components/ui';
import { useSession } from '@/state/session';
import { colors, radius, sizes, spacing, typography } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

// ───────────────────────────── invite ─────────────────────────────

interface Invite { name?: string; code: string; sharePercent: number; title: string; terms: string[] }

/** Plain words for what can go wrong with an invite link. */
export function inviteProblem(e: unknown): string {
  const status = e instanceof ApiError ? e.status : 0;
  if (status === 404) return tr('This invite link has already been used, or it was withdrawn.');
  if (status === 410) return tr('This invite link has expired. Ask for a new one.');
  if (status === 409) return tr('That creator code was taken in the meantime. Ask for a new invite.');
  return e instanceof Error ? e.message : tr('Something went wrong. Try again.');
}

export function InviteView({ token }: { token: string }) {
  const { signedIn } = useSession();
  const client = useQueryClient();
  const invite = useQuery({ queryKey: ['creator-invite', token], retry: false, queryFn: () => api<Invite>(`/creator/invites/${encodeURIComponent(token)}`) });
  const accept = useMutation({
    mutationFn: () => api<{ code: { code: string }; link: string }>(`/creator/invites/${encodeURIComponent(token)}/accept`, { method: 'POST' }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['creator-hub'] }); client.invalidateQueries({ queryKey: ['my-league'] }); },
  });
  if (invite.isLoading) return <Loading />;
  if (invite.error || !invite.data) return <View style={styles.box}><Text style={styles.name}>{inviteProblem(invite.error)}</Text></View>;
  const i = invite.data;
  if (accept.data) {
    return (
      <View style={styles.box}>
        <Text style={styles.title}>{tr('You are a creator')}</Text>
        <Muted>{`${tr('Your code is')} ${accept.data.code.code}. ${tr('Fans who join through your link play in your league.')}`}</Muted>
        <Button label={tr('OPEN YOUR DASHBOARD')} onPress={() => go('/creator')} />
        <Button secondary label={tr('SEE YOUR LEAGUE')} onPress={() => go('/league')} />
      </View>
    );
  }
  return (
    <>
      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('CREATOR INVITE')}</Text>
        <Text style={styles.title}>{i.title}</Text>
        {i.name ? <Muted>{`${tr('For')} ${i.name}`}</Muted> : null}
        <Text style={styles.code}>{i.code}</Text>
        <Muted>{`${tr('Your code')} · ${i.sharePercent}% ${tr('share')}`}</Muted>
      </View>
      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('THE TERMS')}</Text>
        {i.terms.map(t => <Text key={t} style={styles.line}>{`•  ${t}`}</Text>)}
      </View>
      {signedIn ? (
        <>
          <Problem error={accept.error ? new Error(inviteProblem(accept.error)) : null} />
          <Button label={tr('ACCEPT AND BECOME A CREATOR')} busy={accept.isPending} onPress={() => accept.mutate()} />
        </>
      ) : (
        <>
          <Muted>{tr('Sign in first, then accept. The invite stays here.')}</Muted>
          <Button label={tr('SIGN IN TO ACCEPT')} onPress={() => go(`/sign-in?next=${encodeURIComponent(`/creator/invite/${token}`)}`)} />
        </>
      )}
    </>
  );
}

// ───────────────────────────── dashboard ─────────────────────────────

interface Sponsor { name: string; logoUrl?: string | null; url?: string | null; status?: 'pending' | 'approved' | 'rejected'; reason?: string | null }
interface Look { title?: string | null; tagline?: string | null; accent?: string | null; bannerUrl?: string | null; sponsor?: Sponsor | null }
interface Way { id: string; title: string; status: 'live' | 'planned'; how: string }
interface Hub {
  isCreator: boolean; code?: string; active?: boolean; sharePercent?: number; link?: string;
  members?: number; newThisWeek?: number; payers?: number; sales?: number; look?: Look;
  balance?: { pendingMinor: number; availableMinor: number; requestedMinor: number; paidMinor: number; currency: string; minPayoutMinor: number };
  earnedByPurposeMinor?: Record<string, number>; ways: Way[]; rules: string[]; share?: { message: string };
}
export const useCreatorHub = () => {
  const { signedIn } = useSession();
  return useQuery({ queryKey: ['creator-hub'], enabled: signedIn, retry: false, queryFn: () => api<Hub>('/me/creator') });
};

const nice = (k: string) => k.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

function Stat({ label, value }: { label: string; value: string | number }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.note}>{label}</Text></View>;
}

function Ways({ ways }: { ways: Way[] }) {
  return (
    <>
      <Heading>{tr('Ways to earn')}</Heading>
      {ways.map(w => (
        <View key={w.id} style={[styles.box, w.status !== 'live' && { opacity: 0.55 }]}>
          <Text style={styles.name}>{w.title}</Text>
          {w.status === 'live' ? <Text style={styles.note}>{w.how}</Text> : <Text style={styles.tag}>{tr('COMING SOON')}</Text>}
        </View>
      ))}
    </>
  );
}

function Rules({ rules }: { rules: string[] }) {
  return (
    <View style={styles.box}>
      <Text style={styles.eyebrow}>{tr('CREATOR RULES')}</Text>
      {rules.map(r => <Text key={r} style={styles.line}>{`•  ${r}`}</Text>)}
    </View>
  );
}

export function Dashboard() {
  const hub = useCreatorHub();
  const client = useQueryClient();
  const [copied, setCopied] = useState(false);
  const form = useQuery({ queryKey: ['creator-application'], retry: false, queryFn: () => api<{ status: string; reason?: string | null; eligible: boolean; fields: { key: string; type?: string; label: string; required?: boolean }[] }>('/creator/application') });
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const apply = useMutation({
    mutationFn: () => api('/creator/application', { method: 'POST', body: { answers } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['creator-application'] }); client.invalidateQueries({ queryKey: ['creator-hub'] }); },
  });
  const fields = form.data?.fields ?? [];
  const missing = fields.some(f => f.required && !(answers[f.key] ?? '').trim());
  const pending = form.data?.status === 'pending' || apply.isSuccess;
  if (hub.isLoading) return <Loading />;
  const h = hub.data;
  if (!h) return <Problem error={hub.error} />;
  if (!h.isCreator) {
    return (
      <>
        <View style={styles.box}>
          <Text style={styles.title}>{tr('Become a creator')}</Text>
          <Muted>{tr('Get your own code and a free league. Fans who join through your link play against you, and you earn a share of what they buy.')}</Muted>
          {pending ? <Text style={styles.note}>{tr('Thanks. We have your application and will be in touch.')}</Text> : (
            <>
              {form.data?.status === 'rejected' && form.data.reason ? <Muted>{form.data.reason}</Muted> : null}
              {fields.map(f => (
                <Field key={f.key} label={`${f.label}${f.required ? ' *' : ''}`} value={answers[f.key] ?? ''} multiline={f.type === 'textarea'}
                  onChangeText={t => setAnswers(a => ({ ...a, [f.key]: t }))} />
              ))}
              <Problem error={form.error ?? apply.error} />
              <Button label={tr('APPLY')} busy={apply.isPending} disabled={missing || !fields.length} onPress={() => apply.mutate()} />
            </>
          )}
        </View>
        <Ways ways={h.ways} />
        <Rules rules={h.rules} />
      </>
    );
  }
  const link = h.link ?? '';
  const message = h.share?.message ?? `${tr('Join my league on Immerzap')}: ${link}`;
  const b = h.balance;
  const cur = b?.currency;
  const sp = h.look?.sponsor;
  const purposes = Object.entries(h.earnedByPurposeMinor ?? {});
  return (
    <>
      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('YOUR CREATOR CODE')}</Text>
        <Text style={styles.code}>{h.code}</Text>
        <Muted>{`${tr('You earn')} ${h.sharePercent}% ${tr('of what your league buys')}${h.active === false ? ` · ${tr('paused')}` : ''}`}</Muted>
        <Text style={styles.note} selectable>{link}</Text>
        <Button label={copied ? tr('COPIED') : tr('COPY LINK')} onPress={async () => { await Clipboard.setStringAsync(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }} />
        <Button secondary label={tr('SHARE')} onPress={() => Share.share({ message, url: link }).catch(() => undefined)} />
      </View>

      <View style={styles.stats}>
        <Stat label={tr('Members')} value={h.members ?? 0} />
        <Stat label={tr('New this week')} value={h.newThisWeek ?? 0} />
        <Stat label={tr('Paying')} value={h.payers ?? 0} />
        <Stat label={tr('Sales')} value={h.sales ?? 0} />
      </View>

      {b ? (
        <View style={styles.box}>
          <Text style={styles.eyebrow}>{tr('YOUR BALANCE')}</Text>
          <View style={styles.stats}>
            <Stat label={tr('Ready')} value={money(b.availableMinor, cur)} />
            <Stat label={tr('Waiting')} value={money(b.pendingMinor, cur)} />
            <Stat label={tr('Requested')} value={money(b.requestedMinor, cur)} />
            <Stat label={tr('Paid')} value={money(b.paidMinor, cur)} />
          </View>
          <Muted>{`${tr('The smallest payout is')} ${money(b.minPayoutMinor, cur)}. ${tr('Payouts need an identity check.')}`}</Muted>
          <Button secondary label={tr('EARNINGS AND PAYOUT')} onPress={() => go('/creator/earnings')} />
        </View>
      ) : null}

      {purposes.length ? (
        <View style={styles.box}>
          <Text style={styles.eyebrow}>{tr('WHAT YOU EARNED FROM')}</Text>
          {purposes.map(([k, v]) => <View key={k} style={styles.row}><Text style={styles.line}>{nice(k)}</Text><Text style={styles.value}>{money(v, cur)}</Text></View>)}
        </View>
      ) : null}

      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('YOUR LEAGUE')}</Text>
        <Text style={styles.name}>{h.look?.title ?? `${tr('League')} ${h.code}`}</Text>
        {h.look?.tagline ? <Muted>{h.look.tagline}</Muted> : null}
        {sp?.status === 'pending' ? <Text style={styles.note}>{`${sp.name}: ${tr('waiting for our review. It is not shown yet.')}`}</Text> : null}
        {sp?.status === 'rejected' ? <Text style={styles.note}>{`${sp.name}: ${tr('not approved')}${sp.reason ? ` · ${sp.reason}` : ''}`}</Text> : null}
        <Button secondary label={tr('EDIT LOOK AND SPONSOR')} onPress={() => go('/creator/look')} />
        <Button secondary label={tr('OPEN YOUR LEAGUE')} onPress={() => go('/league')} />
      </View>

      <Ways ways={h.ways} />
      <Rules rules={h.rules} />
    </>
  );
}

// ───────────────────────────── look editor ─────────────────────────────

const HEX = /^#[0-9a-fA-F]{6}$/;
const HTTPS = /^https:\/\/\S+$/;

/** What is wrong with the form, in plain words. Empty means it can be saved. */
export function lookProblem(f: { accent: string; bannerUrl: string; sponsorName: string; sponsorLogo: string; sponsorUrl: string }): string {
  if (f.accent && !HEX.test(f.accent)) return tr('The colour must look like #1A2B3C.');
  if (f.bannerUrl && !HTTPS.test(f.bannerUrl)) return tr('The banner link must start with https://');
  if (f.sponsorLogo && !HTTPS.test(f.sponsorLogo)) return tr('The sponsor logo link must start with https://');
  if (f.sponsorUrl && !HTTPS.test(f.sponsorUrl)) return tr('The sponsor link must start with https://');
  if ((f.sponsorLogo || f.sponsorUrl) && !f.sponsorName.trim()) return tr('Give the sponsor a name.');
  return '';
}

export function LookEditor() {
  const hub = useCreatorHub();
  const client = useQueryClient();
  const look = hub.data?.look;
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [accent, setAccent] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorLogo, setSponsorLogo] = useState('');
  const [sponsorUrl, setSponsorUrl] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!look) return;
    setTitle(look.title ?? ''); setTagline(look.tagline ?? ''); setAccent(look.accent ?? ''); setBannerUrl(look.bannerUrl ?? '');
    setSponsorName(look.sponsor?.name ?? ''); setSponsorLogo(look.sponsor?.logoUrl ?? ''); setSponsorUrl(look.sponsor?.url ?? '');
  }, [hub.dataUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const bad = lookProblem({ accent: accent.trim(), bannerUrl: bannerUrl.trim(), sponsorName, sponsorLogo: sponsorLogo.trim(), sponsorUrl: sponsorUrl.trim() });
  const save = useMutation({
    mutationFn: (removeSponsor: boolean) => api('/me/league/profile', {
      method: 'PUT',
      body: {
        title: title.trim() || undefined, tagline: tagline.trim(), ...(accent.trim() ? { accent: accent.trim() } : {}), bannerUrl: bannerUrl.trim() || undefined,
        ...(removeSponsor ? { removeSponsor: true } : sponsorName.trim() ? { sponsor: { name: sponsorName.trim(), ...(sponsorLogo.trim() ? { logoUrl: sponsorLogo.trim() } : {}), ...(sponsorUrl.trim() ? { url: sponsorUrl.trim() } : {}) } } : {}),
      },
    }),
    onSuccess: () => { setSaved(true); client.invalidateQueries({ queryKey: ['creator-hub'] }); client.invalidateQueries({ queryKey: ['league'] }); client.invalidateQueries({ queryKey: ['my-league'] }); },
  });
  if (hub.isLoading) return <Loading />;
  if (!hub.data?.isCreator) return <><Problem error={hub.error} /><Muted>{tr('Only creators can change a league’s look.')}</Muted><Button secondary label={tr('BECOME A CREATOR')} onPress={() => go('/creator')} /></>;
  const sp = look?.sponsor;
  return (
    <>
      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('LOOK')}</Text>
        <Field label={tr('League name')} value={title} onChangeText={v => { setTitle(v); setSaved(false); }} maxLength={60} />
        <Field label={tr('Tagline')} value={tagline} onChangeText={v => { setTagline(v); setSaved(false); }} maxLength={120} />
        <Field label={tr('Colour (for example #3B82F6)')} value={accent} onChangeText={v => { setAccent(v); setSaved(false); }} autoCapitalize="none" maxLength={7} />
        {HEX.test(accent.trim()) ? <View style={[styles.swatch, { backgroundColor: accent.trim() }]} /> : null}
        <Field label={tr('Banner picture link (https)')} value={bannerUrl} onChangeText={v => { setBannerUrl(v); setSaved(false); }} autoCapitalize="none" keyboardType="url" />
      </View>
      <View style={styles.box}>
        <Text style={styles.eyebrow}>{tr('SPONSOR')}</Text>
        <Muted>{tr('A sponsor is shown only after we approve it, and always with a Sponsored label. No betting, real-money fantasy or casino sponsors.')}</Muted>
        {sp?.status === 'pending' ? <Text style={styles.note}>{tr('Waiting for our review. It is not shown yet.')}</Text> : null}
        {sp?.status === 'approved' ? <Text style={styles.note}>{tr('Approved and shown, labelled Sponsored.')}</Text> : null}
        {sp?.status === 'rejected' ? <Text style={styles.note}>{`${tr('Not approved')}${sp.reason ? `: ${sp.reason}` : ''}`}</Text> : null}
        <Field label={tr('Sponsor name')} value={sponsorName} onChangeText={v => { setSponsorName(v); setSaved(false); }} maxLength={60} />
        <Field label={tr('Sponsor logo link (https)')} value={sponsorLogo} onChangeText={v => { setSponsorLogo(v); setSaved(false); }} autoCapitalize="none" keyboardType="url" />
        <Field label={tr('Sponsor website (https)')} value={sponsorUrl} onChangeText={v => { setSponsorUrl(v); setSaved(false); }} autoCapitalize="none" keyboardType="url" />
        {sp ? <Button secondary label={tr('REMOVE SPONSOR')} busy={save.isPending} onPress={() => save.mutate(true)} /> : null}
      </View>
      {bad ? <Text style={styles.note}>{bad}</Text> : null}
      <Problem error={save.error} />
      {saved ? <Text style={styles.note}>{tr('Saved.')}</Text> : null}
      <Button label={tr('SAVE')} busy={save.isPending} disabled={!!bad} onPress={() => save.mutate(false)} />
      <Button secondary label={tr('BACK TO DASHBOARD')} onPress={() => go('/creator')} />
    </>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.l, gap: spacing.s },
  eyebrow: { color: colors.textDim, fontSize: sizes.xs, ...typography.eyebrow },
  title: { color: colors.text, fontSize: sizes.l, ...typography.display },
  name: { color: colors.text, fontSize: sizes.m, fontWeight: '700' },
  code: { color: colors.text, fontSize: sizes.xl, fontWeight: '800' },
  note: { color: colors.textMuted, fontSize: sizes.s },
  line: { color: colors.text, fontSize: sizes.s, flexShrink: 1 },
  tag: { color: colors.brand, fontSize: 10, fontWeight: '800' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  stat: { flexGrow: 1, flexBasis: 120, backgroundColor: colors.ink, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.m },
  statValue: { color: colors.text, fontSize: sizes.l, fontWeight: '800' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.m },
  value: { color: colors.text, fontSize: sizes.s, fontWeight: '700' },
  swatch: { height: 24, borderRadius: radius.sm },
});
