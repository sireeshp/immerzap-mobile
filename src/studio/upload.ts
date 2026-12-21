/** A file from this phone or computer, sent to private storage for one AI job. */
import { fetch as send } from 'expo/fetch';
import { api } from '@/api/http';
import { photoBody } from '@/web/photoBody';
import type { Kind } from './tools';

export interface Picked { uri: string; kind: Kind; name?: string | null; mimeType?: string | null; size?: number | null }
interface Target { uploadUrl: string; uploadHeaders: Record<string, string>; fileUrl: string }

// Names phones use for types the server knows by another.
const SAME: Record<string, string> = {
  'image/jpg': 'image/jpeg', 'audio/mp3': 'audio/mpeg', 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4',
  'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav',
};
const BY_END: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', m4a: 'audio/mp4',
  wav: 'audio/wav', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
};

export function contentTypeFor(file: Picked): string {
  const given = file.mimeType?.toLowerCase();
  if (given) return SAME[given] ?? given;
  const end = (file.name ?? file.uri).split(/[?#]/)[0].split('.').pop()!.toLowerCase();
  return BY_END[end] ?? 'application/octet-stream';
}

/** The link to give the job. The server refuses a wrong type or size in words a person can read. */
export async function upload(file: Picked): Promise<string> {
  const body = await photoBody(file.uri);
  const target = await api<Target>('/ai/uploads', { body: { kind: file.kind, contentType: contentTypeFor(file), size: file.size || body.size } });
  const failed = 'The file could not be uploaded. Try again, or paste a link instead.';
  const res = await send(target.uploadUrl, { method: 'PUT', headers: target.uploadHeaders, body }).catch(() => undefined);
  if (!res?.ok) throw new Error(failed);
  return target.fileUrl;
}
