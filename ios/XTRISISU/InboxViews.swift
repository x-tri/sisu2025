import SwiftUI
import UserNotifications

struct InboxBell: View {
    private let inbox = Inbox.shared
    var body: some View {
        Button {
            Feedback.shared.play(.tap)
            inbox.banner = nil
            inbox.presenting = true
        } label: {
            Image(systemName: "bell.fill").font(.title3).foregroundStyle(Theme.navyInk)
                .frame(width: 44, height: 44)
                .overlay(alignment: .topTrailing) {
                    if inbox.unread > 0 {
                        Text(inbox.unread > 99 ? "99+" : String(inbox.unread))
                            .font(.system(size: 12, weight: .heavy, design: .rounded))
                            .padding(.horizontal, 3).frame(minWidth: 20, minHeight: 20)
                            .foregroundStyle(Theme.navy).background(Theme.accent, in: Capsule())
                            .overlay(Capsule().stroke(Theme.background, lineWidth: 1.5))
                    }
                }
        }.buttonStyle(.plain).accessibilityLabel("Seus avisos")
            .accessibilityValue("\(inbox.unread) por ler").accessibilityIdentifier("inbox")
    }
}

struct InboxHost: ViewModifier {
    let onHome: Bool
    let editing: Bool
    @Bindable private var inbox = Inbox.shared
    @Environment(CourseShelf.self) private var shelf
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.scenePhase) private var phase

    func body(content: Content) -> some View {
        content.overlay(alignment: .top) {
            if let item = inbox.banner, !editing, phase == .active, !inbox.presenting {
                Incoming(item: item).id(item.id).padding(.horizontal, 12).padding(.top, 6)
                    .transition(reduced ? .opacity : .move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(reduced ? nil : .spring(duration: 0.33, bounce: 0.12), value: inbox.banner?.id)
        .sheet(isPresented: $inbox.presenting, onDismiss: { inbox.selected = nil }) {
            InboxView().presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $inbox.inviting) {
            NotificationInvitation().presentationDragIndicator(.visible)
        }
        .sheet(item: $inbox.featured) { item in
            LaunchCard(item: item).presentationDragIndicator(.visible)
        }
        .task(id: phase) {
            guard phase == .active else { inbox.banner = nil; return }
            let status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
            guard !Task.isCancelled else { return }
            let available = Bundle.main.bundleIdentifier != "com.xtri.sisu.beta" && status == .notDetermined && !Push.shared.wantsPush
            inbox.start(earned: shelf.data.earned, onHome: onHome, canInvite: available)
            await inbox.refresh()
        }
        .onChange(of: shelf.data.earned) { old, new in inbox.earned(new.subtracting(old)) }
        .onChange(of: inbox.banner?.id) { _, _ in if editing { inbox.banner = nil } }
        .onChange(of: editing) { _, writing in if writing { inbox.banner = nil } }
    }
}

private struct Incoming: View {
    let item: Bulletin
    @State private var drag: CGFloat = 0
    @Environment(\.accessibilityVoiceOverEnabled) private var spoken
    @Environment(\.accessibilityReduceMotion) private var reduced
    private var inbox: Inbox { .shared }
    var body: some View {
        HStack(spacing: 4) {
            Button {
                if item.id == "example" { inbox.banner = nil; inbox.presenting = true }
                else { inbox.open(item) }
            } label: {
                HStack(spacing: 10) {
                    MascotSprite(pose: item.id == "example" ? .bell : item.pose)
                        .frame(width: 64, height: 64).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(item.title).font(.headline).foregroundStyle(Theme.navyInk).lineLimit(2)
                        Text(item.body).font(.subheadline).foregroundStyle(Theme.ink).lineLimit(3)
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }.contentShape(Rectangle())
            }.accessibilityHint("Abrir aviso")
            Button { inbox.banner = nil } label: {
                Image(systemName: "xmark.circle.fill").font(.title2).foregroundStyle(Theme.inkSoft)
                    .frame(width: 44, height: 44)
            }.accessibilityLabel("Dispensar aviso")
        }.buttonStyle(.plain).padding(.leading, 10).padding(.vertical, 12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(Theme.line, lineWidth: 0.6))
        .shadow(color: Theme.navy.opacity(0.19), radius: 14, y: 7)
        .offset(y: reduced ? 0 : drag)
        .simultaneousGesture(DragGesture(minimumDistance: 9).onChanged { drag = min(0, $0.translation.height) }
            .onEnded { value in
                if value.predictedEndTranslation.height < -54 { inbox.banner = nil }
                else { withAnimation(reduced ? nil : .snappy(duration: 0.2)) { drag = 0 } }
            })
        .task {
            Feedback.shared.play(item.id == "example" ? .bell : item.pose.cue)
            UIAccessibility.post(notification: .announcement, argument: item.title + ". " + item.body)
            guard !spoken else { return }
            do { try await Task.sleep(for: .seconds(7)) } catch { return }
            if inbox.banner?.id == item.id { inbox.banner = nil }
        }
    }
}

private struct NotificationInvitation: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var type
    @State private var requesting = false

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                ZStack(alignment: .bottom) {
                    Circle().fill(Theme.medals[0]).frame(width: 96, height: 96).padding(.bottom, 10)
                    MascotSprite(pose: .bell).frame(width: 132, height: 132)
                }
                .accessibilityHidden(true)
                .frame(maxWidth: .infinity)
                .background(LinearGradient(colors: Theme.navyGradient, startPoint: .topLeading, endPoint: .bottomTrailing),
                            in: RoundedRectangle(cornerRadius: 24))
                Text("Quer receber avisos do SISU?").font(.title.bold()).foregroundStyle(Theme.navyInk)
                    .accessibilityAddTraits(.isHeader)
                Text("A gente te avisa quando as inscrições abrirem e quando saírem as parciais e o resultado, mesmo com o Passei fechado.")
                    .foregroundStyle(Theme.inkSoft)
                Button("Ativar notificações") {
                    guard !requesting else { return }
                    requesting = true
                    Feedback.shared.play(.press)
                    Task {
                        // Declining the system prompt is final here. Settings remain available in the bell.
                        if await Push.shared.setGeneral(true) { Feedback.shared.play(.select) }
                        dismiss()
                    }
                }.buttonStyle(PrimaryButtonStyle()).accessibilityIdentifier("enable-notifications")
                Button { dismiss() } label: {
                    Text("Agora não").frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }.buttonStyle(.plain).foregroundStyle(Theme.navyInk)
            }.multilineTextAlignment(.center).padding(20).disabled(requesting)
        }
        .screen().interactiveDismissDisabled(requesting)
        .presentationDetents(type >= .xxLarge ? [.large] : [.fraction(0.74), .large])
    }
}

