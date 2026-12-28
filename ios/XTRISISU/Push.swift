import SwiftUI
import UIKit
import UserNotifications

/// Push notifications: the courses the student follows and the general SISU alerts.
/// Like the scores, the list lives on the phone. The server gets only the device token, the
/// followed course and modality codes and the general switch, never the scores, so a push says what changed
/// and the verdict is worked out here when the student opens it.
@MainActor @Observable
final class Push {
    static let shared = Push()
    static let maxCourses = 30  // the server refuses more (web/lib/push-validation.ts)

    private enum Key {
        static let courses = "push_courses", general = "push_general", token = "push_token"
    }

    private(set) var modes: [String: Int] {
        didSet { UserDefaults.standard.set(modes, forKey: "sisu.pushModes") }
    }
    func mode(_ code: Int) -> Int { modes[String(code)] ?? 41 }
    private(set) var followed: [Int] {
        didSet { UserDefaults.standard.set(followed, forKey: Key.courses) }
    }
    private(set) var general: Bool {
        didSet { UserDefaults.standard.set(general, forKey: Key.general) }
    }
    private(set) var status: UNAuthorizationStatus = .notDetermined
    /// The course a tapped notification asks to open; the navigation consumes it.
    var opened: Int?
    private var token: String? {
        didSet { UserDefaults.standard.set(token, forKey: Key.token) }
    }
    /// The last state the server accepted, so launches without changes send nothing.
    private var synced: String?
    /// One request at a time, and one more at the end if the state changed meanwhile.
    private var syncing = false
    private var needsSync = false

    private init() {
        modes = UserDefaults.standard.dictionary(forKey: "sisu.pushModes") as? [String: Int] ?? [:]
        followed = UserDefaults.standard.array(forKey: Key.courses) as? [Int] ?? []
        general = UserDefaults.standard.bool(forKey: Key.general)
        token = UserDefaults.standard.string(forKey: Key.token)
    }

    var wantsPush: Bool { general || !followed.isEmpty }

    func isFollowing(_ code: Int) -> Bool { followed.contains(code) }

    /// Follows or unfollows a course. Following asks for permission the first time;
    /// returns false when the student refused it, so the screen can point to Settings.
    @discardableResult
    func toggle(_ code: Int, mode: Int) async -> Bool {
        if let index = followed.firstIndex(of: code) {
            if self.mode(code) != mode {
                modes[String(code)] = mode
                sync()
                return true
            }
            modes.removeValue(forKey: String(code))
            followed.remove(at: index)
            sync()
            return true
        }
        guard followed.count < Self.maxCourses, await allow() else { return false }
        modes[String(code)] = mode
        if !followed.contains(code) { followed.append(code) }
        sync()
        return true
    }

    @discardableResult
    func setGeneral(_ on: Bool) async -> Bool {
        if on, !(await allow()) { return false }
        general = on
        sync()
        return true
    }

    /// On launch and on return from Settings: the permission may have changed, and the token
    /// can rotate, so a device that wants pushes registers again (no prompt is shown here).
    func refresh() async {
        status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        if wantsPush, status == .authorized || status == .provisional || status == .ephemeral {
            UIApplication.shared.registerForRemoteNotifications()
        }
    }

    private func allow() async -> Bool {
        let center = UNUserNotificationCenter.current()
        if await center.notificationSettings().authorizationStatus == .notDetermined {
            _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
        }
        status = await center.notificationSettings().authorizationStatus
        guard status == .authorized || status == .provisional || status == .ephemeral else { return false }
        UIApplication.shared.registerForRemoteNotifications()
        return true
    }

    func registered(_ data: Data) {
        token = data.map { String(format: "%02x", $0) }.joined()
        sync()
    }

    /// Sends the whole state; the server keeps exactly that (and forgets a device that wants nothing).
    private func sync() {
        if syncing {
            needsSync = true
            return
        }
        guard let token else { return }
        #if DEBUG
        let environment = "sandbox"
        #else
        let environment = "production"
        #endif
        let modalities = Dictionary(uniqueKeysWithValues: followed.map { (String($0), mode($0)) })
        let body: [String: Any] = ["token": token, "environment": environment, "courses": followed, "modalities": modalities, "general": general]
        let signature = "\(token)|\(environment)|\(followed)|\(followed.map(mode))|\(general)"
        guard signature != synced, let data = try? JSONSerialization.data(withJSONObject: body) else { return }

        var request = URLRequest(url: API.base.appending(path: "push/devices"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = data
        request.timeoutInterval = 20
        syncing = true
        Task {
            // A failed sync is retried on the next launch or change.
            if let (_, response) = try? await URLSession.shared.data(for: request),
               (response as? HTTPURLResponse)?.statusCode == 204 {
                synced = signature
            }
            syncing = false
            if needsSync {
                needsSync = false
                sync()
            }
        }
    }
}

/// Receives the device token and the notifications themselves.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { @MainActor in Push.shared.registered(deviceToken) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        // Simulators without push and phones offline land here; the next launch tries again.
    }

