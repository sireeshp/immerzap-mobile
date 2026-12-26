/** Live chat of a video. The server keeps these messages only for a short while. */
import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/ui';
import { Chat } from '@/social/Chat';
import { tr } from '@/i18n/tr';

export default function LiveChatScreen() {
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  return (
    <Screen title={tr('Live chat')}>
      <Chat path={`/chat/${encodeURIComponent(roomId)}/messages`} maxLength={300} />
    </Screen>
  );
}
