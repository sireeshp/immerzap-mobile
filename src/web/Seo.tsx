/** Title and description for the website. Draws nothing, and nothing at all on a phone. */
import Head from 'expo-router/head';
import { Platform } from 'react-native';

export function Seo({ title, description, image, index = true }: {
  title: string; description?: string; image?: string; index?: boolean;
}) {
  if (Platform.OS !== 'web') return null;
  const full = title === 'Immerzap' ? title : `${title} · Immerzap`;
  return (
    <Head>
      <title>{full}</title>
      {description ? <meta name="description" content={description} /> : null}
      <meta property="og:title" content={full} />
      {description ? <meta property="og:description" content={description} /> : null}
      {image ? <meta property="og:image" content={image} /> : null}
      {index ? null : <meta name="robots" content="noindex" />}
    </Head>
  );
}
