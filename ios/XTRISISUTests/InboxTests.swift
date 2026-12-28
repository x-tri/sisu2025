import XCTest
@testable import XTRISISU

final class InboxTests: XCTestCase {
    func testTarget() {
        let rows = AlertTarget.parse("17:686:20271,3:41:20272,0:41:20271,9:1:20273", fallback: nil)
        XCTAssertEqual(rows, [AlertTarget(id: 17, mode: 686, edition: 20271), AlertTarget(id: 3, mode: 41, edition: 20272)])
        XCTAssertEqual(AlertTarget.parse(nil, fallback: 19), [AlertTarget(id: 19)])
    }
    @MainActor func testReturningStudentAndReadState() async {
        let key = UUID().uuidString
        let prefs = UserDefaults(suiteName: key)!
        defer { prefs.removePersistentDomain(forName: key) }
        prefs.set(true, forKey: "sisu.greeted")
        let inbox = Inbox(defaults: prefs)
        inbox.start(earned: [.strategy], onHome: true)
        XCTAssertNotNil(inbox.featured)
        inbox.seenRelease()
        inbox.featured = nil
        inbox.earned([.plan, .first])
        inbox.earned([.first])
        XCTAssertEqual(inbox.unread, 2)
        let next = Inbox(defaults: prefs)
        next.start(earned: [.first], onHome: true)
        XCTAssertNil(next.featured)
        XCTAssertEqual(next.unread, 2)
        next.mark()
        next.earned([.plan])
        XCTAssertEqual(next.unread, 0)
    }
    @MainActor func testNoReleaseModalOnNewInstallationAndNoDuplicateBanner() async {
        let key = UUID().uuidString
        let prefs = UserDefaults(suiteName: key)!
        defer { prefs.removePersistentDomain(forName: key) }
        let inbox = Inbox(defaults: prefs)
        inbox.start(earned: [], onHome: true)
        XCTAssertNil(inbox.featured)
        let first = Bulletin(id: "sisu:1", title: "Parcial", body: "Teste", group: .sisu)
        inbox.receive(first, animate: true)
        XCTAssertEqual(inbox.banner?.id, first.id)
        inbox.banner = nil
        inbox.mark(first.id)
        inbox.receive(first, animate: true)
        XCTAssertNil(inbox.banner)
        XCTAssertEqual(inbox.unread, 1)
        inbox.banners = false
        inbox.receive(Bulletin(id: "cut:1", title: "Corte", body: "Teste", group: .courses), animate: true)
        XCTAssertNil(inbox.banner)
        XCTAssertEqual(inbox.unread, 2)
    }
    @MainActor func testInvitationOnlyOnceAndNotDuringUpdatesOrDeepLinks() async {
        for (available, home, returning) in [(true, true, false), (false, true, false), (true, false, false), (true, true, true)] {
            let key = UUID().uuidString
            let prefs = UserDefaults(suiteName: key)!
            defer { prefs.removePersistentDomain(forName: key) }
            prefs.set(returning, forKey: "sisu.greeted")
            let inbox = Inbox(defaults: prefs)
            inbox.start(earned: [], onHome: home, canInvite: available)
            XCTAssertEqual(inbox.inviting, available && home && !returning)
            if inbox.inviting {
                XCTAssertNil(inbox.featured)
                inbox.receive(Bulletin(id: "welcome", title: "SISU", body: "Parcial", group: .sisu), animate: true)
                XCTAssertNil(inbox.banner)
                inbox.inviting = false
            }
            let next = Inbox(defaults: prefs)
            next.start(earned: [], onHome: true, canInvite: true)
            XCTAssertFalse(next.inviting)
        }
    }
}
