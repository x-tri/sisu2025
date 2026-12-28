import SwiftUI

private func trendDeltaLabel(_ delta: Int) -> String {
    delta > 0 ? "▲ \(delta)" : delta < 0 ? "▼ \(abs(delta))" : "—"
}

private func trendDeltaAccessibility(_ delta: Int) -> String {
    delta > 0 ? "subiu \(delta) alunos" : delta < 0 ? "caiu \(abs(delta)) alunos" : "estável"
}

/// The entry screen: what students are simulating, the SISU in numbers, then the way into the simulator.
struct HomeView: View {
    @Environment(Scores.self) private var scores
    @Environment(CourseShelf.self) private var shelf
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.scenePhase) private var phase
    @AppStorage("sisu.greeted") private var greeted = false
    @State private var wave = false
    @State private var stats: DashboardStats?
    @State private var failed = false
    /// Numbers count up and bars grow once the data is on screen.
    @State private var grown = false
    @State private var list = OfficialList.chosen
    @State private var expanded = false
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                let trending = stats?.trending.flatMap { $0.courses.count >= 3 ? $0 : nil }
                (typeSize >= .xxLarge ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 2))) {
                    Text("Passei no SISU").font(.screenTitle).foregroundStyle(Theme.navyInk)
                    HStack(spacing: 2) {
                        Spacer(minLength: 0)
                        SoundToggle().buttonStyle(.plain).foregroundStyle(Theme.navyInk)
                        InboxBell()
                        AwardsButton()
                    }
                }
                Hero(trending: trending, grown: grown, wave: wave)
                AwardsButton(showcase: true)
                PersonalHome()
                if let trending {
                    if let rate = trending.approval {
                        PassRate(rate: rate, days: trending.days, verdicts: trending.verdicts, grown: grown)
                    }
                    if trending.courses.count > 3 { AlsoTrending(courses: Array(trending.courses.dropFirst(3))) }
                }

                SectionHeader(
                    title: "SISU em números",
                    caption: stats?.totals.edition.map { "Ampla concorrência · SISU \($0)" } ?? "Ampla concorrência"
                )
                    .padding(.top, Space.s)
                // Side by side, or one per line at the accessibility text sizes.
                let tiles = typeSize.isAccessibilitySize
                    ? AnyLayout(VStackLayout(spacing: Space.s)) : AnyLayout(HStackLayout(spacing: Space.s))
                tiles {
                    tile(stats?.totals.applications, compact: true,
                         stats?.totals.edition.map { "inscrições em \($0)" } ?? "inscrições")
                    tile(stats?.totals.courses, "cursos")
                    tile(stats?.totals.institutions, "instituições")
                }
                .fixedSize(horizontal: false, vertical: true)  // the three tiles take the tallest one's height
                if let stats {
                    official(stats)
                    Text("Inscrições e notas de corte da ampla concorrência. Fonte: sisu.mec.gov.br, via XTRI. Valores ainda não verificados com o MEC.")
                        .font(.footnote)
                        .foregroundStyle(Theme.inkSoft)
                } else if failed {
                    LoadFailed(text: "Ih, não consegui carregar os números agora. Dá para simular mesmo assim!") {
                        Task { await load() }
                    }
                } else {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, Space.xl)
                }
                if Bundle.main.bundleIdentifier != "com.xtri.sisu.beta" { GeneralAlertsCard().padding(.top, Space.s) }
                // App Review asks for the policy to be reachable from inside the app (guideline 5.1.1).
                Link("Política de privacidade", destination: API.privacyPolicy)
                    .font(.footnote.weight(.semibold))
                    .underline()
                    .foregroundStyle(Theme.accentEdge)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .padding(Space.l)
        }
        .screen()
        .toolbar(.hidden, for: .navigationBar)
        .bottomBar { NavigationLink(scores.complete ? "Simular com minhas notas" : "Simular minha nota", value: Step.scores) }
        .task { if stats == nil { await load() } }
        .task(id: phase) {
            guard phase == .active, !greeted else { return }
            greeted = true
            wave = true
            Feedback.shared.play(.hello)
            try? await Task.sleep(for: .seconds(1.7))
            wave = false
        }
    }

    private func load() async {
        failed = false
        do {
            stats = try await API.stats()
            // Keep the initial layout out of the count-up animation.
            try? await Task.sleep(for: .milliseconds(35))
            withAnimation(reduced ? nil : Motion.reveal) { grown = true }
        } catch {
            failed = true
        }
    }

    /// One official total; it counts up from zero when the data arrives and shows a dash until then.
    private func tile(_ value: Int?, compact: Bool = false, _ label: String) -> some View {
        let shown = value.map { grown ? $0 : 0 }
        return VStack(spacing: 2) {
            Text(shown.map { compact ? $0.compact : $0.grouped } ?? "–")
                .font(.figure)
                .minimumScaleFactor(0.7)
                .lineLimit(1)
                .contentTransition(.numericText())
            Text(label).font(.caption).foregroundStyle(Theme.inkSoft).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .card(padding: Space.m)
        .accessibilityElement(children: .combine)
    }

    /// The three official rankings share one card; a chip picks which one is on screen.
    @ViewBuilder
    private func official(_ stats: DashboardStats) -> some View {
        let rows = list.rows(stats)
        let shown = expanded ? rows : Array(rows.prefix(5))
        VStack(alignment: .leading, spacing: Space.l) {
            ChipPicker(label: "Ranking", options: OfficialList.allCases.map { ($0, $0.title) }, selection: $list)
            Text(list.caption(stats)).font(.subheadline).foregroundStyle(Theme.inkSoft)
            ForEach(shown) { row in
                if let code = row.code, scores.complete {
                    // An offer opens its simulation only when there are scores to compare.
                    NavigationLink(value: Step.result(code: code)) { RankRow(row: row, opens: true, grown: grown) }
                        .buttonStyle(RowButtonStyle())
                } else {
                    RankRow(row: row, opens: false, grown: grown)
                }
            }
            if rows.count > shown.count {
                Button("Ver os \(rows.count)") { Feedback.shared.play(.tap); withAnimation(reduced ? nil : .snappy) { expanded = true } }
                    .buttonStyle(SoftButtonStyle())
            }
        }
        .card()
    }
}

