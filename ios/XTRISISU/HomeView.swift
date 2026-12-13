import SwiftUI

/// The entry screen: SISU in numbers, then the way into the simulator.
struct HomeView: View {
    @Environment(Scores.self) private var scores
    @State private var stats: DashboardStats?
    @State private var failed = false
    /// Numbers count up and bars grow once the data is on screen.
    @State private var grown = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Hero(totals: stats?.totals, edition: stats?.mostChosen.edition, grown: grown)
                if let stats {
                    rankings(stats)
                    Text("Inscrições e notas de corte da ampla concorrência. Fonte: sisu.mec.gov.br, via XTRI. Valores ainda não verificados com o MEC.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                } else if failed {
                    MascotSays("Ih, não consegui carregar os números agora. Dá para simular mesmo assim!", mood: .thinking)
                    Button("Tentar de novo") { Task { await load() } }
                        .buttonStyle(.bordered)
                        .frame(maxWidth: .infinity)
                } else {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                }
            }
            .padding()
        }
        .toolbar(.hidden, for: .navigationBar)
        .bottomBar { NavigationLink(scores.complete ? "Simular com minhas notas" : "Simular minha nota", value: Step.scores) }
        .task { if stats == nil { await load() } }
    }

    private func load() async {
        failed = false
        do {
            stats = try await API.stats()
            withAnimation(.easeOut(duration: 0.9)) { grown = true }
        } catch {
            failed = true
        }
    }

    @ViewBuilder
    private func rankings(_ stats: DashboardStats) -> some View {
        let chosen = stats.mostChosen.courses
        let disputed = stats.mostDisputed.offers
        let cutoffs = stats.highestCutoffs.offers

        if !chosen.isEmpty {
            Ranking(title: "Cursos mais escolhidos", icon: "flame.fill", color: Theme.green,
                    caption: "Soma das inscrições em todo o país\(edition(stats.mostChosen.edition))") {
                ForEach(Array(chosen.enumerated()), id: \.element.id) { index, course in
                    RankRow(rank: index + 1, title: course.name,
                            detail: course.offers == 1 ? "1 oferta" : "\(course.offers) ofertas",
                            value: course.applicants.grouped,
                            fraction: Double(course.applicants) / Double(chosen[0].applicants),
                            color: Theme.green, grown: grown)
                }
            }
        }
        if scores.complete && !(disputed.isEmpty && cutoffs.isEmpty) {
            Text("Nas listas abaixo, toque em uma oferta para simular com as suas notas.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        if !disputed.isEmpty {
            Ranking(title: "Ofertas mais disputadas", icon: "person.3.fill", color: Theme.blue,
                    caption: "Inscritos em uma única oferta\(edition(stats.mostDisputed.edition))") {
                ForEach(Array(disputed.enumerated()), id: \.element.id) { index, offer in
                    let applicants = offer.applicants ?? 0
                    let perSeat = offer.vacancies.flatMap {
                        $0 > 0 ? "\(Int((Double(applicants) / Double($0)).rounded())) por vaga" : nil
                    }
                    link(offer) {
                        RankRow(rank: index + 1, title: offer.name,
                                detail: [offer.universityAcronym, offer.state, perSeat].compactMap { $0 }.joined(separator: " · "),
                                value: applicants.grouped,
                                fraction: Double(applicants) / Double(max(disputed[0].applicants ?? 1, 1)),
                                color: Theme.blue, grown: grown)
                    }
                }
            }
        }
        if !cutoffs.isEmpty {
            Ranking(title: "Maiores notas de corte", icon: "chart.line.uptrend.xyaxis", color: Theme.red,
                    caption: "As ofertas mais difíceis de entrar\(edition(stats.highestCutoffs.edition))") {
                ForEach(Array(cutoffs.enumerated()), id: \.element.id) { index, offer in
                    let seats = offer.vacancies.map { $0 == 1 ? "1 vaga" : "\($0) vagas" }
                    link(offer) {
                        RankRow(rank: index + 1, title: offer.name,
                                detail: [offer.universityAcronym, offer.state, seats].compactMap { $0 }.joined(separator: " · "),
                                value: (offer.cutoff ?? 0).score,
                                fraction: (offer.cutoff ?? 0) / 1000,  // the ENEM scale, so bars are comparable
                                color: Theme.red, grown: grown)
                    }
                }
            }
        }
    }

    private func edition(_ year: Int?) -> String { year.map { " · SISU \($0)" } ?? "" }

    /// An offer opens its simulation only when there are scores to compare.
    @ViewBuilder
    private func link(_ offer: DashboardStats.Offer, @ViewBuilder row: () -> some View) -> some View {
        if scores.complete {
            NavigationLink(value: Step.result(code: offer.code), label: row).buttonStyle(.plain)
        } else {
            row()
        }
    }
}

