import Foundation

// The app reads the same Next.js API as xtrisisu.com, so all Supabase access and
// reference logic stay on the server.
enum API {
    static let base: URL = {
        #if DEBUG
        // Lets the simulator tests point at a local stand-in for the API.
        if let raw = ProcessInfo.processInfo.environment["XTRI_API_BASE"], let url = URL(string: raw) {
            return url
        }
        #endif
        return URL(string: "https://xtrisisu.com/api")!
    }()
    static let privacyPolicy = URL(string: "https://xtrisisu.com/politica-de-privacidade")!

    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        return decoder
    }()

    static func get<T: Decodable>(_ path: String, query: [URLQueryItem] = []) async throws -> T {
        var components = URLComponents(url: base.appending(path: path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { components.queryItems = query }
        var request = URLRequest(url: components.url!)
        request.timeoutInterval = 20
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }
        return try decoder.decode(T.self, from: data)
    }

    static func search(_ text: String, state: String, limit: Int = 50, offset: Int = 0) async throws -> SearchPage {
        var query = [
            URLQueryItem(name: "limit", value: String(min(max(limit, 1), 100))),
            URLQueryItem(name: "offset", value: String(max(offset, 0))),
        ]
        if text.count >= 2 { query.append(URLQueryItem(name: "q", value: text)) }
        if !state.isEmpty { query.append(URLQueryItem(name: "state", value: state)) }
        let response: SearchResponse = try await get("courses", query: query)
        let total = response.total ?? response.pagination?.total ?? response.courses.count
        let hasMore = response.pagination?.hasNextPage
            ?? (max(offset, 0) + response.courses.count < total)
        return SearchPage(courses: response.courses, total: total, hasMore: hasMore && !response.courses.isEmpty)
    }

    static func states() async throws -> [String] {
        try await get("filters", query: [URLQueryItem(name: "type", value: "states")])
    }

    static func course(code: Int) async throws -> CourseDetail {
        try await get("courses/\(code)")
    }

    static func stats() async throws -> DashboardStats {
        try await get("stats")
    }

    /// One id per launch, never stored: it only tells one student's simulations from another's.
    private static let session = UUID().uuidString.lowercased()

    /// One result shown, as the site records it: result_view plus result_pass or result_gap.
    /// Only the course and the rounded gap go — never the scores. The event is sent once per
    /// course and sign, fire and forget, so a lost count never gets in the student's way.
    static func resultEvents(course code: Int, gap: Double) -> [ResultEvent] {
        let rounded = Scores.rounded2(gap)
        return [
            ResultEvent(name: "result_view", courseCode: code, gap: rounded),
            ResultEvent(name: rounded >= 0 ? "result_pass" : "result_gap", courseCode: code, gap: rounded),
        ]
    }

    static func trackResult(course code: Int, gap: Double) {
        #if targetEnvironment(simulator)
        guard ProcessInfo.processInfo.environment["XTRI_TRACK_EVENTS"] == "1" else { return }
        #endif
        for event in resultEvents(course: code, gap: gap) {
            var request = URLRequest(url: base.appending(path: "events"))
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try? JSONSerialization.data(withJSONObject: [
                "session_id": session, "event": event.name, "path": "/app/ios",
                "course_code": event.courseCode, "gap": event.gap,
            ])
            Task { _ = try? await URLSession.shared.data(for: request) }
        }
    }

    /// The two rules that decide a green or orange badge, checked against real payload shapes.
    static func selfCheck() {
        let json = """
        {"year": 2026, "modalities": [
          {"modality_code": 816, "modality_name": "AC_PCD - Candidatos com deficiência (Ampla concorrência)", "cut_score": 488.1},
          {"modality_code": 41, "modality_name": "Ampla concorrência", "cut_score": 567.14},
          {"modality_code": 682, "modality_name": "Escola pública", "cut_score": 0}
        ]}
        """
        let year = try! decoder.decode(YearScores.self, from: Data(json.utf8))
        assert(year.ampla?.cut == 567.14)        // a quota named "ampla" is not ampla concorrência
        assert(year.modalities[2].cut == nil)    // a zero cut score means "no data"
        assert(year.id == 20261)                 // no semester in the payload means the first
        assert(Modality.shortName("Candidatos com deficiência (Ampla concorrência)", code: 816) == "PcD · ampla")
        assert(Modality.shortName("Candidatos com renda familiar (L3)", code: 5) == "L3")
        assert(resultEvents(course: 8349, gap: 0.004).map(\.name) == ["result_view", "result_pass"])
        assert(resultEvents(course: 8349, gap: -12.345).last?.name == "result_gap")
        assert(resultEvents(course: 8349, gap: -12.345).last?.gap == -12.35)
        // The events route refuses any session id that is not a lowercase UUID v4.
        assert(session.wholeMatch(of: /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/) != nil)
    }
}

// MARK: - /api/courses

