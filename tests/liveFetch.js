/* jest-expo stubs `fetch`; the e2e and smoke tests need real requests to the local API. */
const http = require('http');

global.fetch = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  if (!String(url).startsWith('http://127.0.0.1:8787/')) return reject(new Error(`Tests may only call the local API, not ${url}`));
  const req = http.request(String(url), { method, headers: body ? { ...headers, 'Content-Length': Buffer.byteLength(body) } : headers }, res => {
    const chunks = [];
    res.on('data', c => chunks.push(c));
    res.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      resolve({ ok: res.statusCode < 300, status: res.statusCode, text: async () => text, json: async () => JSON.parse(text) });
    });
  });
  req.on('error', reject);
  req.end(body);
});

// The app's API address, pointed at the local server.
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '0.1.0', extra: { apiBaseUrl: 'http://127.0.0.1:8787' } } },
}));
