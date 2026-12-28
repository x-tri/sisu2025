package com.xtri.sisu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ModalityTest {
    private fun option(
        code: Int?,
        name: String = "Modalidade",
        cut: Double? = 700.0,
    ) = Modality(
        modalityCode = code,
        modalityName = name,
        cutScore = cut,
    )

    private fun edition(codes: List<Int>) = YearScores(
        year = 2026,
        semester = 1,
        modalities = codes.map { option(it) },
    )

    private fun codes(edition: YearScores): List<Int?> =
        edition.orderedModalities.map { it.modalityCode }

    @Test fun canonicalOrder2026() {
        assertEquals(
            listOf(41, 686, 682, 687, 683, 685, 684, 689, 699),
            codes(edition(listOf(684, 689, 687, 41, 685, 683, 686, 682, 699))),
        )
    }

    @Test fun canonicalOrder2024() {
        assertEquals(
            listOf(41, 612, 608, 613, 609, 611, 610, 615, 622),
            codes(edition(listOf(610, 615, 613, 41, 611, 609, 612, 608, 622))),
        )
    }

    @Test fun canonicalOrder2023() {
        assertEquals(
            listOf(41, 249, 221, 289, 220, 242, 234, 243, 233),
            codes(edition(listOf(233, 243, 234, 242, 220, 289, 221, 249, 41))),
        )
    }

    @Test fun otherModalitiesSortByShortNameThenOfficialNameThenCode() {
        assertEquals(listOf(691, 816, 690), codes(edition(listOf(690, 816, 691))))

        val sameName = YearScores(
            year = 2026,
            semester = 1,
            modalities = listOf(
                option(901, "Ação afirmativa própria"),
                option(900, "Ação afirmativa própria"),
            ),
        )
        assertEquals(listOf(900, 901), codes(sameName))

        val sameEverything = YearScores(
            year = 2026,
            semester = 1,
            modalities = listOf(option(689, "Modalidade"), option(615, "Modalidade")),
        )
        assertEquals(listOf(615, 689), codes(sameEverything))
    }

    @Test fun historicalShortNames() {
        val table = listOf(
            Triple(41, ModalityFamily.AMPLA, "Ampla concorrência"),
            Triple(686, ModalityFamily.L1, "L1 · EP + renda"),
            Triple(612, ModalityFamily.L1, "L1 · EP + renda"),
            Triple(249, ModalityFamily.L1, "L1 · EP + renda"),
            Triple(682, ModalityFamily.L2, "L2 · EP + renda + PPI"),
            Triple(608, ModalityFamily.L2, "L2 · EP + renda + PPI"),
            Triple(221, ModalityFamily.L2, "L2 · EP + renda + PPI"),
            Triple(687, ModalityFamily.L5, "L5 · EP"),
            Triple(613, ModalityFamily.L5, "L5 · EP"),
            Triple(289, ModalityFamily.L5, "L5 · EP"),
            Triple(683, ModalityFamily.L6, "L6 · EP + PPI"),
            Triple(609, ModalityFamily.L6, "L6 · EP + PPI"),
            Triple(220, ModalityFamily.L6, "L6 · EP + PPI"),
            Triple(685, ModalityFamily.L9, "L9 · EP + renda + PcD"),
            Triple(611, ModalityFamily.L9, "L9 · EP + renda + PcD"),
            Triple(242, ModalityFamily.L9, "L9 · EP + renda + PcD"),
            Triple(234, ModalityFamily.L10, "L10 · EP + renda + PPI + PcD"),
            Triple(684, ModalityFamily.L13, "L13 · EP + PcD"),
            Triple(610, ModalityFamily.L13, "L13 · EP + PcD"),
            Triple(243, ModalityFamily.L13, "L13 · EP + PcD"),
            Triple(233, ModalityFamily.L14, "L14 · EP + PPI + PcD"),
            Triple(689, ModalityFamily.QUILOMBOLA_INCOME, "Quilombola · EP + renda"),
            Triple(615, ModalityFamily.QUILOMBOLA_INCOME, "Quilombola · EP + renda"),
            Triple(699, ModalityFamily.QUILOMBOLA, "Quilombola · EP"),
            Triple(622, ModalityFamily.QUILOMBOLA, "Quilombola · EP"),
            Triple(690, ModalityFamily.PP_INCOME, "PP · EP + renda"),
            Triple(616, ModalityFamily.PP_INCOME, "PP · EP + renda"),
            Triple(219, ModalityFamily.PP_INCOME, "PP · EP + renda"),
            Triple(691, ModalityFamily.INDIGENOUS_INCOME, "Indígena · EP + renda"),
            Triple(617, ModalityFamily.INDIGENOUS_INCOME, "Indígena · EP + renda"),
            Triple(213, ModalityFamily.INDIGENOUS_INCOME, "Indígena · EP + renda"),
            Triple(692, ModalityFamily.PP, "PP · EP"),
            Triple(618, ModalityFamily.PP, "PP · EP"),
            Triple(218, ModalityFamily.PP, "PP · EP"),
            Triple(693, ModalityFamily.INDIGENOUS, "Indígena · EP"),
            Triple(619, ModalityFamily.INDIGENOUS, "Indígena · EP"),
            Triple(212, ModalityFamily.INDIGENOUS, "Indígena · EP"),
            Triple(816, ModalityFamily.BROAD_PCD, "PcD · ampla"),
        )
        for ((code, family, short) in table) {
            assertEquals("family for $code", family, modalityFamily(code, ""))
            assertEquals("short for $code", short, modalityShortName(code, ""))
        }
        assertEquals("L3", modalityShortName(5, "Candidatos com renda familiar (L3)"))
    }

    @Test fun quilombolaIsNotL1() {
        val name = "Candidatos quilombolas com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas."
        val subtype = option(689, name)

        assertEquals(ModalityFamily.QUILOMBOLA_INCOME, modalityFamily(689, name))
        assertEquals("Quilombola · EP + renda", subtype.shortName)
        assertNotEquals(ModalityFamily.L1, subtype.family)
        assertNotEquals(
            modalityFamily(689, name),
            modalityFamily(699, "Candidatos quilombolas que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas."),
        )
    }

    @Test fun broadPcdIsNotBroadCompetition() {
        val pcd = option(816, "Candidatos com deficiência (Ampla concorrência)")

        assertEquals(ModalityFamily.BROAD_PCD, pcd.family)
        assertNotEquals(ModalityFamily.AMPLA, pcd.family)
        assertNotEquals(pcd.family, modalityFamily(41, "Ampla concorrência"))
        assertEquals("PcD · ampla", pcd.shortName)
        assertEquals(
            ModalityFamily.BROAD_PCD,
            inferStrictModalityFamily("Candidatos com deficiência (Ampla concorrência)"),
        )
    }

    @Test fun separatePpAndIndigenousAreNotPpi() {
        val pp = "Candidatos autodeclarados pretos ou pardos que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas."
        val indigenous = "Candidatos autodeclarados indígenas que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas."

        assertEquals(ModalityFamily.PP_INCOME, modalityFamily(690, ""))
        assertEquals(ModalityFamily.PP, modalityFamily(692, ""))
        assertEquals(ModalityFamily.INDIGENOUS_INCOME, modalityFamily(691, ""))
        assertEquals(ModalityFamily.INDIGENOUS, modalityFamily(693, ""))
        assertEquals(ModalityFamily.PP, inferStrictModalityFamily(pp))
        assertEquals(ModalityFamily.INDIGENOUS, inferStrictModalityFamily(indigenous))
        assertNotEquals(ModalityFamily.L6, inferStrictModalityFamily(pp))
        assertNotEquals(ModalityFamily.L6, inferStrictModalityFamily(indigenous))
        assertNotEquals(ModalityFamily.L2, modalityFamily(690, ""))
        assertNotEquals(ModalityFamily.L2, modalityFamily(691, ""))
    }

    @Test fun preservesL1AcrossEditions() {
        val y2026 = YearScores(year = 2026, semester = 1, modalities = listOf(option(41), option(686)))
        val y2024 = YearScores(year = 2024, semester = 1, modalities = listOf(option(41), option(612)))
        val y2023 = YearScores(year = 2023, semester = 1, modalities = listOf(option(41), option(249)))

        assertEquals(686, y2026.resolve(686, ModalityFamily.L1)?.modalityCode)
        assertEquals(612, y2024.resolve(686, ModalityFamily.L1)?.modalityCode)
        assertEquals(249, y2023.resolve(686, ModalityFamily.L1)?.modalityCode)
    }

    @Test fun missingFamilyDoesNotFallBack() {
        val edition = YearScores(
            year = 2023,
            semester = 1,
            modalities = listOf(option(41), option(249)),
        )

        assertNull(
            edition.resolve(
                689,
                ModalityFamily.QUILOMBOLA_INCOME,
            ),
        )
    }

    @Test fun returningToCompatibleEditionRestoresFamily() {
        val y2026 = YearScores(year = 2026, semester = 1, modalities = listOf(option(41), option(689), option(699)))
        val y2023 = YearScores(year = 2023, semester = 1, modalities = listOf(option(41), option(249)))
        val y2024 = YearScores(year = 2024, semester = 1, modalities = listOf(option(41), option(615), option(622)))

        val selected = y2026.resolve(689, ModalityFamily.QUILOMBOLA_INCOME)
        assertEquals(689, selected?.modalityCode)
        assertNull(y2023.resolve(selected?.modalityCode, selected?.family))
        val restored = y2024.resolve(selected?.modalityCode, selected?.family)
        assertEquals(615, restored?.modalityCode)
        assertEquals("Quilombola · EP + renda", restored?.shortName)
    }

    @Test fun unknownMatchesOnlyExactCode() {
        val edition = YearScores(
            year = 2026,
            semester = 1,
            modalities = listOf(
                option(900, "Ação afirmativa própria"),
                option(901, "Ação afirmativa própria"),
            ),
        )

        assertEquals(900, edition.resolve(900, ModalityFamily.UNKNOWN)?.modalityCode)
        val only901 = YearScores(
            year = 2026,
            semester = 1,
            modalities = listOf(option(901, "Ação afirmativa própria")),
        )
        assertNull(only901.resolve(900, ModalityFamily.UNKNOWN))
    }

    @Test fun missingCutDoesNotReplaceSelectedModality() {
        val edition = YearScores(
            year = 2026,
            semester = 1,
            modalities = listOf(
                option(41, "Ampla concorrência", cut = 800.0),
                option(689, "Candidatos quilombolas", cut = null),
                option(699, "Candidatos quilombolas sem renda", cut = 650.0),
            ),
        )

        val selected = edition.resolve(689, ModalityFamily.QUILOMBOLA_INCOME)
        assertEquals(689, selected?.modalityCode)
        assertNull(selected?.cut)
        assertNull(selected?.effectiveCut)
    }

    @Test fun officialNameIsNotRepeated() {
        val shortOnly = option(686, "L1 · EP + renda")
        val official = option(686, "Candidatos com renda familiar bruta per capita igual ou inferior a 1 salário mínimo.")
        val broad = option(41, "Ampla Concorrência")
        val sameName = option(41, "Ampla concorrência")

        assertFalse(shortOnly.showsOfficialName)
        assertTrue(official.showsOfficialName)
        assertFalse(broad.showsOfficialName)
        assertFalse(sameName.showsOfficialName)
    }

    @Test fun nilCodeIsNotPickable() {
        val edition = YearScores(
            year = 2026,
            semester = 1,
            modalities = listOf(
                option(null, "Sem código oficial"),
                option(41, "Ampla concorrência"),
            ),
        )

        assertEquals(listOf(41), edition.pickableModalities.map { it.modalityCode })
        assertEquals(41, edition.initialModality?.modalityCode)
        val onlyNil = YearScores(
            year = 2026,
            semester = 1,
            modalities = listOf(option(null, "Sem código oficial")),
        )
        assertTrue(onlyNil.pickableModalities.isEmpty())
        assertNull(onlyNil.initialModality)
    }

    @Test fun transBoundaryAvoidsFalsePositivesAndKeepsTransQuotas() {
        val teaPcd = "Candidatos com deficiência ou Transtorno do Espectro Autista"
        val teaPublicSchool = "Candidatos com deficiência ou Transtorno do Espectro Autista que tenham cursado integralmente o ensino médio em escolas públicas."
        val transfer = "Candidatos por transferência externa"
        val transition = "Programa de transição acadêmica"

        assertEquals("PcD", modalityShortName(950, teaPcd))
        assertEquals(ModalityFamily.L13, inferStrictModalityFamily(teaPublicSchool))
        assertEquals("L13 · EP + PcD", modalityShortName(951, teaPublicSchool))
        assertEquals(transfer, modalityShortName(952, transfer))
        assertEquals(transition, modalityShortName(953, transition))

        for (label in listOf(
            "Vagas reservadas para pessoas trans",
            "Candidatos transexuais",
            "Candidatos transgênero",
            "Candidatos travestis",
        )) {
            assertEquals("Trans", modalityShortName(960, label))
        }
        assertEquals(
            ModalityFamily.UNKNOWN,
            inferStrictModalityFamily("Candidatos trans com renda familiar e ensino médio em escolas públicas"),
        )
        assertEquals(
            ModalityFamily.UNKNOWN,
            inferStrictModalityFamily("Candidatos travestis com ensino médio em escolas públicas"),
        )
    }

    @Test fun alertMismatchClearsAfterManualChangeAndAllowsMissingFamily() {
        val y2026 = YearScores(year = 2026, semester = 1, modalities = listOf(option(41), option(689)))
        val y2023 = YearScores(year = 2023, semester = 1, modalities = listOf(option(41), option(249)))

        val initialDivergence = evaluateResultAlertState(
            manual = false,
            alertMode = 689,
            alertEdition = y2026.id,
            editionId = y2023.id,
            selectedEdition = y2023,
            modality = null,
            hasPickableOptions = true,
        )
        assertTrue(initialDivergence.alertMismatch)
        assertFalse(initialDivergence.missingFamily)

        val afterManualEditionSwitch = evaluateResultAlertState(
            manual = true,
            alertMode = 689,
            alertEdition = y2026.id,
            editionId = y2023.id,
            selectedEdition = y2023,
            modality = null,
            hasPickableOptions = true,
        )
        assertFalse(afterManualEditionSwitch.alertMismatch)
        assertTrue(afterManualEditionSwitch.missingFamily)

        val afterManualModalitySwitch = evaluateResultAlertState(
            manual = true,
            alertMode = 689,
            alertEdition = y2026.id,
            editionId = y2026.id,
            selectedEdition = y2026,
            modality = option(41),
            hasPickableOptions = true,
        )
        assertFalse(afterManualModalitySwitch.alertMismatch)
        assertFalse(afterManualModalitySwitch.missingFamily)

        val matchingAlert = evaluateResultAlertState(
            manual = false,
            alertMode = 689,
            alertEdition = y2026.id,
            editionId = y2026.id,
            selectedEdition = y2026,
            modality = option(689),
            hasPickableOptions = true,
        )
        assertFalse(matchingAlert.alertMismatch)
        assertFalse(matchingAlert.missingFamily)
    }

    @Test fun initialModalityIntentFallsBackToOtherEditionsAndSavedOptions() {
        val y2026 = YearScores(year = 2026, semester = 1, modalities = listOf(option(41, "Ampla concorrência")))
        val y2024 = YearScores(
            year = 2024,
            semester = 1,
            modalities = listOf(option(900, "Candidatos com deficiência ou Transtorno do Espectro Autista que tenham cursado integralmente o ensino médio em escolas públicas.")),
        )
        val detail = CourseDetail(course = CourseInfo(name = "Medicina"), cutScores = listOf(y2026, y2024))

        val fromOtherEdition = resolveInitialModalityIntent(
            selected = y2026,
            detail = detail,
            previous = null,
            alertMode = 900,
        )
        assertEquals(900, fromOtherEdition.code)
        assertEquals(ModalityFamily.L13, fromOtherEdition.family)
        assertEquals("L13 · EP + PcD", fromOtherEdition.label)

        val saved = Simulation(
            id = 1,
            title = "Medicina",
            school = "UF",
            edition = y2026.id,
            selected = 999,
            options = listOf(SavedOption(code = 999, name = "Ação afirmativa salva", cut = 700.0, kind = "Corte", change = null)),
            weights = null,
            consulted = 1L,
        )
        val fromSaved = resolveInitialModalityIntent(
            selected = y2026,
            detail = detail,
            previous = saved,
            alertMode = null,
        )
        assertEquals(999, fromSaved.code)
        assertEquals(ModalityFamily.UNKNOWN, fromSaved.family)
        assertEquals("Ação afirmativa salva", fromSaved.label)

        val onlyNil = YearScores(year = 2026, semester = 1, modalities = listOf(option(null, "Sem código oficial")))
        val nilIntent = resolveInitialModalityIntent(
            selected = onlyNil,
            detail = CourseDetail(course = CourseInfo(name = "Medicina"), cutScores = listOf(onlyNil)),
            previous = null,
            alertMode = null,
        )
        assertNull(nilIntent.code)
        assertNull(nilIntent.family)
        assertNull(nilIntent.label)
    }
}
