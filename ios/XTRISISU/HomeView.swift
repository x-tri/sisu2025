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
                Hero(trending: trending, grown: grown)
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
                GeneralAlertsCard().padding(.top, Space.s)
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
    }

    private func load() async {
        failed = false
        do {
            stats = try await API.stats()
            withAnimation(Motion.reveal) { grown = true }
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
                Button("Ver os \(rows.count)") { withAnimation(.snappy) { expanded = true } }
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
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        Group {
            if let trending {
                // Centered like the podium below it; left-aligned, the title left a hole on its right.
                VStack(spacing: Space.l) {
                    VStack(spacing: Space.xs) {
                        Text(trending.hasComparison
                            ? "Em alta · \(trending.days) dias vs. \(trending.comparisonDays) anteriores"
                            : "Em alta · últimos \(trending.days) dias")
                            .font(.caption.weight(.bold))
                            .textCase(.uppercase)
                            .opacity(0.75)
                        Text("O que a galera está simulando").font(.display).multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                    // The names do not fit under the steps at the accessibility text sizes: they go in a list.
                    let listed = typeSize.isAccessibilitySize
                    HStack(alignment: .bottom, spacing: Space.s) {
                        PodiumColumn(rank: 2, course: trending.courses[1], height: 72, grown: grown, labeled: !listed)
                        PodiumColumn(rank: 1, course: trending.courses[0], height: 104, grown: grown, labeled: !listed)
                        PodiumColumn(rank: 3, course: trending.courses[2], height: 48, grown: grown, labeled: !listed)
                    }
                    if listed {
                        VStack(alignment: .leading, spacing: Space.s) {
                            ForEach(Array(trending.courses.prefix(3).enumerated()), id: \.element.id) { index, course in
                                HStack(alignment: .firstTextBaseline, spacing: Space.s) {
                                    Text("\(index + 1)º").fontWeight(.heavy)
                                    Text(course.name).frame(maxWidth: .infinity, alignment: .leading)
                                    Text(course.share.percent).fontWeight(.heavy).monospacedDigit()
                                }
                                .font(.headline)
                            }
                        }
                        .accessibilityHidden(true)  // each step already says its course and share
                    }
                    Text("\(trending.students.grouped) alunos fizeram \(trending.simulations.grouped) simulações. A porcentagem é a parte deles que simulou cada curso." + (trending.hasComparison ? " A ordem usa a variação contra os \(trending.comparisonDays) dias anteriores." : ""))
                        .font(.caption)
                        .multilineTextAlignment(.center)
                        .opacity(0.8)
                }
                .padding(Space.xl)
            } else {
                HStack(alignment: .bottom, spacing: Space.s) {
                    VStack(alignment: .leading, spacing: Space.xs) {
                        Text("Passei no SISU").font(.caption.weight(.bold)).textCase(.uppercase).opacity(0.75)
                        Text("Descubra onde a sua nota passa").font(.display)
                        Text("Compare suas notas do ENEM com a nota de corte de cada curso.").font(.subheadline)
                    }
                    .padding(.bottom, Space.xl)
                    .accessibilityElement(children: .combine)
                    .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    // The bust stands on the card's bottom edge.
                    HeroMascot().frame(width: 112)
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
    var body: some View {
        Image(Mood.happy.rawValue)
            .resizable()
            .scaledToFit()
            .background { Circle().fill(.white.opacity(0.35)).blur(radius: 22) }
            .accessibilityHidden(true)
    }
}

/// One step of the podium; the mascot celebrates on the first.
private struct PodiumColumn: View {
    let rank: Int
    let course: DashboardStats.Trending.Course
    let height: CGFloat
    let grown: Bool
    var labeled = true

    var body: some View {
        VStack(spacing: 0) {
            if rank == 1 { HeroMascot().frame(height: 84) }
            UnevenRoundedRectangle(topLeadingRadius: Radius.control, topTrailingRadius: Radius.control)
                .fill(rank == 1 ? AnyShapeStyle(Theme.medals[0]) : AnyShapeStyle(.white.opacity(rank == 2 ? 0.30 : 0.18)))
                .frame(height: grown ? height : 6)
                .overlay {
                    Text("\(rank)")
                        .font(.figure)
                        .foregroundStyle(rank == 1 ? Theme.onMedal : .white)
                        .opacity(grown ? 1 : 0)
                }
            if labeled {
                Text(course.share.percent).font(.title3.weight(.heavy).monospacedDigit()).padding(.top, Space.s)
                if let delta = course.delta {
                    Text(trendDeltaLabel(delta))
                        .font(.caption2.weight(.bold).monospacedDigit())
                        .opacity(0.85)
                }
                Text(course.name)
                    .font(.caption.weight(.semibold))
                    .multilineTextAlignment(.center)
                    .lineLimit(2, reservesSpace: true)
                    .minimumScaleFactor(0.8)
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(rank)º lugar: \(course.name), simulado por \(course.share.percent) dos alunos\(course.delta.map { ", \(trendDeltaAccessibility($0))" } ?? "")")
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
                Text("Probabilidade de aprovação").font(.headline)
                Text(verdicts.map {
                    "Com base em \($0.grouped) resultados com veredito nos últimos \(days) dias."
                } ?? "Com base nos resultados com veredito dos últimos \(days) dias.")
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
