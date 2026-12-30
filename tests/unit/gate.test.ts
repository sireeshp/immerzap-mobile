import { featureForPath, isOn } from '@/api/gate';
import { canOpen, pathForScreen } from '@/api/menu';
import { firstMarket, startsIn, statusLine } from '@/components/BettingCard';

const access = (show: boolean) => ({ show, allowed: true, reason: null });

describe('feature gate', () => {
  it('hides what the layout switches off', () => {
    expect(isOn({ betting: false }, {}, 'betting')).toBe(false);
    expect(isOn({ betting: true }, {}, 'betting')).toBe(true);
  });
  it('hides what access says not to show', () => {
    expect(isOn({ paid_games: true }, { paid_games: access(false) }, 'paid_games')).toBe(false);
    expect(isOn({}, { casino: access(true) }, 'casino')).toBe(true);
  });
  it('does not hide what the server does not mention, or has no feature', () => {
    expect(isOn({}, {}, 'brand_new')).toBe(true);
    expect(isOn({ a: false }, {}, undefined)).toBe(true);
  });
  it('finds a screen\'s feature by the longest matching path', () => {
    expect(featureForPath('/betting/bets')).toBe('betting');
    expect(featureForPath('/shop/auctions')).toBe('auctions');
    expect(featureForPath('/shop/cart')).toBe('shop');
    expect(featureForPath('/shows/create')).toBe('game_builder');
    expect(featureForPath('/account/privacy')).toBeUndefined();
    expect(featureForPath('/bettingx')).toBeUndefined();
  });
});

describe('server menu', () => {
  it('opens the app\'s screen when it has one, else the generic one', () => {
    expect(pathForScreen('screen_friends')).toBe('/social/friends');
    expect(pathForScreen('screen_gifts')).toBe('/screen/screen_gifts');
  });
  it('does not offer a form it cannot draw', () => {
    const form = { screenId: 'screen_unknown_form', layout: 'form', modules: [{ type: 'language_list', dataUrl: '/content/locales' }] };
    const list = { screenId: 'screen_gifts', layout: 'list', modules: [{ type: 'session_list', dataUrl: '/cowatch' }] };
    expect(canOpen('screen_unknown_form', form)).toBe(false);
    expect(canOpen('screen_gifts', list)).toBe(true);
    expect(canOpen('screen_unknown')).toBe(false);
  });
});

describe('betting card', () => {
  it('says what is happening in the match', () => {
    expect(statusLine({ status: 'live', score: '2-2', clock: "86'" })).toBe("2-2 · 86'");
    expect(statusLine({ status: 'finished', score: '2-1' })).toBe('Final 2-1');
    expect(statusLine({ status: 'pre', startsInSeconds: 52 })).toBe('Starts in 1 min');
    expect(startsIn(7800)).toBe('Starts in 2 h 10 min');
  });
  it('shows the first market only', () => {
    const m = [{ marketType: 'Winner', label: 'A' }, { marketType: 'Winner', label: 'B' }, { marketType: 'Total', label: 'Over' }];
    expect(firstMarket(m).map(x => x.label)).toEqual(['A', 'B']);
    expect(firstMarket([])).toEqual([]);
  });
});

import { activePath, pathForNavItem, linksThatFit, splitTabs, tabsOf } from '@/api/nav';

describe('server tabs', () => {
  it('keeps the known addresses and gives a new container its own', () => {
    expect(pathForNavItem({ action: 'LoadContainer', containerId: 'container_bet' })).toBe('/predict');
    expect(pathForNavItem({ action: 'LoadContainer', containerId: 'container_news' })).toBe('/c/container_news');
    expect(pathForNavItem({ action: 'OpenSearch' })).toBe('/search');
    expect(pathForNavItem({ action: 'Mystery', containerId: 'container_x' })).toBeUndefined();
    expect(pathForNavItem({ action: 'LoadContainer' })).toBeUndefined();
  });
  it('draws tabs in the server\'s order and drops what it cannot open', () => {
    const tabs = tabsOf([{ itemId: 'b', action: 'LoadContainer', containerId: 'container_play' }, { itemId: 'a', action: 'LoadContainer', containerId: 'container_home' }, { itemId: 'z', action: 'Nope' }]);
    expect(tabs.map(t => t.item.itemId)).toEqual(['b', 'a']);
  });
  it('knows which tab a page is in', () => {
    const tabs = [{ path: '/' }, { path: '/predict' }, { path: '/c/container_news' }];
    expect(activePath(tabs, '/')).toBe('/');
    expect(activePath(tabs, '/predict')).toBe('/predict');
    expect(activePath(tabs, '/c/container_news')).toBe('/c/container_news');
    expect(activePath(tabs, '/betting')).toBeUndefined();
  });
});

describe('More tab', () => {
  it('leaves four or fewer alone', () => {
    expect(splitTabs([1, 2, 3, 4])).toEqual({ main: [1, 2, 3, 4], more: [] });
  });
  it('shows four and puts the rest under More', () => {
    expect(splitTabs([1, 2, 3, 4, 5, 6])).toEqual({ main: [1, 2, 3, 4], more: [5, 6] });
    expect(splitTabs([1, 2, 3, 4, 5]).more).toEqual([5]);
  });
  it('does not make search a tab', () => {
    expect(tabsOf([{ itemId: 's', action: 'OpenSearch' }, { itemId: 'h', action: 'LoadContainer', containerId: 'container_home' }]).map(t => t.item.itemId)).toEqual(['h']);
  });
});

describe('website header', () => {
  it('shows every link on a wide screen', () => {
    expect(linksThatFit(1440, 6)).toBe(6);
    expect(linksThatFit(1280, 6)).toBe(6);
  });
  it('folds into More only when they do not fit', () => {
    expect(linksThatFit(1000, 6)).toBeLessThan(6);
    expect(linksThatFit(1000, 3)).toBe(3);
    expect(linksThatFit(1440, 12)).toBeLessThan(12);
  });
});

import { compact } from '@/play/cash';
describe('compact numbers', () => {
  it('writes counts short', () => {
    expect(compact(999, false)).toBe('999');
    expect(compact(1000, false)).toBe('1K');
    expect(compact(12500, false)).toBe('12.5K');
    expect(compact(3200000, false)).toBe('3.2M');
    expect(compact(1000, true)).toBe('1K');
    expect(compact(250000, true)).toBe('2.5L');
    expect(compact(20000000, true)).toBe('2Cr');
  });
});
