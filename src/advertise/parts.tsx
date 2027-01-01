/** Advertiser tools: rate card picker, customer lists, offers and the server integration key. The server decides every price and every check. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/api/http';
import { Button, Card, Chip, Field, Heading, Muted, Problem } from '@/components/ui';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export interface Risk { score?: number; level?: string; decision?: string; reasons?: string[] }
export type Pricing = 'cpm' | 'cpc' | 'flat_day';
interface Placement { placement: string; label: string; surface: 'mobile' | 'vr' | 'video'; about?: string; selfServe?: boolean; buyable?: boolean; pricing?: Partial<Record<Pricing, number>> }
interface RateCard { currency?: string; placements: Placement[]; models?: Partial<Record<Pricing, string>>; integration?: { saleFeeBps?: number; redemptionFeeMinor?: number }; responsibility?: string }
const deviceRegion = () => { try { return (Intl.DateTimeFormat().resolvedOptions().locale.split('-')[1] ?? '').toUpperCase() || undefined; } catch { return undefined; } };
const money = (m: number, cur?: string) => `${(m / 100).toFixed(2)}${cur ? ` ${cur}` : ''}`;
const WAY: Record<Pricing, string> = { cpm: 'per 1,000 views', cpc: 'per click', flat_day: 'per day' };

/** Why a campaign or offer was held back, so it can be fixed. */
export const Reasons = ({ risk, show }: { risk?: Risk | null; show: boolean }) => (show && risk?.reasons?.length ? (
  <View style={s.box}>
    <Text style={s.strong}>{tr('What to fix')}</Text>
    {risk.reasons.map((r, i) => <Text key={i} style={s.small}>{`• ${r}`}</Text>)}
  </View>
) : null);

/** "Where your ad runs": phone, web and TV places in one group, headset places in another. Only buyable places can be chosen. */
export function RatePicker({ country, pricing, slots, onPricing, onSlots }: { country?: string; pricing: Pricing; slots: string[]; onPricing: (p: Pricing) => void; onSlots: (s: string[]) => void }) {
  const cc = country || deviceRegion();
  const q = useQuery({ queryKey: ['advertiser', 'rate-card', cc ?? ''], retry: false, queryFn: () => api<RateCard>(`/advertisers/rate-card${cc ? `?country=${encodeURIComponent(cc)}` : ''}`) });
  const d = q.data;
  if (!d?.placements?.length) return null;
  const group = (vr: boolean) => d.placements.filter(p => (p.surface === 'vr') === vr);
  const toggle = (id: string) => onSlots(slots.includes(id) ? slots.filter(x => x !== id) : [...slots, id]);
  const prices = (p: Placement) => (Object.keys(WAY) as Pricing[]).filter(k => (p.pricing?.[k] ?? 0) > 0).map(k => `${money(p.pricing![k]!, d.currency)} ${tr(WAY[k])}`).join(' · ');
  const list = (title: string, items: Placement[], pick: boolean) => (items.length ? (
    <View style={{ gap: spacing.xs }}>
      <Text style={s.strong}>{title}</Text>
      {items.map(p => (
        <View key={p.placement} style={[s.place, !p.buyable && { opacity: 0.5 }]}>
          {pick ? <Chip label={p.label} on={slots.includes(p.placement)} disabled={!p.buyable} onPress={() => toggle(p.placement)} /> : <Text style={s.strong}>{p.label}</Text>}
          {p.about ? <Text style={s.small}>{p.about}</Text> : null}
          <Text style={s.small}>{prices(p) || tr('Not sold yet')}</Text>
        </View>
      ))}
    </View>
  ) : null);
  return (
    <View style={{ gap: spacing.s }}>
      <Heading>{tr('Where your ad runs')}</Heading>
      {list(tr('Phone, web and TV'), group(false), false)}
      {list(tr('Headset (VR): pick the places you want'), group(true), true)}
      <Text style={s.strong}>{tr('How you pay')}</Text>
      <View style={s.wrap}>{(Object.keys(WAY) as Pricing[]).map(k => <Chip key={k} label={tr(WAY[k])} on={pricing === k} onPress={() => onPricing(k)} />)}</View>
      {d.models?.[pricing] ? <Text style={s.small}>{d.models[pricing]}</Text> : null}
    </View>
  );
}

