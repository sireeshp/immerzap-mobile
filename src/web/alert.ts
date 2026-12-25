/**
 * react-native-web ships an Alert that does nothing, so every confirm button on the website was dead.
 * This gives it a dialog drawn like the rest of the app (`AlertHost`, mounted once at the root). Before the host exists,
 * or in a test, it falls back to the browser's own dialogs.
 */
import { Alert, Platform, type AlertButton } from 'react-native';

type Show = (title: string, message?: string, buttons?: AlertButton[]) => void;

export interface Dialog { id: number; title: string; message?: string; buttons: AlertButton[] }
let hosted = 0;
let nextId = 0;
let queue: Dialog[] = [];
const watchers = new Set<() => void>();
const tell = () => watchers.forEach(w => w());
/** The root mounts one host; while it is there, dialogs are drawn in the app. */
export const attachDialogHost = () => { hosted++; return () => { hosted--; }; };
export const watchDialogs = (w: () => void) => { watchers.add(w); return () => { watchers.delete(w); }; };
export const currentDialog = (): Dialog | undefined => queue[0];
export const closeDialog = (id: number) => { queue = queue.filter(d => d.id !== id); tell(); };

export const webAlert: Show = (title, message, buttons) => {
  if (hosted > 0) {
    queue = [...queue, { id: ++nextId, title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] }];
    tell();
    return;
  }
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
