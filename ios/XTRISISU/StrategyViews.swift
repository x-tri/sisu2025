import SwiftUI
import Charts

struct ComparisonView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(CourseShelf.self) private var shelf
    @Environment(Scores.self) private var scores
    @State private var pair = [0, 1]
    @State private var choices: [Int: Int] = [:]
    @State private var celebrating = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    if shelf.data.recent.count > 1 {
                        let records = shelf.data.recent
                        if celebrating {
                            HStack {
                                MascotButton(pose: .near).frame(width: 72, height: 72)
                                Text("Conquista: Estrategista").font(.headline)
                            }
                        }
                        Button { pair.swapAt(0, 1); Feedback.shared.play(.select) } label: {
                            Label("Inverter opções", systemImage: "arrow.up.arrow.down")
                        }.buttonStyle(SoftButtonStyle())
                        if records[pair[0]].edition != records[pair[1]].edition {
                            Text("Edições diferentes: cada média usa os pesos da edição indicada.").font(.footnote.bold())
                        }
                        ForEach(0..<2, id: \.self) { slot in
                            option(slot, records[pair[slot]], records)
                        }
                        Text("Comparação das últimas consultas. Abra cada curso novamente para atualizar o corte. Isso não altera suas inscrições no SISU.")
                            .font(.footnote).foregroundStyle(Theme.inkSoft)
                    }
                }.padding(Space.l)
            }.background(Theme.background).foregroundStyle(Theme.ink)
                .navigationTitle("Comparar opções").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) {
                    Button { Feedback.shared.play(.tap); dismiss() } label: { Label("Fechar", systemImage: "xmark") }
                } }
                .onAppear {
                    if !shelf.data.earned.contains(.strategy) {
                        celebrating = true; shelf.unlock(.strategy); Feedback.shared.play(.points)
                    }
                }
        }
    }

    private func option(_ slot: Int, _ item: Simulation, _ records: [Simulation]) -> some View {
        let selected = item.options.first { $0.code == (choices[item.id] ?? item.selected) } ?? item.option
        let options = item.options.filter { $0.code != nil }
        return VStack(alignment: .leading, spacing: Space.s) {
            HStack(alignment: .firstTextBaseline) {
                Text("\(slot + 1)ª opção").foregroundStyle(Theme.accentEdge)
                Spacer()
                Text("SISU \(item.editionName)").foregroundStyle(Theme.inkSoft)
            }.font(.footnote.bold())
            if records.count > 2 {
                Menu {
                    ForEach(records.indices, id: \.self) { index in
                        if index != pair[1 - slot] {
                            let other = records[index]
                            Button { pair[slot] = index; Feedback.shared.play(.select) } label: {
                                Text("\(other.title) · \(other.school) · \(other.editionName)")
                                if other.id == item.id { Image(systemName: "checkmark") }
                            }
                        }
                    }
                } label: {
                    selector(item.title, font: .headline)
                }.menuStyle(.button).buttonStyle(.plain)
                    .accessibilityLabel("Trocar curso da \(slot + 1)ª opção").accessibilityValue(item.title)
            } else { Text(item.title).font(.headline) }
            // Never lay out the long campus name inside a system menu capsule.
            Text(item.school).font(.subheadline).foregroundStyle(Theme.inkSoft)
                .fixedSize(horizontal: false, vertical: true)
            Divider()
            if options.count > 1 {
                Menu {
                    ForEach(options.indices, id: \.self) { index in
                        let option = options[index]
                        Button { choices[item.id] = option.code; Feedback.shared.play(.select) } label: {
                            Text(option.name)
                            if selected?.code == option.code { Image(systemName: "checkmark") }
                        }
                    }
                } label: {
                    selector(selected?.name ?? "Modalidade", font: .subheadline.bold())
                }.menuStyle(.button).buttonStyle(.plain)
                    .accessibilityLabel("Modalidade da \(slot + 1)ª opção").accessibilityValue(selected?.name ?? "")
            } else { Text(selected?.name ?? "Sem modalidade").font(.subheadline) }
            Divider()
            LabeledContent("Sua média", value: item.average(scores)?.score ?? "–")
            LabeledContent(selected?.kind ?? "Corte", value: selected?.cut?.score ?? "–")
            Text(item.result(scores, option: selected)).font(.headline).foregroundStyle(Theme.navyInk)
        }.monospacedDigit().card()
    }

    private func selector(_ name: String, font: Font) -> some View {
        HStack(spacing: Space.s) {
            Text(name).font(font).foregroundStyle(Theme.navyInk)
                .fixedSize(horizontal: false, vertical: true).multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            Image(systemName: "chevron.up.chevron.down").font(.footnote.bold()).foregroundStyle(Theme.accentEdge)
        }.frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
    }
}