/// The official rankings, all in ampla concorrência.
private enum OfficialList: CaseIterable {
    case chosen, disputed, cutoffs

    struct Row: Identifiable {
        let id: String
        let rank: Int
        let title: String
        let detail: String
        let value: String
        /// Share of the bar to fill, from 0 to 1; nil when a bar would say nothing.
        let fraction: Double?
        /// The offer to simulate, when the row is one offer.
        let code: Int?
    }

    var title: String {
        switch self {
        case .chosen: "Mais escolhidos"
        case .disputed: "Mais disputadas"
        case .cutoffs: "Maiores cortes"
        }
    }

    func caption(_ stats: DashboardStats) -> String {
        let (text, edition) = switch self {
        case .chosen: ("Cursos com mais inscrições em todo o país", stats.mostChosen.edition)
        case .disputed: ("Ofertas com mais inscritos", stats.mostDisputed.edition)
        case .cutoffs: ("Ofertas mais difíceis de entrar", stats.highestCutoffs.edition)
        }
        return text + (edition.map { " · SISU \($0)" } ?? "")
    }

    func rows(_ stats: DashboardStats) -> [Row] {
        switch self {
        case .chosen:
            let courses = stats.mostChosen.courses
            let top = Double(max(courses.first?.applicants ?? 1, 1))
            return courses.enumerated().map { index, course in
                Row(id: course.name, rank: index + 1, title: course.name,
                    detail: course.offers == 1 ? "1 oferta" : "\(course.offers) ofertas",
                    value: course.applicants.grouped, fraction: Double(course.applicants) / top, code: nil)
            }
        case .disputed:
            let offers = stats.mostDisputed.offers
            let top = Double(max(offers.first?.applicants ?? 1, 1))
            return offers.enumerated().map { index, offer in
                let applicants = offer.applicants ?? 0
                let perSeat = offer.vacancies.flatMap {
                    $0 > 0 ? "\(Int((Double(applicants) / Double($0)).rounded())) por vaga" : nil
                }
                return Row(id: "d\(offer.code)", rank: index + 1, title: offer.name,
                           detail: [offer.universityAcronym, offer.state, perSeat].compactMap { $0 }.joined(separator: " · "),
                           value: applicants.grouped, fraction: Double(applicants) / top, code: offer.code)
            }
        case .cutoffs:
            return stats.highestCutoffs.offers.enumerated().map { index, offer in
                let seats = offer.vacancies.map { $0 == 1 ? "1 vaga" : "\($0) vagas" }
                // The top cut scores are a few points apart, so bars would all look the same.
                return Row(id: "c\(offer.code)", rank: index + 1, title: offer.name,
                           detail: [offer.universityAcronym, offer.state, seats].compactMap { $0 }.joined(separator: " · "),
                           value: (offer.cutoff ?? 0).score, fraction: nil, code: offer.code)
            }
        }
    }
}