    // While active the in-app banner is the only sound and visual notification.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async
        -> UNNotificationPresentationOptions {
        let item = Bulletin.notification(notification)
        await MainActor.run { Inbox.shared.receive(item, animate: true) }
        return []
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let item = Bulletin.notification(response.notification)
        await MainActor.run { Inbox.shared.open(item) }
    }
}

/// On a result: get a push whenever this course's cut score changes.
struct FollowCourseButton: View {
    @Environment(CourseShelf.self) private var shelf
    let code: Int
    let mode: Int
    let label: String
    @State private var push = Push.shared
    @State private var askSettings = false
    @State private var full = false

    var body: some View {
        let following = push.isFollowing(code) && push.mode(code) == mode
        let switching = push.isFollowing(code) && !following
        Button {
            Task {
                if await push.toggle(code, mode: mode) {
                    if !following { shelf.unlock(.following) }
                    Feedback.shared.play(following ? .select : .bell)
                    return
                }
                if push.followed.count >= Push.maxCourses { full = true } else { askSettings = true }
            }
        } label: {
            Label(following ? "Parar de acompanhar" : switching ? "Trocar modalidade do aviso" : "Avisar quando o corte mudar",
                  systemImage: following ? "bell.fill" : "bell")
                .padding(.horizontal, Space.m)
        }
        .buttonStyle(SoftButtonStyle())
        .accessibilityHint(following ? "Toque para parar de acompanhar este curso" : "Você recebe uma notificação a cada mudança da nota de corte")
        .disabled(!following && mode != 41 && !Inbox.shared.supportsModes)
        Text(!following && mode != 41 && !Inbox.shared.supportsModes
             ? "Aguardando conexão com o serviço de modalidades."
             : "\(label) · Uma modalidade por curso na edição ativa. Ao ativar, você compartilha os códigos do curso e da modalidade com a XTRI, sem enviar suas notas.")
            .font(.footnote).foregroundStyle(Theme.inkSoft)
        .notificationsDeniedAlert(isPresented: $askSettings)
        .alert("Limite de cursos", isPresented: $full) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Dá para acompanhar até \(Push.maxCourses) cursos. Deixe de acompanhar algum para seguir este.")
        }
    }
}

/// On the home: the general SISU alerts, off until the student turns them on.
struct GeneralAlertsCard: View {
    @State private var push = Push.shared
    @State private var askSettings = false

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            Toggle(isOn: Binding(get: { push.general }, set: { on in
                Task { if await push.setGeneral(on) { Feedback.shared.play(.select) } else { askSettings = true } }
            })) {
                Label("Avisos do SISU", systemImage: "bell.badge").font(.headline)
            }
            .tint(Theme.accent)
            Text("Datas das inscrições, saída das parciais e resultados. Para saber quando o corte de um curso muda, toque no sino na tela do curso.")
                .font(.footnote)
                .foregroundStyle(Theme.inkSoft)
            if !push.followed.isEmpty {
                Text(push.followed.count == 1 ? "Você acompanha 1 curso." : "Você acompanha \(push.followed.count) cursos.")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.ink)
            }
        }
        .card()
        .notificationsDeniedAlert(isPresented: $askSettings)
    }
}

extension View {
    /// The student said no to notifications before: only Settings can turn them back on.
    func notificationsDeniedAlert(isPresented: Binding<Bool>) -> some View {
        alert("Notificações desativadas", isPresented: isPresented) {
            Button("Abrir Ajustes") {
                if let url = URL(string: UIApplication.openNotificationSettingsURLString) {
                    UIApplication.shared.open(url)
                }
            }
            Button("Agora não", role: .cancel) {}
        } message: {
            Text("Para receber os avisos, permita as notificações do Passei nos Ajustes do iPhone.")
        }
    }
}
