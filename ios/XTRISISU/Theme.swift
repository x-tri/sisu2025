import SwiftUI

// The app's visual language in one place: screens use these names, never loose values.
// The colors are the site's (web/app/tokens.css): navy and orange on cream. White cards on the
// cream page, and a raised edge only on what is pressed.

// shortcut: light palette only (the app forces light mode), add dark colors if students ask.
enum Theme {
    static let background = Color(red: 0.984, green: 0.965, blue: 0.945)  // #fbf6f1
    static let surface = Color.white
    static let ink = Color(red: 0.114, green: 0.114, blue: 0.122)         // #1d1d1f
    /// Supporting text. The system's secondary gray falls short of 4.5:1 on these surfaces.
    static let inkSoft = Color(red: 0.361, green: 0.329, blue: 0.302)     // #5c544d
    /// Bar tracks, chips at rest and disabled fills.
    static let track = Color(red: 0.937, green: 0.894, blue: 0.855)       // #efe4da
    static let line = Color(red: 0.878, green: 0.827, blue: 0.776)        // #e0d3c6

    /// The brand's dark tone: the home hero and whatever is selected among chips.
    static let navy = Color(red: 0.027, green: 0.102, blue: 0.322)        // #071a52
    static let navySoft = Color(red: 0.086, green: 0.208, blue: 0.541)

    // The accent marks what to press and what is picked. Text on `accent` is navy, as on the
    // site (5:1; white reaches only 3.2:1). Its edge carries small text on the soft tone (4.5:1).
    static let accent = Color(red: 0.992, green: 0.329, blue: 0.188)      // #fd5430
    static let accentEdge = Color(red: 0.722, green: 0.208, blue: 0.094)  // #b83518
    static let accentSoft = Color(red: 0.992, green: 0.902, blue: 0.867)

    // Green only ever means "above the cut score", and red "below" it.
    static let green = Color(red: 0.27, green: 0.64, blue: 0.01)
    static let greenEdge = Color(red: 0.20, green: 0.48, blue: 0)
    static let greenDeep = Color(red: 0.07, green: 0.27, blue: 0.10)
    static let red = Color(red: 0.92, green: 0.17, blue: 0.17)
    static let redEdge = Color(red: 0.72, green: 0.11, blue: 0.11)
    static let redDeep = Color(red: 0.48, green: 0.07, blue: 0.09)

    // The podium; all light enough for dark digits.
    static let medals = [
        Color(red: 1, green: 0.80, blue: 0.20), Color(white: 0.82), Color(red: 0.90, green: 0.62, blue: 0.40),
    ]
}

enum Space {
    static let xs: CGFloat = 4
    static let s: CGFloat = 8
    static let m: CGFloat = 12
    static let l: CGFloat = 16
    static let xl: CGFloat = 24
}

enum Radius {
    static let control: CGFloat = 14
    static let card: CGFloat = 22
    static let hero: CGFloat = 28
}

enum Motion {
    static let press = Animation.easeOut(duration: 0.08)
    /// Bars, rings and podiums growing once their data is on screen.
    static let reveal = Animation.easeOut(duration: 0.9)
}

extension Font {
    // Heavy weight is kept for figures; titles are bold and everything else regular.
    static let screenTitle = Font.title2.weight(.bold)
    static let display = Font.title.weight(.heavy)
    static let figure = Font.title2.weight(.heavy).monospacedDigit()
}

// MARK: - Buttons

/// The one main action of a screen: a fill on a darker edge that it sinks into when pressed.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled

    func makeBody(configuration: Configuration) -> some View {
        let shape = RoundedRectangle(cornerRadius: Radius.control)
        configuration.label
            .font(.headline.weight(.bold))
            .foregroundStyle(enabled ? Theme.navy : Theme.inkSoft)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(shape.fill(enabled ? Theme.accent : Theme.track))
            .offset(y: configuration.isPressed ? 4 : 0)
            .background(shape.fill(enabled ? Theme.accentEdge : Theme.line).offset(y: 4))
            .padding(.bottom, 4)
            .animation(Motion.press, value: configuration.isPressed)
    }
}

/// A supporting action, such as trying again or showing more.
struct SoftButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.subheadline.weight(.bold))
            .foregroundStyle(Theme.accentEdge)
            .frame(maxWidth: .infinity, minHeight: 44)
            .background(Theme.accentSoft, in: .rect(cornerRadius: Radius.control))
            .opacity(configuration.isPressed ? 0.6 : 1)
    }
}

/// A whole card that opens something: it gives a little under the finger.
struct RowButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .opacity(configuration.isPressed ? 0.7 : 1)
            .animation(Motion.press, value: configuration.isPressed)
    }
}

// MARK: - Surfaces

extension View {
    /// The tinted page every screen sits on.
    func screen() -> some View {
        background(Theme.background.ignoresSafeArea())
    }

