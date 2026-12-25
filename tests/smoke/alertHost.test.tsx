/** The website's dialog: every choice is a real button, not a number typed into a browser box. */
import { act, fireEvent, render } from '@testing-library/react-native';
import { AlertHost } from '@/web/AlertHost';
import { webAlert } from '@/web/alert';

it('shows each choice as a button, runs the one pressed, and cancel runs the cancel action', async () => {
  const pub = jest.fn(); const priv = jest.fn(); const no = jest.fn();
  const r = await render(<AlertHost />);
  await act(async () => { webAlert('Watch together', 'Who may find it?', [{ text: 'Cancel', style: 'cancel', onPress: no }, { text: 'Public party', onPress: pub }, { text: 'Private party', onPress: priv }]); });
  expect(r.getByText('Watch together')).toBeTruthy();
  expect(r.getByText('Who may find it?')).toBeTruthy();
  await fireEvent.press(r.getByText('Private party'));
  expect(priv).toHaveBeenCalled(); expect(pub).not.toHaveBeenCalled();
  expect(r.queryByText('Watch together')).toBeNull();

  await act(async () => { webAlert('Remove?', 'x', [{ text: 'Keep', style: 'cancel', onPress: no }, { text: 'Remove', style: 'destructive', onPress: pub }]); });
  await fireEvent.press(r.getByText('Keep'));
  expect(no).toHaveBeenCalledTimes(1);
});

it('a notice with no buttons gets an OK, and dialogs queue one after another', async () => {
  const r = await render(<AlertHost />);
  await act(async () => { webAlert('First'); webAlert('Second', 'later'); });
  expect(r.getByText('First')).toBeTruthy(); expect(r.queryByText('Second')).toBeNull();
  await fireEvent.press(r.getByText('OK'));
  expect(r.getByText('Second')).toBeTruthy();
});
