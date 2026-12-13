import SwiftUI

struct SearchView: View {
    @Environment(Scores.self) private var scores
    @State private var text = ""
    @AppStorage("state") private var state = ""
    @State private var states: [String] = []
    @State private var courses: [CourseSummary] = []
    @State private var failed = false
    @State private var loading = false

    var body: some View {
        NavigationStack {
            List(courses) { course in
                NavigationLink {
                    CourseDetailView(code: course.code, title: course.name)
                } label: {
                    CourseRow(course: course, average: scores.average(course.weights?.ordered ?? []))
                }
            }
            .listStyle(.plain)
            .overlay {
                if loading && courses.isEmpty {
                    ProgressView()
                } else if failed {
                    ContentUnavailableView {
                        Label("Sem conexão", systemImage: "wifi.exclamationmark")
                    } description: {
                        Text("Não foi possível buscar as ofertas.")
                    } actions: {
                        Button("Tentar de novo") { Task { await load() } }
                    }
                } else if courses.isEmpty && !loading {
                    ContentUnavailableView.search(text: text)
                }
            }
            .navigationTitle(state.isEmpty ? "SISU 2026" : "SISU 2026 · \(state)")
            .searchable(text: $text, prompt: "Curso, universidade ou cidade")
            .toolbar {
                Menu {
                    Picker("Estado", selection: $state) {
                        Text("Todos os estados").tag("")
                        ForEach(states, id: \.self) { Text($0).tag($0) }
                    }
                } label: {
                    Label(state.isEmpty ? "Estado" : state, systemImage: state.isEmpty ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                        .labelStyle(.titleAndIcon)
                }
                .accessibilityLabel(state.isEmpty ? "Filtrar por estado" : "Estado: \(state)")
                .task { if states.isEmpty { states = (try? await API.states()) ?? [] } }
            }
            .task(id: "\(state)|\(text)") {
                try? await Task.sleep(for: .milliseconds(350))  // debounce typing
                guard !Task.isCancelled else { return }
                await load()
            }
            .refreshable { await load() }
        }
    }

    private func load() async {
        loading = true
        defer { loading = false }
        do {
            courses = try await API.search(text, state: state)
            failed = false
        } catch is CancellationError {
        } catch let error as URLError where error.code == .cancelled {
        } catch {
            failed = true
        }
    }
}

struct CourseRow: View {
    let course: CourseSummary
    let average: Double?

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 3) {
                Text(course.name).font(.headline)
                Text([course.universityAcronym ?? course.university, course.campus]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                Text([course.city.map { "\($0)-\(course.state ?? "")" }, course.degree, course.schedule]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            if let reference = course.reference, let cutoff = reference.cutoff {
                VStack(alignment: .trailing, spacing: 3) {
                    Text(cutoff.score).font(.headline.monospacedDigit())
                    Text("corte \(String(reference.edition))").font(.caption2).foregroundStyle(.secondary)
                    if let average {
                        DifferenceBadge(difference: average - cutoff)
                    }
                }
            }
        }
        .padding(.vertical, 4)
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
            .background((above ? Color.green : Color.orange).opacity(0.15), in: .capsule)
            .foregroundStyle(above ? .green : .orange)
            .accessibilityLabel(above
                ? "Sua nota está \(difference.score) pontos acima do corte"
                : "Sua nota está \((-difference).score) pontos abaixo do corte")
    }
}
