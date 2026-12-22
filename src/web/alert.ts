/** react-native-web ships an Alert that does nothing, so every confirm button on the website was dead. This gives it the browser's own dialogs. */
import { Alert, Platform, type AlertButton } from 'react-native';

type Show = (title: string, message?: string, buttons?: AlertButton[]) => void;

export const webAlert: Show = (title, message, buttons) => {
  const text = [title, message].filter(Boolean).join('\n\n');
  const list = buttons ?? [];
  const cancel = list.find(b => b.style === 'cancel');
  const actions = list.filter(b => b !== cancel);
  if (!actions.length) {
    window.alert(text);
    (cancel ?? list[0])?.onPress?.();
    return;
  }
  if (actions.length === 1) {
    if (window.confirm(text)) actions[0].onPress?.();
    else cancel?.onPress?.();
    return;
  }
  // Three or more choices: the browser has no menu, so ask for a number.
  const menu = actions.map((b, i) => `${i + 1}. ${b.text ?? ''}`).join('\n');
  const answer = window.prompt(`${text}\n\n${menu}\n\nType a number, or leave empty to cancel.`);
  const chosen = actions[Number(answer) - 1];
  if (chosen) chosen.onPress?.();
  else cancel?.onPress?.();
};

if (Platform.OS === 'web' && typeof window !== 'undefined') Alert.alert = webAlert;
