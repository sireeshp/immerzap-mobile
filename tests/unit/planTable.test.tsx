import { fireEvent, render, screen } from '@testing-library/react-native';
import { PlanCompare } from '@/components/PlanCompare';

const tiers = [
  { planId: 'free', name: 'Free', features: ['Chat'] },
  { planId: 'plus', name: 'Plus', features: ['Everything in Free', 'No ads'] },
];

describe('PlanCompare', () => {
  it('shows price, badge and button inside the table and selects on tap', async () => {
    const onSelect = jest.fn();
    const buy = jest.fn();
    await render(<PlanCompare tiers={tiers} selected="plus" onSelect={onSelect} prices={{ free: 'Free', plus: '£4.99' }} badges={{ plus: 'MOST PURCHASED' }}
      actions={{ plus: { label: 'SUBSCRIBE', onPress: buy } }} />);
    expect(screen.getByText('£4.99')).toBeTruthy();
    expect(screen.getByText('MOST PURCHASED')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('SUBSCRIBE Plus'));
    expect(buy).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Free'));
    expect(onSelect).toHaveBeenCalledWith('free');
  });
});
