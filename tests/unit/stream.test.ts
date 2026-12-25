import { QueryClient } from '@tanstack/react-query';
import { parseFrame } from '@/api/sse';
import { handleUserEvent, sayEvent } from '@/api/userStream';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

describe('server-sent frames', () => {
  it('reads the snapshot frame the server sends first', () => {
    const { event } = parseFrame('event: snapshot\ndata: {"matchId": "sp_demo_lions_kings", "revision": 11}');
    expect(event?.event).toBe('snapshot');
    expect(JSON.parse(event!.data).revision).toBe(11);
  });
  it('reads id, a multi-line data field and the retry wait', () => {
    const r = parseFrame('retry: 3000\nid: m:00000009:0\nevent: ball.completed\ndata: {"a":\ndata: 1}');
    expect(r.retry).toBe(3000);
    expect(r.event).toEqual({ id: 'm:00000009:0', event: 'ball.completed', data: '{"a":\n1}' });
  });
  it('treats keepalive comments and the bare retry frame as nothing', () => {
    expect(parseFrame(': keepalive').event).toBeUndefined();
    expect(parseFrame('retry: 3000').event).toBeUndefined();
  });
});

describe('private stream events', () => {
  const frame = (type: string, payload: object, eventId = `u_${type}_1`) => ({ id: eventId, event: type, data: JSON.stringify({ eventId, eventType: type, sequence: 1, payload }) });
  it('says what a settled pick means, in the server words', () => {
    expect(sayEvent('prediction.settled', { result: 'correct', reward: { type: 'points', value: 50 } })?.text).toBe('Correct! +50 pts');
    expect(sayEvent('prediction.settled', { result: 'missed', reward: { type: 'points', value: -50, status: 'deducted' } })?.text).toBe('Not this time −50 pts');
    expect(sayEvent('prediction.settled', { result: 'missed' })?.tone).toBe('bad');
    expect(sayEvent('wallet.updated')).toBeNull();
  });
  it('refreshes what an event touches, once per event even if replayed', () => {
    const client = new QueryClient();
    const spy = jest.spyOn(client, 'invalidateQueries');
    const seen = new Set<string>();
    handleUserEvent(client, frame('wallet.updated', {}), seen);
    expect(spy).toHaveBeenCalledWith({ queryKey: ['betting'] });
    spy.mockClear();
    expect(handleUserEvent(client, frame('wallet.updated', {}), seen)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });
});
