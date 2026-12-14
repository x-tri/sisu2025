package com.xtri.sisu

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** The student's five ENEM scores. Like on iOS, they stay on this phone only. */
class Scores(context: Context) {
    private val prefs = context.getSharedPreferences("scores", Context.MODE_PRIVATE)

    /** Redação, linguagens, humanas, natureza, matemática (the order of web/lib/score-core.ts). */
    val values = mutableStateListOf<Double>().apply {
        val stored = prefs.getString(KEY, null)?.split(',')?.mapNotNull(String::toDoubleOrNull).orEmpty()
        addAll(if (stored.size == 5 && stored.all(::isValid)) stored else List(5) { 0.0 })
    }

    /** The state (UF) where the student wants to study. */
    var state by mutableStateOf(prefs.getString("state", "").orEmpty())
        private set

    fun choose(state: String) {
        this.state = state
        prefs.edit().putString("state", state).apply()
    }

    fun set(index: Int, value: Double) {
        if (!isValid(value)) return
        values[index] = value
        prefs.edit().putString(KEY, values.joinToString(",")).apply()
    }

    /** All five filled. Nothing is compared until then, so a half-typed set is never averaged with zeros. */
    val complete: Boolean get() = values.all { it > 0 }

    fun average(weights: List<Double?>): Double? = if (complete) weightedAverage(values, weights) else null

    /** Subjects (and "média") where the student is under the course's minimum. */
    fun belowMinimum(minimums: SubjectValues?, average: Double): List<String> =
        belowMinimum(values, minimums, average)

    companion object {
        private const val KEY = "sisu_scores"
        val subjects = listOf("Redação", "Linguagens", "Humanas", "Natureza", "Matemática")

        fun isValid(score: Double) = score.isFinite() && score in 0.0..1000.0

        /**
         * Mirrors calculateWeightedScore in web/lib/score-core.ts: no average unless every
         * weight is known and their sum is positive, so we never invent equal weights.
         */
        fun weightedAverage(scores: List<Double>, weights: List<Double?>): Double? {
            if (scores.size != 5 || weights.size != 5 || !scores.all(::isValid)) return null
            val known = weights.filterNotNull().filter { it.isFinite() && it >= 0 }
            if (known.size != 5) return null
            val total = known.sum()
            if (total <= 0) return null
            return scores.zip(known).sumOf { (s, w) -> s * w } / total
        }

        fun belowMinimum(scores: List<Double>, minimums: SubjectValues?, average: Double): List<String> {
            if (minimums == null) return emptyList()
            val issues = subjects.indices.mapNotNull { i ->
                val minimum = minimums.ordered[i]
                if (minimum != null && scores[i] < minimum) subjects[i] else null
            }.toMutableList()
            minimums.enem?.let { if (average < it) issues += "média" }
            return issues
        }
    }
}

/** Where the student stands against one cut score. */
sealed interface Verdict {
    data class Above(val points: Double) : Verdict
    data class Below(val points: Double) : Verdict
    data class BelowMinimum(val subjects: List<String>) : Verdict
    data object NoCutoff : Verdict
    data object NoAverage : Verdict

    companion object {
        /** A score under one of the course's minimums is out, however high the average is. */
        fun of(average: Double?, cutoff: Double?, belowMinimum: List<String>): Verdict = when {
            average == null -> NoAverage
            belowMinimum.isNotEmpty() -> BelowMinimum(belowMinimum)
            cutoff == null -> NoCutoff
            average >= cutoff -> Above(average - cutoff)
            else -> Below(cutoff - average)
        }
    }
}
