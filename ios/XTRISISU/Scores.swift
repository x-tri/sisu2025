import Foundation
import Observation

@Observable
final class Scores {
    static let subjects = ["Redação", "Linguagens", "Humanas", "Natureza", "Matemática"]
    private static let storageKey = "sisu_scores"

    /// Redação, linguagens, humanas, natureza, matemática (the order of web/lib/score-core.ts).
    var values: [Double] {
        didSet { UserDefaults.standard.set(values, forKey: Self.storageKey) }
    }

    init() {
        let stored = UserDefaults.standard.array(forKey: Self.storageKey) as? [Double] ?? []
        values = stored.count == 5 && stored.allSatisfy(Self.isValid) ? stored : Array(repeating: 0, count: 5)
    }

    /// All five filled. Like the site, nothing is compared until then, so a half-typed
    /// set of scores is never averaged with zeros.
    var complete: Bool { values.allSatisfy { $0 > 0 } }

    static func isValid(_ score: Double) -> Bool { score.isFinite && score >= 0 && score <= 1000 }

    /// Mirrors calculateWeightedScore in web/lib/score-core.ts: no average unless every
    /// weight is known and their sum is positive, so we never invent equal weights.
    static func weightedAverage(_ scores: [Double], weights: [Double?]) -> Double? {
        guard scores.count == 5, weights.count == 5, scores.allSatisfy(isValid) else { return nil }
        let known = weights.compactMap { $0 }.filter { $0.isFinite && $0 >= 0 }
        guard known.count == 5 else { return nil }
        let total = known.reduce(0, +)
        guard total > 0 else { return nil }
        return zip(scores, known).map(*).reduce(0, +) / total
    }

    func average(_ weights: [Double?]) -> Double? {
        complete ? Self.weightedAverage(values, weights: weights) : nil
    }

    /// Subjects (and "média") where the student is under the course's minimum.
    func belowMinimum(_ minimums: SubjectValues?, average: Double) -> [String] {
        guard let minimums else { return [] }
        var issues = Self.subjects.indices.compactMap { index -> String? in
            guard let minimum = minimums.ordered[index], values[index] < minimum else { return nil }
            return Self.subjects[index]
        }
        if let enem = minimums.enem, average < enem { issues.append("média") }
        return issues
    }

    static func selfCheck() {
        assert(weightedAverage([800, 700, 600, 500, 900], weights: [1, 1, 1, 1, 1]) == 700)
        assert(weightedAverage([1000, 0, 0, 0, 0], weights: [2, 0, 0, 0, 2]) == 500)
        assert(weightedAverage([700, 700, 700, 700, 700], weights: [1, nil, 1, 1, 1]) == nil)
        assert(weightedAverage([700, 700, 700, 700, 700], weights: [0, 0, 0, 0, 0]) == nil)
        assert(weightedAverage([1200, 700, 700, 700, 700], weights: [1, 1, 1, 1, 1]) == nil)

        assert(Verdict.of(average: 700, cutoff: 650, belowMinimum: []) == .above(50))
        assert(Verdict.of(average: 650, cutoff: 650, belowMinimum: []) == .above(0))
        assert(Verdict.of(average: 600, cutoff: 650, belowMinimum: []) == .below(50))
        assert(Verdict.of(average: 700, cutoff: 650, belowMinimum: ["Redação"]) == .belowMinimum(["Redação"]))
        assert(Verdict.of(average: 700, cutoff: nil, belowMinimum: []) == .noCutoff)
        assert(Verdict.of(average: nil, cutoff: 650, belowMinimum: []) == .noAverage)
    }
}

/// Where the student stands against one cut score.
enum Verdict: Equatable {
    case above(Double), below(Double), belowMinimum([String]), noCutoff, noAverage

    /// A score under one of the course's minimums is out, however high the average is.
    static func of(average: Double?, cutoff: Double?, belowMinimum: [String]) -> Verdict {
        guard let average else { return .noAverage }
        if !belowMinimum.isEmpty { return .belowMinimum(belowMinimum) }
        guard let cutoff else { return .noCutoff }
        return average >= cutoff ? .above(average - cutoff) : .below(cutoff - average)
    }
}

extension Double {
    var score: String { formatted(.number.precision(.fractionLength(2)).locale(Locale(identifier: "pt_BR"))) }
}
