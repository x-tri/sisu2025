import XCTest
@testable import XTRISISU

final class ModalityTests: XCTestCase {
    private func option(
        _ code: Int?,
        _ name: String = "Modalidade",
        cut: Double? = 700
    ) -> Modality {
        Modality(
            modalityCode: code,
            modalityName: name,
            cutScore: cut,
            vacancies: nil,
            partialScores: nil,
            reference: nil
        )
    }

    private func edition(_ codes: [Int]) -> YearScores {
        YearScores(year: 2026, semester: 1, modalities: codes.map { option($0) })
    }

    private func codes(_ edition: YearScores) -> [Int] {
        edition.orderedModalities.compactMap(\.modalityCode)
    }

    func testCanonicalOrder2026() {
        XCTAssertEqual(
            codes(edition([684, 689, 687, 41, 685, 683, 686, 682, 699])),
            [41, 686, 682, 687, 683, 685, 684, 689, 699]
        )
    }

    func testCanonicalOrder2024() {
        XCTAssertEqual(
            codes(edition([610, 615, 613, 41, 611, 609, 612, 608, 622])),
            [41, 612, 608, 613, 609, 611, 610, 615, 622]
        )
    }

    func testCanonicalOrder2023() {
        XCTAssertEqual(
            codes(edition([233, 243, 234, 242, 220, 289, 221, 249, 41])),
            [41, 249, 221, 289, 220, 242, 234, 243, 233]
        )
    }

    func testOtherModalitiesSortByShortNameThenOfficialNameThenCode() {
        XCTAssertEqual(codes(edition([690, 816, 691])), [691, 816, 690])

        let sameName = YearScores(year: 2026, semester: 1, modalities: [
            option(901, "Ação afirmativa própria"),
            option(900, "Ação afirmativa própria"),
        ])
        XCTAssertEqual(codes(sameName), [900, 901])

        let sameEverything = YearScores(year: 2026, semester: 1, modalities: [
            option(689, "Modalidade"),
            option(615, "Modalidade"),
        ])
        XCTAssertEqual(codes(sameEverything), [615, 689])
    }

    func testHistoricalShortNames() {
        let table: [(Int, ModalityFamily, String)] = [
            (41, .ampla, "Ampla concorrência"),
            (686, .l1, "L1 · EP + renda"),
            (612, .l1, "L1 · EP + renda"),
            (249, .l1, "L1 · EP + renda"),
            (682, .l2, "L2 · EP + renda + PPI"),
            (608, .l2, "L2 · EP + renda + PPI"),
            (221, .l2, "L2 · EP + renda + PPI"),
            (687, .l5, "L5 · EP"),
            (613, .l5, "L5 · EP"),
            (289, .l5, "L5 · EP"),
            (683, .l6, "L6 · EP + PPI"),
            (609, .l6, "L6 · EP + PPI"),
            (220, .l6, "L6 · EP + PPI"),
            (685, .l9, "L9 · EP + renda + PcD"),
            (611, .l9, "L9 · EP + renda + PcD"),
            (242, .l9, "L9 · EP + renda + PcD"),
            (234, .l10, "L10 · EP + renda + PPI + PcD"),
            (684, .l13, "L13 · EP + PcD"),
            (610, .l13, "L13 · EP + PcD"),
            (243, .l13, "L13 · EP + PcD"),
            (233, .l14, "L14 · EP + PPI + PcD"),
            (689, .quilombolaIncome, "Quilombola · EP + renda"),
            (615, .quilombolaIncome, "Quilombola · EP + renda"),
            (699, .quilombola, "Quilombola · EP"),
            (622, .quilombola, "Quilombola · EP"),
            (690, .ppIncome, "PP · EP + renda"),
            (616, .ppIncome, "PP · EP + renda"),
            (219, .ppIncome, "PP · EP + renda"),
            (691, .indigenousIncome, "Indígena · EP + renda"),
            (617, .indigenousIncome, "Indígena · EP + renda"),
            (213, .indigenousIncome, "Indígena · EP + renda"),
            (692, .pp, "PP · EP"),
            (618, .pp, "PP · EP"),
            (218, .pp, "PP · EP"),
            (693, .indigenous, "Indígena · EP"),
            (619, .indigenous, "Indígena · EP"),
            (212, .indigenous, "Indígena · EP"),
            (816, .broadPcd, "PcD · ampla"),
        ]

        for (code, family, short) in table {
            XCTAssertEqual(Modality.family(code: code, name: ""), family, "family for \(code)")
            XCTAssertEqual(Modality.shortName("", code: code), short, "short for \(code)")
        }
        XCTAssertEqual(Modality.shortName("Candidatos com renda familiar (L3)", code: 5), "L3")
    }

