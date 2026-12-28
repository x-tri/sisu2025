import XCTest
@testable import XTRISISU

final class ScoresTests: XCTestCase {
    private let defaults = UserDefaults.standard

    override func setUp() {
        super.setUp()
        defaults.removeObject(forKey: "sisu_scores")
        defaults.removeObject(forKey: "sisu_scores_filled")
    }

    override func tearDown() {
        defaults.removeObject(forKey: "sisu_scores")
        defaults.removeObject(forKey: "sisu_scores_filled")
        super.tearDown()
    }

    func testWeightedAverageUsesOnlyKnownWeights() {
        XCTAssertEqual(Scores.weightedAverage([800, 700, 600, 500, 900], weights: [1, 1, 1, 1, 1]), 700)
        XCTAssertEqual(Scores.weightedAverage([1000, 0, 0, 0, 0], weights: [2, 0, 0, 0, 2]), 500)
        XCTAssertNil(Scores.weightedAverage([700, 700, 700, 700, 700], weights: [1, nil, 1, 1, 1]))
        XCTAssertNil(Scores.weightedAverage([700, 700, 700, 700, 700], weights: [0, 0, 0, 0, 0]))
        XCTAssertNil(Scores.weightedAverage([1200, 700, 700, 700, 700], weights: [1, 1, 1, 1, 1]))
    }

    func testZeroIsAValidScoreWhenFilledIsTrue() {
        let scores = Scores()
        scores.values = [0, 700, 600, 500, 900]
        scores.filled = [true, true, true, true, true]

        XCTAssertTrue(scores.complete)
        XCTAssertEqual(scores.average([1, 1, 1, 1, 1]), 540)
    }

    func testIncompleteScoresHaveNoAverage() {
        let scores = Scores()
        scores.values = [900, 800, 700, 600, 500]
        scores.filled = [true, true, false, true, true]

        XCTAssertFalse(scores.complete)
        XCTAssertNil(scores.average([1, 1, 1, 1, 1]))
    }

    func testOldStoredZerosCountAsUnfilled() {
        defaults.set([900.0, 800.0, 0.0, 600.0, 500.0], forKey: "sisu_scores")

        let scores = Scores()

        XCTAssertEqual(scores.filled, [true, true, false, true, true])
        XCTAssertFalse(scores.complete)
    }

    func testVerdictComparesAtDisplayedPrecision() {
        XCTAssertEqual(Verdict.of(average: 650, cutoff: 650, belowMinimum: []), .above(0))
        XCTAssertEqual(Verdict.of(average: 567.136, cutoff: 567.14, belowMinimum: []), .above(0))
        XCTAssertEqual(Verdict.of(average: 650.004, cutoff: 650.006, belowMinimum: []), .below(0.01))
        XCTAssertEqual(Verdict.of(average: 600, cutoff: 650, belowMinimum: []), .below(50))
        XCTAssertEqual(Verdict.of(average: 700, cutoff: 650, belowMinimum: ["Redação"]), .belowMinimum(["Redação"]))
        XCTAssertEqual(Verdict.of(average: 700, cutoff: nil, belowMinimum: []), .noCutoff)
        XCTAssertEqual(Verdict.of(average: nil, cutoff: 650, belowMinimum: []), .noAverage)
    }

    func testScoreInputKeepsHundredthsWithoutTrailingZeros() {
        XCTAssertEqual(801.46.scoreInput, "801,46")
        XCTAssertEqual(800.0.scoreInput, "800")
        XCTAssertEqual(801.5.scoreInput, "801,5")
        XCTAssertEqual(Scores.input(801.46.scoreInput), 801.46)
    }

    func testBelowMinimumAlsoUsesDisplayedPrecision() {
        let scores = Scores()
        scores.values = [650.004, 700, 600, 500, 900]
        let minimums = SubjectValues(redacao: 650.0, linguagens: nil, humanas: nil,
                                     natureza: nil, matematica: nil, enem: nil)

        XCTAssertEqual(scores.belowMinimum(minimums, average: 700), [])
    }
}

