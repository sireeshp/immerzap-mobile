// B. The second step at sign-in. Codes come from a generator in the script and from the local API's kept messages.
import { totp } from '../lib.mjs';

const signedIn = b => () => b.path().then(p => !p.startsWith('/sign-in'));
const secretOn = text => text.match(/\b[A-Z2-7]{16,}\b/)?.[0];

async function turnOnEmail(api, u) {
  await api.call('/me/security/email/start', { body: {}, token: u.token });
  const code = await api.lastCode(u.email);
  const r = await api.call('/me/security/email/confirm', { body: { code }, token: u.token });
  if (!r.ok) throw new Error(`Could not turn on email codes: ${r.status}`);
  return r.data.recoveryCodes ?? [];
}

export default [
  {
    id: 'B1', title: 'Turn on the authenticator app, then sign in with a code from it', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      let secret; let recovery = [];
      await t.step('Open Sign-in security, signed in', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/account/security'); await b.see('Authenticator app'); });
      await t.step('Choose Authenticator app', async () => { await b.tap('TURN ON', 0); await b.tap('CONTINUE'); await b.see('6-digit code'); });
      await t.step('The app shows a key to add', async () => { secret = secretOn(await b.text()); if (!secret) throw new Error('No key shown'); });
      await t.step('Type the code the authenticator makes', async () => { await b.type('6-digit code', totp(secret)); await b.tap('TURN ON', 0); await b.see('Save your recovery codes'); });
      await t.step('Recovery codes are shown once', async () => { recovery = (await b.text()).match(/[0-9a-f]{4}-[0-9a-f]{4}/g) ?? []; if (recovery.length < 5) throw new Error('Too few recovery codes'); await b.tap('I HAVE SAVED THEM'); await b.gone('Save your recovery codes'); });
      await t.step('Sign out', async () => { await b.clearStorage(); await b.go('/sign-in?via=email'); await b.see('Create an account'); });
      await t.step('Password alone asks for a code', async () => { await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in'); await b.see('code from your authenticator'); });
      await t.step('A code from the authenticator signs in', async () => { await b.type('6-digit code from your authenticator', totp(secret)); await b.tap('Sign in'); await b.waitFor(signedIn(b), 'leaving Sign in'); });
    },
  },
  {
    id: 'B2', title: 'Sign in with a code sent by email', persona: 'P3', local: true,
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      await t.step('Email codes are on for the account', async () => { await turnOnEmail(t.api, u); });
      await t.step('Open Sign in', async () => { await b.go('/sign-in?via=email'); await b.see('Create an account'); });
      await t.step('Password alone asks for a code, and one is sent', async () => { await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in'); await b.see('We sent'); });
      await t.step('The emailed code signs in', async () => {
        const code = await t.api.lastCode(u.email); if (!code) throw new Error('No code was sent');
        await b.type('6-digit code', code); await b.tap('Sign in'); await b.waitFor(signedIn(b), 'leaving Sign in');
      });
    },
  },
  {
    id: 'B3', title: 'Lost phone: a recovery code signs in, once', persona: 'P3', local: true,
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      let codes = [];
      await t.step('Email codes are on, with recovery codes', async () => { codes = await turnOnEmail(t.api, u); if (!codes.length) throw new Error('No recovery codes were given'); });
      await t.step('Open Sign in and enter the password', async () => { await b.go('/sign-in?via=email'); await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in'); await b.see('Recovery code'); });
      await t.step('Choose Recovery code', async () => { await b.tap('Recovery code'); await b.see('like ab12-cd34'); });
      await t.step('A recovery code signs in', async () => { await b.type('Recovery code', codes[0]); await b.tap('Sign in'); await b.waitFor(signedIn(b), 'leaving Sign in'); });
      await t.step('The same code does not work twice', async () => {
        await b.clearStorage(); await b.go('/sign-in?via=email'); await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in'); await b.see('Recovery code');
        await b.tap('Recovery code'); await b.type('Recovery code', codes[0]); await b.tap('Sign in'); await b.sleep(1500);
        if (!(await b.path()).startsWith('/sign-in')) throw new Error('A used recovery code signed in again');
      });
    },
  },
  {
    id: 'B4', title: 'A wrong code does not sign in', persona: 'P7',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      const s = await t.api.call('/me/security/totp/start', { body: {}, token: u.token });
      await t.api.call('/me/security/totp/confirm', { body: { code: totp(s.data.secret) }, token: u.token });
      await t.step('Password alone asks for a code', async () => { await b.go('/sign-in?via=email'); await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in'); await b.see('code from your authenticator'); });
      await t.step('A wrong code is refused', async () => { await b.type('6-digit code from your authenticator', '000000'); await b.tap('Sign in'); await b.sleep(1500); if (!(await b.path()).startsWith('/sign-in')) throw new Error('A wrong code signed in'); });
    },
  },
];
