/** Any server screen the app has no screen of its own for: its title, then each module's list from its `dataUrl`. */
import { useQuery } from '@tanstack/react-query';
import { useRouteParams } from '@/components/sheetContext';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { useGate } from '@/api/gate';
import { api } from '@/api/http';
import { pathForScreen } from '@/api/menu';
import { useScreens, type ScreenModule } from '@/api/screens';
import { Card, Chip, Empty, go, Heading, leave, Loading, Muted, Problem, Screen, SignedIn, Windowed, Wrap } from '@/components/ui';
import { useSession } from '@/state/session';
import { tr } from '@/i18n/tr';

type Row = Record<string, unknown>;
const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : undefined);
const titleOf = (r: Row) => text(r.title) ?? text(r.name) ?? text(r.label) ?? text(r.displayName) ?? text(r.display_name) ?? text(r.code) ?? text(r.id) ?? 'Item';
const detailOf = (r: Row) => text(r.subtitle) ?? text(r.description) ?? text(r.status) ?? text(r.league) ?? null;

function rowsOf(data: unknown): Row[] {
  if (Array.isArray(data)) return data as Row[];
  const o = (data ?? {}) as Row;
  const list = Object.values(o).find(Array.isArray);
  return (list as Row[] | undefined) ?? [];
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

function ModuleList({ module, empty, matchId }: { module: ScreenModule; empty?: string; matchId?: string }) {
  const { user } = useSession();
  // `{userId}` and `{matchId}` in a module's address are filled in; a match module opened from a match screen carries its match.
  const url = (module.dataUrl ?? '').replace('{userId}', encodeURIComponent(user?.userId ?? '')).replace('{matchId}', encodeURIComponent(matchId ?? '')).replace('{id}', encodeURIComponent(matchId ?? ''));
  const list = useQuery({ queryKey: ['screen-module', url], queryFn: () => api<unknown>(url), enabled: !!url });
  const rows = rowsOf(list.data);
  return (
    <>
      <Heading>{module.type.replace(/_/g, ' ')}</Heading>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {/* A row of actions is buttons; lists and grids are cards, each opening what the server says it leads to. */}
      {module.type === 'ActionRow'
        ? <Wrap>{rows.map((r, i) => <Chip key={text(r.id) ?? i} label={titleOf(r)} onPress={openRow(r) ?? (() => undefined)} />)}</Wrap>
        : <Windowed gap={12} items={rows} noun="more" render={(r, i) => <Card key={text(r.id) ?? i} title={titleOf(r)} detail={detailOf(r)} onPress={openRow(r)} />} />}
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

  const body = (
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