private struct LaunchCard: View {
    let item: Bulletin
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduced
    @Environment(\.dynamicTypeSize) private var type
    @State private var arrived = false
    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                ZStack(alignment: .bottom) {
                    Circle().fill(Theme.medals[0]).frame(width: 112, height: 112).padding(.bottom, 12)
                    MascotSprite(pose: .bell).frame(width: 152, height: 152)
                        .offset(y: arrived || reduced ? 0 : -80)
                    HStack(spacing: 152) {
                        Image(systemName: "sparkle").offset(y: -24)
                        Image(systemName: "sparkles").offset(y: -80)
                    }.font(.title).foregroundStyle(Theme.medals[0]).opacity(arrived || reduced ? 1 : 0)
                }.accessibilityHidden(true).padding(.top, 6)
                    .frame(maxWidth: .infinity).background(LinearGradient(colors: Theme.navyGradient, startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 26))
                Text("Novidade no Passei").font(.headline).foregroundStyle(Theme.accentEdge)
                Text(item.title).font(.title.bold()).foregroundStyle(Theme.navyInk)
                Text(item.body).foregroundStyle(Theme.inkSoft)
                Button("Ver meus avisos") { Feedback.shared.play(.press); dismiss(); Inbox.shared.presenting = true }
                    .buttonStyle(PrimaryButtonStyle())
                Button("Agora não") { dismiss() }.buttonStyle(.plain).frame(minHeight: 44).foregroundStyle(Theme.navyInk)
            }.multilineTextAlignment(.center).padding(20)
        }.screen().presentationDetents(type.isAccessibilitySize || type >= .xxLarge ? [.large] : [.fraction(0.78), .large])
        .onAppear {
            Inbox.shared.seenRelease()
            Feedback.shared.play(.hello)
            withAnimation(reduced ? nil : .spring(duration: 0.45, bounce: 0.18)) { arrived = true }
        }
    }
}

