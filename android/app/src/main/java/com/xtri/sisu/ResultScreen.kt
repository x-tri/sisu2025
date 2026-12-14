package com.xtri.sisu

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun ResultScreen(code: Int, scores: Scores, onBack: () -> Unit) {
    var detail by remember { mutableStateOf<CourseDetail?>(null) }
    var failed by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }
    var editionId by remember { mutableStateOf<Int?>(null) }

    LaunchedEffect(code, attempt) {
        failed = false
        runCatching { Api.course(code) }
            .onSuccess { loaded ->
                detail = loaded
                editionId = loaded.cutScores.maxOfOrNull { it.id }
                Api.countSimulation(code)
            }
            .onFailure { failed = true }
    }

    val loaded = detail
    Screen(onBack = onBack, bottom = if (loaded != null) ({ PrimaryButton("Simular outro curso", onClick = onBack) }) else null) {
        when {
            loaded != null -> Content(code, loaded, scores, editionId) { editionId = it }
            failed -> Column(Modifier.padding(Space.l)) {
                LoadFailed("Ih, não consegui carregar este curso. Confere a internet e tenta de novo?") { attempt++ }
            }
            else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Loading() }
        }
    }
}

@Composable
private fun Content(code: Int, detail: CourseDetail, scores: Scores, editionId: Int?, onEdition: (Int?) -> Unit) {
    val course = detail.course
    val editions = detail.cutScores.sortedByDescending { it.id }
    val selected = editions.firstOrNull { it.id == editionId }
    val ampla = selected?.ampla
    // Weights change between editions, so a cut score is only compared with its own edition's.
    val weights = detail.weightsHistory?.firstOrNull {
        it.year == selected?.year && (it.semester ?: 1) == (selected?.semester ?: 1)
    }
    val average = scores.average(weights?.pesos?.ordered ?: emptyList())
    // Only the years with two selections need the semester to tell them apart.
    val label = { e: YearScores ->
        if (editions.count { it.year == e.year } > 1) "${e.year}/${e.semester ?: 1}" else e.year.toString()
    }
    val edition = selected?.let(label) ?: "–"
    val issues = average?.let { scores.belowMinimum(weights?.minimos, it) } ?: emptyList()
    val verdict = Verdict.of(average, ampla?.cut, issues)

    ScreenColumn(spacing = Space.l) {
        Column(verticalArrangement = Arrangement.spacedBy(Space.xs)) {
            Text(course.name, style = Type.screenTitle, color = Palette.ink, modifier = Modifier.semantics { heading() })
            Text(
                listOfNotNull(course.university, course.campus, course.city?.let { "$it-${course.state.orEmpty()}" }).joinToString(" · "),
                style = Type.subheadline,
                color = Palette.inkSoft,
            )
            Tags(listOf(course.schedule, course.degree), Modifier.padding(top = 2.dp))
        }

        VerdictCard(verdict, edition, average?.let(Format::score) ?: "–", ampla?.cut?.let(Format::score) ?: "–")

        FollowCourseButton(code)

        if (editions.size > 1) {
            ChipPicker("Edição do SISU", editions.map { it.id to label(it) }, editionId, onEdition)
        }

        if (weights != null) {
            Text("Como calculamos sua média", style = Type.headline, color = Palette.ink, modifier = Modifier.padding(top = Space.s))
            Column(Modifier.card(0.dp).padding(horizontal = Space.l)) {
                Scores.subjects.forEachIndexed { i, subject ->
                    // Some courses store 0,01 as a placeholder for "no minimum".
                    val minimum = weights.minimos?.ordered?.get(i)?.takeIf { it >= 1 }?.let { " · mín. ${Format.plain(it)}" }.orEmpty()
                    val weight = weights.pesos.ordered[i]?.let(Format::plain) ?: "–"
                    LabeledRow(subject, "${Format.plain(scores.values[i])} × peso $weight$minimum")
                    if (i < 4) HorizontalDivider(color = Palette.track)
                }
                weights.minimos?.enem?.takeIf { it >= 1 }?.let {
                    HorizontalDivider(color = Palette.track)
                    LabeledRow("Média mínima", Format.plain(it))
                }
            }
        }

        val modalities = selected?.modalities.orEmpty()
        if (modalities.isNotEmpty()) {
            Text("Todas as modalidades em $edition", style = Type.headline, color = Palette.ink, modifier = Modifier.padding(top = Space.s))
            Column(Modifier.card(0.dp).padding(horizontal = Space.l)) {
                modalities.forEachIndexed { i, modality ->
                    if (i > 0) HorizontalDivider(color = Palette.track)
                    Row(Modifier.padding(vertical = Space.m), horizontalArrangement = Arrangement.spacedBy(Space.m)) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(modality.modalityName, style = Type.subheadline, color = Palette.ink)
                            modality.vacancies?.let {
                                Text(if (it == 1) "1 vaga" else "$it vagas", style = Type.caption, color = Palette.inkSoft)
                            }
                        }
                        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(Space.xs)) {
                            Text(modality.cut?.let(Format::score) ?: "–", style = Type.headline.copy(fontFeatureSettings = "tnum"), color = Palette.ink)
                            // Under a minimum the student is out of every modality, so no green badge.
                            val cut = modality.cut
                            if (average != null && cut != null && issues.isEmpty()) DifferenceBadge(average - cut)
                        }
                    }
                }
            }
        }

        val partials = ampla?.partialScores?.filter { it.score > 0 }.orEmpty()
        if (partials.size > 1) {
            Text("Parciais da ampla concorrência", style = Type.headline, color = Palette.ink, modifier = Modifier.padding(top = Space.s))
            PartialsChart(partials, Modifier.card())
        }

        FootnoteText(
            "A nota de corte muda a cada edição: este resultado é uma simulação, não uma garantia de vaga. " +
                "Fonte: sisu.mec.gov.br, via XTRI. Valores ainda não verificados com o MEC.",
        )
    }
}

