/** The match's "Play together" section draws what the server lists and nothing else. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { queryClient } from '@/api/queryClient';
import { Together } from '@/match/Together';

const mockRouter = require('../routerMock');
jest.mock('expo-router', () => require('../routerMock'));
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), useSession: () => ({ signedIn: true, ready: true, user: { userId: 'u1' } }) }));
jest.mock('@/predict/api', () => ({ ...jest.requireActual('@/predict/api'), useCan: () => true }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));
const wrap = (el: React.ReactElement) => <QueryClientProvider client={queryClient}>{el}</QueryClientProvider>;
beforeEach(() => { mockApi.mockReset(); queryClient.clear(); mockRouter.router.push.mockClear?.(); });

const modules = [
  { moduleId: 'match_rooms', moduleType: 'RoomGrid', title: 'Rooms', items: [{ contentId: 'r9', contentType: 'room.fan', info: { title: 'Blaze Army', subtitle: '486 in the room' } }] },
  { moduleId: 'match_actions', moduleType: 'ActionRow', title: 'Play', items: [
    { contentId: 'a1', contentType: 'action.invite', info: { title: 'Invite friends' }, action: { type: 'Call', route: '/invites', fill: ['contacts'] } },
    { contentId: 'a2', contentType: 'action.create_room', info: { title: 'Start a room' }, action: { type: 'Call', route: '/fanrooms', fill: ['name'] } },
  ] },
];

it('draws the server modules and opens the right screen for each', async () => {
  mockApi.mockResolvedValue({ modules });
  const r = await render(wrap(<Together matchId="m1" />));
  await waitFor(() => expect(r.getByText('Blaze Army')).toBeTruthy());
  expect(r.getByText('486 in the room')).toBeTruthy();
  await fireEvent.press(r.getByText('Start a room'));
  await waitFor(() => expect(mockRouter.router.push).toHaveBeenCalledWith('/fanroom/new?matchId=m1'));
  await fireEvent.press(r.getByText('Invite friends'));
  expect(mockRouter.router.push).toHaveBeenCalledWith('/invite?kind=match&target=m1');
  await fireEvent.press(r.getByText('Blaze Army'));
  expect(mockRouter.router.push).toHaveBeenCalledWith('/fanroom/r9');
});

it('draws nothing when the server sends nothing, and only Share once the match is over', async () => {
  mockApi.mockResolvedValue({ modules: [] });
  const r = await render(wrap(<Together matchId="m1" />));
  await waitFor(() => expect(mockApi).toHaveBeenCalled());
  expect(r.queryByTestId('together')).toBeNull();
  queryClient.clear();
  mockApi.mockResolvedValue({ modules });
  const o = await render(wrap(<Together matchId="m1" over />));
  await waitFor(() => expect(o.queryByText('Invite friends')).toBeNull());
  expect(o.queryByText('Start a room')).toBeNull();
});
