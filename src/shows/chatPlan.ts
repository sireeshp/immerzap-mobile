/** What the game helper makes of a typed message. Kept apart from the screen so it can be tested. */
import type { Template } from './builder';

export type Intent = 'save' | 'host' | 'format' | 'write';

const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** The one format the message names, or nothing when it names none or several. */
export function pickTemplate(text: string, templates: Template[]): Template | undefined {
  const said = new Set(words(text));
  const scored = templates
    .map(t => ({ t, score: words(t.title).filter(w => w.length > 2 && said.has(w)).length }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return undefined;
  return scored.length > 1 && scored[0]!.score === scored[1]!.score ? undefined : scored[0]!.t;
}

/** A number in the message that fits the format ("make 12 questions"), else the usual ten. */
export function wantedCount(text: string, min: number, max: number, usual = 10): number {
  for (const m of text.matchAll(/\b(\d{1,2})\b/g)) {
    const n = Number(m[1]);
    if (n >= min && n <= max) return n;
  }
  return Math.min(max, Math.max(min, usual));
}

/** Short commands act; anything longer is an idea for the game. */
export function intentOf(text: string): Intent {
  const said = words(text);
  if (said.length > 6) return 'write';
  const t = said.join(' ');
  if (/^(please )?(save|submit|done|finish|looks good|that s good|save it|submit it)\b/.test(t) || /^(save|submit)\b/.test(t)) return 'save';
  if (/\b(host|open a room|play it|start the game|start it)\b/.test(t)) return 'host';
  if (/\b(change|other|different|new) (format|type|kind)\b/.test(t)) return 'format';
  return 'write';
}

/** The server takes one instruction of limited length: the idea so far plus what to change. */
export function instructionFor(idea: string, change: string, max: number): string {
  const c = change.trim();
  if (!idea) return c.slice(0, max);
  const head = idea.slice(0, Math.max(0, max - c.length - 12));
  return `${head}. Now: ${c}`.slice(0, max);
}
