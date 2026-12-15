import SwiftUI

/// From the home dashboard, the simulator is three questions and an answer: scores, state, course, result.
enum Step: Hashable {
    case scores, state, course
    case result(code: Int)
}

@main
struct XTRISISUApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @Environment(\.scenePhase) private var phase
    @State private var scores = Scores()
    @State private var push = Push.shared
    @State private var path: [Step] = XTRISISUApp.initialPath

    /// Debug builds can start on a screen: XTRI_DEBUG_PATH=course|state|scores|result:8349.
    private static var initialPath: [Step] {
        #if DEBUG
        if let raw = ProcessInfo.processInfo.environment["XTRI_DEBUG_PATH"] {
            switch raw {
            case "scores": return [.scores]
            case "state": return [.state]
            case "course": return [.course]
            default:
                if raw.hasPrefix("result:"), let code = Int(raw.dropFirst("result:".count)) {
                    return [.result(code: code)]
                }
            }
        }
        #endif
        return []
    }

    init() {
        #if DEBUG
        Scores.selfCheck()
        API.selfCheck()
        #endif
    }

    var body: some Scene {
        WindowGroup {
            NavigationStack(path: $path) {
                HomeView()
                    .navigationDestination(for: Step.self) { step in
                        switch step {
                        case .scores: ScoresStep()
                        case .state: StateStep()
                        case .course: CourseStep()
                        case .result(let code): ResultView(code: code, path: $path)
                        }
                    }
            }
            .environment(scores)
            // Permission or token may have changed while the app was away (Settings, a restore).
            .onChange(of: phase, initial: true) { _, phase in
                if phase == .active { Task { await push.refresh() } }
            }
            // A tapped notification about a course opens its result over the home.
            // initial: true also handles a cold start from a notification, before the view appeared.
            .onChange(of: push.opened, initial: true) { _, code in
                guard let code else { return }
                path = [.result(code: code)]
                push.opened = nil
            }
            .fontDesign(.rounded)
            .tint(Theme.accent)
        }
    }
}

struct ScoresStep: View {
    @Environment(Scores.self) private var scores
    @FocusState private var focus: Int?
    private static let icons = ["pencil.line", "text.bubble.fill", "globe.americas.fill", "leaf.fill", "function"]
    private static let brazil = Locale(identifier: "pt_BR")

    var body: some View {
        @Bindable var scores = scores
        ScrollView {
            VStack(alignment: .leading, spacing: Space.m) {
                MascotSays(scores.complete
                    ? "Anotado! Sua média simples é \((scores.values.reduce(0, +) / 5).score). Bora ver onde dá para passar?"
                    : "Oi! Me conta: quais foram suas notas no ENEM?")
                Text("Digite as cinco notas, de 0 a 1000. Use 0 se você faltou a uma prova. Elas ficam salvas só neste aparelho.")
                    .font(.subheadline)
                    .foregroundStyle(Theme.inkSoft)
                ForEach(Scores.subjects.indices, id: \.self) { index in
                    HStack(spacing: Space.m) {
                        Image(systemName: Self.icons[index])
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(Theme.navyInk)
                            .frame(width: 36, height: 36)
                            .background(Theme.track, in: .circle)
                            .accessibilityHidden(true)
                        Text(Scores.subjects[index]).font(.headline)
                        // Zero shows as empty so the placeholder appears and typing needs no delete.
                        TextField("0", value: Binding<Double?>(
                            get: { scores.filled[index] ? scores.values[index] : nil },
                            set: { value in
                                guard let value else {
                                    scores.values[index] = 0
                                    scores.filled[index] = false
                                    return
                                }
                                if Scores.isValid(value) {
                                    scores.values[index] = value
                                    scores.filled[index] = true
                                }
                            }
                        ), format: .number.locale(Self.brazil))
                        .keyboardType(.decimalPad)
                        .multilineTextAlignment(.trailing)
                        .font(.figure)
                        .accessibilityLabel(Scores.subjects[index])
                        .focused($focus, equals: index)
                    }
                    .card(padding: Space.m)
                    .overlay {
                        RoundedRectangle(cornerRadius: Radius.card)
                            .strokeBorder(Theme.accent, lineWidth: focus == index ? 2 : 0)
                    }
                    .onTapGesture { focus = index }  // the whole card is the tap target
                }
            }
            .padding(Space.l)
        }
        .screen()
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
    @Environment(\.dynamicTypeSize) private var typeSize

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
            VStack(alignment: .leading, spacing: Space.m) {
                MascotSays(state.isEmpty
                    ? "Em qual estado você quer estudar?"
                    : "\(Self.names[state] ?? state), boa! Se for isso mesmo, é só continuar.")
                if states.isEmpty { ProgressView().frame(maxWidth: .infinity).padding(.top, Space.xl) }
                // Two columns at the accessibility text sizes, where three cut the state names.
                let columns = typeSize.isAccessibilitySize ? 2 : 3
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Space.s), count: columns), spacing: Space.s) {
                    ForEach(states, id: \.self) { uf in
                        let name = Self.names[uf] ?? uf
                        Button { state = uf } label: {
                            VStack(spacing: 2) {
                                Text(uf).font(.title3.weight(.bold))
                                Text(name)
                                    .font(.caption2)
                                    .foregroundStyle(Theme.inkSoft)
                                    .multilineTextAlignment(.center)
                                    .lineLimit(2, reservesSpace: true)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, Space.m)
                            .padding(.horizontal, Space.xs)
                            .choice(selected: state == uf)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(name)
                        .accessibilityAddTraits(state == uf ? .isSelected : [])
                    }
                }
            }
            .padding(Space.l)
        }
        .screen()
        .sensoryFeedback(.selection, trigger: state)
        // The server lists only states that have courses; offline, every state is offered.
        .task { if states.isEmpty { states = (try? await API.states()) ?? Self.names.keys.sorted() } }
        .bottomBar { NavigationLink("Continuar", value: Step.course).disabled(state.isEmpty) }
        .step(2)
    }
}