private struct Hero: View {
    let totals: DashboardStats.Totals?
    let edition: Int?
    let grown: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("SISU em números").font(.largeTitle.weight(.black))
                    Text("Veja o que todo mundo está escolhendo antes de simular a sua nota.")
                        .font(.subheadline)
                }
                Spacer(minLength: 0)
                MascotFace(size: 84, mood: .happy)
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)

            VStack(alignment: .leading, spacing: 0) {
                Text(number(totals?.applications))
                    .font(.system(size: 52, weight: .black, design: .rounded).monospacedDigit())
                    .minimumScaleFactor(0.6)
                    .lineLimit(1)
                    .contentTransition(.numericText())
                Text("inscrições na ampla concorrência\(edition.map { " em \($0)" } ?? "")")
                    .font(.subheadline.weight(.semibold))
            }
            .accessibilityElement(children: .combine)

            HStack(spacing: 10) {
                tile(totals?.courses, "cursos")
                tile(totals?.institutions, "instituições")
                tile(totals?.states, "estados")
            }
        }
        .foregroundStyle(.white)
        .padding(20)
        .background(
            LinearGradient(colors: [Theme.greenEdge, Color(red: 0.07, green: 0.27, blue: 0.10)],
                           startPoint: .topLeading, endPoint: .bottomTrailing),
            in: .rect(cornerRadius: 28)
        )
    }

    /// Counts up from zero when the data arrives; a dash while it loads.
    private func number(_ value: Int?) -> String { value.map { (grown ? $0 : 0).grouped } ?? "–" }

    private func tile(_ value: Int?, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(number(value))
                .font(.title2.weight(.heavy).monospacedDigit())
                .contentTransition(.numericText())
            Text(label).font(.caption.weight(.semibold))
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .background(.white.opacity(0.16), in: .rect(cornerRadius: 16))
        .accessibilityElement(children: .combine)
    }
}

/// One top 10: a titled card of ranked bars.
private struct Ranking<Rows: View>: View {
    let title: String
    let icon: String
    let color: Color
    let caption: String
    @ViewBuilder let rows: Rows

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 10) {
                Image(systemName: icon)
                    .font(.headline)
                    .foregroundStyle(.white)
                    .frame(width: 40, height: 40)
                    .background(color, in: .rect(cornerRadius: 12))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.title3.weight(.heavy))
                    Text(caption).font(.caption).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
                Text("TOP 10")
                    .font(.caption2.weight(.black))
                    .foregroundStyle(color)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(color.opacity(0.14), in: .capsule)
                    .accessibilityHidden(true)
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            rows
        }
        .padding()
        .chunky()
    }
}

private struct RankRow: View {
    let rank: Int
    let title: String
    let detail: String
    let value: String
    /// Share of the bar to fill, from 0 to 1.
    let fraction: Double
    let color: Color
    let grown: Bool

    // Gold, silver and bronze for the podium; all light enough for black digits.
    private static let medals = [
        Color(red: 1, green: 0.80, blue: 0.20), Color(white: 0.80), Color(red: 0.90, green: 0.62, blue: 0.40),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 10) {
                Text("\(rank)")
                    .font(.subheadline.weight(.black).monospacedDigit())
                    .foregroundStyle(rank <= 3 ? .black : .secondary)
                    .frame(width: 28, height: 28)
                    .background(rank <= 3 ? Self.medals[rank - 1] : Theme.line.opacity(0.5), in: .circle)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.headline).lineLimit(2)
                    if !detail.isEmpty { Text(detail).font(.caption).foregroundStyle(.secondary) }
                }
                Spacer(minLength: 8)
                Text(value).font(.headline.weight(.heavy).monospacedDigit())
            }
            Capsule().fill(Theme.line.opacity(0.5))
                .frame(height: 10)
                .overlay(alignment: .leading) {
                    GeometryReader { bar in
                        Capsule().fill(color.gradient)
                            .frame(width: bar.size.width * (grown ? min(max(fraction, 0), 1) : 0))
                    }
                }
        }
        .contentShape(.rect)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(rank)º lugar: \(title), \(detail), \(value)")
    }
}

private extension Int {
    /// 288958 → "288.958".
    var grouped: String { formatted(.number.locale(Locale(identifier: "pt_BR"))) }
}