private struct InboxView: View {
    @Bindable private var inbox = Inbox.shared
    @Environment(CourseShelf.self) private var shelf
    @Environment(\.dismiss) private var dismiss
    @State private var filter: Bulletin.Group?
    @State private var preferences = false
    @State private var preview = false
    private var rows: [Bulletin] { inbox.items.filter { filter == nil || $0.group == filter } }
    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(inbox.unread == 0 ? "Tudo em dia" : "\(inbox.unread) por ler").font(.headline).foregroundStyle(Theme.navyInk)
                    Spacer()
                    if inbox.unread > 0 {
                        Button("Marcar tudo como lido") { inbox.mark(); Feedback.shared.play(.select) }
                            .font(.subheadline.bold()).frame(minHeight: 44)
                    }
                }.padding(.horizontal, 18)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach([nil] + Bulletin.Group.allCases.map(Optional.some), id: \.self) { choice in
                            Button { filter = choice; Feedback.shared.play(.tap) } label: {
                                Text(choice?.rawValue ?? "Todos").font(.subheadline.bold()).padding(.horizontal, 14)
                                    .frame(minHeight: 36).foregroundStyle(choice == filter ? .white : Theme.inkSoft)
                                    .background(choice == filter ? Theme.navy : Theme.track, in: Capsule()).frame(minHeight: 44)
                            }.buttonStyle(.plain).accessibilityAddTraits(filter == choice ? .isSelected : [])
                        }
                    }.padding(.horizontal, 16)
                }
                ScrollView {
                    LazyVStack(spacing: 0) {
                        if rows.isEmpty {
                            ContentUnavailableView("Nada por aqui ainda", systemImage: "bell", description: Text("Os próximos avisos desta categoria vão aparecer aqui."))
                        }
                        ForEach(rows) { item in
                            Button {
                                inbox.mark(item.id)
                                inbox.selected = item
                                Feedback.shared.play(.tap)
                            } label: { BulletinRow(item: item) }.buttonStyle(.plain)
                            Divider().padding(.leading, 70)
                        }
                    }.padding(.horizontal, 18)
                }.background(Theme.surface)
                Button { preview = true; dismiss() } label: {
                    Label("Testar aviso animado", systemImage: "bell.badge.waveform.fill")
                        .font(.headline).foregroundStyle(Theme.navyInk).frame(maxWidth: .infinity, minHeight: 46)
                }.buttonStyle(.plain).padding(.bottom, 4)
            }.screen().navigationTitle("Seus avisos").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button { preferences = true } label: { Image(systemName: "slider.horizontal.3") }.accessibilityLabel("Preferências dos avisos")
                }
                ToolbarItem(placement: .confirmationAction) { Button("Fechar") { dismiss() } }
            }
            .navigationDestination(isPresented: $preferences) {
                Form {
                    Section("No aplicativo") {
                        Toggle("Avisos animados", isOn: $inbox.banners)
                        Toggle("Mostrar novidades ao atualizar", isOn: $inbox.news)
                    }
                    Section("Fora do aplicativo") {
                        if Bundle.main.bundleIdentifier == "com.xtri.sisu.beta" {
                            Text("Este beta recebe avisos dentro do Passei. Notificações na tela bloqueada não estão disponíveis.")
                        } else {
                            GeneralAlertsCard()
                            Text("Para acompanhar um curso, escolha a modalidade na tela do resultado e ative o aviso. O acompanhamento vale para a edição ativa.")
                        }
                    }
                }.navigationTitle("Preferências")
            }
            .navigationDestination(item: $inbox.selected) { item in
                ScrollView {
                    VStack(spacing: 18) {
                        if let medal = item.medal {
                            Image("medal_\(medal.rawValue)").resizable().scaledToFit().frame(height: 144)
                        } else { MascotSprite(pose: item.pose).frame(width: 142, height: 142) }
                        Text(item.title).font(.title.bold()).foregroundStyle(Theme.navyInk)
                        Text(item.body).foregroundStyle(Theme.ink)
                        Text(item.date.formatted(date: .abbreviated, time: .shortened)).font(.footnote).foregroundStyle(Theme.inkSoft)
                        ForEach(item.targets) { target in
                            let course = shelf.data.recent.first { $0.id == target.id }?.title ?? "Curso \(target.id)"
                            Button("Abrir \(course)") { inbox.go(target) }.buttonStyle(PrimaryButtonStyle())
                        }
                        if item.id == Bulletin.releaseID {
                            Button("Rever novidade") { dismiss(); inbox.featured = item }.buttonStyle(PrimaryButtonStyle())
                        }
                    }.frame(maxWidth: .infinity).multilineTextAlignment(.center).padding(24)
                }.screen().navigationTitle(item.group.rawValue)
            }
        }.tint(Theme.navyInk).onDisappear { if preview { inbox.preview() } }
    }
}

private struct BulletinRow: View {
    let item: Bulletin
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Group {
                if let medal = item.medal { Image("medal_\(medal.rawValue)").resizable().scaledToFit() }
                else { MascotSprite(pose: item.pose, play: false) }
            }.frame(width: 50, height: 50).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    if !item.read { Circle().fill(Theme.accent).frame(width: 9, height: 9).accessibilityLabel("Não lido") }
                    Text(item.group.rawValue).foregroundStyle(Theme.accentEdge).bold()
                    Spacer()
                    Text(item.date.formatted(.relative(presentation: .numeric))).foregroundStyle(Theme.inkSoft)
                }.font(.caption)
                Text(item.title).font(.headline).foregroundStyle(Theme.navyInk)
                Text(item.body).font(.subheadline).foregroundStyle(Theme.inkSoft)
            }
        }.padding(.vertical, 16).contentShape(Rectangle())
    }
}
