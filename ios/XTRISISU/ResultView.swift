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
                LoadFailed(text: "Ih, não consegui carregar este curso. Confere a internet e tenta de novo?") {
                    Task { await load() }
                }
                .padding(Space.l)
                .frame(maxHeight: .infinity, alignment: .top)
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .screen()
        .navigationBarTitleDisplayMode(.inline)
        .task { if detail == nil { await load() } }
    }

    private func load() async {
        failed = false
        do {
            let loaded = try await API.course(code: code)
            detail = loaded
            editionID = loaded.cutScores.map(\.id).max()
            API.countSimulation(course: code)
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
            VStack(alignment: .leading, spacing: Space.l) {
                VStack(alignment: .leading, spacing: Space.xs) {
                    Text(course.name).font(.screenTitle).accessibilityAddTraits(.isHeader)
                    Text([course.university, course.campus, course.city.map { "\($0)-\(course.state ?? "")" }]
                        .compactMap { $0 }.joined(separator: " · "))
                        .font(.subheadline)
                        .foregroundStyle(Theme.inkSoft)
                    Tags([course.schedule, course.degree]).padding(.top, 2)
                }

                VerdictCard(verdict: verdict, edition: edition,
                            average: average?.score ?? "–", cutoff: ampla?.cut?.score ?? "–")

                FollowCourseButton(code: code)

                if editions.count > 1 {
                    ChipPicker(label: "Edição do SISU", options: editions.map { (Int?.some($0.id), label($0)) },
                               selection: $editionID)
                }

                if let weights {
                    Text("Como calculamos sua média").font(.headline).padding(.top, Space.s)
                    VStack(spacing: 0) {
                        ForEach(Scores.subjects.indices, id: \.self) { index in
                            // Some courses store 0,01 as a placeholder for "no minimum".
                            let minimum = weights.minimos?.ordered[index].flatMap { $0 >= 1 ? " · mín. \($0.formatted())" : nil }
                            LabeledContent(Scores.subjects[index]) {
                                Text("\(scores.values[index].formatted()) × peso \(weights.pesos.ordered[index].map { $0.formatted() } ?? "–")\(minimum ?? "")")
                                    .monospacedDigit()
                                    .foregroundStyle(Theme.inkSoft)  // the default gray of a value is too faint here
                            }
                            .padding(.vertical, Space.m)
                            if index < 4 { Divider() }
                        }
                        if let enem = weights.minimos?.enem, enem >= 1 {
                            Divider()
                            LabeledContent("Média mínima") { Text(enem.formatted()).foregroundStyle(Theme.inkSoft) }
                                .padding(.vertical, Space.m)
                        }
                    }
                    .padding(.horizontal, Space.l)
                    .card(padding: 0)
                }

                if let modalities = selected?.modalities, !modalities.isEmpty {
                    Text("Todas as modalidades em \(edition)").font(.headline).padding(.top, Space.s)
                    VStack(spacing: 0) {
                        ForEach(Array(modalities.enumerated()), id: \.element.id) { index, modality in
                            if index > 0 { Divider() }
                            HStack(alignment: .top, spacing: Space.m) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(modality.modalityName).font(.subheadline)
                                    if let vacancies = modality.vacancies {
                                        Text(vacancies == 1 ? "1 vaga" : "\(vacancies) vagas").font(.caption).foregroundStyle(Theme.inkSoft)
                                    }
                                }
                                Spacer(minLength: 0)
                                VStack(alignment: .trailing, spacing: Space.xs) {
                                    Text(modality.cut?.score ?? "–").font(.headline.monospacedDigit())
                                    // Under a minimum the student is out of every modality, so no green badge.
                                    if let average, let cut = modality.cut, issues.isEmpty { DifferenceBadge(difference: average - cut) }
                                }
                            }
                            .padding(.vertical, Space.m)
                        }
                    }
                    .padding(.horizontal, Space.l)
                    .card(padding: 0)
                }

                if let partials = ampla?.partialScores?.filter({ $0.score > 0 }), partials.count > 1 {
                    Text("Parciais da ampla concorrência").font(.headline).padding(.top, Space.s)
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
                    .card()
                }

                Text("A nota de corte muda a cada edição: este resultado é uma simulação, não uma garantia de vaga. Fonte: sisu.mec.gov.br, via XTRI. Valores ainda não verificados com o MEC.")
                    .font(.footnote)
                    .foregroundStyle(Theme.inkSoft)
            }
            .padding(Space.l)
        }
        .bottomBar { Button("Simular outro curso") { dismiss() } }
    }
}

/// The answer the student came for, in one glance: the verdict and the two numbers behind it.
struct VerdictCard: View {
    let verdict: Verdict
    let edition: String
    let average: String
    let cutoff: String

    var body: some View {
        let look: (mood: Mood, title: String, text: String, colors: [Color]) = switch verdict {
        case .above(let points):
            (.happy, "Você passaria!",
             "Sua média ficou \(points.score) acima do corte da ampla concorrência de \(edition).",
             [Theme.greenEdge, Theme.greenDeep])
        case .below(let points):
            (.sad, "Ainda não deu",
             "Faltaram \(points.score) pontos para o corte da ampla concorrência de \(edition). Bora simular outro curso?",
             [Theme.redEdge, Theme.redDeep])
        case .belowMinimum(let subjects):
            (.sad, "Abaixo da nota mínima",
             "Este curso exige uma nota mínima que você não atingiu em: \(subjects.joined(separator: ", ")).",
             [Theme.redEdge, Theme.redDeep])
        case .noCutoff:
            (.thinking, "Sem nota de corte",
             "Não há nota de corte da ampla concorrência em \(edition) para comparar.",
             [Color(white: 0.32), Theme.ink])
        case .noAverage:
            (.thinking, "Sem pesos nesta edição",
             "Os pesos de \(edition) não estão disponíveis, então não dá para calcular sua média.",
             [Color(white: 0.32), Theme.ink])
        }
        VStack(alignment: .leading, spacing: Space.l) {
            HStack(alignment: .top, spacing: Space.m) {
                VStack(alignment: .leading, spacing: Space.xs) {
                    Text(look.title).font(.display)
                    Text(look.text).font(.subheadline)
                }
                Spacer(minLength: 0)
                MascotFace(size: 80, mood: look.mood, fill: .white.opacity(0.2))
            }
            .accessibilityElement(children: .combine)
            HStack(spacing: Space.s) {
                figure(average, "Sua média")
                figure(cutoff, "Corte \(edition)")
            }
        }
        .foregroundStyle(.white)
        .padding(Space.xl)
        .background(
            LinearGradient(colors: look.colors, startPoint: .topLeading, endPoint: .bottomTrailing),
            in: .rect(cornerRadius: Radius.hero)
        )
    }

    private func figure(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.figure)
            Text(label).font(.caption.weight(.medium))
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, Space.m)
        .background(.white.opacity(0.16), in: .rect(cornerRadius: Radius.control))
        .accessibilityElement(children: .combine)
    }
}