struct ResultEvent: Equatable {
    let name: String
    let courseCode: Int
    let gap: Double
}

struct SearchPage {
    let courses: [CourseSummary]
    let total: Int
    let hasMore: Bool
}

struct SearchResponse: Decodable {
    let courses: [CourseSummary]
    let total: Int?
    let pagination: Pagination?

    struct Pagination: Decodable {
        let total: Int?
        let hasNextPage: Bool?
    }
}

struct CourseSummary: Decodable, Identifiable {
    let id: Int
    let code: Int
    let name: String
    let university: String?
    let campus: String?
    let city: String?
    let state: String?
    let degree: String?
    let schedule: String?
    let universityAcronym: String?
    let weights: SearchWeights?
    let reference: Reference?
}

struct SearchWeights: Decodable {
    let pesoRed, pesoLing, pesoCh, pesoCn, pesoMat: Double?

    /// Same order as `Scores.values`.
    var ordered: [Double?] { [pesoRed, pesoLing, pesoCh, pesoCn, pesoMat] }
}

enum ReferenceType: String, Decodable {
    case partial, final, historical
}

struct ReferenceVerification: Decodable {
    let status: String?
}

struct Reference: Decodable {
    let edition: Int
    let semester: Int?
    let cutoff: Double?
    let minimums: SubjectValues?
    let modalityId: String?
    let modalityOfficialName: String?
    let referenceType: ReferenceType?
    let partialScores: [PartialScore]?
    let capturedAt: String?
    let verification: ReferenceVerification?

    /// The stored cut score, or the latest positive partial when the cutoff is still partial.
    var effectiveCutoff: Double? {
        if let cutoff, cutoff > 0 { return cutoff }
        return latestPartial?.score
    }

    var latestPartial: PartialScore? {
        partialScores?.filter { $0.score > 0 }.max { $0.dayNumber < $1.dayNumber }
    }

    var typeLabel: String {
        switch referenceType {
        case .partial:
            if let day = latestPartial?.dayNumber, day > 0 { return "Corte parcial do \(day)º dia" }
            return "Corte parcial"
        case .final: return "Nota definitiva"
        case .historical: return "Corte histórico"
        case nil: return "Nota de corte"
        }
    }

    /// Compact label for a search row: "corte parcial · 2026".
    var rowTypeLabel: String {
        switch referenceType {
        case .partial: return "corte parcial"
        case .final: return "corte final"
        case .historical: return "corte histórico"
        case nil: return "corte"
        }
    }

    var verificationLabel: String? {
        switch verification?.status?.lowercased() {
        case "verified": return "conferido"
        case "stale": return "pode estar desatualizado"
        case "unverified": return "não conferido"
        default: return nil
        }
    }

    /// "2026-11-15T13:46:33Z" → "15/11/2026".
    var capturedDateLabel: String? {
        guard let capturedAt else { return nil }
        let parts = capturedAt.prefix(10).split(separator: "-")
        guard parts.count == 3 else { return nil }
        return "\(parts[2])/\(parts[1])/\(parts[0])"
    }

    var modalityShortName: String {
        Modality.shortName(modalityOfficialName ?? "Ampla concorrência", code: modalityId.flatMap(Int.init))
    }

    func provenance(edition: String) -> String {
        let title = referenceType == .historical ? "Corte histórico de \(edition)" : typeLabel
        var parts = [title]
        if let date = capturedDateLabel { parts.append("atualizado em \(date)") }
        if let verificationLabel { parts.append(verificationLabel) }
        return parts.joined(separator: " · ")
    }
}

// MARK: - /api/stats

/// The home dashboard: what students simulated, then the SISU's rankings in ampla concorrência.
struct DashboardStats: Decodable {
    /// What students simulated on the site and in the app over the last `days`.
    struct Trending: Decodable {
        struct Course: Decodable, Identifiable {
            let name: String
            let students: Int
            /// Part of the students who simulated this course, from 0 to 1.
            let share: Double
            /// Students of the previous window, when the server sends the comparison.
            let previousStudents: Int?
            /// Change in students compared with the previous window.
            let delta: Int?
            var id: String { name }
        }

        let days: Int
        let previousDays: Int?
        let students: Int
        let simulations: Int
        let passRate: Double?
        /// Verdicts-based approval probability; `passRate` is the legacy name.
        let approvalProbability: Double?
        /// Passed + failed verdicts behind `approvalProbability`.
        let verdicts: Int?
        let courses: [Course]

        var approval: Double? { approvalProbability ?? passRate }
        var comparisonDays: Int { previousDays ?? days }
        var hasComparison: Bool { previousDays != nil || courses.contains { $0.delta != nil } }
    }

    struct Totals: Decodable {
        let courses, institutions, states, applications: Int
        let edition: Int?
    }

    /// Every offer with the same course name, summed.
    struct Course: Decodable, Identifiable {
        let name: String
        let applicants: Int
        let offers: Int
        var id: String { name }
    }

