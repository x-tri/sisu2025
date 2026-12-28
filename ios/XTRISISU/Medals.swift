import SwiftUI

extension Achievement {
    // The private, sideloaded beta has no push entitlement. Do not count an unreachable goal.
    static var available: [Self] {
        allCases.filter { $0 != .following || Bundle.main.bundleIdentifier != "com.xtri.sisu.beta" }
    }

    var story: String {
        switch self {
        case .first: "Você fez sua primeira simulação com as cinco notas do ENEM."
        case .explore: "Você já conheceu cinco universidades."
        case .favorite: "Você salvou seu primeiro curso nos favoritos."
        case .strategy: "Você comparou dois caminhos para a universidade."
        case .plan: "Você transformou uma simulação em meta de estudo."
        case .above: "Sua média superou um corte e atendeu às notas mínimas."
        case .following: "Você ativou os avisos de um curso."
        }
    }
}

struct MedalCollection {
    let items: [Achievement]
    let earned: [Achievement]
    let schools: Int

    init(_ data: ProgressData, items: [Achievement] = Achievement.available) {
        self.items = items
        earned = items.filter(data.earned.contains)
        schools = min(5, data.schools.count)
    }

    var count: String { "\(earned.count) de \(items.count)" }
    func hint(_ badge: Achievement) -> String {
        if earned.contains(badge) { return badge.story }
        if badge == .explore { return "\(schools) de 5 universidades. Simule cursos em universidades diferentes." }
        return badge.info.1
    }
}

private struct Medal: View {
    let badge: Achievement
    let earned: Bool
    var body: some View {
        Image("medal_\(badge.rawValue)")
            .resizable().scaledToFit()
            .saturation(earned ? 1 : 0).opacity(earned ? 1 : 0.43)
            .overlay(alignment: .bottomTrailing) {
                if !earned {
                    Image(systemName: "lock.fill").font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white).frame(width: 18, height: 18)
                        .background(Theme.navy, in: Circle()).overlay(Circle().stroke(.white, lineWidth: 1.5))
                }
            }.accessibilityHidden(true)
    }
}

struct AwardsButton: View {
    var showcase = false
    @Environment(CourseShelf.self) private var shelf
    @State private var shown = false
    var body: some View {
        let book = MedalCollection(shelf.data)
        Button { Feedback.shared.play(.tap); shown = true } label: {
            if showcase {
                VStack(spacing: Space.s) {
                    HStack {
                        Text("Minhas conquistas").font(.headline)
                        Spacer(minLength: Space.xs)
                        Text(book.count).font(.subheadline.bold().monospacedDigit())
                        Image(systemName: "chevron.right").font(.footnote.bold())
                    }.foregroundStyle(Theme.navyInk)
                    HStack(spacing: Space.xs) {
                        ForEach(book.items, id: \.self) { badge in
                            Medal(badge: badge, earned: book.earned.contains(badge))
                                .frame(maxWidth: 56).frame(maxWidth: .infinity)
                        }
                    }
                }.card(padding: Space.m).contentShape(Rectangle())
            } else {
                Image(systemName: "trophy.fill").font(.title3)
                    .foregroundStyle(Theme.navyInk).frame(width: 44, height: 44)
                    .overlay(alignment: .topTrailing) {
                        Text("\(book.earned.count)").font(.system(size: 12, weight: .heavy, design: .rounded))
                            .foregroundStyle(Theme.navy).frame(width: 20, height: 20)
                            .background(Theme.medals[0], in: Circle())
                            .overlay(Circle().stroke(Theme.background, lineWidth: 1.5)).offset(x: 2, y: 0)
                    }
            }
        }.buttonStyle(RowButtonStyle())
            .accessibilityLabel(showcase ? "Minhas conquistas" : "Conquistas")
            .accessibilityValue("\(book.count) medalhas")
            .sheet(isPresented: $shown) { MedalGallery(book: book) }
    }
}

private struct MedalGallery: View {
    let book: MedalCollection
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var selected: Achievement?

