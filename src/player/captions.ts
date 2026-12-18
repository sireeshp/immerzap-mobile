/** WebVTT captions, drawn by the app over the player. */
import { useQuery } from '@tanstack/react-query';

export interface Cue { start: number; end: number; text: string }

const seconds = (stamp: string) =>
  stamp.replace(',', '.').split(':').reduce((total, part) => total * 60 + Number(part), 0);

export function parseVtt(vtt: string): Cue[] {
  return vtt.replace(/\r/g, '').split(/\n\s*\n/).flatMap(block => {
    const lines = block.split('\n');
    const at = lines.findIndex(l => l.includes('-->'));
    if (at < 0) return [];
    const [from, to] = lines[at].split('-->');
    const start = seconds(from.trim());
    const end = seconds(to.trim().split(/\s+/)[0]); // cue settings may follow the time
    const text = lines.slice(at + 1).join('\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .trim();
    return text && end > start ? [{ start, end, text }] : [];
  });
}

export function useCues(url: string | undefined) {
  return useQuery({
    queryKey: ['cues', url],
    enabled: !!url,
    staleTime: Infinity,
    queryFn: async () => {
      // A plain fetch: caption files sit in storage and must not receive our token.
      const res = await fetch(url!);
      if (!res.ok) throw new Error('Captions could not be loaded');
      return parseVtt(await res.text());
    },
  });
}

export const cueAt = (cues: Cue[] | undefined, time: number) =>
  cues?.filter(c => time >= c.start && time < c.end).map(c => c.text).join('\n') ?? '';
