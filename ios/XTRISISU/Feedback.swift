import AVFAudio
import SwiftUI
import UIKit
import OSLog

enum Cue: String, CaseIterable, Sendable {
    case tap, select, press, hello, idea, review, correct, points, complete, level, bell

    var url: URL? { Bundle.main.url(forResource: "XT-\(rawValue)", withExtension: "wav") }

    @MainActor func haptic() {
        switch self {
        case .tap, .select: UISelectionFeedbackGenerator().selectionChanged()
        case .correct, .complete, .level: UINotificationFeedbackGenerator().notificationOccurred(.success)
        case .review: UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case .hello, .idea, .press, .points, .bell: UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        }
    }
}

/// The same short XTRI samples as Horário de Estudos. One voice, no competing
/// sounds, no audio preparation on the UI thread. Mixing preserves other audio. Playback through silent mode is opt-in.
final class ClipPlayer: Sendable {
    private let queue = DispatchQueue(label: "com.xtri.sisu.sounds", qos: .userInitiated)
    private let channel = Channel()
    static let shared = ClipPlayer()

    func update(_ cue: Cue?) {
        let inSilent = UserDefaults.standard.bool(forKey: "sisu.silentPlayback")
        queue.async { [channel] in channel.replace(with: cue, inSilent: inSilent) }
    }

    /// Accessed only by the serial queue above.
    private final class Channel: @unchecked Sendable {
        var cache: [Cue: AVAudioPlayer] = [:]
        var playing: AVAudioPlayer?
        private let log = Logger(subsystem: "com.xtri.sisu", category: "Audio")
        func replace(with cue: Cue?, inSilent: Bool) {
            let session = AVAudioSession.sharedInstance()
            guard let cue else {
                playing?.stop()
                playing = nil
                cache.removeAll()
                try? session.setActive(false, options: .notifyOthersOnDeactivation)
                return
            }
            guard let url = cue.url else { log.error("Missing cue \(cue.rawValue, privacy: .public)"); return }
            do {
                let category: AVAudioSession.Category = inSilent ? .playback : .ambient
                if session.category != category || (inSilent && !session.categoryOptions.contains(.mixWithOthers)) {
                    try session.setCategory(category, mode: .default, options: inSilent ? [.mixWithOthers] : [])
                }
                try session.setActive(true)
                playing?.stop()
                playing = nil
                for _ in 0..<2 {
                    let clip = try cache[cue] ?? AVAudioPlayer(contentsOf: url)
                    clip.volume = switch cue {
                    case .tap, .press, .select: 1
                    case .bell, .complete, .correct: 0.68
                    default: 0.84
                    }
                    clip.currentTime = 0
                    if clip.prepareToPlay(), clip.play() {
                        cache[cue] = clip
                        playing = clip
                        log.info("Playing \(cue.rawValue, privacy: .public)")
                        return
                    }
                    cache[cue] = nil
                }
                log.error("Could not start \(cue.rawValue, privacy: .public)")
            } catch {
                cache[cue] = nil
                log.error("Playback failed: \(error.localizedDescription, privacy: .public)")
            }
        }
    }
}

@Observable @MainActor
final class Feedback {
    static let shared = Feedback(defaults: .standard, output: ClipPlayer.shared.update)
    private let defaults: UserDefaults
    private let output: (Cue?) -> Void
    private var active = true
    private(set) var sound: Bool
    private(set) var haptics: Bool

    init(defaults: UserDefaults, output: @escaping (Cue?) -> Void) {
        self.defaults = defaults
        self.output = output
        sound = defaults.object(forKey: "sisu.sound") as? Bool ?? true
        haptics = defaults.object(forKey: "sisu.haptics") as? Bool ?? true
    }

    func setActive(_ value: Bool) {
        active = value
        if !value { output(nil) }
    }

    func toggleSound() {
        sound.toggle()
        defaults.set(sound, forKey: "sisu.sound")
        if sound { play(.select) } else { output(nil) }
    }

    func toggleHaptics() {
        haptics.toggle()
        defaults.set(haptics, forKey: "sisu.haptics")
        play(.select)
    }

    func play(_ cue: Cue) {
        guard active else { return }
        if sound { output(cue) }
        if haptics { cue.haptic() }
    }
}

struct SoundToggle: View {
    private var feedback: Feedback { .shared }
    @State private var settings = false
    var body: some View {
        Button {
            feedback.play(.tap)
            settings = true
        } label: {
            Image(systemName: feedback.sound ? "speaker.wave.2.fill" : "speaker.slash.fill")
                .frame(minWidth: 44, minHeight: 44)
        }
        .accessibilityLabel("Sons do app")
        .accessibilityValue(feedback.sound ? "Ativados" : "Desativados")
        .accessibilityHint("Ajustar e testar os efeitos sonoros")
        .sheet(isPresented: $settings) { AudioControls().presentationDetents([.medium, .large]) }
    }
}

private struct AudioControls: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage("sisu.silentPlayback") private var inSilent = false
    private var feedback: Feedback { .shared }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Toggle("Sons do app", isOn: Binding(get: { feedback.sound }, set: { if $0 != feedback.sound { feedback.toggleSound() } }))
                    Toggle("Tocar mesmo no modo silencioso", isOn: $inSilent)
                        .onChange(of: inSilent) { _, _ in feedback.play(.select) }
                        .disabled(!feedback.sound)
                    Button { feedback.play(.hello) } label: {
                        Label("Testar som", systemImage: "play.circle.fill").frame(minHeight: 44)
                    }.disabled(!feedback.sound)
                } footer: {
                    Text("Os efeitos usam o volume de mídia. Confira também se há fones ou uma caixa Bluetooth conectada.")
                }
                Toggle("Resposta tátil", isOn: Binding(get: { feedback.haptics }, set: { if $0 != feedback.haptics { feedback.toggleHaptics() } }))
            }
            .navigationTitle("Sons e vibração").navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("OK") { feedback.play(.tap); dismiss() } }
        }.tint(Theme.accentEdge)
    }
}
