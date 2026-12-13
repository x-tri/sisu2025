import Foundation

// The app reads the same Next.js API as xtrisisu.com, so all Supabase access and
// reference logic stay on the server.
enum API {
    static let base = URL(string: "https://xtrisisu.com/api")!

    static func get<T: Decodable>(_ path: String, query: [URLQueryItem] = []) async throws -> T {
        var components = URLComponents(url: base.appending(path: path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { components.queryItems = query }
        var request = URLRequest(url: components.url!)
        request.timeoutInterval = 20
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            throw URLError(.badServerResponse)
        }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        return try decoder.decode(T.self, from: data)
    }

    static func search(_ text: String, state: String) async throws -> [CourseSummary] {
        // shortcut: first 50 results only, add paging if students ask for more.
        var query = [URLQueryItem(name: "limit", value: "50")]
        if text.count >= 2 { query.append(URLQueryItem(name: "q", value: text)) }
        if !state.isEmpty { query.append(URLQueryItem(name: "state", value: state)) }
        let response: SearchResponse = try await get("courses", query: query)
        // A server older than the q+state fix ignores the state on text searches.
        return state.isEmpty ? response.courses : response.courses.filter { $0.state == state }
    }

    static func states() async throws -> [String] {
        try await get("filters", query: [URLQueryItem(name: "type", value: "states")])
    }

    static func course(code: Int) async throws -> CourseDetail {
        try await get("courses/\(code)")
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
    let weightSummary: String?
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
    let modalityOfficialName: String
    let cutoff: Double?
    let referenceType: String
}

// MARK: - /api/courses/[code]

struct CourseDetail: Decodable {
    let course: CourseInfo
    let weights: WeightSet?
    let cutScores: [YearScores]
}

struct CourseInfo: Decodable {
    let code: Int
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
    let pesos: SubjectValues
    let minimos: SubjectValues?
}

struct SubjectValues: Decodable {
    let redacao, linguagens, humanas, natureza, matematica: Double?
    let enem: Double?

    /// Same order as `Scores.values`.
    var ordered: [Double?] { [redacao, linguagens, humanas, natureza, matematica] }
}

struct YearScores: Decodable, Identifiable {
    let year: Int
    let modalities: [Modality]
    var id: Int { year }
}

struct Modality: Decodable, Identifiable {
    let modalityName: String
    let cutScore: Double?
    let vacancies: Int?
    let partialScores: [PartialScore]?
    var id: String { modalityName }
    var isAmpla: Bool { modalityName.localizedCaseInsensitiveContains("ampla") }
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
