import ActivityKit
import SwiftUI
import WidgetKit

struct MatchLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: MatchActivityAttributes.self) { context in
      LockScreenScore(state: context.state)
        .padding(16)
        .activityBackgroundTint(Color(red: 0.03, green: 0.04, blue: 0.08))
        .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) { TeamScore(name: context.state.home, score: context.state.homeScore) }
        DynamicIslandExpandedRegion(.trailing) { TeamScore(name: context.state.away, score: context.state.awayScore) }
        DynamicIslandExpandedRegion(.center) { Text(statusText(context.state)).font(.caption).foregroundStyle(.secondary) }
        DynamicIslandExpandedRegion(.bottom) {
          if let event = context.state.lastEvent, !event.isEmpty { Text(event).font(.footnote).lineLimit(1) }
        }
      } compactLeading: {
        Text("\(context.state.homeScore)").bold()
      } compactTrailing: {
        Text("\(context.state.awayScore)").bold()
      } minimal: {
        Text("\(context.state.homeScore)-\(context.state.awayScore)").font(.caption2)
      }
    }
  }
}

private func statusText(_ s: MatchActivityAttributes.ContentState) -> String {
  switch s.status {
  case "done": return "Full time"
  case "pre": return "Starting soon"
  default: return s.clock ?? "Live"
  }
}

struct TeamScore: View {
  let name: String
  let score: Int
  var body: some View {
    VStack(spacing: 2) {
      Text(name).font(.caption).lineLimit(1)
      Text("\(score)").font(.title2).bold().monospacedDigit()
    }
  }
}

struct LockScreenScore: View {
  let state: MatchActivityAttributes.ContentState
  var body: some View {
    VStack(spacing: 8) {
      HStack {
        TeamScore(name: state.home, score: state.homeScore).frame(maxWidth: .infinity)
        Text(statusText(state)).font(.caption).foregroundStyle(.secondary)
        TeamScore(name: state.away, score: state.awayScore).frame(maxWidth: .infinity)
      }
      if let event = state.lastEvent, !event.isEmpty {
        Text(event).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
      }
    }
    .foregroundStyle(.white)
  }
}
