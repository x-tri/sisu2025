import Charts
import SwiftUI

struct ResultView: View {
    let code: Int
    @Binding var path: [Step]
    let alert: UUID?
    @Environment(CourseShelf.self) private var shelf
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var reaction: MascotPose?
    @State private var pulse = 0
    @State private var notice: ReactionNotice?
    @State private var notified = false
    @State private var missingReference = false
    @State private var refreshFailed = false

    @Environment(Scores.self) private var scores
    @AppStorage("state") private var state = ""
    @State private var detail: CourseDetail?
    @State private var failed = false
    @State private var editionID: Int?
    @State private var modalityID: Int?
    @State private var preferredFamily: ModalityFamily?
    @State private var preferredLabel: String?
    @State private var consulted = Date()
    @State private var comparing = false
    @State private var planning = false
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
                VStack(spacing: Space.m) {
                    MascotSprite(pose: .calculating).frame(width: 154, height: 154)
                    ProgressView("Consultando pesos e notas de corte…")
                }.frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .screen()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let course = detail?.course {
                ToolbarItem(placement: .topBarTrailing) {
                    let saved = shelf.contains(code)
                    Button {
                        let subtitle = [course.university, course.city, course.campus, course.schedule]
                            .compactMap { $0 }.joined(separator: " · ")
                        let added = shelf.toggle(SavedCourse(id: code, name: course.name, subtitle: subtitle))
                        if added { announce(.favorite, "Curso salvo nos favoritos") }
                        else { notice = nil; Feedback.shared.play(.tap) }
                    } label: {
                        Image(systemName: saved ? "heart.fill" : "heart").foregroundStyle(Theme.accentEdge)
                    }
                    .accessibilityLabel(saved ? "Remover dos favoritos" : "Salvar nos favoritos")
                }
            }
        }
        .overlay(alignment: .top) { noticeView }
        .task(id: notice?.id) {
            guard notice != nil else { return }
            do { try await Task.sleep(for: .seconds(2.2)) } catch { return }
            withAnimation(reduced ? nil : .easeOut(duration: 0.16)) { notice = nil }
        }
        .task { if detail == nil { await load() } }
        .task(id: trackingKey) { track() }
    }

    private struct ReactionNotice: Identifiable {
        let id = UUID()
        let pose: MascotPose
        let text: String
    }

    @ViewBuilder private var noticeView: some View {
        if let notice {
            HStack(spacing: Space.m) {
                MascotSprite(pose: notice.pose).frame(width: 78, height: 78)
                Text(notice.text).font(.headline).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, Space.l)
            .padding(.top, Space.s)
            .background(.regularMaterial, in: .rect(cornerRadius: Radius.card))
            .padding(.horizontal, Space.m)
            .allowsHitTesting(false).accessibilityHidden(true)
            .id(notice.id)
        }
    }

    private func announce(_ pose: MascotPose, _ text: String, play: Bool = true) {
        notice = ReactionNotice(pose: pose, text: text)
        if play { Feedback.shared.play(pose.cue) }
        AccessibilityNotification.Announcement(text).post()
    }

    private func load() async {
        failed = false
        refreshFailed = false
        do {
            let loaded = try await API.course(code: code)
            try Task.checkCancellation()
            let newest = loaded.cutScores.max { $0.id < $1.id }
            let changed = shelf.newCutoff(code: code, latest: newest)
            let refresh = detail != nil
            let isAlert = alert != nil && !notified
            detail = loaded
            consulted = Date()
            let saved = shelf.data.recent.first { $0.id == code }
            let restoring = !refresh && alert == nil && !isAlert
            let target = isAlert ? Inbox.shared.currentTarget : nil
            let requested = target?.edition.flatMap { id in loaded.cutScores.first { $0.id == id } }

            let selection: YearScores?
            if isAlert {
                selection = requested ?? newest
            } else if refresh {
                selection = editionID.flatMap { id in loaded.cutScores.first { $0.id == id } } ?? newest
            } else if restoring, let saved,
                      let savedEdition = loaded.cutScores.first(where: { $0.id == saved.edition }) {
                selection = savedEdition
            } else {
                selection = newest
            }
            editionID = selection?.id

            let intentCode: Int?
            let intentFamily: ModalityFamily?
            let intentLabel: String?
            let exactOnly: Bool
            if let target {
                intentCode = target.mode
                exactOnly = true
                if let mode = target.mode {
                    let name = loaded.cutScores
                        .flatMap(\.modalities)
                        .first { $0.modalityCode == mode }?.modalityName ?? ""
                    intentFamily = Modality.family(code: mode, name: name)
                    intentLabel = Modality.shortName(name, code: mode)
                } else {
                    intentFamily = nil
                    intentLabel = nil
                }
            } else if refresh {
                intentCode = modalityID
                intentFamily = preferredFamily
                intentLabel = preferredLabel
                exactOnly = false
            } else if restoring, let saved {
                intentCode = saved.selected
                exactOnly = false
                if let selectedCode = saved.selected {
                    let name = loaded.cutScores
                        .flatMap(\.modalities)
                        .first { $0.modalityCode == selectedCode }?.modalityName ?? ""
                    intentFamily = Modality.family(code: selectedCode, name: name)
                    intentLabel = saved.options.first { $0.code == selectedCode }?.name
                        ?? Modality.shortName(name, code: selectedCode)
                } else {
                    intentFamily = nil
                    intentLabel = nil
                }
            } else {
                intentCode = nil
                intentFamily = nil
                intentLabel = nil
                exactOnly = false
            }

            if intentCode != nil || intentFamily != nil {
                if let resolved = selection?.resolve(
                    preferredCode: intentCode,
                    preferredFamily: exactOnly ? nil : intentFamily
                ) {
                    modalityID = resolved.modalityCode
                    preferredFamily = resolved.family
                    preferredLabel = resolved.shortName
                } else {
                    modalityID = intentCode
                    preferredFamily = exactOnly ? nil : intentFamily
                    preferredLabel = intentLabel
                }
            } else if let initial = selection?.initialModality {
                modalityID = initial.modalityCode
                preferredFamily = initial.family
                preferredLabel = initial.shortName
            } else {
                modalityID = nil
                preferredFamily = nil
                preferredLabel = nil
            }

            let alertResolved = target?.mode.flatMap { mode in
                selection?.pickableModalities.first { $0.modalityCode == mode }
            }
            missingReference = (target?.edition != nil && requested == nil)
                || (target?.mode != nil && alertResolved == nil)
            if (changed || isAlert) && !missingReference { rememberSelection(loaded) }
            if changed || isAlert {
                notified = true
                let message = changed && !isAlert ? "Novo corte da ampla concorrência" : "Aviso para este curso"
                announce(.bell, message, play: !isAlert)
                reaction = nil
            } else { respond(loaded) }
        } catch {
            guard !Task.isCancelled else { return }
            if detail == nil { failed = true } else { refreshFailed = true }
        }
    }

    private func rememberSelection(_ detail: CourseDetail) {
        let result = resultData(detail)
        guard let year = result.selected,
              let modality = result.modality,
              modality.modalityCode != nil
        else { return }
        let record = Simulation(code: code, course: detail.course, year: year, modality: modality,
                                weights: result.weights, consulted: consulted,
                                previous: shelf.data.recent.first { $0.id == code })
        shelf.record(record, university: detail.course.university, complete: scores.complete, verdict: result.verdict)
    }

    private func respond(_ detail: CourseDetail) {
        let data = resultData(detail)
        guard data.modality?.modalityCode != nil else {
            notice = nil
            reaction = nil
            return
        }
        rememberSelection(detail)
        notice = nil
        reaction = shelf.reaction(code: code, verdict: data.verdict)
        pulse += 1
        if let reaction { Feedback.shared.play(reaction.cue) }
        else if pulse > 1 { Feedback.shared.play(.select) }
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
        let modalities = data.selected?.orderedModalities ?? []
        let pickable = modalities.filter { $0.modalityCode != nil }
        let modality = data.modality
        let partials = modality?.partials ?? []
        let familyUnavailable = !missingReference
            && data.selected != nil
            && modality == nil
            && !pickable.isEmpty
        let noOfficialCode = data.selected != nil && pickable.isEmpty

        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                VStack(alignment: .leading, spacing: Space.xs) {
                    if missingReference {
                        Text("A opção do aviso não está disponível. Confira a edição e a modalidade exibidas abaixo.")
                            .foregroundStyle(Theme.accentEdge).font(.headline)
                    }
                    Text(course.name).font(.screenTitle).accessibilityAddTraits(.isHeader)
                    Text([course.university, course.campus, course.city.map { "\($0)-\(course.state ?? "")" }]
                        .compactMap { $0 }.joined(separator: " · "))
                        .font(.subheadline)
                        .foregroundStyle(Theme.inkSoft)
                    Tags([course.schedule, course.degree]).padding(.top, 2)
                }

                if pickable.count > 1 || (modality == nil && !pickable.isEmpty) {
                    VStack(alignment: .leading, spacing: Space.xs) {
                        Text("Modalidade de concorrência")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Theme.inkSoft)
                        ChipPicker(label: "Modalidade de concorrência",
                                   options: pickable.map { (value: $0.modalityCode, title: $0.shortName) },
                                   selection: Binding(get: { modality?.modalityCode }, set: { newValue in
                                       guard let chosen = pickable.first(where: {
                                           $0.modalityCode == newValue
                                       }) else { return }
                                       modalityID = chosen.modalityCode
                                       preferredFamily = chosen.family
                                       preferredLabel = chosen.shortName
                                       missingReference = false
                                       respond(detail)
                                   }), reactsWithMascot: true, wrap: true)
                        if familyUnavailable {
                            Text("\(preferredLabel ?? "A modalidade escolhida") não está disponível em \(edition). Escolha outra modalidade ou volte para uma edição compatível.")
                                .font(.footnote)
                                .foregroundStyle(Theme.accentEdge)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                } else if noOfficialCode {
                    VStack(alignment: .leading, spacing: Space.xs) {
                        Text("Modalidade de concorrência")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Theme.inkSoft)
                        Text("Não há modalidades com código oficial disponível nesta edição.")
                            .font(.footnote)
                            .foregroundStyle(Theme.accentEdge)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }

                if refreshFailed {
                    Button("Não foi possível atualizar. Tentar de novo") { Feedback.shared.play(.press); Task { await load() } }
                        .buttonStyle(SoftButtonStyle())
                }
                if let modality {
                    VerdictCard(verdict: data.verdict, edition: edition,
                                modalityName: modality.shortName,
                                average: data.average?.score ?? "–", cutoff: data.cutoff?.score ?? "–",
                                pose: reaction, pulse: pulse, complete: scores.complete,
                                tip: data.guidance)

                    ReferenceNote(reference: modality.reference,
                                  modalityName: modality.shortName,
                                  edition: edition)
                }

                if let item = shelf.data.recent.first(where: { $0.id == code }), scores.complete {
                    if let modality, let cut = modality.effectiveCut, let weights = data.weights, data.average != nil {
                        Button { Feedback.shared.play(.press); planning = true } label: {
                            Label("Planejar meus pontos", systemImage: "target")
                        }.buttonStyle(SoftButtonStyle())
                            .sheet(isPresented: $planning) { PlannerView(item: item, weights: weights, cutoff: cut) }
                    }
                    if shelf.data.recent.count > 1 {
                        Button { Feedback.shared.play(.press); comparing = true } label: {
                            Label("Comparar opções", systemImage: "arrow.left.arrow.right")
                        }.buttonStyle(SoftButtonStyle()).sheet(isPresented: $comparing) { ComparisonView() }
                    }
                }
                if Bundle.main.bundleIdentifier != "com.xtri.sisu.beta", let modality, let mode = modality.modalityCode {
                    FollowCourseButton(code: code, mode: mode, label: modality.shortName)
                }

                if data.editions.count > 1 {
                    ChipPicker(label: "Edição do SISU", options: data.editions.map { (Int?.some($0.id), label($0)) },
                               selection: Binding(get: { editionID }, set: { value in
                                   guard let selected = data.editions.first(where: { $0.id == value }) else { return }
                                   editionID = selected.id
                                   missingReference = false
                                   if let resolved = selected.resolve(
                                       preferredCode: modalityID,
                                       preferredFamily: preferredFamily
                                   ) {
                                       modalityID = resolved.modalityCode
                                       preferredFamily = resolved.family
                                       preferredLabel = resolved.shortName
                                       respond(detail)
                                   } else {
                                       reaction = nil
                                       notice = nil
                                   }
                               }), reactsWithMascot: true, wrap: true)
                }

                if let weights = data.weights {
                    Text("Como calculamos sua média").font(.headline).padding(.top, Space.s)
                    VStack(spacing: 0) {
                        ForEach(Scores.subjects.indices, id: \.self) { index in
                            // Some courses store 0,01 as a placeholder for "no minimum".
                            let minimum = weights.minimos?.ordered[index].flatMap { $0 >= 1 ? " · mín. \($0.formatted())" : nil }
                            LabeledContent(Scores.subjects[index]) {
                                Text("\(scores.values[index].score) × peso \(weights.pesos.ordered[index].map { $0.formatted() } ?? "–")\(minimum ?? "")")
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

                if !modalities.isEmpty {
                    Text("Todas as modalidades em \(edition)").font(.headline).padding(.top, Space.s)
                    VStack(spacing: 0) {
                        ForEach(Array(modalities.enumerated()), id: \.element.id) { index, modality in
                            if index > 0 { Divider() }
                            HStack(alignment: .top, spacing: Space.m) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(modality.shortName)
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(Theme.ink)
                                        .fixedSize(horizontal: false, vertical: true)
                                    if modality.showsOfficialName {
                                        Text(modality.modalityName)
                                            .font(.footnote)
                                            .foregroundStyle(Theme.inkSoft)
                                            .fixedSize(horizontal: false, vertical: true)
                                    }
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
                                        DifferenceBadge(difference: Scores.rounded2(Scores.rounded2(average) - Scores.rounded2(cut)))
                                    }
                                }
                            }
                            .padding(.vertical, Space.m)
                        }
                    }
                    .padding(.horizontal, Space.l)
                    .card(padding: 0)
                }

                if let modality, !partials.isEmpty {
                    CutHistory(partials: partials, modality: modality, average: data.average)
                        .id("\(data.selected?.id ?? 0):\(modality.id)")
                        .id("\(edition):\(modality.id)")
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

        var guidance: String {
            guard let weights else { return "Compare também outros cursos." }
            let values = weights.pesos.ordered.compactMap { $0 }
            guard values.count == 5, let max = values.max(), max > 0 else { return "Compare também outros cursos." }
            let subjects = Scores.subjects.indices.filter { values[$0] == max }.map { Scores.subjects[$0] }
            if subjects.count == 1 { return "Dica: \(subjects[0]) tem o maior peso." }
            if subjects.count == 2 { return "Dica: \(subjects.joined(separator: " e ")) têm os maiores pesos." }
            return "Compare os pesos com os de outro curso."
        }
    }

    private func resultData(_ detail: CourseDetail) -> ResultData {
        let editions = detail.cutScores.sorted { $0.id > $1.id }
        let selected = editions.first { $0.id == editionID } ?? editions.first
        let modality = selected?.resolve(
            preferredCode: modalityID,
            preferredFamily: preferredFamily
        )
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
    let pose: MascotPose?
    let pulse: Int
    let complete: Bool
    let tip: String

    var body: some View {
        let look: (pose: MascotPose, title: String, text: String, colors: [Color]) = switch verdict {
        case .above(0):
            (.near, "Na nota de corte", "Sua média igualou o corte de \(modalityName) em \(edition).", Theme.neutralGradient)
        case .above(let points):
            (.jump, "Acima do corte!", "Sua média ficou \(points.gapLabel) acima do corte de \(modalityName) em \(edition).", Theme.greenGradient)
        case .below(let points):
            (points <= 1 ? .near : .idea, points <= 1 ? "Por pouco!" : "Abaixo do corte",
             "Sua média ficou \(points.gapLabel) abaixo do corte de \(modalityName) em \(edition). \(tip)", Theme.navyGradient)
        case .belowMinimum(let subjects):
            (.idea, "Abaixo da mínima", "Confira a nota mínima de \(subjects.joined(separator: ", ")) nos pesos deste curso.", Theme.navyGradient)
        case .noCutoff:
            (.idea, "Sem nota de corte", "Não há nota de corte de \(modalityName) em \(edition) para comparar.", Theme.neutralGradient)
        case .noAverage:
            (.idea, complete ? "Sem pesos nesta edição" : "Faltam suas notas",
             complete ? "Os pesos de \(edition) não estão disponíveis." : "Preencha as cinco notas do ENEM para comparar sua média.", Theme.neutralGradient)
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
                MascotButton(pose: pose ?? look.pose, play: pose != nil)
                    .frame(width: 104, height: 104)
                    .background(Circle().fill(.white.opacity(0.16)))
                    .id(pulse)
            }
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
