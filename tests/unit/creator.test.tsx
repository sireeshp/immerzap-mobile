import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/api/http';
import { Dashboard, InviteView, inviteProblem, lookProblem } from '@/league/Creator';

jest.mock('@/api/http', () => ({ api: jest.fn(), ApiError: class extends Error { status = 0; constructor(m?: string, s = 0) { super(m); this.status = s; } } }));
let mockSignedIn = true;
jest.mock('@/state/session', () => ({ useSession: () => ({ signedIn: mockSignedIn }) }));
jest.mock('@/components/ui', () => {
  const rn = require('react-native');
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => <rn.Pressable accessibilityLabel={label} onPress={onPress}><rn.Text>{label}</rn.Text></rn.Pressable>,
    go: jest.fn(), Heading: ({ children }: { children: string }) => <rn.Text>{children}</rn.Text>, Loading: () => <rn.Text>loading</rn.Text>, Field: () => null,
    Muted: ({ children }: { children: string }) => <rn.Text>{children}</rn.Text>, Problem: () => null, money: (m: number, c?: string) => `${m / 100} ${c}`,
  };
});
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>;

test('invite shows the terms and accepts when signed in', async () => {
  mockSignedIn = true;
  (api as jest.Mock).mockImplementation(async (path: string) => path.endsWith('/accept') ? { code: { code: 'ASHA' }, link: 'x' } : { name: 'Asha', code: 'ASHA', sharePercent: 30, title: 'Asha league', terms: ['You earn 30%.'] });
  await render(wrap(<InviteView token="tok" />));
  expect(await screen.findByText(/You earn 30%/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('ACCEPT AND BECOME A CREATOR'));
  await waitFor(() => expect(screen.getByText('You are a creator')).toBeTruthy());
});

test('invite asks to sign in first when signed out', async () => {
  mockSignedIn = false;
  (api as jest.Mock).mockResolvedValue({ code: 'ASHA', sharePercent: 30, title: 'T', terms: [] });
  await render(wrap(<InviteView token="tok" />));
  expect(await screen.findByLabelText('SIGN IN TO ACCEPT')).toBeTruthy();
});

test('plain words for invite errors', () => {
  const E = (jest.requireMock('@/api/http') as { ApiError: new (m: string, s: number) => Error }).ApiError;
  expect(inviteProblem(new E('x', 410))).toMatch(/expired/);
  expect(inviteProblem(new E('x', 404))).toMatch(/already been used/);
  expect(inviteProblem(new E('x', 409))).toMatch(/taken/);
});

test('dashboard for a non-creator offers apply and greys out nothing planned', async () => {
  mockSignedIn = true;
  (api as jest.Mock).mockResolvedValue({ isCreator: false, ways: [{ id: 'a', title: 'Paid channel', status: 'live', how: 'Apply.' }], rules: ['No cash prizes.'] });
  await render(wrap(<Dashboard />));
  expect(await screen.findByLabelText('APPLY')).toBeTruthy();
  expect(screen.getByText('No cash prizes.', { exact: false })).toBeTruthy();
});

test('dashboard for a creator shows code, stats and pending sponsor', async () => {
  mockSignedIn = true;
  (api as jest.Mock).mockResolvedValue({
    isCreator: true, code: 'ASHA', sharePercent: 30, link: 'https://app.immerzap.com/join?creator=ASHA', members: 40, newThisWeek: 5, payers: 2, sales: 3,
    look: { title: 'Asha league', sponsor: { name: 'Acme', status: 'pending' } },
    balance: { pendingMinor: 100, availableMinor: 200, requestedMinor: 0, paidMinor: 0, currency: 'GBP', minPayoutMinor: 1000 }, earnedByPurposeMinor: { plan: 300 },
    ways: [{ id: 'p', title: 'Season pass', status: 'planned', how: 'later' }], rules: [],
  });
  await render(wrap(<Dashboard />));
  expect(await screen.findByText('ASHA')).toBeTruthy();
  expect(screen.getByText('40')).toBeTruthy();
  expect(screen.getByText(/Acme.*waiting for our review/)).toBeTruthy();
  expect(screen.getByText('COMING SOON')).toBeTruthy();
});

test('look form checks colour and https links', () => {
  const ok = { accent: '#3B82F6', bannerUrl: 'https://x.com/a.png', sponsorName: '', sponsorLogo: '', sponsorUrl: '' };
  expect(lookProblem(ok)).toBe('');
  expect(lookProblem({ ...ok, accent: 'blue' })).toMatch(/colour/);
  expect(lookProblem({ ...ok, bannerUrl: 'http://x.com' })).toMatch(/https/);
  expect(lookProblem({ ...ok, sponsorUrl: 'https://s.com' })).toMatch(/name/);
});