    func testQuilombolaIsNotL1() {
        let name = "Candidatos quilombolas com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas."
        let subtype = option(689, name)

        XCTAssertEqual(Modality.family(code: 689, name: name), .quilombolaIncome)
        XCTAssertEqual(subtype.shortName, "Quilombola · EP + renda")
        XCTAssertNotEqual(subtype.family, .l1)
        XCTAssertNotEqual(
            Modality.family(code: 689, name: name),
            Modality.family(code: 699, name: "Candidatos quilombolas que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.")
        )
    }

    func testBroadPcdIsNotBroadCompetition() {
        let pcd = option(816, "Candidatos com deficiência (Ampla concorrência)")

        XCTAssertEqual(pcd.family, .broadPcd)
        XCTAssertNotEqual(pcd.family, .ampla)
        XCTAssertNotEqual(pcd.family, Modality.family(code: 41, name: "Ampla concorrência"))
        XCTAssertEqual(pcd.shortName, "PcD · ampla")
        XCTAssertEqual(
            Modality.inferStrictFamily("Candidatos com deficiência (Ampla concorrência)"),
            .broadPcd
        )
    }

    func testSeparatePpAndIndigenousAreNotPpi() {
        let pp = "Candidatos autodeclarados pretos ou pardos que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas."
        let indigenous = "Candidatos autodeclarados indígenas que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas."

        XCTAssertEqual(Modality.family(code: 690, name: ""), .ppIncome)
        XCTAssertEqual(Modality.family(code: 692, name: ""), .pp)
        XCTAssertEqual(Modality.family(code: 691, name: ""), .indigenousIncome)
        XCTAssertEqual(Modality.family(code: 693, name: ""), .indigenous)
        XCTAssertEqual(Modality.inferStrictFamily(pp), .pp)
        XCTAssertEqual(Modality.inferStrictFamily(indigenous), .indigenous)
        XCTAssertNotEqual(Modality.inferStrictFamily(pp), .l6)
        XCTAssertNotEqual(Modality.inferStrictFamily(indigenous), .l6)
        XCTAssertNotEqual(Modality.family(code: 690, name: ""), .l2)
        XCTAssertNotEqual(Modality.family(code: 691, name: ""), .l2)
    }

    func testPreservesL1AcrossEditions() {
        let y2026 = YearScores(year: 2026, semester: 1, modalities: [option(41), option(686)])
        let y2024 = YearScores(year: 2024, semester: 1, modalities: [option(41), option(612)])
        let y2023 = YearScores(year: 2023, semester: 1, modalities: [option(41), option(249)])

        XCTAssertEqual(y2026.resolve(preferredCode: 686, preferredFamily: .l1)?.modalityCode, 686)
        XCTAssertEqual(y2024.resolve(preferredCode: 686, preferredFamily: .l1)?.modalityCode, 612)
        XCTAssertEqual(y2023.resolve(preferredCode: 686, preferredFamily: .l1)?.modalityCode, 249)
    }

    func testMissingFamilyDoesNotFallBack() {
        let edition = YearScores(
            year: 2023,
            semester: 1,
            modalities: [option(41), option(249)]
        )

        XCTAssertNil(
            edition.resolve(
                preferredCode: 689,
                preferredFamily: .quilombolaIncome
            )
        )
    }

    func testReturningToCompatibleEditionRestoresFamily() {
        let y2026 = YearScores(year: 2026, semester: 1, modalities: [option(41), option(689), option(699)])
        let y2023 = YearScores(year: 2023, semester: 1, modalities: [option(41), option(249)])
        let y2024 = YearScores(year: 2024, semester: 1, modalities: [option(41), option(615), option(622)])

        let selected = y2026.resolve(preferredCode: 689, preferredFamily: .quilombolaIncome)
        XCTAssertEqual(selected?.modalityCode, 689)
        XCTAssertNil(y2023.resolve(preferredCode: selected?.modalityCode, preferredFamily: selected?.family))
        let restored = y2024.resolve(preferredCode: selected?.modalityCode, preferredFamily: selected?.family)
        XCTAssertEqual(restored?.modalityCode, 615)
        XCTAssertEqual(restored?.shortName, "Quilombola · EP + renda")
    }

