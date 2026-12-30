/** Post text with @handles and #tags you can tap. A #tag opens that tag's posts; an @handle opens the person. */
import { Text } from 'react-native';
import { api } from '@/api/http';
import { go } from '@/components/ui';
import { colors, sizes } from '@/theme/tokens';
import { enc } from './api';

const TOKEN = /([@#][\p{L}\p{N}_]{2,30})/gu;

async function openHandle(handle: string) {
  try {
    const u = await api<{ userId?: string; user_id?: string; id?: string }>(`/users/${enc(handle)}`);
    const id = u.userId ?? u.user_id ?? u.id;
    if (id) go(`/people/${enc(id)}`);
  } catch { /* no such person: nothing opens */ }
}

export function RichText({ text, size = sizes.m }: { text: string; size?: number }) {
  const parts = text.split(TOKEN);
  return (
    <Text style={{ color: colors.text, fontSize: size, lineHeight: Math.round(size * 1.45) }} selectable>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p;
        const tag = p[0] === '#';
        const word = p.slice(1);
        return <Text key={i} accessibilityRole="link" style={{ color: colors.brand, fontWeight: '600' }} onPress={() => (tag ? go(`/social/tag/${enc(word.toLowerCase())}`) : openHandle(word))}>{p}</Text>;
      })}
    </Text>
  );
}