/// The dark card at the top: a podium of the most simulated courses, or the app's pitch
/// while there is no ranking to show.
private struct Hero: View {
    let trending: DashboardStats.Trending?
    let grown: Bool
    let wave: Bool
    @State private var details = false


    var body: some View {
        Group {
            if let trending {
                VStack(spacing: Space.s) {
                    VStack(spacing: Space.s) {
                        Text("O que a galera está simulando").font(.display).multilineTextAlignment(.center)
                        Text("\(trending.students.grouped) alunos · \(trending.simulations.grouped) simulações")
                            .font(.subheadline.bold().monospacedDigit()).foregroundStyle(Theme.medals[0])
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                    Podium(trending: trending, grown: grown, wave: wave)
                    Divider().overlay(.white.opacity(0.22))
                    Button { Feedback.shared.play(.tap); details.toggle() } label: {
                        HStack {
                            Text(trending.days == 1 ? "Último dia" : "Últimos \(trending.days) dias").opacity(0.87)
                            Spacer(minLength: Space.s)
                            Text("Como funciona").bold()
                            Image(systemName: details ? "chevron.up" : "chevron.down").fontWeight(.semibold)
                        }.font(.footnote).frame(minHeight: 44).contentShape(Rectangle())
                    }.buttonStyle(.plain).accessibilityValue(details ? "Expandido" : "Recolhido")
                    if details {
                        Text("A porcentagem mostra quantos dos alunos simularam cada curso. Cada aluno pode simular mais de um curso." + (trending.hasComparison ? " A ordem segue a variação no número de alunos em relação aos \(trending.comparisonDays) dias anteriores. As setas mostram essa diferença em alunos, não em pontos percentuais." : ""))
                            .font(.footnote).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, Space.m)
                    }
                }
                .padding(.horizontal, Space.l).padding(.top, Space.l).padding(.bottom, Space.xs)
            } else {
                HStack(alignment: .bottom, spacing: Space.s) {
                    VStack(alignment: .leading, spacing: Space.xs) {
                        Text("Onde sua nota te leva?").font(.display)
                        Text("Compare suas notas do ENEM com a nota de corte de cada curso.").font(.subheadline)
                    }
                    .padding(.bottom, Space.xl)
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    // The bust stands on the card's bottom edge.
                    HeroMascot(wave: wave).frame(width: 112, height: 112)
                }
                .padding([.top, .horizontal], Space.xl)
            }
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(
            LinearGradient(colors: [Theme.navySoft, Theme.navy], startPoint: .topLeading, endPoint: .bottomTrailing),
            in: .rect(cornerRadius: Radius.hero)
        )
        .clipShape(.rect(cornerRadius: Radius.hero))  // keeps the mascot's light inside the card
    }
}

/// The celebrating mascot on the navy card. Its cap is as dark as the card, so a soft light
/// behind it keeps the outline readable.
private struct HeroMascot: View {
    let wave: Bool
    var body: some View {
        MascotButton(pose: .wave, play: wave)
            .background { Circle().fill(.white.opacity(0.35)).blur(radius: 22) }
    }
}

/// The three rows share a column order and equal widths. The tallest course name
/// determines the height of its row, not the baseline of the podium or the figures.
private struct Podium: View {
    let trending: DashboardStats.Trending
    let grown: Bool
    let wave: Bool
    private let order = [2, 1, 3]

