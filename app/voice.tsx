/** Talk to the app: ask for a screen, a search or a game. */
import { router, type Href } from 'expo-router';
import { Screen, SignedIn } from '@/components/ui';
import { destination } from '@/voice/commands';
import { VoiceChat, type ToolAnswer } from '@/voice/VoiceChat';
import { tr } from '@/i18n/tr';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/' as Href));

async function carryOut(name: string, args: Record<string, unknown>): Promise<ToolAnswer> {
  if (name !== 'app_command') return { ok: false, message: 'This app cannot do that.' };
  const to = await destination(String(args.command ?? ''));
  if (!to) return { ok: false, message: 'Not something you can do by voice. Tell the person to tap it themselves.' };
  return { ok: true, message: `Opening ${to.name}.`, after: () => { leave(); router.navigate(to.path as Href); } };
}

export default function VoiceScreen() {
  return (
    <Screen title={tr('Talk to Immerzap')} screenId="screen_voice" fill>
      <SignedIn why={tr('Sign in to talk to Immerzap.')}><VoiceChat purpose="assistant" onTool={carryOut} onClose={leave} /></SignedIn>
    </Screen>
  );
}
