/** Free ad-supported TV: the server says what each channel is showing and when. */
export interface Channel { channelId: string; title: string }
export interface Now {
  index: number;
  item: { title: string; url: string; durationSeconds: number };
  offsetSeconds: number;
  startsAt: string;
  endsAt: string;
}
export interface Programme { title: string; url: string; startsAt: string; endsAt: string }

export const channelPath = (id: string) => `/fast/channels/${encodeURIComponent(id)}`;
export const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
