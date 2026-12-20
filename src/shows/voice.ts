/**
 * A game room has no call of its own on the server, so its host opens a voice
 * room and posts its id in the game's chat. Only the host's word is taken.
 */
export const VOICE_LINE = 'Voice room: ';

export function voiceRoomIn(chat: { userId: string; text: string }[], hostId: string): string | undefined {
  for (let i = chat.length - 1; i >= 0; i--) {
    const { userId, text } = chat[i];
    if (userId === hostId && text.startsWith(VOICE_LINE)) {
      const id = text.slice(VOICE_LINE.length).trim();
      if (/^[A-Za-z0-9_-]{1,64}$/.test(id)) return id;
    }
  }
}
