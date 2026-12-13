import Foundation

// The app reads the same Next.js API as xtrisisu.com, so all Supabase access and
// reference logic stay on the server.
enum API {
    static let base = URL(string: "https://xtrisisu.com/api")!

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

/// The home dashboard's rankings, all in ampla concorrência.
struct DashboardStats: Decodable {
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
