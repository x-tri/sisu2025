import SwiftUI

// shortcut: light palette only (the app forces light mode), add dark colors if students ask.
enum Theme {
    // Fills are dark enough for white bold text (contrast above 3:1).
    static let green = Color(red: 0.27, green: 0.64, blue: 0.01)
    static let greenEdge = Color(red: 0.20, green: 0.48, blue: 0)
    static let red = Color(red: 0.92, green: 0.17, blue: 0.17)
    static let redEdge = Color(red: 0.72, green: 0.11, blue: 0.11)
    static let blue = Color(red: 0.11, green: 0.60, blue: 0.84)
    static let line = Color(white: 0.87)
}

/// The big raised button: a fill sitting on a darker edge that it sinks into when pressed.
struct ChunkyButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: 16)
        configuration.label
            .font(.headline.weight(.heavy))
            .textCase(.uppercase)
            .foregroundStyle(enabled ? .white : Color(white: 0.55))
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(shape.fill(enabled ? Theme.green : Color(white: 0.9)))
            .offset(y: configuration.isPressed ? 4 : 0)
            .background(shape.fill(enabled ? Theme.greenEdge : Theme.line).offset(y: 4))
            .padding(.bottom, 4)
            .animation(.easeOut(duration: 0.08), value: configuration.isPressed)
    }
}

extension View {
    /// The outlined card with a thicker bottom edge used for every row, chip and field.
    func chunky(selected: Bool = false) -> some View {
        let shape = RoundedRectangle(cornerRadius: 16)
        let line = selected ? Theme.blue : Theme.line
        return self
            .background(shape.fill(selected ? Theme.blue.opacity(0.12) : .clear))
            .background(shape.fill(.white))
            .overlay(shape.strokeBorder(line, lineWidth: 2))
            .background(shape.fill(line).offset(y: 3))
            .padding(.bottom, 3)
    }

    /// Progress bar in the navigation bar for one of the three questions.
    func step(_ step: Int) -> some View {
        navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Capsule().fill(Theme.line)
                        .frame(width: 180, height: 14)
                        .overlay(alignment: .leading) {
                            Capsule().fill(Theme.green).frame(width: 60 * CGFloat(step))
                        }
                        .accessibilityElement()
                        .accessibilityLabel("Passo \(step) de 3")
                }
            }
    }

    /// The main action, pinned to the bottom of the screen.
    func bottomBar(@ViewBuilder _ action: () -> some View) -> some View {
        safeAreaInset(edge: .bottom) {
            action().buttonStyle(ChunkyButtonStyle()).padding().background(.white)
        }
    }
}

struct StepTitle: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text).font(.title2.weight(.heavy)).accessibilityAddTraits(.isHeader)
    }
}

/// The mascot asks each question and reacts to the answers, in a speech bubble.
struct MascotSays: View {
    let text: String
    let mood: Mood
    init(_ text: String, mood: Mood = .ok) { self.text = text; self.mood = mood }

    var body: some View {
        HStack(alignment: .bottom, spacing: 10) {
            MascotFace(size: 76, mood: mood)
            Text(text)
                .font(.headline)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(14)
                .chunky()
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
        .animation(.snappy, value: text)
    }
}

/// The mascot's poses; the raw value is the image name in the asset catalog.
enum Mood: String {
    case ok = "Mascot", happy = "MascotHappy", sad = "MascotSad", thinking = "MascotThinking"
}

struct MascotFace: View {
    let size: CGFloat
    var mood = Mood.ok

    var body: some View {
        Image(mood.rawValue)
            .resizable()
            .frame(width: size, height: size)
            .clipShape(.rect(cornerRadius: size * 0.26))
            .accessibilityHidden(true)
    }
}
