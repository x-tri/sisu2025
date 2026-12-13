import Charts
import SwiftUI

struct ResultView: View {
    let code: Int

    @Environment(Scores.self) private var scores
    @Environment(\.dismiss) private var dismiss
    @State private var detail: CourseDetail?
    @State private var failed = false
    @State private var editionID: Int?

    var body: some View {
        Group {
            if let detail {
                content(detail)
            } else if failed {
                ContentUnavailableView {
                    Label("Não foi possível carregar", systemImage: "exclamationmark.triangle")
                } description: {
                    Text("Confira sua conexão e tente de novo.")
                } actions: {
                    Button("Tentar de novo") { Task { await load() } }
                }
            } else {
                ProgressView()
            }
        }
        .navigationBarTitleDisplayMode(.inline)
        .task { if detail == nil { await load() } }
    }

    private func load() async {
        failed = false
        do {
            let loaded = try await API.course(code: code)
            detail = loaded
            editionID = loaded.cutScores.map(\.id).max()
        } catch {
            failed = true
        }
    }

    @ViewBuilder
    private func content(_ detail: CourseDetail) -> some View {
        let course = detail.course
        let editions = detail.cutScores.sorted { $0.id > $1.id }
        let selected = editions.first { $0.id == editionID }
        let ampla = selected?.ampla
        // Weights change between editions, so a cut score is only compared with its own edition's.
        let weights = detail.weightsHistory?.first { $0.year == selected?.year && ($0.semester ?? 1) == (selected?.semester ?? 1) }
        let average = scores.average(weights?.pesos.ordered ?? [])
        // Only the years with two selections need the semester to tell them apart.
        let label = { (edition: YearScores) in
            editions.filter { $0.year == edition.year }.count > 1 ? "\(edition.year)/\(edition.semester ?? 1)" : String(edition.year)
        }
        let edition = selected.map(label) ?? "–"
        let issues = average.map { scores.belowMinimum(weights?.minimos, average: $0) } ?? []
        let verdict = Verdict.of(average: average, cutoff: ampla?.cut, belowMinimum: issues)

        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 4) {
                    StepTitle(course.name)
                    if let university = course.university { Text(university) }
                    Text([course.campus, course.city.map { "\($0)-\(course.state ?? "")" }, course.degree, course.schedule]
                        .compactMap { $0 }.joined(separator: " · "))
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }

                VerdictBanner(verdict: verdict, edition: edition)

                HStack(spacing: 12) {
                    Stat(label: "Sua média", value: average?.score ?? "–")
                    Stat(label: "Corte \(edition)", value: ampla?.cut?.score ?? "–")
                }

                if editions.count > 1 {
                    let picker = Picker("Edição do SISU", selection: $editionID) {
                        ForEach(editions) { Text(label($0)).tag(Int?.some($0.id)) }
                    }
                    // Up to 13 editions do not fit side by side.
                    if editions.count > 8 {
                        LabeledContent("Edição do SISU") { picker.pickerStyle(.menu) }
                            .padding(.horizontal)
                            .padding(.vertical, 4)
                            .chunky()
                    } else {
                        picker.pickerStyle(.segmented)
                    }
                }

                if let weights {
                    Text("Como calculamos sua média").font(.headline)
                    VStack(spacing: 0) {
                        ForEach(Scores.subjects.indices, id: \.self) { index in
                            // Some courses store 0,01 as a placeholder for "no minimum".
                            let minimum = weights.minimos?.ordered[index].flatMap { $0 >= 1 ? " · mín. \($0.formatted())" : nil }
                            LabeledContent(Scores.subjects[index]) {
                                Text("\(scores.values[index].formatted()) × peso \(weights.pesos.ordered[index].map { $0.formatted() } ?? "–")\(minimum ?? "")")
                                    .monospacedDigit()
                            }
                            .padding(.vertical, 10)
                            if index < 4 { Divider() }
                        }
                        if let enem = weights.minimos?.enem, enem >= 1 {
                            Divider()
                            LabeledContent("Média mínima", value: enem.formatted()).padding(.vertical, 10)
                        }
                    }
                    .padding(.horizontal)
                    .chunky()
                }