/** Emails, phone numbers and SHA-256 hashes found in any cell of a CSV or pasted text; anything else (headers, names) is ignored. */
export function identifiersIn(text: string, dial = ''): string[] {
  const ok = (x: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x) || /^[a-f0-9]{64}$/i.test(x) || /^\+?[0-9][0-9 ()-]{6,18}[0-9]$/.test(x);
  const code = dial.replace(/\D/g, '');
  const fix = (x: string) => {
    if (x.includes('@') || /^[a-f0-9]{64}$/i.test(x)) return x;
    const intl = x.startsWith('+') || x.startsWith('00');
    const d = x.replace(/\D/g, '').replace(/^00/, '');
    return intl || !code ? d : `${code}${d.replace(/^0+/, '')}`;
  };
  return [...new Set(text.split(/[\n\r,;\t"]+/).map(x => x.trim()).filter(ok).map(fix))];
}
interface Audience { id?: string; listId?: string; name: string; size?: number; count?: number; members?: number }
/** "Do not show to these customers": pick lists on a campaign, plus "only signed-in people". */
export function AudiencePick({ ids, signedOnly, onIds, onSigned }: { ids: string[]; signedOnly: boolean; onIds: (x: string[]) => void; onSigned: (v: boolean) => void }) {
  const q = useQuery({ queryKey: ['advertiser', 'audiences'], retry: false, queryFn: () => api<{ items: Audience[] }>('/advertisers/audiences') });
  const items = q.data?.items ?? [];
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={s.strong}>{tr('Do not show to these customers')}</Text>
      {items.length ? <View style={s.wrap}>{items.map(a => <Chip key={a.id ?? a.listId} label={a.name} on={ids.includes((a.id ?? a.listId)!)} onPress={() => { const k = (a.id ?? a.listId)!; onIds(ids.includes(k) ? ids.filter(x => x !== k) : [...ids, k]); }} />)}</View> : <Text style={s.small}>{tr('No customer lists yet. Add one under Customer lists.')}</Text>}
      <Chip label={tr('Only show to signed-in people')} on={signedOnly} onPress={() => onSigned(!signedOnly)} />
      <Text style={s.small}>{tr('Guests cannot be matched to a list, so turn this on to keep the ad from people we cannot check.')}</Text>
    </View>
  );
}

function ListRow({ a }: { a: Audience }) {
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [dial, setDial] = useState('');
  type Counts = { added: number; duplicates: number; invalid: number };
  const send = async (all: string[]): Promise<Counts> => {
    const t: Counts = { added: 0, duplicates: 0, invalid: 0 };
    for (let i = 0; i < all.length; i += 5000) {
      const r = await api<Partial<Counts>>(`/advertisers/audiences/${a.id ?? a.listId}/members`, { body: { identifiers: all.slice(i, i + 5000) } });
      t.added += r.added ?? 0; t.duplicates += r.duplicates ?? 0; t.invalid += r.invalid ?? 0;
    }
    return t;
  };
  const done = (t: Counts | null) => { if (!t) return; setText(''); setNote(`${t.added.toLocaleString()} ${tr('added')} · ${t.duplicates.toLocaleString()} ${tr('already there')} · ${t.invalid.toLocaleString()} ${tr('not recognised')}`); client.invalidateQueries({ queryKey: ['advertiser', 'audiences'] }); };
  const add = useMutation({ mutationFn: () => send(identifiersIn(text, dial)), onSuccess: done });
  const upload = useMutation({
    mutationFn: async () => {
      const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel'], copyToCacheDirectory: true });
      if (r.canceled || !r.assets?.[0]) return null;
      const body = await (await fetch(r.assets[0].uri)).text();
      const all = identifiersIn(body, dial);
      if (!all.length) throw new Error(tr('No emails or phone numbers found in that file.'));
      return send(all);
    },
    onSuccess: done,
  });
  const del = useMutation({ mutationFn: () => api(`/advertisers/audiences/${a.id}`, { method: 'DELETE' }), onSuccess: () => client.invalidateQueries({ queryKey: ['advertiser', 'audiences'] }) });
  const size = a.size ?? a.count ?? a.members;
  return (
    <Card title={a.name} detail={size != null ? `${size.toLocaleString()} ${tr('saved')}` : undefined}>
      <Field label={tr('Country code for numbers without one (for example +44)')} value={dial} onChangeText={setDial} keyboardType="phone-pad" />
      <Text style={s.small}>{tr('Phone numbers need their country code to match anyone. Emails need nothing extra.')}</Text>
      <Field label={tr('Paste emails or phone numbers (from a CSV too)')} value={text} onChangeText={setText} multiline autoCapitalize="none" />
      <Problem error={add.error ?? upload.error ?? del.error} />
      {note ? <Muted>{note}</Muted> : null}
      <Button label={tr('UPLOAD A CSV FILE')} busy={upload.isPending} onPress={() => upload.mutate()} />
      <Button secondary label={tr('ADD PASTED ROWS')} busy={add.isPending} disabled={!identifiersIn(text, dial).length} onPress={() => add.mutate()} />
      <Button secondary label={tr('DELETE LIST')} busy={del.isPending} onPress={() => del.mutate()} />
    </Card>
  );
}

export function CustomerLists() {
  const client = useQueryClient();
  const [name, setName] = useState('');
  const q = useQuery({ queryKey: ['advertiser', 'audiences'], retry: false, queryFn: () => api<{ items: Audience[] }>('/advertisers/audiences') });
  const create = useMutation({ mutationFn: () => api('/advertisers/audiences', { body: { name: name.trim() } }), onSuccess: () => { setName(''); client.invalidateQueries({ queryKey: ['advertiser', 'audiences'] }); } });
  return (
    <View style={{ gap: spacing.m }}>
      <Heading>{tr('Customer lists')}</Heading>
      <Muted>{tr('Keep your ads from people who already buy from you. We keep only scrambled hashes, and we never tell you who matched. Guests cannot be matched.')}</Muted>
      {(q.data?.items ?? []).map(a => <ListRow key={a.id ?? a.listId} a={a} />)}
      <Field label={tr('New list name')} value={name} onChangeText={setName} maxLength={60} />
      <Problem error={create.error} />
      <Button secondary label={tr('CREATE LIST')} busy={create.isPending} disabled={!name.trim()} onPress={() => create.mutate()} />
    </View>
  );
}

interface Offer { offerId: string; title: string; status?: string; rejectReason?: string | null; costPoints?: number; costShields?: number; risk?: Risk | null; redeemed?: number }
interface Item { itemId: string; label: string; group?: string; kind?: string; detail?: string; canSpend?: boolean }
export function Offers({ country }: { country?: string }) {
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ title: '', description: '', countries: country ?? '', discountText: '', code: '', costPoints: '0', costShields: '0', merchantUrl: '', terms: '' });
  const [mode, setMode] = useState<'shared' | 'pool' | 'generated'>('shared');
  const [confirms, setConfirms] = useState(false);
  const [item, setItem] = useState('');
  const [spend, setSpend] = useState('');
  const items = useQuery({ queryKey: ['advertiser', 'offer-items'], retry: false, queryFn: () => api<{ items: Item[] }>('/advertisers/offers/items') });
  const q = useQuery({ queryKey: ['advertiser', 'offers'], retry: false, queryFn: () => api<{ items: Offer[] }>('/advertisers/offers') });
  const save = useMutation({
    mutationFn: () => api('/advertisers/offers', { body: { title: f.title, description: f.description, countries: f.countries.split(',').map(x => x.trim().toUpperCase()).filter(Boolean), discountText: f.discountText, code: mode === 'shared' ? f.code : '', codeMode: mode, confirmsUse: mode === 'generated' && confirms, costPoints: parseInt(f.costPoints, 10) || 0, costShields: Math.min(3, parseInt(f.costShields, 10) || 0), merchantUrl: f.merchantUrl, terms: f.terms, requiresItem: item, costItem: spend } }),
    onSuccess: () => { setAdding(false); client.invalidateQueries({ queryKey: ['advertiser', 'offers'] }); },
  });
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return (
    <View style={{ gap: spacing.m }}>
      <Heading>{tr('Offers for fans')}</Heading>
      <Muted>{tr('Give fans a code or deal for Play Points or streak shields. Points have no cash value.')}</Muted>
      {(q.data?.items ?? []).map(o => (
        <Card key={o.offerId} title={`${o.title} · ${tr((o.status ?? 'pending').toUpperCase())}`} detail={[o.costPoints ? `${o.costPoints.toLocaleString()} ${tr('Points')}` : '', o.costShields ? `${o.costShields} ${tr('shields')}` : '', o.redeemed ? `${o.redeemed} ${tr('used')}` : ''].filter(Boolean).join(' · ')}>
          {o.rejectReason ? <Muted>{`${tr('Not approved')}: ${o.rejectReason}`}</Muted> : null}
          <Reasons risk={o.risk} show={o.status !== 'approved'} />
        </Card>
      ))}
      {adding ? (
        <View style={s.box}>
          <Field label={tr('Offer title')} value={f.title} onChangeText={set('title')} />
          <Field label={tr('Description')} value={f.description} onChangeText={set('description')} multiline />
          <Field label={tr('Countries (codes, EU, GCC or ALL)')} value={f.countries} onChangeText={set('countries')} autoCapitalize="characters" />
          <Field label={tr('Discount text')} value={f.discountText} onChangeText={set('discountText')} />
          <View style={s.wrap}>{(['shared', 'pool', 'generated'] as const).map(m => <Chip key={m} label={tr(m === 'shared' ? 'One shared code' : m === 'pool' ? 'Codes you upload' : 'Code for each person')} on={mode === m} onPress={() => setMode(m)} />)}</View>
          {mode === 'shared' ? <Field label={tr('Code')} value={f.code} onChangeText={set('code')} autoCapitalize="characters" /> : null}
          {mode === 'generated' ? <><Chip label={tr('I confirm each code was used before Points are kept')} on={confirms} onPress={() => setConfirms(!confirms)} /><Text style={s.small}>{tr('Points or shields are held until you confirm the code was used, and come back after 60 days if not.')}</Text></> : null}
          <Field label={tr('Cost in Play Points')} value={f.costPoints} onChangeText={set('costPoints')} keyboardType="number-pad" />
          <Field label={tr('Cost in shields (0 to 3)')} value={f.costShields} onChangeText={set('costShields')} keyboardType="number-pad" />
          {items.data?.items?.length ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={s.strong}>{tr('Only for people who own')}</Text>
              <View style={s.wrap}><Chip label={tr('Anyone')} on={!item} onPress={() => setItem('')} />{items.data.items.map(i => <Chip key={i.itemId} label={i.label} on={item === i.itemId} onPress={() => setItem(i.itemId)} />)}</View>
              {item ? <Text style={s.small}>{`${items.data.items.find(i => i.itemId === item)?.detail ?? ''} ${tr('They keep the item. It only unlocks this offer.')}`.trim()}</Text> : null}
            </View>
          ) : null}
          {items.data?.items?.some(i => i.canSpend) ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={s.strong}>{tr('They hand over')}</Text>
              <View style={s.wrap}><Chip label={tr('Nothing')} on={!spend} onPress={() => setSpend('')} />{items.data.items.filter(i => i.canSpend).map(i => <Chip key={i.itemId} label={i.label} on={spend === i.itemId} onPress={() => setSpend(i.itemId)} />)}</View>
              {spend ? <Text style={s.small}>{tr('The fan gives up this item when they unlock the offer. If you confirm use, it is held and comes back if the code is not used in time.')}</Text> : null}
            </View>
          ) : null}
          <Field label={tr('Store link')} value={f.merchantUrl} onChangeText={set('merchantUrl')} autoCapitalize="none" keyboardType="url" />
          <Field label={tr('Terms')} value={f.terms} onChangeText={set('terms')} multiline />
          <Problem error={save.error} />
          <Button label={tr('SUBMIT OFFER')} busy={save.isPending} disabled={!f.title.trim() || !f.countries.trim()} onPress={() => save.mutate()} />
        </View>
      ) : <Button secondary label={tr('NEW OFFER')} onPress={() => setAdding(true)} />}
    </View>
  );
}

