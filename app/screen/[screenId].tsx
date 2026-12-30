/** Any server screen the app has no screen of its own for: its title, then each module's list from its `dataUrl`. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteParams } from '@/components/sheetContext';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { useGate } from '@/api/gate';
import { api } from '@/api/http';
import { pathForScreen, SCREEN_ROUTES } from '@/api/menu';
import { Redirect } from 'expo-router';
import { useScreens, type ScreenModule } from '@/api/screens';
import { Button, Card, Chip, Empty, go, Heading, leave, Loading, Muted, Problem, Screen, SignedIn, Windowed, Wrap } from '@/components/ui';
import { FEATURES } from '@/features/registry';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

type Row = Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined);
const human = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/[_-]+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
const TITLE_KEYS = ['title', 'name', 'label', 'displayName', 'display_name', 'headline', 'brand', 'code', 'text'];
const DETAIL_KEYS = ['subtitle', 'description', 'detail', 'blurb', 'status', 'league', 'summary'];
const HIDE = /(^|_)(id|ids|url|urls|uri|token|key|at|seq|rev)$|Id$|Url$|At$/;
const isPlain = (v: unknown) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const titleOf = (r: Row) => TITLE_KEYS.map(k => text(r[k])).find(Boolean) ?? Object.entries(r).filter(([k, v]) => !HIDE.test(k) && typeof v === 'string').map(([, v]) => String(v))[0];
/** The first facts on a row, as plain words ("Accuracy percent: 50"), so a card says what it holds. */
const factsOf = (r: Row, used: string[]) => Object.entries(r).filter(([k, v]) => !used.includes(k) && !HIDE.test(k) && isPlain(v) && String(v).length < 60).slice(0, 4).map(([k, v]) => `${human(k)}: ${v === true ? 'Yes' : v === false ? 'No' : v}`);
const detailOf = (r: Row) => {
  const given = DETAIL_KEYS.map(k => text(r[k])).find(Boolean);
  const used = [...TITLE_KEYS, ...DETAIL_KEYS];
  return [given, ...factsOf(r, used)].filter(Boolean).join(' · ') || null;
};

/** Rows from whatever the server sent: a list of records, a list of plain words, or a single record (shown as one card of facts). */
function rowsOf(data: unknown): Row[] {
  if (Array.isArray(data)) return data.map(x => (isPlain(x) ? { title: String(x) } : (x as Row))).filter(r => r && typeof r === 'object');
  const o = (data ?? {}) as Row;
  const list = Object.values(o).find(v => Array.isArray(v) && v.length && typeof v[0] === 'object');
  if (list) return list as Row[];
  const scalars = Object.entries(o).filter(([k, v]) => !HIDE.test(k) && isPlain(v));
  return scalars.length ? [Object.fromEntries(scalars)] : [];
}

/** Where a row leads, from what the server put on it: another server screen, a match, or a web page. A row with none is only read. */
function openRow(r: Row): (() => void) | undefined {
  const a = (r.action ?? {}) as Row;
  const screenId = text(a.screenId) ?? text(r.screenId);
  if (screenId) return () => go(pathForScreen(screenId));
  const matchId = text(r.matchId) ?? text(r.match_id);
  if (matchId) return () => go(`/match/${encodeURIComponent(matchId)}`);
  const url = text(a.url) ?? text(r.url) ?? text(r.ctaUrl);
  if (url?.startsWith('https://')) return () => { WebBrowser.openBrowserAsync(url).catch(() => undefined); };
  return undefined;
}

/** A button the server put on a row: `action` or `actions[]` of type Call (an API call) or OpenScreen. */
function RowActions({ r, after }: { r: Row; after: () => void }) {
  const client = useQueryClient();
  const list = [r.action, ...(Array.isArray(r.actions) ? r.actions : [])].filter((x): x is Row => !!x && typeof x === 'object');
  const calls = list.filter(a => a.type === 'Call' && text(a.route));
  const run = useMutation({
    mutationFn: (a: Row) => api(String(a.route), { method: (text(a.method) ?? 'POST') as 'POST', body: (a.body as object | undefined) ?? {} }),
    onSuccess: () => { client.invalidateQueries(); after(); },
  });
  if (!calls.length) return null;
  return (
    <>
      <Wrap>{calls.map((a, i) => <Button key={i} secondary={i > 0} label={(text(a.label) ?? 'DO IT').toUpperCase()} busy={run.isPending} onPress={() => run.mutate(a)} />)}</Wrap>
      <Problem error={run.error} />
    </>
  );
}

function ModuleList({ module, empty, matchId }: { module: ScreenModule; empty?: string; matchId?: string }) {
  const { user } = useSession();
  // `{userId}` and `{matchId}` in a module's address are filled in; a match module opened from a match screen carries its match.
  const url = (module.dataUrl ?? '').replace('{userId}', encodeURIComponent(user?.userId ?? '')).replace('{matchId}', encodeURIComponent(matchId ?? '')).replace('{id}', encodeURIComponent(matchId ?? ''));
  const list = useQuery({ queryKey: ['screen-module', url], queryFn: () => api<unknown>(url), enabled: !!url });
  const rows = rowsOf(list.data).filter(r => titleOf(r) || detailOf(r));
  return (
    <>
      <Heading>{module.type.replace(/_/g, ' ')}</Heading>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {/* A row of actions is buttons; lists and grids are cards, each opening what the server says it leads to. */}
      {module.type === 'ActionRow'
        ? <Wrap>{rows.map((r, i) => <Chip key={text(r.id) ?? i} label={titleOf(r) ?? ''} onPress={openRow(r) ?? (() => undefined)} />)}</Wrap>
        : <Windowed gap={12} items={rows} noun="more" render={(r, i) => <Card key={text(r.id) ?? i} title={titleOf(r) ?? ''} detail={detailOf(r)} onPress={openRow(r)}><RowActions r={r} after={() => list.refetch()} /></Card>} />}
      {list.data && !rows.length ? <Empty>{empty || 'Nothing here yet.'}</Empty> : null}
    </>
  );
}

export default function ServerScreenView() {
  const { screenId, matchId } = useRouteParams<{ screenId: string; matchId?: string }>();
  const screens = useScreens();
  const gate = useGate();
  const screen = screens.data?.find(s => s.screenId === screenId);
  const off = !!screen && (screen.enabled === false || !gate(screen.feature));
  useEffect(() => { if (off) leave(); }, [off]);

  const Own = FEATURES[screenId];
  // A link to /screen/<id> for a screen the app has its own page for (Spend points, Rivalry, ...) goes to that page, not the plain list.
  if (!Own && SCREEN_ROUTES[screenId] && !matchId) return <Redirect href={SCREEN_ROUTES[screenId] as never} />;
  const body = Own ? <Own matchId={matchId ? decodeURIComponent(String(matchId)) : undefined} /> : (
    <>
      {screen?.description ? <Muted>{screen.description}</Muted> : null}
      {screen?.modules.filter(m => m.dataUrl).map((m, i) => <ModuleList key={`${m.type}-${i}`} module={m} empty={screen.emptyMessage} matchId={matchId} />)}
    </>
  );
  return (
    <Screen title={screen?.title ?? ''} screenId={screenId}>
      {screens.isLoading ? <Loading /> : null}
      {screen ? (screen.requiresAuth ? <SignedIn why={tr('Sign in to see this.')}>{body}</SignedIn> : body) : screens.data ? <Empty>{tr('This screen is not available.')}</Empty> : null}
    </Screen>
  );
}
