/** A browser keeps no offline copies: the website streams. */
export type DownloadState =
  | { status: 'none' }
  | { status: 'downloading'; progress: number }
  | { status: 'done'; uri: string; bytes: number }
  | { status: 'error' };

const NONE: DownloadState = { status: 'none' };

export function downloadsDir(): never {
  throw new Error('Downloads are not available on the website');
}
export const useDownloadState = (_id: string): DownloadState => NONE;
export const useLocalUri = (_id: string): string | undefined => undefined;
export async function startDownload(_id: string, _url: string) {}
export function cancelDownload(_id: string) {}
export function removeDownload(_id: string) {}
