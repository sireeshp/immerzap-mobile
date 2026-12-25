// A. First run and account.
const goneFrom = (b, path) => () => b.path().then(p => !p.startsWith(path));

export default [
  {
    id: 'A1', title: 'A website visitor lands on the page they asked for; the welcome tour is one tap away and can be skipped', persona: 'P6',
    async run(t) {
      const { b } = t;
      await t.step('Open the site for the first time: it shows Home, not a tour', async () => { await b.go('/'); await b.see('Home'); if ((await b.path()).startsWith('/welcome')) throw new Error('A visitor was sent to the welcome tour'); });
      await t.step('Open the welcome tour from Account', async () => { await b.go('/account'); await b.tap('Welcome tour'); await b.waitFor(async () => (await b.path()).startsWith('/welcome'), 'the welcome tour'); });
      await t.step('The tour has a way forward', async () => { await b.see('SKIP'); });
      await t.step('Skip leaves the tour', async () => { await b.tap('SKIP'); await b.waitFor(goneFrom(b, '/welcome'), 'leaving the welcome screens'); });
    },
  },
  {
    id: 'A2', title: 'Someone makes an account and is signed in', persona: 'P1',
    async run(t) {
      const { b } = t;
      const email = `uat.${Date.now()}@example.com`;
      await t.step('Open Sign in', async () => { await b.go('/sign-in?via=email'); await b.see('Create an account'); });
      await t.step('Choose Create an account', async () => { await b.tapWords('Create an account'); await b.see('Date of birth'); });
      await t.step('Fill in the form', async () => {
        await b.type('Name', 'UAT Tester'); await b.type('Email', email);
        await b.type('New password', 'Correct-horse-battery-9'); await b.type('Date of birth', '1990-01-01');
      });
      await t.step('Create the account', async () => {
        await b.tap('Create account');
        await b.waitFor(goneFrom(b, '/sign-in'), 'leaving Sign in');
      });
      await t.step('The account is signed in', async () => {
        await b.go('/account'); await b.see('SIGN OUT'); await b.see('UAT Tester');
      });
    },
  },
  {
    id: 'A3', title: 'Someone signs out, then back in', persona: 'P1',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      await t.step('Start signed in', async () => { await b.go('/'); await b.setSession(u.session); await b.go('/account'); await b.see('SIGN OUT'); });
      await t.step('Sign out', async () => { await b.tap('SIGN OUT'); await b.see('You are browsing as a guest'); });
      await t.step('Open Sign in', async () => { await b.go('/sign-in?via=email'); await b.see('Create an account'); });
      await t.step('Sign in with email and password', async () => {
        await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in');
        await b.waitFor(goneFrom(b, '/sign-in'), 'leaving Sign in');
      });
      await t.step('The account is signed in again', async () => { await b.go('/account'); await b.see('SIGN OUT'); });
    },
  },
  {
    id: 'A4', title: 'A wrong password is refused with words, not a crash', persona: 'P7',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      await t.step('Open Sign in', async () => { await b.go('/sign-in?via=email'); await b.see('Create an account'); });
      await t.step('Try a wrong password', async () => { await b.type('Email', u.email); await b.type('Password', 'not-the-password'); await b.tap('Sign in'); await b.sleep(1500); });
      await t.step('Still on Sign in, with a message', async () => {
        if (!(await b.path()).startsWith('/sign-in')) throw new Error('Left Sign in with a wrong password');
        const text = (await b.text()).toLowerCase();
        if (!/(incorrect|invalid|wrong|not right|try again|failed)/.test(text)) throw new Error('No message about the wrong password');
      });
    },
  },
  {
    id: 'A5', title: 'A page that needs an account sends you back to it after sign-in', persona: 'P8',
    async run(t) {
      const { b } = t;
      const u = await t.api.newUser();
      await t.step('Open a page that needs an account, signed out', async () => { await b.go('/billing/family'); await b.see('Sign in to share your plan'); });
      await t.step('Tap Sign in', async () => { await b.tap('SIGN IN'); await b.see('Create an account'); });
      await t.step('Sign in', async () => { await b.type('Email', u.email); await b.type('Password', u.password); await b.tap('Sign in'); });
      await t.step('A first sign-in asks what they like, and Skip goes on', async () => { await b.see('What do you like?'); await b.tap('SKIP'); });
      await t.step('Land back on the family page', async () => { await b.waitFor(async () => (await b.path()).startsWith('/billing/family'), 'the family page'); await b.see('places used'); });
    },
  },
];
