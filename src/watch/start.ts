/** Starting a watch party. Every time, the host says who may find it; private is the plain choice. */
import { router, type Href } from 'expo-router';
import { Alert } from 'react-native';
import { watch } from './watchApi';

export function startParty(contentId: string, moduleId: string, title: string, name?: string) {
  const create = (open: boolean) => () => {
    watch.create(contentId, moduleId, title, name, open)
      .then(code => router.push(`/watch/${code}` as Href))
      // The server says why, such as a title it will not show to strangers.
      .catch(e => Alert.alert('Watch together', (e as Error).message));
  };
  Alert.alert(
    'Watch together',
    'A private party is joined with your code. A public party is also offered to other people watching this video, who see its title and your name.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Public party', onPress: create(true) },
      { text: 'Private party', onPress: create(false) },
    ],
  );
}
