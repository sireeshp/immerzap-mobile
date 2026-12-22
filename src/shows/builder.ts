/** Games people make. The forms are drawn from `GET /game-shows/builder`; no format or limit is built in. */
import { useQuery } from '@tanstack/react-query';
import { useFeatures } from '@/api/client';
import { api } from '@/api/http';
import { useSession } from '@/state/session';

export interface Field {
  key: string; type: 'text' | 'textarea' | 'text_list' | 'option_index' | 'select' | 'toggle' | 'number';
  label: string; required?: boolean; help?: string; default?: unknown;
  minLength?: number; maxLength?: number; min?: number; max?: number; options?: { value: string; label: string }[];
}
export interface Template {
  templateId: string; title: string; description: string; imageUrl?: string; minPlayers: number; maxPlayers: number;
  items: { label: string; min: number; max: number; fields: Field[] };
  /** The game's guide (goal, steps, scoring, tips). */
  howItPlays?: import('./api').Guide | string; example?: Values; tips?: string[];
}
export interface Builder {
  templates: Template[]; fields: Field[];
  creatorGuide?: { steps?: string[]; earnings?: string };
  ai: {
    available: boolean; draftsLeftToday: number; instructionLabel: string; maxLength: number;
    /** Spoken help. Absent on a server without it. */
    voice?: { available?: boolean };
  };
  room: { fields: Field[] };
  reportReasons?: { value: string; label: string }[];
  limits: { maxGames: number };
}
export type Values = Record<string, unknown>;
export interface UserGame {
  gameId: string; templateId: string; title: string; description: string; language: string;
  visibility: 'private' | 'public'; itemCount: number; plays: number; creator: { userId: string; name: string };
  imageUrl?: string; mine: boolean; listed?: boolean; items?: Values[];
}

export function useBuilder() {
  const { signedIn } = useSession();
  const features = useFeatures();
  return useQuery({
    queryKey: ['game-builder'],
    queryFn: () => api<Builder>('/game-shows/builder'),
    enabled: signedIn && features.game_builder !== false,
    retry: false,
  });
}

/** What a new form starts with: the server's default, else empty. */
export function blank(fields: Field[]): Values {
  return Object.fromEntries(fields.map(f => [f.key,
    f.default ?? (f.type === 'text_list' ? Array<string>(f.min ?? 2).fill('')
      : f.type === 'toggle' ? false : f.type === 'number' ? f.min ?? 0 : f.type === 'option_index' ? undefined : '')]));
}

/** Drops empty answers, keeping the right one pointed at. */
export function tidy(item: Values, fields: Field[]): Values {
  const list = fields.find(f => f.type === 'text_list');
  if (!list) return item;
  const all = (item[list.key] as string[]) ?? [];
  const kept = all.map((text, at) => ({ text, at })).filter(a => a.text.trim());
  const out: Values = { ...item, [list.key]: kept.map(a => a.text) };
  for (const f of fields.filter(x => x.type === 'option_index')) {
    const at = kept.findIndex(a => a.at === item[f.key]);
    out[f.key] = at < 0 ? undefined : at;
  }
  return out;
}

/** An item nobody has typed in yet: it is left out rather than sent as a mistake. */
export const untouched = (item: Values) => Object.values(item).every(v => (Array.isArray(v) ? v.every(x => !String(x).trim()) : typeof v !== 'string' || !v.trim()));

/** What the model said an item is, held to the form: unknown keys and wrong kinds are dropped. */
export function fromModel(raw: unknown, fields: Field[]): Values {
  const given = raw && typeof raw === 'object' ? (raw as Values) : {};
  const item = blank(fields);
  const text = (v: unknown, f: Field) => String(v).slice(0, f.maxLength ?? undefined);
  for (const f of fields) {
    const v = given[f.key];
    if (v === undefined || v === null) continue;
    if (f.type === 'text_list') {
      if (Array.isArray(v)) {
        const list = v.slice(0, f.max ?? v.length).map(x => String(x));
        item[f.key] = [...list, ...Array<string>(Math.max(0, (f.min ?? 2) - list.length)).fill('')];
      }
    } else if (f.type === 'toggle') item[f.key] = v === true || v === 'true';
    else if (f.type === 'number') { if (Number.isFinite(Number(v))) item[f.key] = Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, Number(v))); }
    else if (f.type === 'select') { if (f.options?.some(o => o.value === v)) item[f.key] = v; }
    else if (f.type !== 'option_index') item[f.key] = text(v, f);
  }
  // The right answer may come as its place in the list, or as its words.
  const list = fields.find(f => f.type === 'text_list');
  const choices = list ? (item[list.key] as string[]) : [];
  for (const f of fields.filter(x => x.type === 'option_index')) {
    const v = given[f.key];
    const at = typeof v === 'number' ? v : choices.findIndex(c => c === String(v));
    item[f.key] = Number.isInteger(at) && at >= 0 && at < choices.length ? at : undefined;
  }
  return item;
}
