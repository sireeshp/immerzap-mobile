import ActivityKit

/// What the lock screen shows. The widget extension (targets/match-live) has an identical copy:
/// keep both the same. `ContentState` uses the names the server sends in its live-activity updates.
public struct MatchActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var home: String
    public var away: String
    public var homeScore: Int
    public var awayScore: Int
    public var clock: String?
    public var status: String   // pre | live | done
    public var lastEvent: String?
  }
  public var matchId: String
  public init(matchId: String) { self.matchId = matchId }
}