struct PlannerView: View {
    let item: Simulation
    let weights: WeightSet
    let cutoff: Double
    @Environment(Scores.self) private var scores
    @Environment(CourseShelf.self) private var shelf
    @Environment(\.dismiss) private var dismiss
    @State private var gains = Array(repeating: 0.0, count: 5)
    @State private var saved = false
    private var updated: [Double] { zip(scores.values, gains).map { min(1000, $0 + $1) } }
    private var projected: Double? { Scores.weightedAverage(updated, weights: weights.pesos.ordered) }
    private var assessment: String {
        guard let projected else { return "Sem pesos" }
        let issues = Scores.subjects.indices.compactMap { i in
            Scores.rounded2(updated[i]) < Scores.rounded2(weights.minimos?.ordered[i] ?? 0) ? Scores.subjects[i] : nil
        }
        if !issues.isEmpty { return "Confira as mínimas de \(issues.joined(separator: ", "))." }
        let required = max(cutoff, weights.minimos?.enem ?? 0)
        let gap = Scores.rounded2(Scores.rounded2(required) - Scores.rounded2(projected))
        return gap > 0 ? "Faltam \(gap.gapLabel) na média" : "Meta alcançada nesta simulação"
    }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ForEach(Scores.subjects.indices, id: \.self) { index in
                        subject(index)
                    }
                } header: { Text("Distribua os pontos") } footer: {
                    Text("As sugestões por área consideram só aquela mudança e respeitam os pesos e as mínimas. A projeção não altera suas notas nem garante vaga.")
                }
                Button("Zerar ajustes") { gains = Array(repeating: 0, count: 5); saved = false; Feedback.shared.play(.tap) }
            }
            .safeAreaInset(edge: .top) {
                HStack {
                    VStack(alignment: .leading) {
                        Text("\(item.title) · \(item.editionName) · \(item.option?.name ?? "")").font(.footnote)
                        Text("Média \(projected?.score ?? "–") · Corte \(cutoff.score)").font(.headline.monospacedDigit())
                        Text(saved ? "Meta salva neste aparelho" : assessment).font(.subheadline)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                    if saved { MascotButton(pose: .idea).frame(width: 66, height: 66) }
                }.padding(Space.l).background(.regularMaterial)
            }
            .bottomBar {
                Button(saved ? "Concluir" : "Salvar meta") {
                    if saved { Feedback.shared.play(.tap); dismiss() }
                    else { shelf.saveGoal(item.key, values: gains); saved = true; Feedback.shared.play(.complete) }
                }.disabled(!gains.contains { $0 > 0 })
                    .transaction { $0.animation = nil }
            }
            .navigationTitle("Planejar meus pontos").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Fechar") { Feedback.shared.play(.tap); dismiss() } }
            .onAppear {
                if let old = shelf.data.goals[item.key], old.count == 5 {
                    gains = old.indices.map { min(limit($0), old[$0]) }
                }
            }
        }
    }
    private func limit(_ i: Int) -> Double { floor((1000 - scores.values[i]) * 10 + 1e-8) / 10 }
    private func subject(_ i: Int) -> some View {
        VStack(alignment: .leading) {
            LabeledContent(Scores.subjects[i], value: "\(scores.values[i].score) → \(updated[i].score)").monospacedDigit()
            if limit(i) >= 0.1 {
                Slider(value: Binding(get: { gains[i] }, set: { gains[i] = Scores.rounded2($0); saved = false }),
                       in: 0...max(0.1, limit(i)), step: 0.1, onEditingChanged: { if !$0 { Feedback.shared.play(.select) } })
                    .accessibilityLabel(Scores.subjects[i]).accessibilityValue("Mais \(gains[i].score)")
            }
            if let gain = PointPlan.gain(index: i, grades: scores.values, weights: weights, cutoff: cutoff) {
                Button("Só em \(Scores.subjects[i]): +\(gain.score)") {
                    gains = Array(repeating: 0, count: 5); gains[i] = gain; saved = false; Feedback.shared.play(.select)
                }.buttonStyle(.borderless).frame(minHeight: 44).font(.footnote.bold())
            }
        }
    }
}

struct CutHistory: View {
    let partials: [PartialScore]
    let modality: Modality
    let average: Double?
    @State private var day: String?
    private var points: [PartialScore] {
        var items = partials.map { PartialScore(day: "Dia \($0.day)", score: $0.score) }
        if modality.reference?.referenceType != .partial, let cut = modality.cut ?? modality.reference?.cutoff, cut > 0 {
            items.append(PartialScore(day: modality.reference?.referenceType == .final ? "Final" : "Corte", score: cut))
        }
        return items
    }
    var body: some View {
        let series = points
        if let last = series.last, series.count > 1 {
            let current = series.first { $0.day == day } ?? last
            let index = series.firstIndex { $0.day == current.day } ?? 0
            VStack(alignment: .leading, spacing: Space.s) {
                Text("Evolução do corte · \(modality.shortName)").font(.headline)
                Text("\(current.day) · \(current.score.score)").font(.figure).foregroundStyle(Theme.navyInk)
                if index > 0 {
                    let d = Scores.rounded2(current.score - series[index - 1].score)
                    Text(d == 0 ? "Sem variação" : "\(d > 0 ? "Subiu" : "Caiu") \(abs(d).gapLabel) desde o ponto anterior").font(.footnote)
                }
                Chart {
                    ForEach(series) { point in
                        LineMark(x: .value("Dia", point.day), y: .value("Corte", point.score)).foregroundStyle(Theme.navyInk)
                        PointMark(x: .value("Dia", point.day), y: .value("Corte", point.score))
                            .symbolSize(current.day == point.day ? 100 : 28).foregroundStyle(Theme.navyInk)
                            .accessibilityLabel(point.day).accessibilityValue(point.score.score)
                    }
                    if let average {
                        RuleMark(y: .value("Sua média", average)).foregroundStyle(Theme.accentEdge)
                            .lineStyle(StrokeStyle(lineWidth: 2, dash: [6, 4]))
                    }
                }.chartYScale(domain: .automatic(includesZero: false)).chartXSelection(value: $day).frame(height: 180)
                    .onChange(of: day) { _, point in
                        if point != nil { Feedback.shared.play(.tap) }
                    }
                if let average { Text("Linha tracejada · Sua média \(average.score)").font(.footnote.bold()).foregroundStyle(Theme.accentEdge) }
            }.card()
        }
    }
}
