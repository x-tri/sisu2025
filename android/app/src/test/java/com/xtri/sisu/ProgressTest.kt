package com.xtri.sisu

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.*
import org.junit.Test

class ProgressTest {
    private val grades = List(5) { 770.0 }
    private val weights = WeightSet(2026, 1, SubjectValues(1.0, 2.0, 1.0, 3.0, 1.0))

    @Test fun keepZeroRejectInvalidTruncateOnlyTheDisplay() {
        assertEquals(0.0, Scores.input("0"))
        assertEquals(801.46, Scores.input("801,46"))
        listOf("", "-1", "1000,1", "1e2", "7..3").forEach { assertNull(Scores.input(it)) }
        assertEquals("801,4", Format.score(801.46))
        assertEquals("-31,4", Format.score(-31.46))
        assertEquals("menos de 0,1", Format.gap(0.09))
        assertEquals(Verdict.Below(0.06), Verdict.of(801.4, 801.46, emptyList()))
    }

    @Test fun onlyFeasibleTenths() {
        assertEquals(listOf(null, 125.9, null, 83.9, null), grades.indices.map { PointPlan.gain(it, grades, weights, 801.46) })
        assertNull(PointPlan.gain(1, grades, weights, 770.0))
        val restricted = weights.copy(minimos = SubjectValues(redacao = 801.0, enem = 780.0))
        assertNull(PointPlan.gain(1, grades, restricted, 771.0))
        assertEquals(80.0, PointPlan.gain(0, grades, restricted, 771.0))
    }

    private fun record(cut: Double, semester: Int = 1, code: Int = 41, old: Simulation? = null): Simulation {
        val year = YearScores(2026, semester, listOf(Modality(code, "Modalidade", cut)))
        return Simulation.make(5, CourseInfo("Medicina", "UFGD"), year, code, weights, cut.toLong(), old)
    }

    @Test fun onlyCompareTheSameSemesterAndModality() {
        val first = record(801.46)
        assertNull(first.option?.change)
        assertEquals(-2.4, record(799.06, old = first).option?.change)
        assertNull(record(799.06, semester = 2, old = first).option?.change)
        assertNull(record(799.06, code = 686, old = first).option?.change)
        assertNull(record(0.0, old = first).option?.change)
    }

    @Test fun restoreGoalsWeightsAndAwards() {
        val item = record(801.46)
        val data = ProgressData(recent = listOf(item), lastID = 5, favorites = setOf(5),
            goals = mapOf(item.key to listOf(0.0, 125.9, 0.0, 0.0, 0.0)), awards = setOf(Award.First, Award.Plan))
        assertEquals(data, Json.decodeFromString<ProgressData>(Json.encodeToString(data)))
    }

    @Test fun referencePartialsReplaceMissingSeriesInDayOrder() {
        val m = Modality(41, "AC", 0.0, partialScores = emptyList(), reference = CutReference(referenceType = "partial",
            partialScores = listOf(PartialScore("10", 780.0), PartialScore("2", 760.0), PartialScore("11", 0.0))))
        assertEquals(780.0, m.effectiveCut)
        assertEquals(listOf("2", "10"), m.partials.map { it.day })
        assertEquals("Corte parcial", m.kind)
    }
}

class MedalTest {
    @org.junit.Test fun collectionUsesSavedProgress() {
        val data = ProgressData(schools = setOf("ufma", "ufrn"), awards = setOf(Award.First, Award.Above, Award.Plan, Award.Strategy))
        org.junit.Assert.assertEquals("4 de 7", data.medalCount)
        org.junit.Assert.assertTrue(data.hint(Award.Explore).startsWith("2 de 5"))
        org.junit.Assert.assertEquals(Award.entries.size, Award.entries.map { it.image }.distinct().size)
    }
}
