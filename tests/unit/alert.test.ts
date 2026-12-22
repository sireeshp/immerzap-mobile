import { webAlert } from '@/web/alert';

const win = globalThis as unknown as { window: Record<string, unknown> };
beforeEach(() => { win.window = {}; });

test('one action: OK runs it, Cancel runs keep', () => {
  const yes = jest.fn(); const keep = jest.fn();
  win.window.confirm = () => true;
  webAlert('Remove?', 'x', [{ text: 'Keep', style: 'cancel', onPress: keep }, { text: 'Yes', onPress: yes }]);
  expect(yes).toHaveBeenCalled(); expect(keep).not.toHaveBeenCalled();
  yes.mockClear();
  win.window.confirm = () => false;
  webAlert('Remove?', 'x', [{ text: 'Keep', style: 'cancel', onPress: keep }, { text: 'Yes', onPress: yes }]);
  expect(yes).not.toHaveBeenCalled(); expect(keep).toHaveBeenCalled();
});

test('many actions: a number picks one, empty cancels', () => {
  const a = jest.fn(); const b = jest.fn(); const no = jest.fn();
  const buttons = [{ text: 'A', onPress: a }, { text: 'B', onPress: b }, { text: 'Cancel', style: 'cancel' as const, onPress: no }];
  win.window.prompt = () => '2';
  webAlert('Pick', undefined, buttons);
  expect(b).toHaveBeenCalled(); expect(a).not.toHaveBeenCalled();
  win.window.prompt = () => null;
  webAlert('Pick', undefined, buttons);
  expect(no).toHaveBeenCalled();
});

test('a notice with no buttons just shows', () => {
  const shown = jest.fn(); win.window.alert = shown;
  webAlert('Saved');
  expect(shown).toHaveBeenCalledWith('Saved');
});
