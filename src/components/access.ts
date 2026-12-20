/** Why the server sent no video address for a paid video, and what the viewer can do about it. */
import type { VideoAccess } from '@/types/content';

export interface LockedVideo { message: string; label: string; path?: string }

const named = (plan?: string) => (plan ? `the ${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan` : 'a higher plan');

export function lockFor(access: VideoAccess | undefined): LockedVideo | undefined {
  if (!access?.locked) return undefined;
  if (access.reason === 'sign_in') return { message: 'Sign in to watch this video.', label: 'SIGN IN', path: '/sign-in' };
  if (access.reason === 'plan') return { message: `This video needs ${named(access.plan)}.`, label: 'SEE PLANS', path: '/account/plans' };
  if (access.reason === 'pass') return { message: 'This video needs an event pass.', label: 'SEE PASSES', path: '/passes' };
  return { message: 'This video is not available right now.', label: 'UNAVAILABLE' };
}
