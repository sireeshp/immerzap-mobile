/**
 * Watch together: the same six-digit party the headset app joins.
 * The server holds the host's play state; everyone else follows it.
 */

import { API_BASE } from '@/api/client';

export interface Membership {
  memberId: string;
  key: string;
}

export interface Round {
  n: number;
  question: string;
  options: string[];
  status: 'open' | 'locked' | 'resolved';
  secondsLeft: number;
  answer: number | null;
  counts: number[];
  myChoice: number | null;
}

export interface Score { memberId: string; name: string; points: number; correct: number }

export interface PartyState {
  code: string;
  contentId: string;
  moduleId: string;
  title?: string;
  startsAt?: number | null;
  playing: boolean;
  positionSec: number;
  isHost: boolean;
  callAvailable: boolean;
  members: { memberId: string; name: string }[];
  messages: { messageId: string; memberId: string; name: string; text: string }[];
  round?: Round | null;
  leaderboard?: Score[];
  reactions?: { id: string; memberId: string; name: string; kind: string }[];
}

type Joined = PartyState & Membership;

async function call<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(`${API_BASE}/watch${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const problem = await res.json().catch(() => ({}));
    throw new Error(typeof problem.detail === 'string' ? problem.detail : `Watch party error ${res.status}`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

// Membership for this run of the app, so moving between screens does not rejoin.
const memberships = new Map<string, Membership>();

function remember(joined: Joined): Membership {
  const me = { memberId: joined.memberId, key: joined.key };
  memberships.set(joined.code, me);
  return me;
}

export const watch = {
  async create(contentId: string, moduleId: string, title: string, name = 'Host') {
    const joined = await call<Joined>('', { contentId, moduleId, title, name });
    remember(joined);
    return joined.code;
  },
  async join(code: string, name = 'Guest') {
    return memberships.get(code) ?? remember(await call<Joined>(`/${code}/join`, { name }));
  },
  state: (code: string, me: Membership) =>
    call<PartyState>(`/${code}?memberId=${encodeURIComponent(me.memberId)}&key=${encodeURIComponent(me.key)}`),
  setPlayback: (code: string, me: Membership, playing: boolean, positionSec: number) =>
    call(`/${code}/state`, { ...me, playing, positionSec }),
  send: (code: string, me: Membership, text: string) => call(`/${code}/messages`, { ...me, text }),
  ask: (code: string, me: Membership) => call(`/${code}/rounds`, { ...me, seconds: 45 }),
  vote: (code: string, me: Membership, n: number, choice: number) => call(`/${code}/rounds/${n}/vote`, { ...me, choice }),
  resolve: (code: string, me: Membership, n: number, answer: number) => call(`/${code}/rounds/${n}/resolve`, { ...me, answer }),
  react: (code: string, me: Membership, kind: string) => call(`/${code}/reactions`, { ...me, kind }),
  async leave(code: string, me: Membership) {
    memberships.delete(code);
    await call(`/${code}/leave`, { ...me });
  },
  /** The key goes after '#', which is never sent to the server's logs. */
  callUrl: (code: string, me: Membership) =>
    `${API_BASE}/watch/call#code=${code}&memberId=${encodeURIComponent(me.memberId)}&key=${encodeURIComponent(me.key)}`,
};
