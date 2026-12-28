package com.xtri.sisu

import android.content.Context
import androidx.compose.runtime.*
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlin.math.ceil

@Serializable
data class SavedOption(val code: Int?, val name: String, val cut: Double?, val kind: String, val change: Double?)

/** Only course data is cached. Always re-evaluate with the current five grades. */
@Serializable
data class Simulation(
    val id: Int, val title: String, val school: String, val edition: Int, val selected: Int?,
    val options: List<SavedOption>, val weights: WeightSet?, val consulted: Long,
) {
    val editionName get() = "${edition / 10}/${edition % 10}"
    val option get() = options.firstOrNull { it.code == selected }
    val key get() = "$id:$edition:$selected"
    fun average(scores: Scores) = scores.average(weights?.pesos?.ordered.orEmpty())
    fun result(scores: Scores, selection: SavedOption? = option): String {
        val average = average(scores)
        val issues = average?.let { scores.belowMinimum(weights?.minimos, it) }.orEmpty()
        return when (val verdict = Verdict.of(average, selection?.cut, issues)) {
            is Verdict.Above -> if (verdict.points == 0.0) "Na nota de corte" else "${Format.gap(verdict.points)} acima"
            is Verdict.Below -> "${Format.gap(verdict.points)} abaixo"
            is Verdict.BelowMinimum -> "Abaixo da mínima"
            Verdict.NoAverage -> if (scores.complete) "Sem pesos" else "Preencha suas notas"
            Verdict.NoCutoff -> "Sem corte"
        }
    }
    companion object {
        fun make(id: Int, course: CourseInfo, year: YearScores, selected: Int?, weights: WeightSet?,
                 consulted: Long, previous: Simulation?): Simulation {
            val school = listOfNotNull(course.university, course.city, course.campus, course.schedule).joinToString(" · ")
            val options = year.orderedModalities.map { m ->
                val old = previous?.takeIf { it.id == id && it.edition == year.id && m.modalityCode != null }
                    ?.options?.firstOrNull { it.code == m.modalityCode }
                val cut = m.effectiveCut
                val delta = when {
                    old?.cut == null || cut == null -> null
                    previous?.consulted == consulted -> old.change
                    else -> Scores.rounded2(cut - old.cut)
                }
                SavedOption(m.modalityCode, m.shortName, cut, m.kind, delta)
            }
            return Simulation(id, course.name, school, year.id, selected, options, weights, consulted)
        }
    }
}

enum class Award(val title: String, val detail: String, val pose: Pose) {
    First("Primeiro passo", "Simule com as cinco notas.", Pose.Thumb),
    Explore("Explorador", "Conheça cinco universidades.", Pose.Wait),
    Dream("Meu sonho", "Salve um curso nos favoritos.", Pose.Love),
    Strategy("Estrategista", "Compare duas opções.", Pose.Near),
    Plan("Planejador", "Salve uma meta do ENEM.", Pose.Idea),
    Above("Acima da referência", "Supere um corte sem ficar abaixo das mínimas.", Pose.Cap),
    Follow("Sempre informado", "Ative os avisos de um curso.", Pose.Bell)
}

@Serializable
data class ProgressData(
    val recent: List<Simulation> = emptyList(), val lastID: Int? = null, val schools: Set<String> = emptySet(),
    val favorites: Set<Int> = emptySet(), val awards: Set<Award> = emptySet(),
    val goals: Map<String, List<Double>> = emptyMap(), val caps: Set<Int> = emptySet(),
)

val LocalShelf = staticCompositionLocalOf<CourseShelf> { error("Missing course shelf") }

class CourseShelf(context: Context) {
    private val prefs = context.getSharedPreferences("progress", Context.MODE_PRIVATE)
    var data by mutableStateOf(runCatching { Json.decodeFromString<ProgressData>(prefs.getString("v1", null)!!) }.getOrDefault(ProgressData()))
        private set
    private fun store(next: ProgressData) {
        if (next == data) return
        data = next
        prefs.edit().putString("v1", Json.encodeToString(next)).apply()
    }
    fun unlock(award: Award) = store(data.copy(awards = data.awards + award))
    fun toggle(id: Int) {
        if (id in data.favorites) store(data.copy(favorites = data.favorites - id))
        else store(data.copy(favorites = data.favorites + id, awards = data.awards + Award.Dream))
    }
    fun saveGoal(key: String, gains: List<Double>) = store(data.copy(
        goals = data.goals + (key to gains), awards = data.awards + Award.Plan))
    fun record(item: Simulation, university: String?, complete: Boolean, verdict: Verdict): Pose {
        val previous = data.recent.firstOrNull { it.id == item.id }
        val last = if (complete) item.id else data.lastID
        val recent = (listOf(item) + data.recent.filterNot { it.id == item.id }).filterIndexed { i, s ->
            i < 12 || s.id in data.favorites || s.id == last
        }
        val schools = if (university.isNullOrBlank() || data.schools.size >= 5) data.schools else data.schools + university.trim().lowercase()
        val awards = data.awards.toMutableSet()
        if (schools.size >= 5) awards += Award.Explore
        if (complete) awards += Award.First
        val changed = previous?.consulted != item.consulted && (item.option?.change ?: 0.0) != 0.0
        val caps = data.caps.toMutableSet()
        val pose = when (verdict) {
            is Verdict.Above -> {
                if (verdict.points > 0) awards += Award.Above
                when {
                    verdict.points == 0.0 -> Pose.Near
                    !changed && verdict.points >= 10 && caps.add(item.id) -> Pose.Cap
                    else -> Pose.Jump
                }
            }
            is Verdict.Below -> if (verdict.points <= 1) Pose.Near else Pose.Idea
            else -> Pose.Idea
        }
        store(data.copy(recent = recent, lastID = last, schools = schools, awards = awards, caps = caps))
        return if (changed) Pose.Bell else pose
    }
}

object PointPlan {
    fun gain(index: Int, grades: List<Double>, weights: WeightSet, cutoff: Double): Double? {
        val factors = weights.pesos.ordered
        val average = Scores.weightedAverage(grades, factors) ?: return null
        val factor = factors.getOrNull(index)?.takeIf { it > 0 } ?: return null
        val required = maxOf(cutoff, weights.minimos?.enem ?: 0.0)
        val gap = (required - average) * factors.filterNotNull().sum() / factor
        val minimum = weights.minimos?.ordered?.get(index) ?: 0.0
        val gain = ceil(maxOf(gap, minimum - grades[index]) * 10 - 1e-8) / 10
        if (gain <= 0 || grades[index] + gain > 1000 + 1e-8) return null
        if (grades.indices.any { it != index && Scores.rounded2(grades[it]) < Scores.rounded2(weights.minimos?.ordered?.get(it) ?: 0.0) }) return null
        return gain
    }
}
