import Charts
import SwiftUI

struct CourseDetailView: View {
    let code: Int
    let title: String

    @Environment(Scores.self) private var scores
    @State private var detail: CourseDetail?
    @State private var failed = false
    @State private var year: Int?

    var body: some View {
        Group {
            if let detail {
                content(detail)
            } else if failed {
                ContentUnavailableView {
                    Label("Sem conexão", systemImage: "wifi.exclamationmark")
                } description: {
                    Text("Não foi possível carregar os dados da oferta.")
                } actions: {
                    Button("Tentar de novo") { Task { await load() } }
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func load() async {
        failed = false
        do {
            let loaded = try await API.course(code: code)
            detail = loaded
            year = loaded.cutScores.map(\.year).max()
        } catch {
            failed = true
        }
    }

    @ViewBuilder
    private func content(_ detail: CourseDetail) -> some View {
        let course = detail.course
        let selected = detail.cutScores.first { $0.year == year }
        let ampla = selected?.modalities.first(where: \.isAmpla)
        let average = scores.average(detail.weights?.pesos.ordered ?? [])

        List {
            Section {
                VStack(alignment: .leading, spacing: 4) {
                    Text(course.name).font(.title2.bold())
                    if let university = course.university { Text(university) }
                    Text([course.campus, course.city.map { "\($0)-\(course.state ?? "")" }, course.degree, course.schedule]
                        .compactMap { $0 }.joined(separator: " · "))
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }

            Section("Sua nota") {
                if let average {
                    LabeledContent("Média ponderada", value: average.score)
                        .font(.headline.monospacedDigit())
                    if let cutoff = ampla?.cutScore {
                        LabeledContent("Comparado ao corte da ampla \(String(year ?? 0))") {
                            DifferenceBadge(difference: average - cutoff)
                        }
                    }
                    let issues = minimumIssues(detail.weights?.minimos, average: average)
                    if !issues.isEmpty {
                        Label("Abaixo da nota mínima em: \(issues.joined(separator: ", "))",
                              systemImage: "exclamationmark.triangle")
                            .foregroundStyle(.orange)
                    }
                } else if !scores.hasScores {
                    Text("Preencha suas notas na aba Minhas notas para ver sua média neste curso.")
                        .foregroundStyle(.secondary)
                } else {
                    Text("Os pesos deste curso não estão disponíveis, então não dá para calcular a média ponderada.")
                        .foregroundStyle(.secondary)
                }
            }

            if let weights = detail.weights {
                Section("Pesos e mínimos \(String(weights.year))") {
                    ForEach(Scores.subjects.indices, id: \.self) { index in
                        let minimum = weights.minimos?.ordered[index].flatMap { $0 > 0 ? " · mín. \($0.formatted())" : nil }
                        LabeledContent(Scores.subjects[index],
                                       value: "peso \(weights.pesos.ordered[index].map { $0.formatted() } ?? "–")\(minimum ?? "")")
                    }
                    if let enem = weights.minimos?.enem, enem > 0 {
                        LabeledContent("Média mínima", value: enem.formatted())
                    }
                }
            }

            if !detail.cutScores.isEmpty {
                Section {
                    Picker("Edição", selection: $year) {
                        ForEach(detail.cutScores.map(\.year).sorted(by: >), id: \.self) { Text(String($0)).tag(Int?.some($0)) }
                    }
                    ForEach(selected?.modalities ?? []) { modality in
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(alignment: .firstTextBaseline) {
                                Text(modality.modalityName).font(.subheadline)
                                Spacer()
                                Text(modality.cutScore?.score ?? "–").font(.headline.monospacedDigit())
                            }
                            if let vacancies = modality.vacancies {
                                Text("\(vacancies) vagas").font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                } header: {
                    Text("Notas de corte")
                } footer: {
                    Text("Fonte: sisu.mec.gov.br, via XTRI. Valores ainda não verificados com o MEC.")
                }
            }

            if let partials = ampla?.partialScores, partials.count > 1 {
                Section("Parciais da ampla concorrência") {
                    Chart(partials) {
                        LineMark(x: .value("Dia", "Dia \($0.day)"), y: .value("Corte", $0.score))
                        PointMark(x: .value("Dia", "Dia \($0.day)"), y: .value("Corte", $0.score))
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .frame(height: 180)
                }
            }
        }
    }

    private func minimumIssues(_ minimums: SubjectValues?, average: Double) -> [String] {
        guard let minimums else { return [] }
        var issues = Scores.subjects.indices.compactMap { index -> String? in
            guard let minimum = minimums.ordered[index], scores.values[index] < minimum else { return nil }
            return Scores.subjects[index]
        }
        if let enem = minimums.enem, average < enem { issues.append("média") }
        return issues
    }
}
