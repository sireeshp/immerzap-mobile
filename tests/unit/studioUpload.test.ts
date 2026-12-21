import { contentTypeFor, upload } from '@/studio/upload';

const mockApi = jest.fn();
const mockSend = jest.fn();
jest.mock('@/api/http', () => ({ api: (...a: unknown[]) => mockApi(...a) }));
jest.mock('expo/fetch', () => ({ fetch: (...a: unknown[]) => mockSend(...a) }));
jest.mock('@/web/photoBody', () => ({ photoBody: async () => ({ size: 1234 }) }));

const target = { uploadUrl: 'https://store.test/put', uploadHeaders: { 'x-ms-blob-type': 'BlockBlob' }, fileUrl: 'https://store.test/ai-uploads/u/f.jpg' };
beforeEach(() => { mockApi.mockReset().mockResolvedValue(target); mockSend.mockReset().mockResolvedValue({ ok: true }); });

it('names the type the way the server does', () => {
  expect(contentTypeFor({ uri: 'a', kind: 'audio', mimeType: 'audio/x-m4a' })).toBe('audio/mp4');
  expect(contentTypeFor({ uri: 'file:///a/clip.MOV', kind: 'video' })).toBe('video/quicktime');
});

it('asks for a link, puts the file there and gives back the link for the job', async () => {
  await expect(upload({ uri: 'file:///a.jpg', kind: 'image' })).resolves.toBe(target.fileUrl);
  expect(mockApi).toHaveBeenCalledWith('/ai/uploads', { body: { kind: 'image', contentType: 'image/jpeg', size: 1234 } });
  expect(mockSend).toHaveBeenCalledWith(target.uploadUrl, expect.objectContaining({ method: 'PUT', headers: target.uploadHeaders }));
});

it('says so when storage does not take the file', async () => {
  mockSend.mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(upload({ uri: 'file:///a.jpg', kind: 'image' })).rejects.toThrow('could not be uploaded');
});