    func testUnknownMatchesOnlyExactCode() {
        let edition = YearScores(year: 2026, semester: 1, modalities: [
            option(900, "Ação afirmativa própria"),
            option(901, "Ação afirmativa própria"),
        ])

        XCTAssertEqual(
            edition.resolve(preferredCode: 900, preferredFamily: .unknown)?.modalityCode,
            900
        )
        let only901 = YearScores(year: 2026, semester: 1, modalities: [option(901, "Ação afirmativa própria")])
        XCTAssertNil(only901.resolve(preferredCode: 900, preferredFamily: .unknown))
    }

    func testMissingCutDoesNotReplaceSelectedModality() {
        let edition = YearScores(year: 2026, semester: 1, modalities: [
            option(41, "Ampla concorrência", cut: 800),
            option(689, "Candidatos quilombolas", cut: nil),
            option(699, "Candidatos quilombolas sem renda", cut: 650),
        ])

        let selected = edition.resolve(preferredCode: 689, preferredFamily: .quilombolaIncome)
        XCTAssertEqual(selected?.modalityCode, 689)
        XCTAssertNil(selected?.cut)
        XCTAssertNil(selected?.effectiveCut)
    }

    func testOfficialNameIsNotRepeated() {
        let shortOnly = option(686, "L1 · EP + renda")
        let official = option(686, "Candidatos com renda familiar bruta per capita igual ou inferior a 1 salário mínimo.")
        let broad = option(41, "Ampla Concorrência")
        let sameName = option(41, "Ampla concorrência")

        XCTAssertFalse(shortOnly.showsOfficialName)
        XCTAssertTrue(official.showsOfficialName)
        XCTAssertFalse(broad.showsOfficialName)
        XCTAssertFalse(sameName.showsOfficialName)
    }

    func testNilCodeIsNotPickable() {
        let edition = YearScores(year: 2026, semester: 1, modalities: [
            option(nil, "Sem código oficial"),
            option(41, "Ampla concorrência"),
        ])

        XCTAssertEqual(edition.pickableModalities.compactMap(\.modalityCode), [41])
        XCTAssertEqual(edition.initialModality?.modalityCode, 41)
        let onlyNil = YearScores(year: 2026, semester: 1, modalities: [option(nil, "Sem código oficial")])
        XCTAssertTrue(onlyNil.pickableModalities.isEmpty)
        XCTAssertNil(onlyNil.initialModality)
    }

    func testTransBoundaryAvoidsFalsePositivesAndKeepsTransQuotas() {
        let teaPcd = "Candidatos com deficiência ou Transtorno do Espectro Autista"
        let teaPublicSchool = "Candidatos com deficiência ou Transtorno do Espectro Autista que tenham cursado integralmente o ensino médio em escolas públicas."
        let transfer = "Candidatos por transferência externa"
        let transition = "Programa de transição acadêmica"

        XCTAssertEqual(Modality.shortName(teaPcd, code: 950), "PcD")
        XCTAssertEqual(Modality.inferStrictFamily(teaPublicSchool), .l13)
        XCTAssertEqual(Modality.shortName(teaPublicSchool, code: 951), "L13 · EP + PcD")
        XCTAssertEqual(Modality.shortName(transfer, code: 952), transfer)
        XCTAssertEqual(Modality.shortName(transition, code: 953), transition)

        for label in [
            "Vagas reservadas para pessoas trans",
            "Candidatos transexuais",
            "Candidatos transgênero",
            "Candidatos travestis",
        ] {
            XCTAssertEqual(Modality.shortName(label, code: 960), "Trans")
        }
        XCTAssertEqual(
            Modality.inferStrictFamily("Candidatos trans com renda familiar e ensino médio em escolas públicas"),
            .unknown
        )
        XCTAssertEqual(
            Modality.inferStrictFamily("Candidatos travestis com ensino médio em escolas públicas"),
            .unknown
        )
    }
}
