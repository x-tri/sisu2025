import SwiftUI

struct CourseStep: View {
    @Environment(Scores.self) private var scores
    @AppStorage("state") private var state = ""
    @State private var text = ""
    @State private var courses: [CourseSummary] = []
    @State private var failed = false
    @State private var loading = true
    @State private var loadingMore = false
    @State private var hasMore = false
    @State private var total = 0

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.m) {
                MascotSays(says, mood: failed || (courses.isEmpty && !loading) ? .thinking : .ok)
                HStack {
                    Image(systemName: "magnifyingglass").foregroundStyle(Theme.inkSoft).accessibilityHidden(true)
                    TextField("Curso, universidade ou cidade", text: $text)
                        .autocorrectionDisabled()
                        .submitLabel(.search)
                }
                .card()

                Text("Cortes da ampla concorrência. No resultado você escolhe sua modalidade.")
                    .font(.footnote)
                    .foregroundStyle(Theme.inkSoft)

                if failed {
                    Button("Tentar de novo") { Feedback.shared.play(.press); Task { await load() } }.buttonStyle(SoftButtonStyle())
                } else if courses.isEmpty && loading {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, Space.xl)
                }

                LazyVStack(spacing: Space.m) {
                    ForEach(courses) { course in
                        NavigationLink(value: Step.result(code: course.code)) {
                            CourseRow(course: course, verdict: verdict(course)).card()
                        }
                        .buttonStyle(RowButtonStyle())
                    }
                }
                if loadingMore {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, Space.s)
                } else if hasMore && !courses.isEmpty {
                    if total > courses.count {
                        Text("Mostrando \(courses.count) de \(total) cursos")
                            .font(.caption)
                            .foregroundStyle(Theme.inkSoft)
                            .frame(maxWidth: .infinity)
                    }
                    Button("Carregar mais cursos") { Feedback.shared.play(.press); Task { await loadMore() } }
                        .buttonStyle(SoftButtonStyle())
                }
            }
            .padding(Space.l)
        }
        .screen()
        .scrollDismissesKeyboard(.interactively)
        .task(id: text) {
            loading = true
            try? await Task.sleep(for: .milliseconds(350))  // debounce typing
            guard !Task.isCancelled else { return }
            await load()
        }
        .step(3)
    }

    private var says: String {
        if failed { return "Ih, não consegui carregar os cursos. Confere a internet e tenta de novo?" }
        if courses.isEmpty && !loading { return "Não achei nada com esse nome em \(state). Tenta escrever de outro jeito?" }
        return "Qual curso você quer em \(state)? Toca em um que eu faço a conta."
    }

    private func verdict(_ course: CourseSummary) -> Verdict {
        let average = scores.average(course.weights?.ordered ?? [])
        return .of(average: average, cutoff: course.reference?.effectiveCutoff,
                   belowMinimum: average.map { scores.belowMinimum(course.reference?.minimums, average: $0) } ?? [])
    }

    private func load() async {
        loading = true
        loadingMore = false
        let query = text
        let uf = state
        do {
            let page = try await API.search(query, state: uf)
            guard query == text, uf == state else { return }  // a newer search is on its way
            courses = page.courses
            total = page.total
            hasMore = page.hasMore
            failed = false
        } catch is CancellationError {
            return  // a newer search is on its way, so `loading` stays on
        } catch let error as URLError where error.code == .cancelled {
            return
        } catch {
            courses = []  // old rows would sit under the error and no longer match the search
            total = 0
            hasMore = false
            failed = true
        }
        loading = false
    }

    private func loadMore() async {
        guard hasMore, !loading, !loadingMore else { return }
        loadingMore = true
        let query = text
        let uf = state
        do {
            let page = try await API.search(query, state: uf, offset: courses.count)
            guard query == text, uf == state else { loadingMore = false; return }
            let known = Set(courses.map(\.id))
            courses.append(contentsOf: page.courses.filter { !known.contains($0.id) })
            total = page.total
            hasMore = page.hasMore
        } catch {
            // Keep the rows on screen; the button can try the same page again.
        }
        loadingMore = false
    }
}

struct CourseRow: View {
    let course: CourseSummary
    let verdict: Verdict
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // At the accessibility text sizes the cut score goes under the course instead of beside it.
        let stacked = typeSize.isAccessibilitySize
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: Space.s))
            : AnyLayout(HStackLayout(alignment: .top, spacing: Space.m))
        layout {
            VStack(alignment: .leading, spacing: Space.xs) {
                Text(course.name).font(.headline).multilineTextAlignment(.leading)
                Text([course.universityAcronym ?? course.university, course.city, course.campus]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(Theme.inkSoft)
                    .multilineTextAlignment(.leading)
                    .lineLimit(stacked ? nil : 3)
                // The shift comes first: it is what tells two offers of the same course apart.
                Tags([course.schedule, course.degree]).padding(.top, 2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let reference = course.reference, let cutoff = reference.effectiveCutoff {
                VStack(alignment: stacked ? .leading : .trailing, spacing: Space.xs) {
                    Text(cutoff.score).font(.headline.monospacedDigit())
                    Text("\(reference.rowTypeLabel) · \(String(reference.edition))")
                        .font(.caption2)
                        .foregroundStyle(Theme.inkSoft)
                    switch verdict {
                    case .above(let points): DifferenceBadge(difference: points)
                    case .below(let points): DifferenceBadge(difference: -points)
                    case .belowMinimum:
                        Text("abaixo da mínima").font(.caption2.bold()).foregroundStyle(Theme.redEdge)
                    case .noCutoff, .noAverage: EmptyView()
                    }
                }
            }
        }
    }
}

struct DifferenceBadge: View {
    let difference: Double

    var body: some View {
        let above = difference >= 0
        let small = difference != 0 && abs(difference) < 0.1
        Text(difference == 0 ? "No corte" : (above ? "+" : "−") + (small ? "<0,1" : abs(difference).score))
            .font(.caption.bold().monospacedDigit())
            .padding(.horizontal, Space.s)
            .padding(.vertical, 3)
            .background((above ? Theme.green : Theme.red).opacity(0.15), in: .capsule)
            .foregroundStyle(above ? Theme.greenEdge : Theme.redEdge)
            .accessibilityLabel(difference == 0 ? "Sua média igualou o corte" : above
                ? "Sua nota está \(difference.gapLabel) pontos acima do corte"
                : "Sua nota está \((-difference).gapLabel) pontos abaixo do corte")
    }
}