    /// A white surface for content that is read.
    func card(padding: CGFloat = Space.l) -> some View {
        self.padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.surface, in: .rect(cornerRadius: Radius.card))
            .shadow(color: .black.opacity(0.04), radius: 6, y: 2)
    }

    /// A raised option the student picks among others, with a thicker bottom edge.
    func choice(selected: Bool) -> some View {
        let shape = RoundedRectangle(cornerRadius: Radius.control)
        let edge = selected ? Theme.accent : Theme.line
        return self
            .background(shape.fill(selected ? Theme.accentSoft : Theme.surface))
            .overlay(shape.strokeBorder(edge, lineWidth: 2))
            .background(shape.fill(edge).offset(y: 3))
            .padding(.bottom, 3)
    }

    /// Progress bar in the navigation bar for one of the three questions.
    func step(_ step: Int) -> some View {
        navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .principal) {
                    Capsule().fill(Theme.line)
                        .frame(width: 180, height: 10)
                        .overlay(alignment: .leading) {
                            Capsule().fill(Theme.accent).frame(width: 60 * CGFloat(step))
                        }
                        .accessibilityElement()
                        .accessibilityLabel("Passo \(step) de 3")
                }
            }
    }

    /// The main action, pinned to the bottom of the screen.
    func bottomBar(@ViewBuilder _ action: () -> some View) -> some View {
        safeAreaInset(edge: .bottom) {
            action().buttonStyle(PrimaryButtonStyle()).padding(Space.l).background(Theme.background)
        }
    }
}

// MARK: - Pieces

/// A title over a group of cards, with an optional line saying where the numbers come from.
struct SectionHeader: View {
    let title: String
    var caption: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.screenTitle)
            if let caption { Text(caption).font(.subheadline).foregroundStyle(Theme.inkSoft) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

/// A small label for a fact about a course, such as its shift.
struct Tag: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .font(.caption.weight(.medium))
            .multilineTextAlignment(.leading)
            .fixedSize(horizontal: false, vertical: true)  // wraps instead of cutting a long tag
            .foregroundStyle(Theme.inkSoft)
            .padding(.horizontal, Space.s)
            .padding(.vertical, 3)
            .background(Theme.track, in: .rect(cornerRadius: 10))
    }
}

/// A course's tags side by side, or one under the other when they do not fit whole.
struct Tags: View {
    let texts: [String]
    init(_ texts: [String?]) { self.texts = texts.compactMap { $0 } }

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Space.xs) { tags }
            VStack(alignment: .leading, spacing: Space.xs) { tags }
        }
    }

    private var tags: some View { ForEach(texts, id: \.self) { Tag($0) } }
}

/// A row of chips where one is chosen; it scrolls sideways when they do not fit.
struct ChipPicker<Value: Hashable>: View {
    let label: String
    let options: [(value: Value, title: String)]
    @Binding var selection: Value

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: Space.s) {
                ForEach(options, id: \.value) { option in
                    let selected = option.value == selection
                    Button { selection = option.value } label: {
                        Text(option.title)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(selected ? .white : Theme.ink)
                            .padding(.horizontal, Space.l)
                            .frame(minHeight: 44)
                            .background(selected ? Theme.navy : Theme.track, in: .capsule)
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selected ? .isSelected : [])
                }
            }
        }
        .scrollIndicators(.hidden)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(label)
        .sensoryFeedback(.selection, trigger: selection)
    }
}

/// The mascot asks each question and reacts to the answers, in a speech bubble.
struct MascotSays: View {
    let text: String
    let mood: Mood
    init(_ text: String, mood: Mood = .ok) { self.text = text; self.mood = mood }

    var body: some View {
        HStack(alignment: .bottom, spacing: Space.s) {
            MascotFace(size: 64, mood: mood)
            Text(text)
                .font(.headline)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(Space.l)
                // The small corner points at the mascot.
                .background(Theme.surface, in: .rect(
                    topLeadingRadius: Radius.card, bottomLeadingRadius: 6,
                    bottomTrailingRadius: Radius.card, topTrailingRadius: Radius.card))
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
        .animation(.snappy, value: text)
    }
}

/// Something did not load: the mascot says what, with a way to try again.
struct LoadFailed: View {
    let text: String
    let retry: () -> Void

    var body: some View {
        VStack(spacing: Space.m) {
            MascotSays(text, mood: .thinking)
            Button("Tentar de novo", action: retry).buttonStyle(SoftButtonStyle())
        }
    }
}

/// The mascot's poses; the raw value is the image name in the asset catalog.
enum Mood: String {
    case ok = "Mascot", happy = "MascotHappy", sad = "MascotSad", thinking = "MascotThinking"
}

/// The mascot in a round frame. The drawing is a bust with no background, cut at the bottom,
/// so it always needs an edge to stand on.
struct MascotFace: View {
    let size: CGFloat
    var mood = Mood.ok
    var fill = Theme.track

    var body: some View {
        Image(mood.rawValue)
            .resizable()
            .scaledToFit()
            // Zoomed on the face; the circle crops the shoulders.
            .scaleEffect(1.12, anchor: .top)
            .padding(.top, size * 0.08)
            .frame(width: size, height: size)
            .background(fill)
            .clipShape(.circle)
            .accessibilityHidden(true)
    }
}
