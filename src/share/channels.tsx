/** Send a link by any route a person has: chat apps, text, email, LinkedIn, X, Facebook, Messenger, or the system share sheet.
 *  Instagram and TikTok have no way to be handed a link, so the link is copied and the app is opened to paste it. */
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { colors, radius, sizes, spacing } from '@/theme/tokens';
import { tr } from '@/i18n/tr';

export interface Shareable { url: string; text: string; title?: string }
const q = encodeURIComponent;

/** Opens an app's address; when the app is not there, the web address (or nothing). */
async function open(app: string, web?: string) {
  try { await Linking.openURL(app); } catch { if (web) await Linking.openURL(web).catch(() => undefined); }
}

const sep = Platform.OS === 'ios' ? '&' : '?';
/** A text message to one or more numbers, with the words ready. */
export const textTo = (numbers: string[], body: string) => Linking.openURL(`sms:${numbers.join(',')}${sep}body=${q(body)}`).catch(() => undefined);
/** An email with the words ready; many addresses go in Bcc so nobody sees the others. */
export const emailTo = (addresses: string[], subject: string, body: string) =>
  Linking.openURL(`mailto:${addresses.length > 1 ? '' : addresses[0] ?? ''}?${addresses.length > 1 ? `bcc=${q(addresses.join(','))}&` : ''}subject=${q(subject)}&body=${q(body)}`).catch(() => undefined);

type Channel = { key: string; label: string; icon: keyof typeof MaterialIcons.glyphMap; run: (s: Shareable) => void | Promise<void>; note?: string };
const copy = (s: Shareable) => Clipboard.setStringAsync(s.url).then(() => undefined).catch(() => undefined);

export const CHANNELS: Channel[] = [
  { key: 'whatsapp', label: 'WhatsApp', icon: 'chat', run: s => open(`whatsapp://send?text=${q(s.text)}`, `https://wa.me/?text=${q(s.text)}`) },
  { key: 'telegram', label: 'Telegram', icon: 'send', run: s => open(`tg://msg_url?url=${q(s.url)}&text=${q(s.text)}`, `https://t.me/share/url?url=${q(s.url)}&text=${q(s.text)}`) },
  { key: 'sms', label: 'Messages', icon: 'sms', run: s => textTo([], s.text) },
  { key: 'email', label: 'Email', icon: 'mail-outline', run: s => emailTo([], s.title ?? 'Join me on Immerzap', s.text) },
  { key: 'messenger', label: 'Messenger', icon: 'forum', run: s => open(`fb-messenger://share?link=${q(s.url)}`, `https://www.facebook.com/dialog/send?link=${q(s.url)}`) },
  { key: 'facebook', label: 'Facebook', icon: 'facebook', run: s => Linking.openURL(`https://www.facebook.com/sharer/sharer.php?u=${q(s.url)}`).then(() => undefined).catch(() => undefined) },
  { key: 'x', label: 'X', icon: 'alternate-email', run: s => open(`twitter://post?message=${q(s.text)}`, `https://twitter.com/intent/tweet?text=${q(s.text)}`) },
  { key: 'linkedin', label: 'LinkedIn', icon: 'work-outline', run: s => open(`linkedin://shareArticle?url=${q(s.url)}`, `https://www.linkedin.com/sharing/share-offsite/?url=${q(s.url)}`) },
  { key: 'reddit', label: 'Reddit', icon: 'forum', run: s => Linking.openURL(`https://www.reddit.com/submit?url=${q(s.url)}&title=${q(s.title ?? s.text)}`).then(() => undefined).catch(() => undefined) },
  { key: 'instagram', label: 'Instagram', icon: 'photo-camera', note: 'Link copied. Paste it in a message or your story.', run: async s => { await copy(s); await open('instagram://app', 'https://www.instagram.com/'); } },
  { key: 'tiktok', label: 'TikTok', icon: 'music-video', note: 'Link copied. Paste it in a message or your bio.', run: async s => { await copy(s); await open('snssdk1233://', 'https://www.tiktok.com/'); } },
];

/** A row of apps to send a link through, with Copy and the system share sheet at the end. */
export function ShareChannels({ link }: { link: Shareable }) {
  const [said, setSaid] = useState('');
  const say = (t: string) => { setSaid(t); setTimeout(() => setSaid(''), 3500); };
  const items: Channel[] = [
    ...CHANNELS,
    { key: 'copy', label: 'Copy link', icon: 'content-copy', note: 'Link copied.', run: copy },
    { key: 'more', label: 'More…', icon: 'share', run: s => { Share.share({ message: s.text, url: s.url, title: s.title }).catch(() => undefined); } },
  ];
  return (
    <View style={{ gap: spacing.s }}>
      <View style={styles.grid}>
        {items.map(c => (
          <Pressable key={c.key} accessibilityRole="button" accessibilityLabel={tr(c.label)} style={styles.item} onPress={() => { Promise.resolve(c.run(link)).then(() => { if (c.note) say(tr(c.note)); }); }}>
            <View style={styles.dot}><MaterialIcons name={c.icon} size={22} color={colors.text} /></View>
            <Text style={styles.label} numberOfLines={1}>{tr(c.label)}</Text>
          </Pressable>
        ))}
      </View>
      {said ? <Text style={styles.said}>{said}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  item: { width: 76, alignItems: 'center', gap: 4, paddingVertical: 4 },
  dot: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.surfaceHi, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.textMuted, fontSize: sizes.xs, fontWeight: '700' },
  said: { color: colors.win, fontSize: sizes.s, fontWeight: '700' },
});