    struct Offer: Decodable, Identifiable {
        let code: Int
        let name: String
        let universityAcronym: String?
        let state: String?
        let vacancies: Int?
        let applicants: Int?
        let cutoff: Double?
        var id: Int { code }
    }

    struct Courses: Decodable {
        let edition: Int?
        let courses: [Course]
    }

    struct Offers: Decodable {
        let edition: Int?
        let offers: [Offer]
    }

    /// Missing while too few students simulated, or from a server that does not count them yet.
    let trending: Trending?
    let totals: Totals
    let mostChosen: Courses
    let mostDisputed: Offers
    let highestCutoffs: Offers
}

// MARK: - /api/courses/[code]

struct CourseDetail: Decodable {
    let course: CourseInfo
    let weightsHistory: [WeightSet]?
    let cutScores: [YearScores]
}

struct CourseInfo: Decodable {
    let name: String
    let university: String?
    let campus: String?
    let city: String?
    let state: String?
    let degree: String?
    let schedule: String?
}

struct WeightSet: Codable {
    let year: Int
    let semester: Int?
    let pesos: SubjectValues
    let minimos: SubjectValues?
}

struct SubjectValues: Codable {
    let redacao, linguagens, humanas, natureza, matematica: Double?
    let enem: Double?

    /// Same order as `Scores.values`.
    var ordered: [Double?] { [redacao, linguagens, humanas, natureza, matematica] }
}

/// One SISU edition: a year and, for the years with two selections, a semester.
struct YearScores: Decodable, Identifiable {
    let year: Int
    let semester: Int?
    let modalities: [Modality]
    /// Sorts newest first: 2023/2 is 20232, 2023/1 is 20231.
    var id: Int { year * 10 + (semester ?? 1) }

    /// 41 is the SISU id of ampla concorrência; quota names can also contain "ampla".
    var ampla: Modality? { modalities.first { $0.modalityCode == 41 } }
}

struct Modality: Decodable, Identifiable {
    let modalityCode: Int?
    let modalityName: String
    let cutScore: Double?
    let vacancies: Int?
    let partialScores: [PartialScore]?
    let reference: Reference?
    var id: String { "\(modalityCode ?? -1)-\(modalityName)" }

    /// The stored cut score, or nil when it is zero: the database uses 0 for "no data".
    var cut: Double? { cutScore.flatMap { $0 > 0 ? $0 : nil } }

    var partials: [PartialScore] {
        let own = (partialScores ?? []).filter { $0.score > 0 }
        let series = own.isEmpty ? (reference?.partialScores ?? []).filter { $0.score > 0 } : own
        return series.sorted { $0.dayNumber < $1.dayNumber }
    }

    var effectiveCut: Double? {
        if reference?.referenceType == .partial, let latest = partials.last { return latest.score }
        if let cut { return cut }
        if let value = reference?.cutoff, value > 0 { return value }
        return partials.last?.score
    }

    static let shortNames: [Int: String] = [
        41: "Ampla concorrência",
        686: "L1 · EP + renda",
        682: "L2 · EP + renda + PPI",
        687: "L5 · EP",
        683: "L6 · EP + PPI",
        685: "L9 · EP + renda + PcD",
        684: "L13 · EP + PcD",
        689: "Quilombola · EP + renda",
    ]

    /// The official modality names are long; the chips need the short label students know.
    static func shortName(_ name: String, code: Int? = nil) -> String {
        if let code, let short = shortNames[code] { return short }
        if name.contains("Ampla concorrência") {
            return name.localizedCaseInsensitiveContains("deficiência") ? "PcD · ampla" : "Ampla concorrência"
        }
        if let range = name.range(of: #"\(L\d+\)"#, options: .regularExpression) {
            return String(name[range].dropFirst().dropLast())
        }
        let lower = name.lowercased()
        if lower.contains("quilomb") { return "Quilombola" }
        if lower.contains("indígen") || lower.contains("indigen") { return "Indígena" }
        if lower.contains("trans") { return "Trans" }
        if lower.contains("cigan") { return "Cigano" }
        if lower.contains("rural") { return "Rural" }
        if lower.contains("defici") { return "PcD" }
        return name
    }

    var shortName: String { Self.shortName(modalityName, code: modalityCode) }
}

struct PartialScore: Decodable, Identifiable {
    let day: String
    let score: Double
    var id: String { day }
    var dayNumber: Int { Int(day) ?? 0 }

    enum CodingKeys: String, CodingKey { case day, score }

    init(day: String, score: Double) {
        self.day = day
        self.score = score
    }

    // The API sends `day` as a string today, but its contract allows a number.
    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        score = try container.decode(Double.self, forKey: .score)
        if let text = try? container.decode(String.self, forKey: .day) {
            day = text
        } else {
            day = String(try container.decode(Int.self, forKey: .day))
        }
    }
}
