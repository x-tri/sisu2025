import Charts
import SwiftUI

struct ResultView: View {
    let code: Int
    @Binding var path: [Step]

    @Environment(Scores.self) private var scores
    @AppStorage("state") private var state = ""
    @State private var detail: CourseDetail?
    @State private var failed = false
    @State private var editionID: Int?
    @State private var modalityID: Int?
    @State private var trackedResult = ""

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
        .task(id: trackingKey) { track() }
        .onChange(of: editionID) { _, _ in
            guard let detail,
                  let selected = detail.cutScores.first(where: { $0.id == editionID }) else { return }
            if !selected.modalities.contains(where: { $0.modalityCode != nil && $0.modalityCode == modalityID }) {
                modalityID = Self.defaultModality(in: selected)?.modalityCode
            }
        }
    }

    private func load() async {
        failed = false
        do {
            let loaded = try await API.course(code: code)
            detail = loaded
            let newest = loaded.cutScores.max { $0.id < $1.id }
            editionID = newest?.id
            modalityID = Self.defaultModality(in: newest)?.modalityCode
        } catch {
            failed = true
        }
    }

    private static func defaultModality(in edition: YearScores?) -> Modality? {
        guard let edition else { return nil }
        return edition.modalities.first { $0.modalityCode == 41 }
            ?? edition.modalities.first { $0.effectiveCut != nil }
            ?? edition.modalities.first
    }

    @ViewBuilder
    private func content(_ detail: CourseDetail) -> some View {
        let course = detail.course
        let data = resultData(detail)
        // Only the years with two selections need the semester to tell them apart.
        let label = { (edition: YearScores) in
            data.editions.filter { $0.year == edition.year }.count > 1
                ? "\(edition.year)/\(edition.semester ?? 1)" : String(edition.year)
        }
        let edition = data.selected.map(label) ?? "–"
        // Ampla first, then the quota codes in their SISU order.
        let pickable = (data.selected?.modalities ?? [])
            .filter { $0.modalityCode != nil }
            .sorted { a, b in
                if a.modalityCode == b.modalityCode { return a.modalityName < b.modalityName }
                if a.modalityCode == 41 { return true }
                if b.modalityCode == 41 { return false }
                return (a.modalityCode ?? 0) < (b.modalityCode ?? 0)
            }
        let modality = data.modality
        let partials = (modality?.partialScores ?? modality?.reference?.partialScores ?? [])
            .filter { $0.score > 0 }
            .sorted { $0.dayNumber < $1.dayNumber }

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

                if pickable.count > 1 {
                    VStack(alignment: .leading, spacing: Space.xs) {
                        Text("Modalidade de concorrência")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Theme.inkSoft)
                        ChipPicker(label: "Modalidade de concorrência",
                                   options: pickable.map { (value: $0.modalityCode, title: $0.shortName) },
                                   selection: Binding(get: { modality?.modalityCode }, set: { modalityID = $0 }))
                    }
                }

                VerdictCard(verdict: data.verdict, edition: edition,
                            modalityName: modality?.shortName ?? "ampla concorrência",
                            average: data.average?.score ?? "–", cutoff: data.cutoff?.score ?? "–")

                ReferenceNote(reference: modality?.reference,
                              modalityName: modality?.shortName ?? "ampla concorrência",
                              edition: edition)

                FollowCourseButton(code: code)

                if data.editions.count > 1 {
                    ChipPicker(label: "Edição do SISU", options: data.editions.map { (Int?.some($0.id), label($0)) },
                               selection: $editionID)
                }

                if let weights = data.weights {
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

                if let modalities = data.selected?.modalities, !modalities.isEmpty {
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
                                    if let code = modality.modalityCode, code == data.modality?.modalityCode {
                                        Text("Sua modalidade").font(.caption2.weight(.semibold)).foregroundStyle(Theme.accentEdge)
                                    }
                                }
                                Spacer(minLength: 0)
                                VStack(alignment: .trailing, spacing: Space.xs) {
                                    Text(modality.effectiveCut?.score ?? "–").font(.headline.monospacedDigit())
                                    // Under a minimum the student is out of every modality, so no green badge.
                                    if let average = data.average, let cut = modality.effectiveCut, data.issues.isEmpty {
                                        DifferenceBadge(difference: Scores.rounded2(average - cut))
                                    }
                                }
                            }
                            .padding(.vertical, Space.m)
                        }
                    }
                    .padding(.horizontal, Space.l)
                    .card(padding: 0)
                }

                if partials.count > 1 {
                    Text("Parciais · \(modality?.shortName ?? "ampla concorrência")").font(.headline).padding(.top, Space.s)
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
        .bottomBar { Button("Simular outro curso") { simulateAnother() } }
    }

    /// Returns to the course list, the screen the button promises, instead of the previous
    /// screen (which may be the home ranking). Missing steps are filled first.
    private func simulateAnother() {
        if !scores.complete {
            path = [.scores]
        } else if state.isEmpty {
            path = [.state]
        } else {
            path = [.course]
        }
    }

    private struct ResultData {
        let editions: [YearScores]
        let selected: YearScores?
        let modality: Modality?
        let weights: WeightSet?
        let average: Double?
        let issues: [String]
        let verdict: Verdict
        let cutoff: Double?
    }

    private func resultData(_ detail: CourseDetail) -> ResultData {
        let editions = detail.cutScores.sorted { $0.id > $1.id }
        let selected = editions.first { $0.id == editionID } ?? editions.first
        let modalities = selected?.modalities ?? []
        let exact = modalityID.flatMap { id in modalities.first { $0.modalityCode == id } }
        let modality = exact
            ?? modalities.first { $0.modalityCode == 41 }
            ?? modalities.first { $0.effectiveCut != nil }
            ?? modalities.first
        // Weights change between editions, so a cut score is only compared with its own edition's.
        let weights = detail.weightsHistory?.first {
            $0.year == selected?.year && ($0.semester ?? 1) == (selected?.semester ?? 1)
        }
        let average = scores.average(weights?.pesos.ordered ?? [])
        let issues = average.map { scores.belowMinimum(weights?.minimos, average: $0) } ?? []
        let cutoff = modality?.effectiveCut
        let verdict = Verdict.of(average: average, cutoff: cutoff, belowMinimum: issues)
        return ResultData(editions: editions, selected: selected, modality: modality, weights: weights,
                          average: average, issues: issues, verdict: verdict, cutoff: cutoff)
    }

    /// Like the site: one result per course and sign, only once the gap exists.
    private var trackingKey: String {
        guard let detail else { return "" }
        let data = resultData(detail)
        guard let average = data.average, let cutoff = data.cutoff else { return "" }
        let gap = Scores.rounded2(average - cutoff)
        return "\(code):\(gap >= 0 ? "pass" : "gap")"
    }

    private func track() {
        guard let detail else { return }
        let data = resultData(detail)
        guard let average = data.average, let cutoff = data.cutoff else {
            trackedResult = ""
            return
        }
        let gap = Scores.rounded2(average - cutoff)
        let key = "\(code):\(gap >= 0 ? "pass" : "gap")"
        guard trackedResult != key else { return }
        trackedResult = key
        API.trackResult(course: code, gap: gap)
    }
}