@Composable
private fun LabeledRow(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = Space.m), horizontalArrangement = Arrangement.spacedBy(Space.m)) {
        Text(label, style = Type.body, color = Palette.ink, modifier = Modifier.weight(1f))
        Text(value, style = Type.body.copy(fontFeatureSettings = "tnum"), color = Palette.inkSoft)
    }
}

/** The answer the student came for, in one glance: the verdict and the two numbers behind it. */
@Composable
fun VerdictCard(verdict: Verdict, edition: String, average: String, cutoff: String) {
    data class Look(val mood: Mood, val title: String, val text: String, val colors: List<Color>)
    val gray = listOf(Color(0xFF525252), Palette.ink)
    val look = when (verdict) {
        is Verdict.Above -> Look(Mood.Happy, "Você passaria!",
            "Sua média ficou ${Format.score(verdict.points)} acima do corte da ampla concorrência de $edition.",
            listOf(Palette.greenEdge, Palette.greenDeep))
        is Verdict.Below -> Look(Mood.Sad, "Ainda não deu",
            "Faltaram ${Format.score(verdict.points)} pontos para o corte da ampla concorrência de $edition. Bora simular outro curso?",
            listOf(Palette.redEdge, Palette.redDeep))
        is Verdict.BelowMinimum -> Look(Mood.Sad, "Abaixo da nota mínima",
            "Este curso exige uma nota mínima que você não atingiu em: ${verdict.subjects.joinToString(", ")}.",
            listOf(Palette.redEdge, Palette.redDeep))
        Verdict.NoCutoff -> Look(Mood.Thinking, "Sem nota de corte",
            "Não há nota de corte da ampla concorrência em $edition para comparar.", gray)
        Verdict.NoAverage -> Look(Mood.Thinking, "Sem pesos nesta edição",
            "Os pesos de $edition não estão disponíveis, então não dá para calcular sua média.", gray)
    }
    Column(
        Modifier
            .fillMaxWidth()
            .background(Brush.linearGradient(look.colors), RoundedCornerShape(Radius.hero))
            .padding(Space.xl),
        verticalArrangement = Arrangement.spacedBy(Space.l),
    ) {
        Row(Modifier.semantics(mergeDescendants = true) {}, horizontalArrangement = Arrangement.spacedBy(Space.m)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.xs)) {
                Text(look.title, style = Type.display, color = Color.White)
                Text(look.text, style = Type.subheadline, color = Color.White)
            }
            MascotFace(80.dp, look.mood, Color.White.copy(alpha = 0.2f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Space.s)) {
            Figure(average, "Sua média", Modifier.weight(1f))
            Figure(cutoff, "Corte $edition", Modifier.weight(1f))
        }
    }
}

