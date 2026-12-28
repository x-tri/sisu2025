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

    val filled = mutableStateListOf<Boolean>().apply {
        val flags = prefs.getString("filled", null)?.takeIf { it.length == 5 }
        addAll(values.indices.map { if (flags != null) flags[it] == '1' else values[it] > 0 })
    }

    /** The state (UF) where the student wants to study. */
    var state by mutableStateOf(prefs.getString("state", "").orEmpty())
        private set

    fun choose(state: String) {
        this.state = state
        prefs.edit().putString("state", state).apply()
    }

    fun set(index: Int, value: Double?) {
        val valid = value?.takeIf(::isValid)
        filled[index] = valid != null
        values[index] = valid ?: 0.0
        prefs.edit().putString(KEY, values.joinToString(","))
            .putString("filled", filled.joinToString("") { if (it) "1" else "0" }).apply()
    }

    /** All five filled. Nothing is compared until then, so a half-typed set is never averaged with zeros. */
    val complete: Boolean get() = filled.all { it }

    fun average(weights: List<Double?>): Double? = if (complete) weightedAverage(values, weights) else null

    /** Subjects (and "média") where the student is under the course's minimum. */
    fun belowMinimum(minimums: SubjectValues?, average: Double): List<String> =
        belowMinimum(values, minimums, average)

    companion object {
        private const val KEY = "sisu_scores"
        val subjects = listOf("Redação", "Linguagens", "Humanas", "Natureza", "Matemática")

        fun input(text: String): Double? = text.replace(',', '.')
            .takeIf { s -> s.all { it in '0'..'9' || it == '.' } }?.toDoubleOrNull()?.takeIf(::isValid)
        fun rounded2(value: Double) = Math.round(value * 100) / 100.0
        fun difference(average: Double, cutoff: Double) = rounded2(rounded2(average) - rounded2(cutoff))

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
                if (minimum != null && rounded2(scores[i]) < rounded2(minimum)) subjects[i] else null
            }.toMutableList()
            minimums.enem?.let { if (rounded2(average) < rounded2(it)) issues += "média" }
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
            else -> Scores.difference(average, cutoff).let { if (it >= 0) Above(it) else Below(-it) }
        }
    }
}
