import SwiftUI

/// Only the most recent selection per course. Never copy personal grades into this cache.
struct Simulation: Codable, Identifiable {
    struct Option: Codable {
        let code: Int?
        let name: String
        let cut: Double?
        let kind: String
        var change: Double?
    }
    let id: Int
    let title: String
    let school: String
    let edition: Int
    let options: [Option]
    let selected: Int?
    let weights: WeightSet?
    let consulted: Date
    var editionName: String { "\(edition / 10)/\(edition % 10)" }
    var option: Option? { options.first { $0.code == selected } }
    var key: String { "\(id):\(edition):\(selected ?? -1)" }

    init(code: Int, course: CourseInfo, year: YearScores, modality: Modality?, weights: WeightSet?,
         consulted: Date, previous: Simulation?) {
        id = code
        title = course.name
        school = [course.university, course.city, course.campus, course.schedule].compactMap { $0 }.joined(separator: " · ")
        edition = year.id
        selected = modality?.modalityCode
        self.weights = weights
        self.consulted = consulted
        options = year.orderedModalities.map { item in
            let cut = item.effectiveCut
            var delta: Double?
            if let previous, previous.id == code, previous.edition == year.id, let code = item.modalityCode,
               let old = previous.options.first(where: { $0.code == code }), let baseline = old.cut, let cut {
                delta = previous.consulted == consulted ? old.change : Scores.rounded2(cut - baseline)
            }
            let kind = item.reference?.typeLabel ?? (item.cut == nil && cut != nil ? "Corte parcial" : "Corte")
            return Option(code: item.modalityCode, name: item.shortName, cut: cut, kind: kind, change: delta)
        }
    }

    func average(_ scores: Scores) -> Double? { scores.average(weights?.pesos.ordered ?? []) }
    func result(_ scores: Scores, option: Option?) -> String {
        let avg = average(scores)
        let issues = avg.map { scores.belowMinimum(weights?.minimos, average: $0) } ?? []
        switch Verdict.of(average: avg, cutoff: option?.cut, belowMinimum: issues) {
        case .above(0): return "Na nota de corte"
        case .above(let d): return "\(d.gapLabel) acima"
        case .below(let d): return "\(d.gapLabel) abaixo"
        case .belowMinimum: return "Abaixo da mínima"
        case .noCutoff: return "Sem corte"
        case .noAverage: return scores.complete ? "Sem pesos" : "Preencha suas notas"
        }
    }
}

enum Achievement: String, CaseIterable, Codable {
    case first, explore, favorite, strategy, plan, above, following
    var info: (String, String, MascotPose) {
        switch self {
        case .first: ("Primeiro passo", "Simule com as cinco notas.", .thumb)
        case .explore: ("Explorador", "Conheça cinco universidades.", .wave)
        case .favorite: ("Meu sonho", "Salve um curso nos favoritos.", .favorite)
        case .strategy: ("Estrategista", "Compare duas opções.", .near)
        case .plan: ("Planejador", "Salve uma meta do ENEM.", .idea)
        case .above: ("Acima da referência", "Supere um corte sem ficar abaixo das mínimas.", .cap)
        case .following: ("Sempre informado", "Ative os avisos de um curso.", .bell)
        }
    }
}

struct ProgressData: Codable {
    var recent: [Simulation] = []
    var schools: Set<String> = []
    var earned: Set<Achievement> = []
    var goals: [String: [Double]] = [:]
    var lastID: Int?
}

/// A displayed requirement must be achievable, so round gains UP to a tenth, not down.
enum PointPlan {
    static func gain(index: Int, grades: [Double], weights: WeightSet, cutoff: Double) -> Double? {
        let factors = weights.pesos.ordered
        guard grades.indices.contains(index), let avg = Scores.weightedAverage(grades, weights: factors),
              let factor = factors[index], factor > 0 else { return nil }
        let required = max(cutoff, weights.minimos?.enem ?? 0)
        let gap = (required - avg) * factors.compactMap { $0 }.reduce(0, +) / factor
        let minimum = weights.minimos?.ordered[index] ?? 0
        let gain = ceil(max(gap, minimum - grades[index]) * 10 - 1e-8) / 10
        guard gain > 0, grades[index] + gain <= 1000 + 1e-8 else { return nil }
        for i in grades.indices where i != index {
            if Scores.rounded2(grades[i]) < Scores.rounded2(weights.minimos?.ordered[i] ?? 0) { return nil }
        }
        return gain
    }
}

struct SimulationSummary: View {
    let item: Simulation
    var compact = false
    @Environment(Scores.self) private var scores
    var body: some View {
        VStack(alignment: .leading, spacing: Space.xs) {
            Text(item.title).font(compact ? .headline : .screenTitle)
            Text(item.school).font(.subheadline).foregroundStyle(Theme.inkSoft)
            Text("\(item.option?.name ?? "Sem modalidade") · \(item.editionName)").font(.caption)
            let avg = item.average(scores)?.score ?? "–"
            let cut = item.option?.cut?.score ?? "–"
            Text("Média \(avg)  ·  \(item.option?.kind ?? "Corte") \(cut)").font(.subheadline.monospacedDigit())
            Text(item.result(scores, option: item.option)).font(.headline.monospacedDigit()).foregroundStyle(Theme.navyInk)
            if let delta = item.option?.change, delta != 0 {
                Text("\(delta > 0 ? "Subiu" : "Caiu") \(abs(delta).gapLabel) desde a consulta anterior").font(.footnote)
            }
            Text("Consulta: \(item.consulted.formatted(date: .abbreviated, time: .shortened))").font(.caption).foregroundStyle(Theme.inkSoft)
        }.frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct PersonalHome: View {
    @Environment(CourseShelf.self) private var shelf
    @Environment(Scores.self) private var scores
    @State private var comparing = false
    var body: some View {
        if let item = shelf.data.recent.first(where: { $0.id == shelf.data.lastID }) {
            VStack(alignment: .leading, spacing: Space.m) {
                Label("Última simulação", systemImage: "clock.arrow.circlepath").font(.subheadline.bold()).foregroundStyle(Theme.accentEdge)
                SimulationSummary(item: item)
                NavigationLink("Continuar simulação", value: scores.complete ? Step.result(code: item.id) : .scores)
                    .buttonStyle(SoftButtonStyle())
                if shelf.data.recent.count > 1 {
                    Button { Feedback.shared.play(.press); comparing = true } label: {
                        Label("Comparar opções", systemImage: "arrow.left.arrow.right").frame(maxWidth: .infinity, minHeight: 44)
                    }.buttonStyle(SoftButtonStyle())
                } else { Text("Simule outro curso para comparar as duas opções.").font(.footnote).foregroundStyle(Theme.inkSoft) }
            }.card().sheet(isPresented: $comparing) { ComparisonView() }
        }
        if !shelf.favorites.isEmpty { FavoriteList() }
    }
}
