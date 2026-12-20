/** expo-router, for rendering one screen on its own. Tests set `route`. */
const React = require('react');

const route = { params: {}, path: '/' };
const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismiss: jest.fn(), canGoBack: () => true, setParams: jest.fn() };
const Nothing = () => null;
const Pass = ({ children }) => React.createElement(React.Fragment, null, children);

module.exports = {
  route, router, useRouter: () => router,
  useLocalSearchParams: () => route.params, useGlobalSearchParams: () => route.params,
  usePathname: () => route.path, useSegments: () => route.path.split('/').filter(Boolean),
  useFocusEffect: effect => React.useEffect(effect, []),
  useNavigation: () => ({ setOptions: jest.fn(), addListener: () => () => undefined }),
  Link: Pass, Redirect: Nothing, Slot: Nothing,
  Stack: Object.assign(() => null, { Screen: Nothing }), Tabs: Object.assign(() => null, { Screen: Nothing }),
};
