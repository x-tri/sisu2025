import UIKit
import XCTest
@testable import XTRISISU

final class ProgressTests: XCTestCase {
    private let grades = Array(repeating: 770.0, count: 5)
    private let factors = SubjectValues(redacao: 1, linguagens: 2, humanas: 1, natureza: 3, matematica: 1, enem: nil)

    func testPlannerSuggestsOnlyFeasibleTenths() {
        let weights = WeightSet(year: 2026, semester: 1, pesos: factors, minimos: nil)
        let gains = grades.indices.map { PointPlan.gain(index: $0, grades: grades, weights: weights, cutoff: 801.46) }
        XCTAssertEqual(gains, [nil, 125.9, nil, 83.9, nil])
        XCTAssertNil(PointPlan.gain(index: 1, grades: grades, weights: weights, cutoff: 770))
        let minima = SubjectValues(redacao: 801, linguagens: nil, humanas: nil, natureza: nil, matematica: nil, enem: 780)
        let restricted = WeightSet(year: 2026, semester: 1, pesos: factors, minimos: minima)
        XCTAssertNil(PointPlan.gain(index: 1, grades: grades, weights: restricted, cutoff: 771))
        XCTAssertEqual(PointPlan.gain(index: 0, grades: grades, weights: restricted, cutoff: 771), 80)
    }

    private func record(_ cut: Double, semester: Int = 1, modality: Int = 41, previous: Simulation? = nil) -> Simulation {
        let course = CourseInfo(name: "Medicina", university: "UFGD", campus: nil, city: nil, state: nil, degree: nil, schedule: nil)
        let option = Modality(modalityCode: modality, modalityName: "Modalidade", cutScore: cut, vacancies: nil, partialScores: nil, reference: nil)
        let year = YearScores(year: 2026, semester: semester, modalities: [option])
        return Simulation(code: 5, course: course, year: year, modality: option,
                          weights: WeightSet(year: 2026, semester: semester, pesos: factors, minimos: nil),
                          consulted: Date(timeIntervalSince1970: cut), previous: previous)
    }

    func testDeltaOnlyForSameCourseSemesterAndModality() {
        let first = record(801.46)
        XCTAssertNil(first.option?.change)
        XCTAssertEqual(record(799.06, previous: first).option?.change, -2.4)
        XCTAssertNil(record(799.06, semester: 2, previous: first).option?.change)
        XCTAssertNil(record(799.06, modality: 686, previous: first).option?.change)
        XCTAssertNil(record(0, previous: first).option?.change)
    }

    @MainActor func testProgressRestoredWithoutLosingWeightsOrGoals() throws {
        let suite = UUID().uuidString
        let defaults = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let shelf = CourseShelf(defaults: defaults)
        let item = record(801.46)
        shelf.record(item, university: "UFGD", complete: true, verdict: .below(31.46))
        shelf.saveGoal(item.key, values: [0, 125.9, 0, 0, 0])
        let data = CourseShelf(defaults: defaults).data
        XCTAssertEqual(data.earned, [.first, .plan])
        XCTAssertEqual(data.lastID, item.id)
        XCTAssertEqual(data.recent.first?.weights?.pesos.ordered, factors.ordered)
        XCTAssertEqual(data.goals[item.key], [0, 125.9, 0, 0, 0])
    }
}

extension ProgressTests {
    func testCollectionExcludesHiddenAwardsAndCountsSchools() {
        var data = ProgressData()
        data.earned = [.first, .above, .strategy, .plan, .following]
        data.schools = ["ufma", "ufrn"]
        let book = MedalCollection(data, items: Achievement.allCases.filter { $0 != .following })
        XCTAssertEqual(book.count, "4 de 6")
        XCTAssertTrue(book.hint(.explore).hasPrefix("2 de 5"))
        XCTAssertEqual(MedalCollection(data, items: Achievement.allCases).count, "5 de 7")
    }

    @MainActor func testAllMedalsHaveDistinctArtwork() {
        let files = Achievement.allCases.compactMap { UIImage(named: "medal_\($0.rawValue)")?.pngData() }
        XCTAssertEqual(Set(files).count, Achievement.allCases.count)
    }
}