                if let modalities = selected?.modalities, !modalities.isEmpty {
                    Text("Todas as modalidades em \(edition)").font(.headline)
                    ForEach(modalities) { modality in
                        HStack(alignment: .top, spacing: 12) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(modality.modalityName).font(.subheadline)
                                if let vacancies = modality.vacancies {
                                    Text(vacancies == 1 ? "1 vaga" : "\(vacancies) vagas").font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            Spacer(minLength: 0)
                            VStack(alignment: .trailing, spacing: 3) {
                                Text(modality.cut?.score ?? "–").font(.headline.monospacedDigit())
                                // Under a minimum the student is out of every modality, so no green badge.
                                if let average, let cut = modality.cut, issues.isEmpty { DifferenceBadge(difference: average - cut) }
                            }
                        }
                        .padding()
                        .chunky()
                    }
                }

                if let partials = ampla?.partialScores?.filter({ $0.score > 0 }), partials.count > 1 {
                    Text("Parciais da ampla concorrência").font(.headline)
                    Chart(partials) {
                        LineMark(x: .value("Dia", "Dia \($0.day)"), y: .value("Corte", $0.score))
                        PointMark(x: .value("Dia", "Dia \($0.day)"), y: .value("Corte", $0.score))
                            .annotation(position: .top, spacing: 4) { [score = $0.score] in
                                Text(score.score).font(.caption2.weight(.bold).monospacedDigit())
                            }
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .chartXScale(range: .plotDimension(padding: 24))  // room for the first and last labels
                    .frame(height: 180)
                    .padding()
                    .chunky()
                }

                Text("A nota de corte muda a cada edição: este resultado é uma simulação, não uma garantia de vaga. Fonte: sisu.mec.gov.br, via XTRI. Valores ainda não verificados com o MEC.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .padding()
        }
        .bottomBar { Button("Simular outro curso") { dismiss() } }
    }
}

/// The answer the student came for, in one glance.
struct VerdictBanner: View {
    let verdict: Verdict
    let edition: String

    var body: some View {
        let look: (mood: Mood, title: String, text: String, fill: Color, ink: Color) = switch verdict {
        case .above(let points):
            (.happy, "Você passaria!",
             "Sua média ficou \(points.score) acima do corte da ampla concorrência de \(edition).", Theme.green, Theme.greenEdge)
        case .below(let points):
            (.sad, "Ainda não deu",
             "Faltaram \(points.score) pontos para o corte da ampla concorrência de \(edition). Bora simular outro curso?", Theme.red, Theme.redEdge)
        case .belowMinimum(let subjects):
            (.sad, "Abaixo da nota mínima",
             "Este curso exige uma nota mínima que você não atingiu em: \(subjects.joined(separator: ", ")).", Theme.red, Theme.redEdge)
        case .noCutoff:
            (.thinking, "Sem nota de corte",
             "Não há nota de corte da ampla concorrência em \(edition) para comparar.", Theme.blue, Color(white: 0.25))
        case .noAverage:
            (.thinking, "Sem pesos nesta edição",
             "Os pesos de \(edition) não estão disponíveis, então não dá para calcular sua média.", Theme.blue, Color(white: 0.25))
        }
        HStack(alignment: .top, spacing: 12) {
            MascotFace(size: 76, mood: look.mood)
            VStack(alignment: .leading, spacing: 2) {
                Text(look.title).font(.title3.weight(.heavy)).foregroundStyle(look.ink)
                Text(look.text).font(.subheadline)
            }
            Spacer(minLength: 0)
        }
        .padding()
        .background(look.fill.opacity(0.15), in: .rect(cornerRadius: 16))
        .accessibilityElement(children: .combine)
    }
}

struct Stat: View {
    let label: String
    let value: String

    var body: some View {
        VStack(spacing: 2) {
            Text(value).font(.title2.weight(.heavy).monospacedDigit())
            Text(label).font(.caption).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .chunky()
        .accessibilityElement(children: .combine)
    }
}
