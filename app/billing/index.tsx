import { Redirect } from 'expo-router';

/** Billing moved under Account. */
export default function BillingScreen() {
  return <Redirect href={"/account/billing" as never} />;
}
