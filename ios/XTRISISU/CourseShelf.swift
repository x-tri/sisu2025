import SwiftUI

struct SavedCourse: Codable, Identifiable, Equatable {
    let id: Int
    let name: String
    let subtitle: String
}

/// All local. Saving a course is independent of authorizing notifications.
@MainActor @Observable
final class CourseShelf {
    private let defaults: UserDefaults
    private(set) var favorites: [SavedCourse]
    private static let progressKey = "sisu.progress.v1"
    private(set) var data: ProgressData {
        didSet { defaults.set(try? JSONEncoder().encode(data), forKey: Self.progressKey) }
    }
    private static let key = "sisu.favoriteCourses"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        data = defaults.data(forKey: Self.progressKey).flatMap {
            try? JSONDecoder().decode(ProgressData.self, from: $0)
        } ?? ProgressData()
        favorites = defaults.data(forKey: Self.key).flatMap {
            try? JSONDecoder().decode([SavedCourse].self, from: $0)
        } ?? []
        if !favorites.isEmpty { unlock(.favorite) }
    }

    func unlock(_ badge: Achievement) {
        if !data.earned.contains(badge) { data.earned.insert(badge) }
    }

    func saveGoal(_ key: String, values: [Double]) {
        data.goals[key] = values
        unlock(.plan)
    }

    func record(_ item: Simulation, university: String?, complete: Bool, verdict: Verdict) {
        var next = data
        next.recent.removeAll { $0.id == item.id }
        next.recent.insert(item, at: 0)
        if complete {
            next.lastID = item.id
            next.earned.insert(.first)
            if case .above(let d) = verdict, d > 0 { next.earned.insert(.above) }
        }
        if let name = university?.trimmingCharacters(in: .whitespacesAndNewlines), !name.isEmpty, next.schools.count < 5 {
            next.schools.insert(name.lowercased())
            if next.schools.count >= 5 { next.earned.insert(.explore) }
        }
        let keep = Set(next.recent.prefix(12).map(\.id) + favorites.map(\.id))
        next.recent.removeAll { !keep.contains($0.id) && $0.id != next.lastID }
        data = next
    }

    func contains(_ id: Int) -> Bool { favorites.contains { $0.id == id } }

    @discardableResult func toggle(_ item: SavedCourse) -> Bool {
        let save = !contains(item.id)
        if save { favorites.insert(item, at: 0); unlock(.favorite) }
        else { favorites.removeAll { $0.id == item.id } }
        defaults.set(try? JSONEncoder().encode(favorites), forKey: Self.key)
        return save
    }

    /// Compare only the latest edition on each fetch, not manual year or quota changes.
    /// A first visit, missing reference or older response is not a new cutoff.
    func newCutoff(code: Int, latest: YearScores?) -> Bool {
        guard let latest, let cut = latest.ampla?.effectiveCut else { return false }
        let key = "sisu.lastCut.\(code)"
        let old = defaults.array(forKey: key) as? [Int]
        let entry = [latest.id, Int((cut * 100).rounded())]
        if let old, old.count == 2, old[0] > latest.id { return false }
        defaults.set(entry, forKey: key)
        return old.map { $0.count == 2 && $0 != entry } ?? false
    }

    /// Purely a visual milestone. The minimums and verdict have already been applied.
    func reaction(code: Int, verdict: Verdict) -> MascotPose? {
        switch verdict {
        case .above(0): return .near
        case .above(let difference):
            let key = "sisu.cap.\(code)"
            if difference >= 10, !defaults.bool(forKey: key) {
                defaults.set(true, forKey: key)
                return .cap
            }
            return .jump
        case .below(let difference): return difference <= 1 ? .near : .idea
        case .belowMinimum: return .idea
        case .noAverage, .noCutoff: return nil
        }
    }
}

struct FavoriteList: View {
    @Environment(CourseShelf.self) private var shelf
    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            Label("Meus favoritos", systemImage: "heart.fill").font(.headline).foregroundStyle(Theme.accentEdge)
            ForEach(shelf.favorites) { item in
                HStack {
                    NavigationLink(value: Step.result(code: item.id)) {
                        Group {
                            if let record = shelf.data.recent.first(where: { $0.id == item.id }) {
                                SimulationSummary(item: record, compact: true)
                            } else {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(item.name).font(.headline)
                                    Text(item.subtitle).font(.caption).foregroundStyle(Theme.inkSoft)
                                }
                            }
                        }
                        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                        .contentShape(.rect)
                    }
                    .buttonStyle(RowButtonStyle())
                    Button {
                        shelf.toggle(item)
                        Feedback.shared.play(.tap)
                    } label: {
                        Image(systemName: "heart.fill").foregroundStyle(Theme.accentEdge).frame(width: 44, height: 44)
                    }
                    .accessibilityLabel("Remover \(item.name), \(item.subtitle), dos favoritos")
                }
            }
        }.card()
    }
}
