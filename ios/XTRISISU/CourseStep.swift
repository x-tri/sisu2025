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
            VStack(alignment: .leading, spacing: 12) {
                StepTitle("Qual curso você quer em \(state)?")
                HStack {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary).accessibilityHidden(true)
                    TextField("Curso, universidade ou cidade", text: $text)
                        .autocorrectionDisabled()
                        .submitLabel(.search)
                }
                .padding()
                .chunky()

                if failed {
                    ContentUnavailableView {
                        Label("Não foi possível carregar", systemImage: "exclamationmark.triangle")
                    } description: {
                        Text("Confira sua conexão e tente de novo.")
                    } actions: {
                        Button("Tentar de novo") { Task { await load() } }
                    }
                } else if courses.isEmpty {
                    if loading {
                        ProgressView().frame(maxWidth: .infinity).padding(.top, 40)
                    } else {
                        ContentUnavailableView.search(text: text)
                    }
                }

                LazyVStack(spacing: 12) {
                    ForEach(courses) { course in
                        NavigationLink(value: Step.result(code: course.code)) {
                            CourseRow(course: course, verdict: verdict(course))
                                .padding()
                                .chunky()
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .padding()
        }
        .scrollDismissesKeyboard(.interactively)
        .task(id: text) {
            loading = true
            try? await Task.sleep(for: .milliseconds(350))  // debounce typing
            guard !Task.isCancelled else { return }
            await load()
        }
        .step(3)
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
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(course.name).font(.headline).multilineTextAlignment(.leading)
                Text([course.universityAcronym ?? course.university, course.campus]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.leading)
                Text([course.city, course.degree, course.schedule]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.leading)
            }
            Spacer(minLength: 0)
            if let reference = course.reference, let cutoff = reference.cutoff {
                VStack(alignment: .trailing, spacing: 3) {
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
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background((above ? Theme.green : Theme.red).opacity(0.15), in: .capsule)
            .foregroundStyle(above ? Theme.greenEdge : Theme.redEdge)
            .accessibilityLabel(above
                ? "Sua nota está \(difference.score) pontos acima do corte"
                : "Sua nota está \((-difference).score) pontos abaixo do corte")
    }
}
