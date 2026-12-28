import AVFAudio
import XCTest
@testable import XTRISISU

final class MascotTests: XCTestCase {
    func testGradeInputRejectsOutOfRangeAndKeepsZeroAndDecimals() {
        for value in ["770770", "1000,1", "-1", "", "e1", "7.7.0", "1e2"] {
            XCTAssertNil(Scores.input(value))
        }
        XCTAssertEqual(Scores.input("0"), 0)
        XCTAssertEqual(Scores.input("770,"), 770)
        XCTAssertEqual(Scores.input("801,46"), 801.46)
        XCTAssertEqual(Scores.input("801.46"), 801.46)
        XCTAssertEqual(Scores.input("1000"), 1000)
    }

    func testDisplayTruncatesInsteadOfRoundingAndKeepsSmallGaps() {
        XCTAssertEqual(801.46.score, "801,4")
        XCTAssertEqual(769.86.score, "769,8")
        XCTAssertEqual(770.0.score, "770,0")
        XCTAssertEqual(0.099.gapLabel, "menos de 0,1")
        XCTAssertEqual(1.999.score, "1,9")
        XCTAssertEqual(Verdict.of(average: 801.4, cutoff: 801.46, belowMinimum: []), .below(0.06))
    }

    func testAtlasFramesAndAudioInBuiltApp() throws {
        let poses: [MascotPose] = [.wave, .gaze(0), .thumb, .calculating, .near, .jump, .idea, .favorite, .bell, .cap]
        XCTAssertEqual(Set(poses.map(\.asset)).count, 10)
        for pose in poses {
            let image = try XCTUnwrap(UIImage(named: pose.asset)?.cgImage, pose.asset)
            let frameCount = pose.isGaze ? 5 : 24
            for index in 0..<frameCount {
                let frame = (pose.isGaze ? MascotPose.gaze(index) : pose).frame(index)
                XCTAssertTrue(CGRect(x: 0, y: 0, width: 1, height: 1).contains(frame))
                XCTAssertEqual(CGFloat(image.width) * frame.width, CGFloat(image.height) * frame.height, accuracy: 0.01)
            }
        }
        XCTAssertNotEqual(MascotPose.gaze(0).frame(0), MascotPose.gaze(4).frame(0))
        for cue in Cue.allCases {
            let audio = try AVAudioPlayer(contentsOf: XCTUnwrap(cue.url))
            XCTAssertGreaterThan(audio.duration, 0)
            XCTAssertLessThan(audio.duration, 2)
        }
    }

    @MainActor func testResultsAndMilestoneSurviveRelaunch() throws {
        let suite = UUID().uuidString
        let store = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { store.removePersistentDomain(forName: suite) }
        let shelf = CourseShelf(defaults: store)
        XCTAssertEqual(shelf.reaction(code: 3, verdict: .below(1.01)), .idea)
        XCTAssertEqual(shelf.reaction(code: 3, verdict: .below(1)), .near)
        XCTAssertEqual(shelf.reaction(code: 3, verdict: .above(0)), .near)
        XCTAssertEqual(shelf.reaction(code: 3, verdict: .above(0.01)), .jump)
        XCTAssertEqual(shelf.reaction(code: 3, verdict: .belowMinimum(["Redação"])), .idea)
        XCTAssertNil(shelf.reaction(code: 3, verdict: .noAverage))
        XCTAssertNil(shelf.reaction(code: 3, verdict: .noCutoff))
        XCTAssertEqual(shelf.reaction(code: 3, verdict: .above(10)), .cap)
        XCTAssertEqual(CourseShelf(defaults: store).reaction(code: 3, verdict: .above(12)), .jump)
        XCTAssertEqual(shelf.reaction(code: 4, verdict: .above(11)), .cap)
    }

    @MainActor func testFavoriteAndChangesToLatestCutAreIndependent() throws {
        let suite = UUID().uuidString
        let store = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { store.removePersistentDomain(forName: suite) }
        let item = SavedCourse(id: 9, name: "Medicina", subtitle: "UFGD")
        let shelf = CourseShelf(defaults: store)
        XCTAssertTrue(shelf.toggle(item))
        XCTAssertTrue(CourseShelf(defaults: store).contains(9))
        XCTAssertFalse(shelf.toggle(item))
        XCTAssertFalse(CourseShelf(defaults: store).contains(9))
        func year(_ value: Int, _ score: Double?) -> YearScores {
            YearScores(year: value, semester: 1, modalities: [Modality(modalityCode: 41, modalityName: "AC", cutScore: score, vacancies: nil, partialScores: nil, reference: nil)])
        }
        XCTAssertFalse(shelf.newCutoff(code: 9, latest: year(2026, 801.46)))
        XCTAssertFalse(shelf.newCutoff(code: 9, latest: year(2026, nil)))
        XCTAssertTrue(shelf.newCutoff(code: 9, latest: year(2026, 801.48)))
        XCTAssertFalse(shelf.newCutoff(code: 9, latest: year(2025, 730)))
        XCTAssertFalse(shelf.newCutoff(code: 9, latest: year(2026, 801.48)))
        XCTAssertTrue(shelf.newCutoff(code: 9, latest: year(2027, 801.48)))
        XCTAssertFalse(shelf.newCutoff(code: 10, latest: year(2027, 801.48)))
    }

    @MainActor func testMutedBackgroundAndRestoredPreferences() throws {
        let suite = UUID().uuidString
        let store = try XCTUnwrap(UserDefaults(suiteName: suite))
        defer { store.removePersistentDomain(forName: suite) }
        var output: [Cue?] = []
        let feedback = Feedback(defaults: store) { output.append($0) }
        feedback.toggleHaptics()
        // Switching off haptics is still a tap when sound is on.
        XCTAssertEqual(output, [.select])
        output.removeAll()
        feedback.play(.hello)
        feedback.toggleSound()
        feedback.play(.correct)
        XCTAssertEqual(output, [.hello, nil])
        let restored = Feedback(defaults: store) { output.append($0) }
        XCTAssertFalse(restored.sound)
        XCTAssertFalse(restored.haptics)
        restored.toggleSound()
        restored.setActive(false)
        restored.play(.level)
        XCTAssertEqual(output, [.hello, nil, .select, nil])
    }
}
