/** A match start as a real date and time in the viewer's own zone ("Fri 25 Dec, 13:30"). */
export function kickoff(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time}`;
}

/** "25 min late", "2 h 10 min late". */
export function lateBy(seconds?: number): string {
  if (!seconds || seconds <= 0) return '';
  const min = Math.round(seconds / 60);
  return min < 60 ? `${min} min late` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''} late`;
}
