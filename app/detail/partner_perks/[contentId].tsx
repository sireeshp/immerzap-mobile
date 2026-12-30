import { Redirect, useLocalSearchParams } from 'expo-router';

/** Older links to a partner perk went to the video page; its own page shows the cost, terms and the unlock button. */
export default function PartnerPerkLink() {
  const { contentId } = useLocalSearchParams<{ contentId: string }>();
  return <Redirect href={`/partner/${encodeURIComponent(contentId ?? '')}` as never} />;
}
