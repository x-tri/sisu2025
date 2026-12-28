import SwiftUI
import UserNotifications

struct AlertTarget: Codable, Hashable, Identifiable {
    let id: Int
    var mode: Int?
    var edition: Int?

    static func parse(_ raw: String?, fallback: Int?) -> [Self] {
        let rows = (raw ?? "").split(separator: ",").prefix(30).compactMap { row -> Self? in
            let fields = row.split(separator: ":", omittingEmptySubsequences: false)
            guard fields.count == 3, let code = Int(fields[0]), code > 0,
                  let mode = Int(fields[1]), mode > 0, let year = Int(fields[2]),
                  year > 0, [1, 2].contains(year % 10) else { return nil }
            return Self(id: code, mode: mode, edition: year)
        }
        if rows.isEmpty, let fallback, fallback > 0 { return [Self(id: fallback)] }
        return rows
    }
}

struct Bulletin: Codable, Identifiable, Hashable {
    enum Group: String, Codable, CaseIterable {
        case courses = "Cursos", sisu = "SISU", news = "Novidades", medals = "Conquistas"
    }
    let id: String
    let title: String
    let body: String
    var group: Group
    var date = Date()
    var targets: [AlertTarget] = []
    var direction: String?
    var medal: Achievement?
    var read = false
    var pose: MascotPose {
        if let medal { return medal.info.2 }
        if direction == "down" { return .thumb }
        if direction == "up" { return .idea }
        return group == .news ? .wave : .bell
    }

    static let releaseID = "news:inbox-1"
    static func release(_ medals: Int) -> Self {
        Self(id: releaseID, title: "Agora o sino guarda seus avisos",
             body: medals > 0 ? "Você já ganhou \(medals == 1 ? "1 medalha" : "\(medals) medalhas"). As próximas conquistas e novidades ficam aqui, mesmo se você dispensar o aviso." : "Encontre as novidades do SISU e suas conquistas num só lugar. Toque no sino para voltar quando quiser.", group: .news)
    }
    static func notification(_ n: UNNotification) -> Self {
        let content = n.request.content
        let info = content.userInfo
        let targets = AlertTarget.parse(info["targets"] as? String, fallback: (info["course_code"] as? NSNumber)?.intValue)
        let group: Group = info["category"] as? String == "sisu" || targets.isEmpty ? .sisu : .courses
        return Self(id: info["event_id"] as? String ?? n.request.identifier, title: content.title, body: content.body,
                    group: group, date: n.date, targets: targets, direction: info["direction"] as? String)
    }
}

@MainActor @Observable
final class Inbox {
    static let shared = Inbox()
    private static let cache = "sisu.inbox.v1"
    private let defaults: UserDefaults
    private(set) var items: [Bulletin] {
        didSet { defaults.set(try? JSONEncoder().encode(items), forKey: Self.cache) }
    }
    var banners: Bool { didSet { defaults.set(banners, forKey: "sisu.banners") } }
    var news: Bool { didSet { defaults.set(news, forKey: "sisu.news") } }
    var supportsModes = false
    var inviting = false
    var presenting = false
    var featured: Bulletin?
    var banner: Bulletin?
    var selected: Bulletin?
    var unread: Int { items.filter { !$0.read }.count }
    private var lastRefresh: Date?
    private let oldInstall: Bool
    private var ready = false
    var currentTarget: AlertTarget?

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        items = defaults.data(forKey: Self.cache).flatMap { try? JSONDecoder().decode([Bulletin].self, from: $0) } ?? []
        banners = defaults.object(forKey: "sisu.banners") as? Bool ?? true
        news = defaults.object(forKey: "sisu.news") as? Bool ?? true
        oldInstall = defaults.bool(forKey: "sisu.greeted") || defaults.data(forKey: "sisu.progress.v1") != nil
    }

    func start(earned: Set<Achievement>, onHome: Bool, canInvite: Bool = false) {
        guard !ready else { return }
        ready = true
        // Keep the invitation separate from release announcements. An update, a
        // notification tap or a second activation must not count as a first launch.
        let firstLaunch = !oldInstall && !defaults.bool(forKey: "sisu.opened") && !defaults.bool(forKey: Bulletin.releaseID)
        defaults.set(true, forKey: "sisu.opened")
        inviting = firstLaunch && canInvite && onHome && !presenting && Push.shared.opened == nil
        let launch = Bulletin.release(earned.intersection(Achievement.available).count)
        if !defaults.bool(forKey: launch.id) {
            receive(launch, animate: false)
            if onHome && oldInstall && news && !presenting && Push.shared.opened == nil {
                featured = launch
            } else {
                defaults.set(true, forKey: launch.id)
            }
        }
    }
    func seenRelease() {
        defaults.set(true, forKey: Bulletin.releaseID)
        mark(Bulletin.releaseID)
    }
    func earned(_ badges: Set<Achievement>) {
        for medal in Achievement.available where badges.contains(medal) {
            receive(Bulletin(id: "medal:\(medal.rawValue)", title: medal.info.0, body: medal.story,
                             group: .medals, medal: medal), animate: false)
        }
    }
    func receive(_ item: Bulletin, animate: Bool) {
        guard !items.contains(where: { $0.id == item.id }) else { return }
        items = Array(([item] + items).sorted { $0.date > $1.date }.prefix(100))
        if animate && banners && featured == nil && !presenting && !inviting { banner = item }
    }
    func mark(_ id: String? = nil) {
        items = items.map { row in
            var row = row
            if id == nil || id == row.id { row.read = true }
            return row
        }
    }
    func open(_ item: Bulletin) {
        inviting = false
        banner = nil
        featured = nil
        receive(item, animate: false)
        mark(item.id)
        if item.targets.count == 1, let target = item.targets.first { go(target); return }
        if item.id == Bulletin.releaseID { presenting = false; featured = item; return }
        selected = item
        presenting = true
    }
    func go(_ target: AlertTarget) {
        presenting = false
        selected = nil
        currentTarget = target
        Push.shared.opened = target.id
    }
    func preview() {
        presenting = false
        banner = Bulletin(id: "example", title: "Assim chegam seus avisos", body: "Este é um teste. Deslize para cima para fechar ou toque para abrir a central.", group: .news)
    }
    struct Feed: Decodable {
        struct Post: Decodable {
            let id, title, body: String
            let timestamp: Double
            let course_code: Int?
        }
        let items: [Post]
        let version: Int
    }
    func refresh() async {
        let center = UNUserNotificationCenter.current()
        for item in await center.deliveredNotifications() { receive(.notification(item), animate: false) }
        if let lastRefresh, Date().timeIntervalSince(lastRefresh) < 60 { return }
        lastRefresh = Date()
        var request = URLRequest(url: API.base.appending(path: "push/inbox"))
        request.timeoutInterval = 12
        guard let (data, response) = try? await URLSession.shared.data(for: request),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let feed = try? JSONDecoder().decode(Feed.self, from: data) else { return }
        supportsModes = feed.version >= 2
        let last = defaults.double(forKey: "sisu.newsCursor")
        for post in feed.items.reversed() where post.timestamp > last {
            let age = Date(timeIntervalSince1970: post.timestamp / 1000)
            receive(Bulletin(id: post.id, title: post.title, body: post.body, group: .sisu, date: age,
                             targets: AlertTarget.parse(nil, fallback: post.course_code)),
                    animate: post.id == feed.items.first?.id && Date().timeIntervalSince(age) < 86400)
        }
        if let latest = feed.items.first { defaults.set(max(last, latest.timestamp), forKey: "sisu.newsCursor") }
    }
}
