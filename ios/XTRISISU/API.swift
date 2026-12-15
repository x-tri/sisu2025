import Foundation

// The app reads the same Next.js API as xtrisisu.com, so all Supabase access and
// reference logic stay on the server.
enum API {
    static let base = URL(string: "https://xtrisisu.com/api")!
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

    static func search(_ text: String, state: String) async throws -> [CourseSummary] {
        // shortcut: first 50 results only, add paging if students ask for more.
        var query = [URLQueryItem(name: "limit", value: "50")]
        if text.count >= 2 { query.append(URLQueryItem(name: "q", value: text)) }
        if !state.isEmpty { query.append(URLQueryItem(name: "state", value: state)) }
        let response: SearchResponse = try await get("courses", query: query)
        return response.courses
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

    /// Counts one simulation of a course for the "em alta" ranking. Only the course goes: no scores,
    /// no result. Fire and forget, because a lost count must never get in the student's way.
    static func countSimulation(course code: Int) {
        #if targetEnvironment(simulator)
        return  // test taps are not students
        #else
        var request = URLRequest(url: base.appending(path: "events"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: [
            "session_id": session, "event": "result_view", "path": "/app/ios", "course_code": code,
        ])
        Task { _ = try? await URLSession.shared.data(for: request) }
        #endif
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
        // The events route refuses any session id that is not a lowercase UUID v4.
        assert(session.wholeMatch(of: /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/) != nil)
    }
}

// MARK: - /api/courses

struct SearchResponse: Decodable {
    let courses: [CourseSummary]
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

struct Reference: Decodable {
    let edition: Int
    let cutoff: Double?
    let minimums: SubjectValues?
}

// MARK: - /api/stats

/// The home dashboard: what students simulated, then the SISU's rankings in ampla concorrência.
struct DashboardStats: Decodable {
    /// What was simulated on the site and in the app over the last `days`, the part of the
    /// 30-day window the events really cover. `students` counts sessions (a tab, a launch), not people.
    struct Trending: Decodable {
        struct Course: Decodable, Identifiable {
            let name: String
            let students: Int
            /// Part of the students who simulated this course, from 0 to 1.
            let share: Double
            var id: String { name }
        }

        let days: Int
        let students: Int
        let simulations: Int
        let passRate: Double?
        let courses: [Course]
    }

    struct Totals: Decodable {
        let courses, institutions, states, applications: Int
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

struct WeightSet: Decodable {
    let year: Int
    let semester: Int?
    let pesos: SubjectValues
    let minimos: SubjectValues?
}

struct SubjectValues: Decodable {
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
    var id: String { modalityName }

    /// The stored cut score, or nil when it is zero: the database uses 0 for "no data".
    var cut: Double? { cutScore.flatMap { $0 > 0 ? $0 : nil } }
}

struct PartialScore: Decodable, Identifiable {
    let day: String
    let score: Double
    var id: String { day }

    enum CodingKeys: String, CodingKey { case day, score }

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
