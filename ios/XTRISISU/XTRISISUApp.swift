import SwiftUI

/// From the home dashboard, the simulator is three questions and an answer: scores, state, course, result.
enum Step: Hashable {
    case scores, state, course
    case result(code: Int)
}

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
            NavigationStack {
                HomeView()
                    .navigationDestination(for: Step.self) { step in
                        switch step {
                        case .scores: ScoresStep()
                        case .state: StateStep()
                        case .course: CourseStep()
                        case .result(let code): ResultView(code: code)
                        }
                    }
            }
            .environment(scores)
            .fontDesign(.rounded)
            .tint(Theme.green)
            .preferredColorScheme(.light)
        }
    }
}

struct ScoresStep: View {
    @Environment(Scores.self) private var scores
    @FocusState private var focus: Int?
    private static let icons = ["pencil.line", "text.bubble.fill", "globe.americas.fill", "leaf.fill", "function"]

    var body: some View {
        @Bindable var scores = scores
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                MascotSays(scores.complete
                    ? "Anotado! Sua média simples é \((scores.values.reduce(0, +) / 5).score). Bora ver onde dá para passar?"
                    : "Oi! Me conta: quais foram suas notas no ENEM?")
                Text("Digite as cinco notas, de 0 a 1000. Elas ficam salvas só neste aparelho.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                ForEach(Scores.subjects.indices, id: \.self) { index in
                    HStack(spacing: 12) {
                        Image(systemName: Self.icons[index])
                            .font(.title3)
                            .foregroundStyle(Theme.blue)
                            .frame(width: 32)
                            .accessibilityHidden(true)
                        Text(Scores.subjects[index]).font(.headline)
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
                        .font(.title3.weight(.heavy).monospacedDigit())
                        .accessibilityLabel(Scores.subjects[index])
                        .focused($focus, equals: index)
                    }
                    .padding()
                    .chunky(selected: focus == index)
                    .onTapGesture { focus = index }  // the whole card is the tap target
                }
            }
            .padding()
        }
        .scrollDismissesKeyboard(.interactively)
        .bottomBar { NavigationLink("Continuar", value: Step.state).disabled(!scores.complete) }
        .step(1)
        // A keyboard left open comes back on top of the button when the student returns.
        .onDisappear { focus = nil }
    }
}

struct StateStep: View {
    @AppStorage("state") private var state = ""
    @State private var states: [String] = []

    private static let names = [
        "AC": "Acre", "AL": "Alagoas", "AP": "Amapá", "AM": "Amazonas", "BA": "Bahia", "CE": "Ceará",
        "DF": "Distrito Federal", "ES": "Espírito Santo", "GO": "Goiás", "MA": "Maranhão", "MT": "Mato Grosso",
        "MS": "Mato Grosso do Sul", "MG": "Minas Gerais", "PA": "Pará", "PB": "Paraíba", "PR": "Paraná",
        "PE": "Pernambuco", "PI": "Piauí", "RJ": "Rio de Janeiro", "RN": "Rio Grande do Norte",
        "RS": "Rio Grande do Sul", "RO": "Rondônia", "RR": "Roraima", "SC": "Santa Catarina",
        "SP": "São Paulo", "SE": "Sergipe", "TO": "Tocantins",
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                MascotSays(state.isEmpty
                    ? "Em qual estado você quer estudar?"
                    : "\(Self.names[state] ?? state), boa! Se for isso mesmo, é só continuar.")
                if states.isEmpty { ProgressView().frame(maxWidth: .infinity).padding(.top, 40) }
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 10) {
                    ForEach(states, id: \.self) { uf in
                        let name = Self.names[uf] ?? uf
                        Button { state = uf } label: {
                            VStack(spacing: 2) {
                                Text(uf).font(.title3.weight(.heavy))
                                Text(name)
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                                    .multilineTextAlignment(.center)
                                    .lineLimit(2, reservesSpace: true)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 10)
                            .padding(.horizontal, 4)
                            .chunky(selected: state == uf)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(name)
                        .accessibilityAddTraits(state == uf ? .isSelected : [])
                    }
                }
            }
            .padding()
        }
        // The server lists only states that have courses; offline, every state is offered.
        .task { if states.isEmpty { states = (try? await API.states()) ?? Self.names.keys.sorted() } }
        .bottomBar { NavigationLink("Continuar", value: Step.course).disabled(state.isEmpty) }
        .step(2)
    }
}