final class ReferenceTests: XCTestCase {
    func testSearchPayloadKeepsHistoricalAndPartialProvenance() throws {
        let json = """
        {
          "total": 2,
          "pagination": {"total": 2, "has_next_page": false},
          "courses": [
            {
              "id": 123, "code": 8349, "name": "Medicina",
              "weights": {"peso_red": 1, "peso_ling": 1, "peso_ch": 1, "peso_cn": 2, "peso_mat": 2},
              "reference": {
                "edition": 2026, "semester": 1, "modality_id": "41",
                "modality_official_name": "Ampla concorrência", "cutoff": 778.02,
                "reference_type": "historical", "captured_at": "2026-11-15T13:46:33Z",
                "verification": {"status": "verified"}
              }
            },
            {
              "id": 124, "code": 9000, "name": "Direito",
              "reference": {
                "edition": 2026, "modality_id": "41", "cutoff": 0,
                "reference_type": "partial",
                "partial_scores": [{"day": "2", "score": 700.1}, {"day": 3, "score": 710.25}]
              }
            }
          ]
        }
        """

        let response = try API.decoder.decode(SearchResponse.self, from: Data(json.utf8))

        XCTAssertEqual(response.total, 2)
        XCTAssertEqual(response.pagination?.hasNextPage, false)
        let historical = try XCTUnwrap(response.courses[0].reference)
        XCTAssertEqual(historical.effectiveCutoff, 778.02)
        XCTAssertEqual(historical.typeLabel, "Corte histórico")
        XCTAssertEqual(historical.rowTypeLabel, "corte histórico")
        XCTAssertEqual(historical.verificationLabel, "conferido")
        XCTAssertEqual(historical.capturedDateLabel, "15/11/2026")
        XCTAssertEqual(historical.modalityShortName, "Ampla concorrência")

        let partial = try XCTUnwrap(response.courses[1].reference)
        XCTAssertEqual(partial.effectiveCutoff, 710.25)
        XCTAssertEqual(partial.typeLabel, "Corte parcial do 3º dia")
        XCTAssertEqual(partial.rowTypeLabel, "corte parcial")
    }

    func testModalityNamesAndZeroCutoffs() {
        XCTAssertEqual(Modality.shortName("Candidatos com deficiência (Ampla concorrência)", code: 816), "PcD · ampla")
        XCTAssertEqual(Modality.shortName("Candidatos com renda familiar (L3)", code: 5), "L3")
        XCTAssertEqual(Modality.shortName("Ampla concorrência", code: 41), "Ampla concorrência")

        let zero = Modality(modalityCode: 41, modalityName: "Ampla concorrência",
                            cutScore: 0, vacancies: nil, partialScores: nil, reference: nil)
        XCTAssertNil(zero.cut)

        let partial = Modality(modalityCode: 41, modalityName: "Ampla concorrência",
                               cutScore: 0, vacancies: nil,
                               partialScores: [PartialScore(day: "2", score: 700)], reference: nil)
        XCTAssertEqual(partial.effectiveCut, 700)
    }

    func testYearIdDistinguishesSemesters() {
        let first = YearScores(year: 2023, semester: nil, modalities: [])
        let second = YearScores(year: 2023, semester: 2, modalities: [])

        XCTAssertEqual(first.id, 20231)
        XCTAssertEqual(second.id, 20232)
    }
}

final class EventTests: XCTestCase {
    func testResultEventsUseRoundedGapAndSign() {
        let pass = API.resultEvents(course: 8349, gap: 0.004)
        XCTAssertEqual(pass.map(\.name), ["result_view", "result_pass"])
        XCTAssertEqual(pass.last?.gap, 0)

        let gap = API.resultEvents(course: 8349, gap: -12.345)
        XCTAssertEqual(gap.map(\.name), ["result_view", "result_gap"])
        XCTAssertEqual(gap.last?.gap, -12.35)

        let tie = API.resultEvents(course: 8349, gap: 0)
        XCTAssertEqual(tie.last?.name, "result_pass")
    }
}
