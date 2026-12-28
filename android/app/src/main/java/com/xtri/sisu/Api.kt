package com.xtri.sisu

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonNamingStrategy
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.UUID

// The app reads the same Next.js API as xtrisisu.com, so all Supabase access and
// reference logic stay on the server (as in ios/XTRISISU/API.swift).
object Api {
    const val BASE = "https://xtrisisu.com/api"
    const val PRIVACY_POLICY = "https://xtrisisu.com/politica-de-privacidade"

    @OptIn(kotlinx.serialization.ExperimentalSerializationApi::class)
    val json = Json {
        ignoreUnknownKeys = true
        namingStrategy = JsonNamingStrategy.SnakeCase
        coerceInputValues = true
        explicitNulls = false
    }

    /** /api/stats is camelCase; the course endpoints mix camelCase and snake_case. */
    val statsJson = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
        explicitNulls = false
    }

    suspend fun inbox() = json.decodeFromString<Feed>(fetch("push/inbox"))

    private suspend fun fetch(path: String, query: List<Pair<String, String>> = emptyList()): String =
        withContext(Dispatchers.IO) {
            val q = if (query.isEmpty()) "" else "?" + query.joinToString("&") { (k, v) ->
                "$k=${URLEncoder.encode(v, "UTF-8")}"
            }
            val connection = URL("$BASE/$path$q").openConnection() as HttpURLConnection
            connection.connectTimeout = 20_000
            connection.readTimeout = 20_000
            try {
                if (connection.responseCode !in 200..299) throw IOException("HTTP ${connection.responseCode}")
                connection.inputStream.bufferedReader().use { it.readText() }
            } finally {
                connection.disconnect()
            }
        }

    /** POSTs a JSON body and returns the status code. */
    suspend fun post(path: String, body: String): Int = withContext(Dispatchers.IO) {
        val connection = URL("$BASE/$path").openConnection() as HttpURLConnection
        connection.requestMethod = "POST"
        connection.doOutput = true
        connection.connectTimeout = 20_000
        connection.readTimeout = 20_000
        connection.setRequestProperty("Content-Type", "application/json")
        try {
            connection.outputStream.use { it.write(body.toByteArray()) }
            connection.responseCode
        } finally {
            connection.disconnect()
        }
    }

    suspend fun search(text: String, state: String): List<CourseSummary> {
        // shortcut: first 50 results only, add paging if students ask for more.
        val query = buildList {
            add("limit" to "50")
            if (text.length >= 2) add("q" to text)
            if (state.isNotEmpty()) add("state" to state)
        }
        return json.decodeFromString<SearchResponse>(fetch("courses", query)).courses
    }

    suspend fun states(): List<String> = json.decodeFromString(fetch("filters", listOf("type" to "states")))

    suspend fun course(code: Int): CourseDetail = json.decodeFromString(fetch("courses/$code"))

    suspend fun stats(): DashboardStats = statsJson.decodeFromString(fetch("stats"))

    /** One id per launch, never stored: it only tells one student's simulations from another's. */
    val session: String = UUID.randomUUID().toString().lowercase()

    /**
     * Counts one simulation of a course for the "em alta" ranking. Only the course goes: no scores,
     * no result. Fire and forget, because a lost count must never get in the student's way.
     */
    suspend fun countSimulation(code: Int) {
        if (BuildConfig.DEBUG) return  // test taps are not students
        val body = buildJsonObject {
            put("session_id", session)
            put("event", "result_view")
            put("path", "/app/android")
            put("course_code", code)
        }
        runCatching { post("events", body.toString()) }
    }
}

// MARK: /api/courses

@Serializable
data class SearchResponse(val courses: List<CourseSummary> = emptyList())

@Serializable
data class CourseSummary(
    val id: Int,
    val code: Int,
    val name: String,
    val university: String? = null,
    val campus: String? = null,
    val city: String? = null,
    val state: String? = null,
    val degree: String? = null,
    val schedule: String? = null,
    val universityAcronym: String? = null,
    val weights: SearchWeights? = null,
    val reference: Reference? = null,
)

@Serializable
data class SearchWeights(
    val pesoRed: Double? = null,
    val pesoLing: Double? = null,
    val pesoCh: Double? = null,
    val pesoCn: Double? = null,
    val pesoMat: Double? = null,
) {
    /** Same order as `Scores.values`. */
    val ordered get() = listOf(pesoRed, pesoLing, pesoCh, pesoCn, pesoMat)
}

@Serializable
data class Reference(val edition: Int, val cutoff: Double? = null, val minimums: SubjectValues? = null)

// MARK: /api/stats

