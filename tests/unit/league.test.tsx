import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { api } from '@/api/http';
import { LeagueView } from '@/league/League';

jest.mock('@/api/http', () => ({ api: jest.fn(), ApiError: class extends Error { status = 0; } }));
jest.mock('@/state/session', () => ({ useSession: () => ({ signedIn: true }) }));
jest.mock('@/components/ui', () => {
  const rn = require('react-native');
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => <rn.Pressable accessibilityLabel={label} onPress={onPress}><rn.Text>{label}</rn.Text></rn.Pressable>,
    go: jest.fn(), Heading: ({ children }: { children: string }) => <rn.Text>{children}</rn.Text>, Loading: () => <rn.Text>loading</rn.Text>,
    Muted: ({ children }: { children: string }) => <rn.Text>{children}</rn.Text>, PlayerPhoto: () => null, Problem: () => null,
  };
});
jest.mock('@/share/api', () => ({ rememberCreator: jest.fn(), savedCreator: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>;

const card = { code: 'ASHA', title: 'Asha’s league', creator: { userId: 'u1', displayName: 'Asha' }, members: 12, joined: false, isCreator: false };

test('shows the creator, the table with the creator marked, and joins', async () => {
  (api as jest.Mock).mockImplementation(async (path: string, req?: { method?: string }) => {
    if (path.includes('/leaderboard')) return { members: 12, items: [{ rank: 1, userId: 'u1', displayName: 'Asha', points: 90, isCreator: true }, { rank: 2, userId: 'u2', displayName: 'Ben', points: 70, isCurrentUser: true }] };
    if (req?.method === 'POST') return { ...card, joined: true, changed: true };
    return card;
  });
  await render(wrap(<LeagueView code="ASHA" />));
  expect(await screen.findByText(/Run by Asha/)).toBeTruthy();
  expect(await screen.findByText('CREATOR')).toBeTruthy();
  expect(screen.getByText('YOU')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("JOIN ASHA'S LEAGUE"));
  await waitFor(() => expect((api as jest.Mock).mock.calls.some(c => c[0] === '/leagues/ASHA/join')).toBe(true));
});

test('says so when the person already plays in another league', async () => {
  (api as jest.Mock).mockImplementation(async (path: string, req?: { method?: string }) => {
    if (path.includes('/leaderboard')) return { members: 12, items: [] };
    if (req?.method === 'POST') return { ...card, changed: false, yourLeague: { title: 'Ben’s league' } };
    return card;
  });
  await render(wrap(<LeagueView code="ASHA" />));
  await fireEvent.press(await screen.findByLabelText("JOIN ASHA'S LEAGUE"));
  expect(await screen.findByText('You already play in Ben’s league')).toBeTruthy();
});

test('a creator sees their code and link', async () => {
  (api as jest.Mock).mockImplementation(async (path: string) => (path.includes('/leaderboard') ? { members: 12, items: [] } : { ...card, isCreator: true, joined: true }));
  await render(wrap(<LeagueView code="ASHA" />));
  expect(await screen.findByText('YOUR LEAGUE CODE')).toBeTruthy();
  expect(screen.getByText('COPY LINK')).toBeTruthy();
});