    var body: some View {
        let current = selected ?? book.earned.last ?? .first
        let columns = textSize.isAccessibilitySize ? 1 : (textSize >= .xxLarge ? 2 : 3)
        NavigationStack {
            ScrollViewReader { scroll in
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.l) {
                        HStack(alignment: .firstTextBaseline) {
                            Text("Minha coleção").font(.screenTitle)
                            Spacer()
                            Text(book.count).font(.headline.monospacedDigit()).foregroundStyle(Theme.navyInk)
                        }.id("collection")
                        HStack(spacing: Space.xs) {
                            ForEach(book.items.indices, id: \.self) { i in
                                Capsule().fill(i < book.earned.count ? Theme.medals[0] : Theme.track).frame(height: 7)
                            }
                        }.accessibilityHidden(true)
                        spotlight(current)
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: Space.s, alignment: .top), count: columns), spacing: Space.l) {
                            ForEach(book.items, id: \.self) { badge in
                                let won = book.earned.contains(badge)
                                Button {
                                    Feedback.shared.play(won ? .points : .select)
                                    if !reduced && !textSize.isAccessibilitySize {
                                        withAnimation(.easeOut(duration: 0.22)) { selected = badge; scroll.scrollTo("collection", anchor: .top) }
                                    } else { selected = badge; scroll.scrollTo("collection", anchor: .top) }
                                } label: {
                                    VStack(spacing: Space.s) {
                                        Medal(badge: badge, earned: won).frame(maxWidth: 100)
                                        Text(badge.info.0).font(.footnote.bold()).multilineTextAlignment(.center)
                                            .foregroundStyle(won ? Theme.ink : Theme.inkSoft)
                                            .fixedSize(horizontal: false, vertical: true)
                                        if !won && badge == .explore {
                                            Text("\(book.schools) de 5").font(.caption.bold()).foregroundStyle(Theme.inkSoft)
                                        }
                                    }.frame(maxWidth: .infinity).padding(.vertical, Space.s)
                                        .background(current == badge ? Theme.surface : .clear, in: .rect(cornerRadius: Radius.control))
                                        .overlay(RoundedRectangle(cornerRadius: Radius.control).strokeBorder(current == badge ? Theme.navyInk : .clear, lineWidth: 2))
                                        .contentShape(Rectangle())
                                }.buttonStyle(RowButtonStyle()).accessibilityLabel(badge.info.0)
                                    .accessibilityValue("\(won ? "Conquistada" : "Bloqueada"). \(book.hint(badge))")
                                    .accessibilityAddTraits(current == badge ? .isSelected : [])
                            }
                        }
                    }.padding(Space.l)
                }
            }.background(Theme.background).foregroundStyle(Theme.ink)
                .navigationTitle("Conquistas").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) {
                    Button { Feedback.shared.play(.tap); dismiss() } label: { Label("Fechar", systemImage: "xmark") }
                } }
        }
    }

    private func spotlight(_ badge: Achievement) -> some View {
        let won = book.earned.contains(badge)
        let layout = textSize.isAccessibilitySize ? AnyLayout(VStackLayout()) : AnyLayout(HStackLayout(spacing: Space.m))
        return layout {
            Medal(badge: badge, earned: won).frame(width: 104, height: 104)
                .id(badge).transition(reduced ? .identity : .scale(scale: 0.84).combined(with: .opacity))
            VStack(alignment: .leading, spacing: Space.xs) {
                Label(won ? "Conquistada" : "Como ganhar", systemImage: won ? "checkmark.seal.fill" : "lock.fill")
                    .font(.caption.bold()).foregroundStyle(Theme.medals[0])
                Text(badge.info.0).font(.title3.bold())
                Text(book.hint(badge)).font(.subheadline)
            }.frame(maxWidth: .infinity, alignment: .leading).fixedSize(horizontal: false, vertical: true)
        }.padding(Space.l).foregroundStyle(.white)
            .background(LinearGradient(colors: Theme.navyGradient, startPoint: .topLeading, endPoint: .bottomTrailing), in: .rect(cornerRadius: Radius.card))
            .accessibilityElement(children: .combine)
    }
}
