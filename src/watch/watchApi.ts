/**
 * Watch together: the same six-digit party the headset app joins.
 * The server holds the host's play state; everyone else follows it.
 */

import { apiBase } from '@/api/config';
import { api } from '@/api/http';
import { onSignOut } from '@/state/session';
import type { Line, Marker, Shared } from './SharedScreen';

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
  sharedScreen?: Shared | null;
  leaderboard?: Score[];
  reactions?: { id: string; memberId: string; name: string; kind: string }[];
}

type Joined = PartyState & Membership;

const call = <T>(path: string, body?: object) => api<T>(`/watch${path}`, { body });

// Membership for this run of the app, so moving between screens does not rejoin.
const memberships = new Map<string, Membership>();
const joining = new Map<string, Promise<Membership>>();
onSignOut(() => memberships.clear());

function remember(joined: Joined): Membership {
  const me = { memberId: joined.memberId, key: joined.key };
  memberships.set(joined.code, me);
  return me;
}

export const watch = {
  /** `open` offers the party to other people watching the same video. */
  async create(contentId: string, moduleId: string, title: string, name = 'Host', open = false) {
    const joined = await call<Joined>('', { contentId, moduleId, title, name, public: open });
    remember(joined);
    return joined.code;
  },
  async join(code: string, name = 'Guest') {
    const known = memberships.get(code);
    if (known) return known;
    // Asked again before the first answer: share it, or the party gains a second copy of this person.
    let asked = joining.get(code);
    if (!asked) {
      asked = call<Joined>(`/${code}/join`, { name }).then(remember).finally(() => joining.delete(code));
      joining.set(code, asked);
    }
    return asked;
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
  share: (code: string, me: Membership, kind: string, markers: Marker[] = [], lines: Line[] = [], at?: { videoSec: number; space: 'video' | 'sphere' }) =>
    call(`/${code}/screen`, { ...me, kind, markers, lines, ...at }),
  stopSharing: (code: string, me: Membership) => call(`/${code}/screen/stop`, { ...me }),
  /** The key goes after '#', which is never sent to the server's logs. */
  callUrl: (code: string, me: Membership) =>
    `${apiBase()}/watch/call#code=${code}&memberId=${encodeURIComponent(me.memberId)}&key=${encodeURIComponent(me.key)}`,
};
