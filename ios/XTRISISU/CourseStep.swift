import SwiftUI

struct CourseStep: View {
    @Environment(Scores.self) private var scores
    @AppStorage("state") private var state = ""
    @State private var text = ""
    @State private var courses: [CourseSummary] = []
    @State private var failed = false
    @State private var loading = true

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.m) {
                MascotSays(says, mood: failed || (courses.isEmpty && !loading) ? .thinking : .ok)
                HStack {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary).accessibilityHidden(true)
                    TextField("Curso, universidade ou cidade", text: $text)
                        .autocorrectionDisabled()
                        .submitLabel(.search)
                }
                .card()

                if failed {
                    Button("Tentar de novo") { Task { await load() } }.buttonStyle(SoftButtonStyle())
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
        return .of(average: average, cutoff: course.reference?.cutoff,
                   belowMinimum: average.map { scores.belowMinimum(course.reference?.minimums, average: $0) } ?? [])
    }

    private func load() async {
        loading = true
        do {
            courses = try await API.search(text, state: state)
            failed = false
        } catch is CancellationError {
            return  // a newer search is on its way, so `loading` stays on
        } catch let error as URLError where error.code == .cancelled {
            return
        } catch {
            courses = []  // old rows would sit under the error and no longer match the search
            failed = true
        }
        loading = false
    }
}

struct CourseRow: View {
    let course: CourseSummary
    let verdict: Verdict

    var body: some View {
        HStack(alignment: .top, spacing: Space.m) {
            VStack(alignment: .leading, spacing: Space.xs) {
                Text(course.name).font(.headline).multilineTextAlignment(.leading)
                Text([course.universityAcronym ?? course.university, course.city, course.campus]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.leading)
                    .lineLimit(2)
                // The shift comes first: it is what tells two offers of the same course apart.
                HStack(spacing: Space.xs) {
                    ForEach([course.schedule, course.degree].compactMap { $0 }, id: \.self) { Tag($0) }
                }
                .padding(.top, 2)
            }
            Spacer(minLength: 0)
            if let reference = course.reference, let cutoff = reference.cutoff {
                VStack(alignment: .trailing, spacing: Space.xs) {
                    Text(cutoff.score).font(.headline.monospacedDigit())
                    Text("corte \(String(reference.edition))").font(.caption2).foregroundStyle(.secondary)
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
        Text((above ? "+" : "") + difference.score)
            .font(.caption.bold().monospacedDigit())
            .padding(.horizontal, Space.s)
            .padding(.vertical, 3)
            .background((above ? Theme.green : Theme.red).opacity(0.15), in: .capsule)
            .foregroundStyle(above ? Theme.greenEdge : Theme.redEdge)
            .accessibilityLabel(above
                ? "Sua nota está \(difference.score) pontos acima do corte"
                : "Sua nota está \((-difference).score) pontos abaixo do corte")
    }
}
