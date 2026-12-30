/** Language: the picker lives on the account language screen; this opens it and shows the language in use. */
import { Button, go, Muted } from '@/components/ui';
import { chosenLanguage } from '@/i18n/language';
import { tr } from '@/i18n/tr';
import type { FeatureProps } from './registry';

export default function Language(_: FeatureProps) {
  return (
    <>
      <Muted>{tr('Choose the language for menus and text across the app. Over 80 languages, shown in their own names.')}</Muted>
      <Muted>{`${tr('Now')}: ${chosenLanguage()}`}</Muted>
      <Button label={tr('CHOOSE LANGUAGE')} onPress={() => go('/account/language')} />
    </>
  );
}
