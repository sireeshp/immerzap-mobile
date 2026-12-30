/** Messages are replaced by the Feed. The old address goes there. */
import { Redirect } from 'expo-router';

export default function Messages() {
  return <Redirect href="/social/feed" />;
}