/** The home dashboard: what students simulated, then the SISU's rankings in ampla concorrência. */
@Serializable
data class DashboardStats(
    /** Missing while too few students simulated. */
    val trending: Trending? = null,
    val totals: Totals,
    val mostChosen: Courses,
    val mostDisputed: Offers,
    val highestCutoffs: Offers,
) {
    @Serializable
    data class Trending(
        val days: Int,
        val previousDays: Int? = null,
        val students: Int,
        val simulations: Int,
        val approvalProbability: Double? = null,
        val passRate: Double? = null,
        val verdicts: Int? = null,
        val courses: List<Course> = emptyList(),
    ) {
        /** [share] is the part of the students who simulated this course, from 0 to 1. */
        @Serializable
        data class Course(
            val name: String,
            val students: Int,
            val share: Double,
            val previousStudents: Int? = null,
            val delta: Int? = null,
        )

        val approval: Double? get() = approvalProbability ?: passRate
        val comparisonDays: Int get() = previousDays ?: days
        val hasComparison: Boolean get() = previousDays != null || courses.any { it.delta != null }
    }

    @Serializable
    data class Totals(
        val courses: Int,
        val institutions: Int,
        val states: Int,
        val applications: Int,
        val edition: Int? = null,
    )

    /** Every offer with the same course name, summed. */
    @Serializable
    data class Course(val name: String, val applicants: Int, val offers: Int)

    @Serializable
    data class Offer(
        val code: Int,
        val name: String,
        val universityAcronym: String? = null,
        val state: String? = null,
        val vacancies: Int? = null,
        val applicants: Int? = null,
        val cutoff: Double? = null,
    )

    @Serializable
    data class Courses(val edition: Int? = null, val courses: List<Course> = emptyList())

    @Serializable
    data class Offers(val edition: Int? = null, val offers: List<Offer> = emptyList())
}

// MARK: /api/courses/[code]

@Serializable
data class CourseDetail(
    val course: CourseInfo,
    val weightsHistory: List<WeightSet>? = null,
    val cutScores: List<YearScores> = emptyList(),
)

@Serializable
data class CourseInfo(
    val name: String,
    val university: String? = null,
    val campus: String? = null,
    val city: String? = null,
    val state: String? = null,
    val degree: String? = null,
    val schedule: String? = null,
)

@Serializable
data class WeightSet(
    val year: Int,
    val semester: Int? = null,
    val pesos: SubjectValues,
    val minimos: SubjectValues? = null,
)

@Serializable
data class SubjectValues(
    val redacao: Double? = null,
    val linguagens: Double? = null,
    val humanas: Double? = null,
    val natureza: Double? = null,
    val matematica: Double? = null,
    val enem: Double? = null,
) {
    /** Same order as `Scores.values`. */
    val ordered get() = listOf(redacao, linguagens, humanas, natureza, matematica)
}

/** One SISU edition: a year and, for the years with two selections, a semester. */
@Serializable
data class YearScores(val year: Int, val semester: Int? = null, val modalities: List<Modality> = emptyList()) {
    /** Sorts newest first: 2023/2 is 20232, 2023/1 is 20231. */
    val id get() = year * 10 + (semester ?: 1)

    /** 41 is the SISU id of ampla concorrência; quota names can also contain "ampla". */
    val ampla get() = modalities.firstOrNull { it.modalityCode == 41 }
}

@Serializable
data class CutReference(
    val edition: Int? = null, val semester: Int? = null, val cutoff: Double? = null,
    val referenceType: String? = null, val partialScores: List<PartialScore>? = null,
)

@Serializable
data class Modality(
    val modalityCode: Int? = null,
    val modalityName: String,
    val cutScore: Double? = null,
    val vacancies: Int? = null,
    val partialScores: List<PartialScore>? = null,
    val reference: CutReference? = null,
) {
    val partials get() = partialScores.orEmpty().filter { it.score > 0 }
        .ifEmpty { reference?.partialScores.orEmpty().filter { it.score > 0 } }.sortedBy { it.day.toIntOrNull() ?: 0 }
    val effectiveCut get() = partials.lastOrNull()?.score?.takeIf { reference?.referenceType == "partial" } ?: cut ?: reference?.cutoff?.takeIf { it > 0 } ?: partials.lastOrNull()?.score
    val kind get() = when (reference?.referenceType) {
        "partial" -> "Corte parcial"
        "final" -> "Nota definitiva"
        "historical" -> "Corte histórico"
        else -> if (cut == null && effectiveCut != null) "Corte parcial" else "Corte"
    }
    val shortName get() = when (modalityCode) {
        41 -> "Ampla concorrência"
        686 -> "L1 · EP + renda"
        682 -> "L2 · EP + renda + PPI"
        687 -> "L5 · EP"
        683 -> "L6 · EP + PPI"
        685 -> "L9 · EP + renda + PcD"
        684 -> "L13 · EP + PcD"
        689 -> "Quilombola · EP + renda"
        else -> modalityName
    }
    /** The stored cut score, or null when it is zero: the database uses 0 for "no data". */
    val cut get() = cutScore?.takeIf { it > 0 }
}

@Serializable
data class PartialScore(
    // The API sends `day` as a string today, but its contract allows a number.
    @Serializable(with = StringOrNumber::class) val day: String,
    val score: Double,
)

object StringOrNumber : KSerializer<String> {
    override val descriptor = PrimitiveSerialDescriptor("StringOrNumber", PrimitiveKind.STRING)
    override fun serialize(encoder: Encoder, value: String) = encoder.encodeString(value)
    override fun deserialize(decoder: Decoder): String {
        val element = (decoder as? JsonDecoder)?.decodeJsonElement() ?: return decoder.decodeString()
        return element.jsonPrimitive.content
    }
}