export function Integration() {
  const [secret, setSecret] = useState<{ partnerId?: string; secret?: string; signingSecret?: string } | null>(null);
  const [copied, setCopied] = useState('');
  const make = useMutation({ mutationFn: (rotate: boolean) => api<{ partnerId?: string; secret?: string; signingSecret?: string }>('/advertisers/integration', { body: rotate ? { rotate: true } : {} }), onSuccess: setSecret });
  const sec = secret?.secret ?? secret?.signingSecret;
  const copy = async (k: string, v: string) => { await Clipboard.setStringAsync(v); setCopied(k); setTimeout(() => setCopied(''), 2000); };
  return (
    <View style={{ gap: spacing.m }}>
      <Heading>{tr('Connect your server')}</Heading>
      <Muted>{tr('Your own server can confirm codes and report sales. You get a partner ID and a signing secret.')}</Muted>
      <Problem error={make.error} />
      {secret ? (
        <View style={s.box}>
          {secret.partnerId ? <Button secondary label={copied === 'id' ? `\u2713 ${tr('COPIED')}` : `${tr('COPY PARTNER ID')} ${secret.partnerId}`} onPress={() => copy('id', secret.partnerId!)} /> : null}
          {sec ? <Button secondary label={copied === 's' ? `\u2713 ${tr('COPIED')}` : tr('COPY SIGNING SECRET')} onPress={() => copy('s', sec)} /> : null}
          <Text style={[s.small, { color: colors.warning }]}>{tr('Save the secret now. We cannot show it again.')}</Text>
        </View>
      ) : null}
      <Button secondary label={tr('GET MY KEYS')} busy={make.isPending && !make.variables} onPress={() => make.mutate(false)} />
      <Button secondary label={tr('MAKE A NEW SECRET')} busy={make.isPending && !!make.variables} onPress={() => make.mutate(true)} />
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.m, gap: spacing.s },
  place: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.m, gap: 2 },
  strong: { color: colors.text, fontSize: sizes.m, fontWeight: '800' },
  small: { color: colors.textMuted, fontSize: sizes.s },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
});
