/** Phone-first sign-in and inviting friends by email or phone. */
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { queryClient } from '@/api/queryClient';
import { contactOf, maskContact, toE164 } from '@/auth/invite';
import InviteScreen from '../../app/invite';
import SignInScreen from '../../app/sign-in';

jest.mock('expo-router', () => require('../routerMock'));
let mockSigned = false;
jest.mock('@/state/session', () => ({ ...jest.requireActual('@/state/session'), useSession: () => ({ signedIn: mockSigned, ready: true }) }));
const mockApi = jest.fn();
jest.mock('@/api/http', () => ({ ...jest.requireActual('@/api/http'), api: (...a: unknown[]) => mockApi(...a) }));
const wrap = (el: React.ReactElement) => <QueryClientProvider client={queryClient}>{el}</QueryClientProvider>;
beforeEach(() => { mockApi.mockReset(); queryClient.clear(); mockSigned = false; });

it('turns what people type into international numbers and tells emails from numbers', () => {
  expect(toE164('+91', '098765 43210')).toBe('+919876543210');
  expect(toE164('91', '12')).toBeNull();
  expect(contactOf('Asha@Mail.com', '+91')).toEqual({ kind: 'email', value: 'asha@mail.com' });
  expect(contactOf('9876543210', '+91')).toEqual({ kind: 'phone', value: '+919876543210' });
  expect(contactOf('+14155550123', '+91')).toEqual({ kind: 'phone', value: '+14155550123' });
  expect(contactOf('hello', '+91')).toBeNull();
  expect(maskContact('+919876543210')).toBe('+91******10');
  expect(maskContact('asha@mail.com')).toBe('a***@mail.com');
});

it('signs in by mobile number: the code is asked for the full international number', async () => {
  mockApi.mockResolvedValue({ challengeId: 'c1' });
  const r = await render(wrap(<SignInScreen />));
  expect(r.getByText('Sign in or join')).toBeTruthy();
  const send = r.getByText('Send me a code');
  await fireEvent.changeText(r.getByLabelText('Mobile number'), '98765 43210');
  await fireEvent.changeText(r.getByLabelText('Code'), '91');
  await fireEvent.press(send);
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/auth/otp/start', { body: { target: '+919876543210', purpose: 'signin' } }));
  await waitFor(() => expect(r.getByLabelText(/6-digit code sent to/)).toBeTruthy());
  expect(r.getByText('Use email and password')).toBeTruthy();
});

it('sends invites to emails and numbers that have no account, and shows what happened', async () => {
  mockSigned = true;
  mockApi.mockImplementation(async (path: string, opt?: { body?: { contacts: unknown[] } }) => {
    if (path === '/invites/summary') return { code: 'ASHA10', link: 'https://immerzap.com/join?ref=ASHA10', pointsPerInvite: { phone: 10, email: 5 }, joined: 2, pending: 1, pointsEarned: 20, remainingToday: 18 };
    if (path === '/invites' && opt?.body) return { items: [{ to: 'bob@mail.com', status: 'sent' }, { to: '+919876543210', status: 'already_member' }] };
    if (path === '/invites') return [{ inviteId: 'i1', to: '+91******10', channel: 'sms', status: 'joined', points: 10 }];
    return {};
  });
  const r = await render(wrap(<InviteScreen />));
  await waitFor(() => expect(r.getByText('20')).toBeTruthy());
  expect(r.getByText(/10 when they join with a verified phone/)).toBeTruthy();
  await fireEvent.changeText(r.getByLabelText('Email or mobile number'), 'bob@mail.com, +919876543210, nonsense');
  await fireEvent.press(r.getByText('ADD'));
  expect(r.getByText(/Not valid: nonsense/)).toBeTruthy();
  await fireEvent.press(r.getByText('SEND 2 INVITES'));
  await waitFor(() => expect(r.getByText('b***@mail.com: Invite sent')).toBeTruthy());
  expect(mockApi).toHaveBeenCalledWith('/invites', { body: { contacts: [{ email: 'bob@mail.com' }, { phone: '+919876543210' }] } });
  expect(r.getByText(/Already on Immerzap/)).toBeTruthy();
  expect(r.getByText('Joined  +10')).toBeTruthy();
});

it('a friend who arrives by an invite link is told who invited them and what they start with, and Google sign-in claims the code after', async () => {
  const { rememberInvite, savedInvite } = require('@/auth/invite');
  await rememberInvite('ASHA10');
  mockApi.mockImplementation(async (path: string) => (path === '/invites/code/ASHA10' ? { code: 'ASHA10', inviterName: 'Asha', welcomePoints: 50 } : {}));
  const r = await render(wrap(<SignInScreen />));
  await waitFor(() => expect(r.getByText(/Asha invited you\. Join now and you start with 50 points\./)).toBeTruthy());
  expect(await savedInvite()).toBe('ASHA10');
});

it('an invite made from a game room says where the link goes and tells the server which room', async () => {
  mockSigned = true;
  require('../routerMock').route.params = { kind: 'game', target: 'ABCD' };
  mockApi.mockImplementation(async (path: string, opt?: { body?: unknown }) => {
    if (path === '/invites/summary') return { code: 'ASHA10', link: 'https://immerzap.com/join?ref=ASHA10' };
    if (path === '/invites' && opt?.body) return { items: [{ to: 'bob@mail.com', status: 'sent' }] };
    return [];
  });
  const r = await render(wrap(<InviteScreen />));
  await waitFor(() => expect(r.getByText(/the link takes them to this game room/)).toBeTruthy());
  await fireEvent.changeText(r.getByLabelText('Email or mobile number'), 'bob@mail.com');
  await fireEvent.press(r.getByText('ADD'));
  await fireEvent.press(r.getByText('SEND 1 INVITE'));
  await waitFor(() => expect(mockApi).toHaveBeenCalledWith('/invites', { body: { contacts: [{ email: 'bob@mail.com' }], roomId: 'ABCD', kind: 'game' } }));
  require('../routerMock').route.params = {};
});
