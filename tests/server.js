/** Starts the local API for the e2e and smoke tests, unless one is already listening. */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const URL = 'http://127.0.0.1:8787/app/layout';
const up = () => fetch(URL).then(r => r.ok, () => false);

module.exports = async () => {
  if (global.__API__ || (await up())) return;
  const api = process.env.IMMERZAP_API_DIR || path.resolve(__dirname, '..', '..', 'immerzap-api');
  const python = path.join(api, '.venv', 'bin', 'python');
  if (!fs.existsSync(python)) throw new Error(`e2e tests need the API at ${api} with its .venv`);
  const child = spawn(python, [path.resolve(__dirname, '..', 'e2e', 'local_api.py')], {
    stdio: 'ignore', env: { PATH: process.env.PATH, HOME: process.env.HOME, IMMERZAP_API_DIR: api },
  });
  global.__API__ = child;
  for (let i = 0; i < 120; i++) {
    if (await up()) return;
    if (child.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 500));
  }
  child.kill();
  throw new Error('The local API did not start. Run: python e2e/local_api.py');
};
