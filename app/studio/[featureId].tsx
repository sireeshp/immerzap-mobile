/** An old link to one tool: the Studio is one screen, so open it with that tool chosen. */
import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

export default function FeatureLink() {
  const { featureId } = useLocalSearchParams<{ featureId: string }>();
  return <Redirect href={`/studio?tool=${encodeURIComponent(featureId)}` as Href} />;
}
