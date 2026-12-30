/** Settings: one place to reach the account's settings pages (they already exist under /account). */
import { Card, Muted } from '@/components/ui';
import { go } from '@/components/ui';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

const PAGES: { title: string; detail: string; path: string }[] = [
  { title: 'Appearance', detail: 'Dark, Light or follow your device', path: '/account/appearance' },
  { title: 'Language', detail: 'Choose the language of the app', path: '/account/language' },
  { title: 'Alerts', detail: 'What we notify you about', path: '/account/alerts' },
  { title: 'Profile', detail: 'Your name and details', path: '/account/details' },
  { title: 'Avatar', detail: 'Your picture and look', path: '/account/avatar' },
  { title: 'Security', detail: 'Password and sign-in', path: '/account/security' },
  { title: 'Privacy', detail: 'Your data and what is shared', path: '/account/privacy' },
  { title: 'Location', detail: 'Where you play from', path: '/account/location' },
  { title: 'Connected accounts', detail: 'Linked sign-ins and services', path: '/account/connected' },
  { title: 'Blocked people', detail: 'Who you have blocked', path: '/account/blocked' },
  { title: 'Devices', detail: 'Where you are signed in', path: '/account/devices' },
  { title: 'Subscription', detail: 'Your plan and billing', path: '/account/plans' },
];

export default function Settings(_: FeatureProps) {
  return (
    <>
      <Muted>{tr('Your room, language, alerts and account in one list.')}</Muted>
      {PAGES.map(p => <Card key={p.path} title={tr(p.title)} detail={tr(p.detail)} onPress={() => go(p.path)} />)}
    </>
  );
}
