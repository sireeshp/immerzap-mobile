import { options, resultLine, words } from '@/casino/bets';
import { clearSlip, removeLeg, reprice, scoreLine, toggleLeg, useSlip } from '@/play/betting';
import { payLines } from '@/play/Paytable';
import { duration } from '@/play/PlaySafe';
import { renderHook, act } from '@testing-library/react-native';

it('expands the server’s bet choices', () => {
  expect(options('red|black|dozen1-3')).toEqual(['red', 'black', 'dozen1', 'dozen2', 'dozen3']);
  expect(words('autoCashOut')).toBe('auto cash out');
  expect(words('dragon_tiger')).toBe('dragon tiger');
});

it('says a result without the bookkeeping', () => {
  expect(resultLine({ number: 7, color: 'red', bets: [{}] })).toBe('number 7 · color red');
  expect(resultLine({ dice: [1, 2, 3] })).toBe('dice 1 2 3');
});

it('writes pay tables in words', () => {
  expect(payLines({ paytable: { redBlack: 2, straight: 36 } })).toEqual(['red black pays 2', 'straight pays 36']);
  expect(payLines({ paytable: [{ line: ['7', '7'], pays: 10 }] })).toEqual(['7 · 7 pays 10']);
  expect(payLines({ segments: [2, 2, 5] })).toEqual(['1 of 3 segments pay 5', '2 of 3 segments pay 2']);
  expect(payLines({ payouts: { low: [1, 2] }, rules: { dealerStands: true } })).toEqual(['low risk: 1, 2', 'dealer stands: yes']);
  expect(payLines({})).toEqual([]);
});

it('times a play session', () => {
  expect(duration(59)).toBe('0 min');
  expect(duration(3599)).toBe('59 min');
  expect(duration(3_900)).toBe('1 h 5 min');
});

it('keeps one selection per match on the slip', async () => {
  const leg = (selectionId: string, matchId: string) => ({ selectionId, matchId, label: selectionId, odds: 2, match: matchId, market: 'm' });
  const { result } = await renderHook(() => useSlip());
  await act(async () => { toggleLeg(leg('a', '1')); toggleLeg(leg('b', '1')); toggleLeg(leg('c', '2')); });
  expect(result.current.map(l => l.selectionId)).toEqual(['b', 'c']);
  await act(async () => { reprice([{ selectionId: 'b', odds: 3 }]); });
  expect(result.current[0].odds).toBe(3);
  await act(async () => { toggleLeg(leg('b', '1')); removeLeg('c'); });
  expect(result.current).toEqual([]);
  await act(async () => { clearSlip(); });
});

it('describes where a match is', () => {
  const match = { matchId: '1', sport: 's', league: 'l', home: 'a', away: 'b' };
  expect(scoreLine({ ...match, status: 'pre', startsInSeconds: 90 })).toBe('Starts in 2 min');
  expect(scoreLine({ ...match, status: 'finished', score: { home: 2, away: 1 } })).toBe('2 - 1 · Finished');
});