/// The answer the student came for, in one glance: the verdict and the two numbers behind it.
struct VerdictCard: View {
    let verdict: Verdict
    let edition: String
    let modalityName: String
    let average: String
    let cutoff: String

    var body: some View {
        let look: (mood: Mood, title: String, text: String, colors: [Color]) = switch verdict {
        case .above(let points):
            (.happy, "Você passaria!",
             "Sua média ficou \(points.score) acima do corte de \(modalityName) em \(edition).",
             Theme.greenGradient)
        case .below(let points):
            (.sad, "Ainda não deu",
             "Faltaram \(points.score) pontos para o corte de \(modalityName) em \(edition). Bora simular outro curso?",
             Theme.redGradient)
        case .belowMinimum(let subjects):
            (.sad, "Abaixo da nota mínima",
             "Este curso exige uma nota mínima que você não atingiu em: \(subjects.joined(separator: ", ")).",
             Theme.redGradient)
        case .noCutoff:
            (.thinking, "Sem nota de corte",
             "Não há nota de corte de \(modalityName) em \(edition) para comparar.",
             Theme.neutralGradient)
        case .noAverage:
            (.thinking, "Sem pesos nesta edição",
             "Os pesos de \(edition) não estão disponíveis, então não dá para calcular sua média.",
             Theme.neutralGradient)
        }
        VStack(alignment: .leading, spacing: Space.l) {
            HStack(alignment: .top, spacing: Space.m) {
                VStack(alignment: .leading, spacing: Space.xs) {
                    Text(look.title)
                        .font(.display)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(look.text)
                        .font(.subheadline)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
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

/// Where the selected cut score comes from: partial or final, when it was captured, and
/// whether it has been checked. A historical edition is never shown as today's cutoff.
struct ReferenceNote: View {
    let reference: Reference?
    let modalityName: String
    let edition: String

    private var icon: String {
        switch reference?.referenceType {
        case .partial: "clock.arrow.circlepath"
        case .final: "checkmark.seal"
        case .historical: "calendar"
        case nil: "questionmark.circle"
        }
    }

    var body: some View {
        let text = if let reference {
            reference.provenance(edition: edition)
        } else {
            "Sem nota de corte de referência para \(modalityName) em \(edition)."
        }
        Label(text, systemImage: icon)
            .font(.caption)
            .foregroundStyle(Theme.inkSoft)
            .fixedSize(horizontal: false, vertical: true)
    }
}