@Composable
private fun Figure(value: String, label: String, modifier: Modifier) {
    Column(
        modifier
            .background(Color.White.copy(alpha = 0.16f), RoundedCornerShape(Radius.control))
            .padding(vertical = Space.m)
            .semantics(mergeDescendants = true) {},
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Text(value, style = Type.figure, color = Color.White)
        Text(label, style = Type.caption.copy(fontWeight = FontWeight.Medium), color = Color.White)
    }
}

/** The daily partial cut scores, as a line with each value over its point. */
@Composable
private fun PartialsChart(partials: List<PartialScore>, modifier: Modifier) {
    val measurer = rememberTextMeasurer()
    val description = partials.joinToString("; ") { "Dia ${it.day}: ${Format.score(it.score)}" }
    Canvas(modifier.height(180.dp).semantics { contentDescription = "Parciais: $description" }) {
        val min = partials.minOf { it.score }
        val max = partials.maxOf { it.score }
        val span = (max - min).takeIf { it > 0 } ?: 1.0
        val side = 24.dp.toPx()
        val top = 22.dp.toPx()
        val bottom = size.height - 20.dp.toPx()
        val step = (size.width - 2 * side) / (partials.size - 1)
        val points = partials.mapIndexed { i, p ->
            Offset(side + i * step, (bottom - (p.score - min) / span * (bottom - top)).toFloat())
        }
        for (i in 1 until points.size) {
            drawLine(Palette.accent, points[i - 1], points[i], strokeWidth = 3.dp.toPx())
        }
        points.forEachIndexed { i, point ->
            drawCircle(Palette.accent, 5.dp.toPx(), point)
            drawCircle(Color.White, 5.dp.toPx(), point, style = Stroke(2.dp.toPx()))
            val value = measurer.measure(Format.score(partials[i].score), Type.caption2.copy(fontWeight = FontWeight.Bold, color = Palette.ink))
            drawText(value, topLeft = Offset(point.x - value.size.width / 2, point.y - value.size.height - 6.dp.toPx()))
            val day = measurer.measure("Dia ${partials[i].day}", Type.caption2.copy(color = Palette.inkSoft, fontSize = 10.sp))
            drawText(day, topLeft = Offset(point.x - day.size.width / 2, size.height - day.size.height))
        }
    }
}

/** On a result: get a push whenever this course's cut score changes. */
@Composable
fun FollowCourseButton(code: Int) {
    val withNotifications = rememberWithNotifications()
    val haptics = LocalHapticFeedback.current
    var full by remember { mutableStateOf(false) }
    val following = Push.isFollowing(code)
    SoftButton(
        if (following) "Acompanhando este curso" else "Avisar quando o corte mudar",
        icon = {
            Icon(if (following) Icons.Filled.Notifications else Icons.Outlined.Notifications, contentDescription = null, tint = Palette.accentEdge)
        },
    ) {
        if (following) {
            Push.toggle(code)
        } else {
            withNotifications {
                if (Push.toggle(code)) haptics.performHapticFeedback(HapticFeedbackType.Confirm) else full = true
            }
        }
    }
    if (full) {
        AlertDialog(
            onDismissRequest = { full = false },
            title = { Text("Limite de cursos") },
            text = { Text("Dá para acompanhar até ${Push.MAX_COURSES} cursos. Deixe de acompanhar algum para seguir este.") },
            confirmButton = { TextButton({ full = false }) { Text("OK") } },
        )
    }
}
