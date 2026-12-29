import { render, screen } from '@testing-library/react-native';
import { PlayerPhoto } from '@/components/ui';

test('without a picture, the initials are drawn in a circle', async () => {
  await render(<PlayerPhoto url={null} name="Smriti Mandhana" />);
  expect(screen.getByText('SM')).toBeTruthy();
});
