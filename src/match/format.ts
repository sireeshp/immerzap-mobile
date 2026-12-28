/** What kind of cricket this is, from the match's `format` ("Test/5day", "T20", "ODI", "T10", "100 balls"). */
export type CricketKind = { kind: 'test' | 'limited' | 'other'; overs?: number; name: string };

export function cricketKind(format?: string | null, sport?: string): CricketKind {
  const f = (format ?? '').toLowerCase();
  if (sport && sport !== 'cricket') return { kind: 'other', name: '' };
  if (/test|first.?class|\d\s*day/.test(f)) return { kind: 'test', name: 'Test' };
  if (/t10|10.?over/.test(f)) return { kind: 'limited', overs: 10, name: 'T10' };
  if (/t20|20.?over/.test(f)) return { kind: 'limited', overs: 20, name: 'T20' };
  if (/odi|one.?day|50.?over|list.?a/.test(f)) return { kind: 'limited', overs: 50, name: 'ODI' };
  if (/100/.test(f)) return { kind: 'limited', overs: 16.4, name: 'The Hundred' };
  return { kind: 'other', name: '' };
}

/** "247", "83/2", "247/9 d": the way a Test innings reads (all out is just the runs). */
export function inningsLine(runs?: number, wickets?: number, declared?: boolean) {
  if (runs == null) return '–';
  return wickets == null || wickets >= 10 ? `${runs}` : `${runs}/${wickets}${declared ? ' d' : ''}`;
}

export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]}`;
