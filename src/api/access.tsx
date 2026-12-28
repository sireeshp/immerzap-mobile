/** What this person may see and use (`GET /app/access`). The server decides; the app only follows. */
import { LocationAck } from '@/components/LocationAck';
import { useQuery } from '@tanstack/react-query';
import { Button, Muted, Remedy } from '@/components/ui';
import { refreshGeo, useGeoPermission } from './geo';
import { api } from './http';
import { useKyc } from '@/kyc/status';
import { tr } from '@/i18n/tr';

export interface FeatureAccess {
  show: boolean;
  allowed: boolean;
  reason: string | null;
  needs?: 'sign_in' | 'verify_age' | 'verify_identity' | null;
  money?: boolean;
  limits?: { minAge: number | null; maxStakeMinor: number | null; dailyStakeMinor: number | null };
}

/** Empty until the server answers, and on a server without the route. */
const fetchAccess = () => api<Access>('/app/access');

interface Access { features: Record<string, FeatureAccess>; parental?: { timeUp: boolean; dailyTimeLimitMinutes: number | null } }

export function useAccess(): Record<string, FeatureAccess> {
  const access = useQuery({ queryKey: ['access'], queryFn: fetchAccess });
  return access.data?.features ?? {};
}

/** True once today's watch limit is used up. Asked again every minute while something is playing. */
export function useTimeUp(): boolean {
  const access = useQuery({ queryKey: ['access'], queryFn: fetchAccess, refetchInterval: 60_000 });
  return !!access.data?.parental?.timeUp;
}

/**
 * Card (or wallet) payment for digital things is off unless the server's
 * `digital_goods_checkout` switch turns it on for this store and country.
 */
export const useDigitalCheckout = () => useAccess().digital_goods_checkout?.show === true;

/** True while an age or identity check is in the way. Guests are asked to sign in when they act. */
export function useNeedsCheck(feature: string): boolean {
  const needs = useAccess()[feature]?.needs;
  return needs === 'verify_age' || needs === 'verify_identity';
}

/** What stands between this person and the feature, with the way past it. */
export function AccessNotice({ feature }: { feature: string }) {
  const access = useAccess()[feature];
  const location = useGeoPermission();
  const needs = access?.needs;
  const kyc = useKyc();
  const check = needs === 'verify_age' || needs === 'verify_identity';
  const lost = access?.reason === 'location_unknown' || access?.reason === 'location_conflict';
  return (
    <>
      {check ? (
        <>
          {kyc.inProgress ? null : <Muted>{needs === 'verify_age' ? 'Confirm your age to use this.' : 'Confirm your identity to use this.'}</Muted>}
          <Remedy reason={needs} />
        </>
      ) : null}
      {lost ? <Remedy reason={access.reason} /> : null}
      {/* Before real money, the region is confirmed once. */}
      {access?.money && access.show ? <LocationAck quiet /> : null}
      {/* Real money also depends on where the phone itself is. */}
      {!lost && access?.money && (location === 'ask' || location === 'blocked') ? (
        <>
          <Muted>{tr('Share your location so we can check what is allowed where you are. Only your country and state are sent.')}</Muted>
          <Button secondary label={tr('SHARE MY LOCATION')} onPress={() => { refreshGeo(true).catch(() => undefined); }} />
        </>
      ) : null}
    </>
  );
}
