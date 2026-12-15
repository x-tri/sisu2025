package com.xtri.sisu

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same checks as Scores.selfCheck and API.selfCheck in the iOS app, so both apps agree. */
class ParityTest {
    @Test fun weightedAverage() {
        assertEquals(700.0, Scores.weightedAverage(listOf(800.0, 700.0, 600.0, 500.0, 900.0), listOf(1.0, 1.0, 1.0, 1.0, 1.0))!!, 1e-9)
        assertEquals(500.0, Scores.weightedAverage(listOf(1000.0, 0.0, 0.0, 0.0, 0.0), listOf(2.0, 0.0, 0.0, 0.0, 2.0))!!, 1e-9)
        assertNull(Scores.weightedAverage(List(5) { 700.0 }, listOf(1.0, null, 1.0, 1.0, 1.0)))
        assertNull(Scores.weightedAverage(List(5) { 700.0 }, List(5) { 0.0 }))
        assertNull(Scores.weightedAverage(listOf(1200.0, 700.0, 700.0, 700.0, 700.0), List(5) { 1.0 }))
    }

    @Test fun verdict() {
        assertEquals(Verdict.Above(50.0), Verdict.of(700.0, 650.0, emptyList()))
        assertEquals(Verdict.Above(0.0), Verdict.of(650.0, 650.0, emptyList()))
        assertEquals(Verdict.Below(50.0), Verdict.of(600.0, 650.0, emptyList()))
        assertEquals(Verdict.BelowMinimum(listOf("Redação")), Verdict.of(700.0, 650.0, listOf("Redação")))
        assertEquals(Verdict.NoCutoff, Verdict.of(700.0, null, emptyList()))
        assertEquals(Verdict.NoAverage, Verdict.of(null, 650.0, emptyList()))
    }

    @Test fun belowMinimum() {
        val minimums = SubjectValues(redacao = 600.0, matematica = 500.0, enem = 650.0)
        assertEquals(listOf("Redação", "média"), Scores.belowMinimum(listOf(550.0, 700.0, 700.0, 700.0, 700.0), minimums, 640.0))
    }

    @Test fun decodesRealPayloadShapes() {
        val json = """
        {"year": 2026, "modalities": [
          {"modality_code": 816, "modality_name": "AC_PCD - Candidatos com deficiência (Ampla concorrência)", "cut_score": 488.1},
          {"modality_code": 41, "modality_name": "Ampla concorrência", "cut_score": 567.14,
           "partial_scores": [{"day": "1", "score": 560.5}, {"day": 2, "score": 567.14}]},
          {"modality_code": 682, "modality_name": "Escola pública", "cut_score": 0, "extra": true}
        ]}
        """
        val year = Api.json.decodeFromString<YearScores>(json)
        assertEquals(567.14, year.ampla!!.cut!!, 1e-9)       // a quota named "ampla" is not ampla concorrência
        assertNull(year.modalities[2].cut)                    // a zero cut score means "no data"
        assertEquals(20261, year.id)                          // no semester in the payload means the first
        assertEquals(listOf("1", "2"), year.ampla!!.partialScores!!.map { it.day })  // day as text or number
    }

    @Test fun sessionIsUuidV4() {
        // The events route refuses any session id that is not a lowercase UUID v4.
        assertTrue(Regex("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}").matches(Api.session))
    }

    @Test fun decodesCamelCaseStatsPayload() {
        val json = """
        {"trending":{"days":10,"previousDays":30,"students":680,"simulations":1428,
          "approvalProbability":0.46,"passRate":0.46,"verdicts":969,
          "courses":[{"name":"Medicina","students":417,"share":0.61,"previousStudents":0,"delta":417}]},
         "totals":{"edition":2025,"courses":6850,"institutions":123,"states":26,"applications":2488887},
         "mostChosen":{"edition":2025,"courses":[{"name":"Medicina","applicants":288958,"offers":88}]},
         "mostDisputed":{"edition":2025,"offers":[{"code":841,"name":"Medicina","university":"UFMG","universityAcronym":"UFMG","state":"MG","vacancies":160,"applicants":16478}]},
         "highestCutoffs":{"edition":2025,"offers":[{"code":16746,"name":"Medicina","university":"UNILAB","universityAcronym":"UNILAB","state":"CE","vacancies":8,"cutoff":856.44}]},
         "generatedAt":"2026-12-15T16:49:40.448Z"}
        """
        val stats = Api.statsJson.decodeFromString<DashboardStats>(json)
        assertEquals(680, stats.trending!!.students)
        assertEquals(417, stats.trending!!.courses.first().delta)
        assertEquals(288958, stats.mostChosen.courses.first().applicants)
        assertEquals("UFMG", stats.mostDisputed.offers.first().universityAcronym)
        assertEquals(856.44, stats.highestCutoffs.offers.first().cutoff!!, 1e-9)
    }

    @Test fun brazilianFormats() {
        assertEquals("812,40", Format.score(812.4))
        assertEquals("288.958", Format.grouped(288958))
        assertEquals("2,49 mi", Format.compact(2488887))
        assertEquals("289 mil", Format.compact(288958))
        assertEquals("64%", Format.percent(0.64))
        assertEquals("1,8%", Format.percent(0.018))
        assertEquals("9%", Format.percent(0.09))
        assertEquals("2,5", Format.plain(2.5))
    }
}
