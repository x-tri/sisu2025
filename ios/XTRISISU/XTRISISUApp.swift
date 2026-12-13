import SwiftUI

@main
struct XTRISISUApp: App {
    @State private var scores = Scores()

    init() {
        #if DEBUG
        Scores.selfCheck()
        API.selfCheck()
        #endif
    }

    var body: some Scene {
        WindowGroup {
            TabView {
                SearchView().tabItem { Label("Cursos", systemImage: "magnifyingglass") }
                ScoresView().tabItem { Label("Minhas notas", systemImage: "pencil.and.list.clipboard") }
            }
            .environment(scores)
        }
    }
}

struct ScoresView: View {
    @Environment(Scores.self) private var scores

    var body: some View {
        @Bindable var scores = scores
        NavigationStack {
            Form {
                Section {
                    ForEach(Scores.subjects.indices, id: \.self) { index in
                        LabeledContent(Scores.subjects[index]) {
                            // Zero shows as empty so the placeholder appears and typing needs no delete.
                            TextField("0", value: Binding<Double?>(
                                get: { scores.values[index] == 0 ? nil : scores.values[index] },
                                set: { value in
                                    let value = value ?? 0
                                    if Scores.isValid(value) { scores.values[index] = value }
                                }
                            ), format: .number)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                        }
                    }
                } header: {
                    Text("Notas do ENEM")
                } footer: {
                    Text("Valores de 0 a 1000. Preencha as cinco para comparar com as notas de corte. As notas ficam salvas só neste aparelho.")
                }

                if scores.hasScores {
                    Section {
                        if scores.complete {
                            LabeledContent("Média simples", value: (scores.values.reduce(0, +) / 5).score)
                        }
                        Button("Apagar notas", role: .destructive) {
                            scores.values = Array(repeating: 0, count: 5)
                        }
                    }
                }
            }
            .navigationTitle("Minhas notas")
            .scrollDismissesKeyboard(.immediately)
        }
    }
}