    private func row<Content: View>(alignment: VerticalAlignment = .center,
                                    @ViewBuilder cell: @escaping (Int, DashboardStats.Trending.Course) -> Content) -> some View {
        HStack(alignment: alignment, spacing: Space.s) {
            ForEach(order, id: \.self) { rank in
                cell(rank, trending.courses[rank - 1]).frame(minWidth: 0, maxWidth: .infinity)
            }
        }
    }

    var body: some View {
        VStack(spacing: Space.s) {
            row(alignment: .bottom) { rank, course in
                VStack(spacing: 0) {
                    if rank == 1 { HeroMascot(wave: wave).frame(height: 84) }
                    UnevenRoundedRectangle(topLeadingRadius: Radius.control, topTrailingRadius: Radius.control)
                        .fill(rank == 1 ? AnyShapeStyle(Theme.medals[0]) : AnyShapeStyle(.white.opacity(rank == 2 ? 0.30 : 0.18)))
                        .frame(height: grown ? (rank == 1 ? 82 : rank == 2 ? 58 : 40) : 6)
                        .overlay {
                            Text("\(rank)").font(.figure).dynamicTypeSize(...DynamicTypeSize.xxxLarge)
                                .foregroundStyle(rank == 1 ? Theme.onMedal : .white)
                                .opacity(grown ? 1 : 0)
                        }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("\(rank)º lugar: \(course.name), simulado por \(course.share.percent) dos alunos\(course.delta.map { ", \(trendDeltaAccessibility($0))" } ?? "")")
                }
            }
            row { _, course in
                Text(course.name).font(.footnote.bold()).multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }.accessibilityHidden(true)
            row(alignment: .top) { rank, course in
                VStack(spacing: 2) {
                    Text(course.share.percent).font(.title3.weight(.heavy).monospacedDigit())
                        .foregroundStyle(rank == 1 ? Theme.medals[0] : Color.white)
                    if let delta = course.delta {
                        Text(trendDeltaLabel(delta)).font(.caption.bold().monospacedDigit()).opacity(0.85)
                    }
                }.lineLimit(1).minimumScaleFactor(0.55)
            }.accessibilityHidden(true)
        }
    }
}

/// How the simulations are going: a ring with the part that would pass.
private struct PassRate: View {
    let rate: Double
    let days: Int
    let verdicts: Int?
    let grown: Bool

