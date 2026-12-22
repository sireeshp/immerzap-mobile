/** The lock-screen and Dynamic Island view of a live match. Needs a native build. */
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'MatchLive',
  displayName: 'Match score',
  frameworks: ['SwiftUI', 'ActivityKit', 'WidgetKit'],
  deploymentTarget: '16.4',
};
