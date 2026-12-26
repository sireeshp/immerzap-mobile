/** What a casino game pays and its table rules, in words. `pays` is the total returned per 1 staked. */
import { Card, Muted } from '@/components/ui';
import { tr } from '@/i18n/tr';

export interface Layout {
  paytable?: unknown; rules?: Record<string, unknown>; segments?: number[]; payouts?: Record<string, number[]>;
}

const words = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase();

const say = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(say).join(', ');
  if (value && typeof value === 'object') return Object.entries(value).map(([k, v]) => `${words(k)} ${say(v)}`).join(', ');
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value);
};

export function payLines({ paytable, rules, segments, payouts }: Layout): string[] {
  const lines: string[] = [];
  if (Array.isArray(paytable)) {
    for (const row of paytable as { line: string[]; pays: number }[]) lines.push(`${row.line.join(' · ')} pays ${row.pays}`);
  } else if (paytable && typeof paytable === 'object') {
    for (const [name, pays] of Object.entries(paytable)) lines.push(`${words(name)} pays ${say(pays)}`);
  }
  if (segments) {
    const counts = new Map<number, number>();
    segments.forEach(s => counts.set(s, (counts.get(s) ?? 0) + 1));
    for (const [pays, n] of [...counts].sort((a, b) => b[0] - a[0])) lines.push(`${n} of ${segments.length} segments pay ${pays}`);
  }
  if (payouts) for (const [risk, values] of Object.entries(payouts)) lines.push(`${words(risk)} risk: ${values.join(', ')}`);
  for (const [name, value] of Object.entries(rules ?? {})) lines.push(`${words(name)}: ${say(value)}`);
  return lines;
}

/** The rules tab of a game. */
export function Paytable(layout: Layout) {
  const lines = payLines(layout);
  if (!lines.length) return <Muted>{tr('No pay table for this game.')}</Muted>;
  return <Card title={tr('Returned for each 1 staked')}>{lines.map(l => <Muted key={l}>{l}</Muted>)}</Card>;
}