    var body: some View {
        HStack(spacing: Space.l) {
            ZStack {
                Circle().stroke(Theme.track, lineWidth: 12)
                Circle().trim(from: 0, to: grown ? min(max(rate, 0), 1) : 0)
                    .stroke(Theme.green, style: StrokeStyle(lineWidth: 12, lineCap: .round))  // green: it is the part that passes
                    .rotationEffect(.degrees(-90))
                // The ring does not grow, so its figure stops growing where it would no longer fit.
                Text(rate.percent).font(.title3.weight(.heavy).monospacedDigit())
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            }
            .frame(width: 84, height: 84)
            .padding(6)  // half the stroke, which is drawn outside the frame
            VStack(alignment: .leading, spacing: Space.xs) {
                Text("Simulações que atingiram o corte").font(.headline)
                Text(verdicts.map {
                    "Com base em \($0.grouped) comparações nos últimos \(days) dias."
                } ?? "Com base nas comparações dos últimos \(days) dias.")
                    .font(.subheadline)
                    .foregroundStyle(Theme.inkSoft)
            }
        }
        .card()
        .accessibilityElement(children: .combine)
    }
}

/// The courses right after the podium.
private struct AlsoTrending: View {
    let courses: [DashboardStats.Trending.Course]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Também em alta").font(.headline).accessibilityAddTraits(.isHeader).padding(.bottom, Space.s)
            ForEach(Array(courses.enumerated()), id: \.element.id) { index, course in
                if index > 0 { Divider() }
                HStack(spacing: Space.m) {
                    Text("\(index + 4)")
                        .font(.subheadline.weight(.bold).monospacedDigit())
                        .foregroundStyle(Theme.inkSoft)
                        .fixedSize()
                        .frame(minWidth: 24)
                    Text(course.name).font(.subheadline.weight(.medium))
                    Spacer(minLength: Space.s)
                    if let delta = course.delta {
                        Text(trendDeltaLabel(delta))
                            .font(.caption.weight(.bold).monospacedDigit())
                            .foregroundStyle(delta >= 0 ? Theme.green : Theme.inkSoft)
                    }
                    Text(course.share.percent).font(.subheadline.weight(.heavy).monospacedDigit())
                }
                .padding(.vertical, Space.m)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(index + 4)º lugar: \(course.name), simulado por \(course.share.percent) dos alunos\(course.delta.map { ", \(trendDeltaAccessibility($0))" } ?? "")")
            }
        }
        .card()
    }
}

private struct RankRow: View {
    let row: OfficialList.Row
    /// Shows that tapping the row opens the offer's simulation.
    let opens: Bool
    let grown: Bool
    /// The medal grows with the text so that "10" still fits in it.
    @ScaledMetric(relativeTo: .subheadline) private var medal: CGFloat = 28

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            HStack(spacing: Space.m) {
                Text("\(row.rank)")
                    .font(.subheadline.weight(.bold).monospacedDigit())
                    .foregroundStyle(row.rank <= 3 ? Theme.onMedal : Theme.inkSoft)
                    .frame(width: medal, height: medal)
                    .background(row.rank <= 3 ? Theme.medals[row.rank - 1] : Theme.track, in: .circle)
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.title).font(.headline).lineLimit(2).multilineTextAlignment(.leading)
                    if !row.detail.isEmpty { Text(row.detail).font(.caption).foregroundStyle(Theme.inkSoft) }
                }
                Spacer(minLength: Space.s)
                Text(row.value).font(.headline.weight(.heavy).monospacedDigit())
                if opens {
                    Image(systemName: "chevron.right").font(.caption.weight(.bold)).foregroundStyle(.tertiary)
                }
            }
            if let fraction = row.fraction {
                Capsule().fill(Theme.track)
                    .frame(height: 8)
                    .overlay(alignment: .leading) {
                        GeometryReader { bar in
                            Capsule().fill(Theme.accent)
                                .frame(width: bar.size.width * (grown ? min(max(fraction, 0), 1) : 0))
                        }
                    }
            }
        }
        .contentShape(.rect)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(row.rank)º lugar: \(row.title), \(row.detail), \(row.value)")
        .accessibilityAddTraits(opens ? .isButton : [])
    }
}

private extension Int {
    /// 288958 → "288.958".
    var grouped: String { formatted(.number.locale(Locale(identifier: "pt_BR"))) }
    /// 2488887 → "2,49 mi".
    var compact: String {
        formatted(.number.notation(.compactName).precision(.fractionLength(0...2)).locale(Locale(identifier: "pt_BR")))
    }
}

private extension Double {
    /// 0.64 → "64%"; small shares keep a decimal when they have one, so 0.018 → "1,8%" and 0.09 → "9%".
    var percent: String {
        formatted(.percent.precision(.fractionLength(0...(self < 0.1 ? 1 : 0))).locale(Locale(identifier: "pt_BR")))
    }
}
