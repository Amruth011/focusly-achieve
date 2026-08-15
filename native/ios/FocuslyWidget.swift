// Home-screen widget for Focusly Achieve (iOS, WidgetKit).
// After `npx cap add ios`: in Xcode add a Widget Extension target named "FocuslyWidget"
// and replace its main Swift file with this one. Enable an App Group
// (group.app.lovable.focusly) on both the app and the widget target so the app can
// hand the feed token to the widget.

import WidgetKit
import SwiftUI

private let appGroup = "group.app.lovable.focusly"
private let feedBase = "https://dquicusrttuxyyfbmzxj.supabase.co/functions/v1/widget-feed"

struct FeedLine: Decodable { let text: String; let sub: String? }
struct FeedSection: Decodable { let title: String; let lines: [FeedLine] }
struct Feed: Decodable { let headline: String; let sections: [FeedSection] }

struct FocuslyEntry: TimelineEntry {
    let date: Date
    let feed: Feed?
    let message: String?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> FocuslyEntry {
        FocuslyEntry(date: Date(), feed: nil, message: "Loading…")
    }

    func getSnapshot(in context: Context, completion: @escaping (FocuslyEntry) -> Void) {
        load { completion($0) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<FocuslyEntry>) -> Void) {
        load { entry in
            let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date())!
            completion(Timeline(entries: [entry], policy: .after(next)))
        }
    }

    private func load(_ completion: @escaping (FocuslyEntry) -> Void) {
        let defaults = UserDefaults(suiteName: appGroup)
        guard let token = defaults?.string(forKey: "feedToken"), !token.isEmpty else {
            completion(FocuslyEntry(date: Date(), feed: nil,
                                    message: "Open Focusly Achieve → Widgets to connect."))
            return
        }
        let tz = -TimeZone.current.secondsFromGMT() / 60
        guard let url = URL(string: "\(feedBase)?token=\(token)&format=json&tz=\(tz)") else {
            completion(FocuslyEntry(date: Date(), feed: nil, message: "Bad feed URL"))
            return
        }
        var request = URLRequest(url: url)
        request.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: request) { data, _, _ in
            let feed = data.flatMap { try? JSONDecoder().decode(Feed.self, from: $0) }
            completion(FocuslyEntry(date: Date(), feed: feed,
                                    message: feed == nil ? "Offline" : nil))
        }.resume()
    }
}

struct FocuslyWidgetView: View {
    var entry: FocuslyEntry

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(entry.feed?.headline ?? "Focusly Achieve")
                .font(.system(size: 13, weight: .semibold))
            if let message = entry.message {
                Text(message).font(.system(size: 12)).foregroundStyle(.secondary)
            }
            ForEach(Array((entry.feed?.sections ?? []).prefix(2).enumerated()), id: \.offset) { _, section in
                VStack(alignment: .leading, spacing: 3) {
                    Text(section.title.uppercased())
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(.secondary)
                    ForEach(Array(section.lines.prefix(4).enumerated()), id: \.offset) { _, line in
                        HStack(spacing: 5) {
                            Circle().frame(width: 3, height: 3)
                            Text(line.text).font(.system(size: 12)).lineLimit(1)
                            Spacer(minLength: 0)
                            if let sub = line.sub {
                                Text(sub).font(.system(size: 9)).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .padding(12)
    }
}

@main
struct FocuslyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "FocuslyWidget", provider: Provider()) { entry in
            FocuslyWidgetView(entry: entry)
        }
        .configurationDisplayName("Focusly Achieve")
        .description("Your live tasks, plan and habits.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}
