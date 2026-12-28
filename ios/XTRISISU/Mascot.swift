import SwiftUI
import UIKit

/// Each event has a matching still for Reduce Motion. A resting pose uses the first
/// frame of the same drawing (the bulb in Idea appears in the second half).
enum MascotPose: Equatable {
    case wave, gaze(Int), thumb, calculating, near, jump, idea, favorite, bell, cap

    var asset: String {
        switch self {
        case .wave: "SISUWave"
        case .gaze: "SISUEyes"
        case .thumb: "SISUThumb"
        case .calculating: "SISUWait"
        case .near: "SISUNear"
        case .jump: "SISUJump"
        case .idea: "SISUIdea"
        case .favorite: "SISULove"
        case .bell: "SISUBell"
        case .cap: "SISUCap"
        }
    }

    var cue: Cue {
        switch self {
        case .wave: .hello
        case .gaze: .tap
        case .thumb: .points
        case .calculating, .near: .select
        case .jump: .correct
        case .idea: .idea
        case .favorite: .complete
        case .bell: .bell
        case .cap: .level
        }
    }

    var isGaze: Bool { if case .gaze = self { return true }; return false }

    func frame(_ index: Int) -> CGRect {
        if case .gaze(let row) = self {
            return CGRect(x: CGFloat(min(4, max(0, row))) / 5, y: 0, width: 0.2, height: 1)
        }
        return CGRect(x: CGFloat(index % 6) / 6, y: CGFloat(index / 6) / 4, width: 1.0 / 6, height: 0.25)
    }
}

/// The animation runs entirely on the layer. No timer, display link or view updates per frame.
struct MascotSprite: UIViewRepresentable {
    let pose: MascotPose
    var play = true
    var replay = 0
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.scenePhase) private var phase

    final class Sprite: UIView {
        var last: MascotPose?
        var replay = 0
        var fired = false
    }

    func makeUIView(context: Context) -> Sprite {
        let view = Sprite()
        view.isUserInteractionEnabled = false
        view.accessibilityElementsHidden = true
        return view
    }

    func updateUIView(_ sprite: Sprite, context: Context) {
        let layer = sprite.layer
        let still = reduced && pose.isGaze ? MascotPose.gaze(2) : pose
        if sprite.last != still || sprite.replay != replay {
            layer.removeAnimation(forKey: "reaction")
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            if sprite.last?.asset != still.asset { layer.contents = UIImage(named: still.asset)?.cgImage }
            layer.contentsRect = still.frame(still == .idea ? 23 : 0)
            CATransaction.commit()
            sprite.last = still
            sprite.replay = replay
            sprite.fired = false
        }
        guard play, !reduced, phase == .active else {
            layer.removeAnimation(forKey: "reaction")
            if reduced { sprite.fired = true }
            return
        }
        guard !sprite.fired, !pose.isGaze else { return }
        sprite.fired = true
        let frames = CAKeyframeAnimation(keyPath: "contentsRect")
        frames.values = (0..<24).map { NSValue(cgRect: pose.frame($0)) }
        frames.calculationMode = .discrete
        frames.duration = pose == .wave ? 1.0 : (pose == .calculating ? 1.25 : 1.65)
        layer.add(frames, forKey: "reaction")
    }
}

/// The mascot can be tapped to replay an expression without submitting a new simulation.
struct MascotButton: View {
    let pose: MascotPose
    var play = true
    @State private var replay = 0
    var body: some View {
        Button {
            replay += 1
            Feedback.shared.play(pose.cue)
        } label: {
            MascotSprite(pose: pose, play: play || replay > 0, replay: replay)
                .aspectRatio(1, contentMode: .fit)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Repetir reação do mascote")
    }
}
