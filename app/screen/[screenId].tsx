/** Any server screen the app has no screen of its own for: its title, then each module's list from its `dataUrl`. */
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useGate } from '@/api/gate';
import { api } from '@/api/http';
import { useScreens, type ScreenModule } from '@/api/screens';
import { Card, Empty, Heading, leave, Loading, Muted, Problem, Screen, SignedIn } from '@/components/ui';
import { useSession } from '@/state/session';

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

function ModuleList({ module, empty }: { module: ScreenModule; empty?: string }) {
  const { user } = useSession();
  const url = (module.dataUrl ?? '').replace('{userId}', encodeURIComponent(user?.userId ?? ''));
  const list = useQuery({ queryKey: ['screen-module', url], queryFn: () => api<unknown>(url), enabled: !!url });
  const rows = rowsOf(list.data);
  return (
    <>
      <Heading>{module.type.replace(/_/g, ' ')}</Heading>
      {list.isLoading ? <Loading /> : null}
      <Problem error={list.error} />
      {rows.map((r, i) => <Card key={text(r.id) ?? i} title={titleOf(r)} detail={detailOf(r)} />)}
      {list.data && !rows.length ? <Empty>{empty || 'Nothing here yet.'}</Empty> : null}
    </>
  );
}

export default function ServerScreenView() {
  const { screenId } = useLocalSearchParams<{ screenId: string }>();
  const screens = useScreens();
  const gate = useGate();
  const screen = screens.data?.find(s => s.screenId === screenId);
  const off = !!screen && (screen.enabled === false || !gate(screen.feature));
  useEffect(() => { if (off) leave(); }, [off]);

  const body = (
    <>
      {screen?.description ? <Muted>{screen.description}</Muted> : null}
      {screen?.modules.filter(m => m.dataUrl).map((m, i) => <ModuleList key={`${m.type}-${i}`} module={m} empty={screen.emptyMessage} />)}
    </>
  );
  return (
    <Screen title={screen?.title ?? ''} screenId={screenId}>
      {screens.isLoading ? <Loading /> : null}
      {screen ? (screen.requiresAuth ? <SignedIn why="Sign in to see this.">{body}</SignedIn> : body) : screens.data ? <Empty>This screen is not available.</Empty> : null}
    </Screen>
  );
}
