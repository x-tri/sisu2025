package com.xtri.sisu

import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material3.IconButton
import androidx.compose.runtime.key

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
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal data class InitialModalityIntent(
    val code: Int?,
    val family: ModalityFamily?,
    val label: String?,
)

internal fun resolveInitialModalityIntent(
    selected: YearScores?,
    detail: CourseDetail,
    previous: Simulation?,
    alertMode: Int?,
): InitialModalityIntent {
    val initialCode = alertMode ?: previous?.selected ?: selected?.initialModality?.modalityCode
        ?: return InitialModalityIntent(code = null, family = null, label = null)
    val initialObject = selected?.modalities?.firstOrNull { it.modalityCode == initialCode }
        ?: detail.cutScores.flatMap { it.modalities }.firstOrNull { it.modalityCode == initialCode }
    val savedOption = previous?.options?.firstOrNull { it.code == initialCode }
    val family = initialObject?.family
        ?: modalityFamily(initialCode, savedOption?.name.orEmpty())
    val label = initialObject?.shortName
        ?: savedOption?.name?.takeIf { it.isNotBlank() }
        ?: modalityShortName(initialCode, "")
    return InitialModalityIntent(code = initialCode, family = family, label = label)
}

internal data class ResultAlertState(
    val alertMismatch: Boolean,
    val missingFamily: Boolean,
)

internal fun evaluateResultAlertState(
    manual: Boolean,
    alertMode: Int?,
    alertEdition: Int?,
    editionId: Int?,
    selectedEdition: YearScores?,
    modality: Modality?,
    hasPickableOptions: Boolean,
): ResultAlertState {
    val alertMismatch = !manual && alertMode != null && (alertEdition != editionId || modality?.modalityCode != alertMode)
    val missingFamily = !alertMismatch && selectedEdition != null && modality == null && hasPickableOptions
    return ResultAlertState(alertMismatch = alertMismatch, missingFamily = missingFamily)
}

@Composable
fun ResultScreen(code: Int, scores: Scores, onBack: () -> Unit, alertMode: Int?, alertEdition: Int?, onAnother: () -> Unit) {
    val shelf = LocalShelf.current
    var detail by remember { mutableStateOf<CourseDetail?>(null) }
    var failed by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }
    var editionId by remember { mutableStateOf<Int?>(null) }

    LaunchedEffect(code, attempt) {
        failed = false
        runCatching { Api.course(code) }
            .onSuccess { loaded ->
                detail = loaded
                val saved = shelf.data.recent.firstOrNull { it.id == code }
                editionId = loaded.cutScores.firstOrNull { it.id == (alertEdition ?: saved?.edition) }?.id ?: loaded.cutScores.maxOfOrNull { it.id }
                Api.countSimulation(code)
            }
            .onFailure { failed = true }
    }

    val loaded = detail
    Screen(onBack = onBack, bottom = if (loaded != null) ({ PrimaryButton("Simular outro curso", onClick = onAnother) }) else null) {
        when {
            loaded != null -> Content(code, loaded, scores, editionId, alertMode, alertEdition) { editionId = it }
            failed -> Column(Modifier.padding(Space.l)) {
                LoadFailed("Ih, não consegui carregar este curso. Confere a internet e tenta de novo?") { attempt++ }
            }
            else -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Reaction(Pose.Wait, Modifier.size(154.dp)) }
        }
    }
}

@Composable
private fun Content(code: Int, detail: CourseDetail, scores: Scores, editionId: Int?, alertMode: Int?, alertEdition: Int?, onEdition: (Int?) -> Unit) {
    val course = detail.course
    val editions = detail.cutScores.sortedByDescending { it.id }
    val selected = editions.firstOrNull { it.id == editionId }
    val shelf = LocalShelf.current
    val fx = LocalEffects.current
    val consulted = remember(detail) { System.currentTimeMillis() }
    val previous = remember(code) { shelf.data.recent.firstOrNull { it.id == code } }
    val initialIntent = remember(code, detail, alertMode) {
        resolveInitialModalityIntent(selected, detail, previous, alertMode)
    }
    var preferred by remember(code, alertMode) { mutableStateOf(initialIntent.code) }
    var preferredFamily by remember(code, alertMode) { mutableStateOf(initialIntent.family) }
    var preferredLabel by remember(code, alertMode) { mutableStateOf(initialIntent.label) }
    var manual by remember(code, alertMode) { mutableStateOf(false) }
    val modalities = remember(selected) { selected?.orderedModalities.orEmpty() }
    val options = modalities.filter { it.modalityCode != null }
    val modality = remember(selected, preferred, preferredFamily, manual, alertMode) {
        if (!manual && alertMode != null) {
            selected?.modalities?.firstOrNull { it.modalityCode == alertMode }
        } else {
            selected?.resolve(preferred, preferredFamily)
        }
    }
    var pose by remember { mutableStateOf(Pose.Wait) }
    var showHeart by remember(code, editionId, modality) { mutableStateOf(false) }
    LaunchedEffect(showHeart) {
        if (showHeart) { kotlinx.coroutines.delay(1750); showHeart = false }
    }
    var showPlan by remember { mutableStateOf(false) }
    var comparing by remember { mutableStateOf(false) }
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
    val cutoff = modality?.effectiveCut
    val verdict = Verdict.of(average, cutoff, issues)
    val item = remember(editionId, modality, consulted) {
        val selectedEdition = selected
        val chosen = modality
        if (selectedEdition != null && chosen != null && chosen.modalityCode != null) {
            Simulation.make(code, course, selectedEdition, chosen.modalityCode, weights, consulted, previous)
        } else null
    }
    LaunchedEffect(item) {
        if (item != null) {
            pose = shelf.record(item, course.university, scores.complete, verdict)
            fx.play(pose.cue)
        } else {
            pose = Pose.Idea
            showPlan = false
        }
    }
    if (showPlan && item != null && weights != null && cutoff != null) {
        PlannerView(item, scores, weights, cutoff) { showPlan = false }
    }
    if (comparing) ComparisonView(scores) { comparing = false }

    ScreenColumn(spacing = Space.l) {
        val (alertMismatch, missingFamily) = evaluateResultAlertState(
            manual = manual,
            alertMode = alertMode,
            alertEdition = alertEdition,
            editionId = editionId,
            selectedEdition = selected,
            modality = modality,
            hasPickableOptions = options.isNotEmpty(),
        )
        Column(verticalArrangement = Arrangement.spacedBy(Space.xs)) {
            if (alertMismatch) {
                Text("Edição ou modalidade diferente do aviso. Confira a opção exibida abaixo.", style = Type.subheadline, color = Palette.accentEdge)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(course.name, style = Type.screenTitle, color = Palette.ink, modifier = Modifier.weight(1f).semantics { heading() })
                if (item != null || previous != null) {
                    val favorite = code in shelf.data.favorites
                    IconButton({
                        shelf.toggle(code)
                        showHeart = !favorite
                        fx.play(if (favorite) Cue.Tap else Cue.Complete)
                    }) {
                        Icon(if (favorite) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                            if (favorite) "Remover dos favoritos" else "Salvar nos favoritos", tint = Palette.accentEdge)
                    }
                }
            }
            Text(
                listOfNotNull(course.university, course.campus, course.city?.let { "$it-${course.state.orEmpty()}" }).joinToString(" · "),
                style = Type.subheadline,
                color = Palette.inkSoft,
            )
            Tags(listOf(course.schedule, course.degree), Modifier.padding(top = 2.dp))
        }

        if (options.size > 1 || (modality == null && options.isNotEmpty())) {
            Text("Modalidade de concorrência", style = Type.subheadline, color = Palette.inkSoft)
            ChipPicker(
                label = "Modalidade de concorrência",
                options = options.map { it.modalityCode to it.shortName },
                selection = modality?.modalityCode,
                wrap = true,
            ) { value ->
                options.firstOrNull { it.modalityCode == value }?.let { chosen ->
                    preferred = chosen.modalityCode
                    preferredFamily = chosen.family
                    preferredLabel = chosen.shortName
                    manual = true
                }
            }
            if (missingFamily) {
                Text(
                    "${preferredLabel ?: "A modalidade escolhida"} não está disponível em $edition. Escolha outra modalidade ou volte para uma edição compatível.",
                    style = Type.subheadline,
                    color = Palette.accentEdge,
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                )
            }
        } else if (selected != null && options.isEmpty()) {
            Text("Modalidade de concorrência", style = Type.subheadline, color = Palette.inkSoft)
            Text(
                "Não há modalidades com código oficial disponível nesta edição.",
                style = Type.subheadline,
                color = Palette.accentEdge,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
        if (modality != null) {
            key(editionId, modality.modalityCode) {
                VerdictCard(verdict, edition, average?.let(Format::score) ?: "–", cutoff?.let(Format::score) ?: "–",
                    modality.shortName, scores.complete, if (showHeart) Pose.Love else pose)
            }
            FootnoteText("${modality.kind} · $edition · ${modality.modalityName}")
        }
        if (pose == Pose.Bell) FootnoteText("O corte mudou desde a última consulta.")
        if (average != null && cutoff != null && weights != null) SoftButton("Planejar meus pontos") { showPlan = true }
        if (scores.complete && shelf.data.recent.size >= 2) SoftButton("Comparar opções") { comparing = true }
        modality?.modalityCode?.let { FollowCourseButton(code, it, modality.shortName) }

        if (editions.size > 1) {
            ChipPicker(
                label = "Edição do SISU",
                options = editions.map { it.id to label(it) },
                selection = editionId,
                wrap = true,
            ) { targetId ->
                val target = editions.firstOrNull { it.id == targetId } ?: return@ChipPicker
                target.resolve(preferred, preferredFamily)?.let {
                    preferred = it.modalityCode
                    preferredFamily = it.family
                    preferredLabel = it.shortName
                }
                manual = true
                onEdition(targetId)
            }
        }

        if (weights != null) {
            Text("Como calculamos sua média", style = Type.headline, color = Palette.ink, modifier = Modifier.padding(top = Space.s))
            Column(Modifier.card(0.dp).padding(horizontal = Space.l)) {
                Scores.subjects.forEachIndexed { i, subject ->
                    // Some courses store 0,01 as a placeholder for "no minimum".
                    val minimum = weights.minimos?.ordered?.get(i)?.takeIf { it >= 1 }?.let { " · mín. ${Format.plain(it)}" }.orEmpty()
                    val weight = weights.pesos.ordered[i]?.let(Format::plain) ?: "–"
                    LabeledRow(subject, "${if (scores.filled[i]) Format.score(scores.values[i]) else "–"} × peso $weight$minimum")
                    if (i < 4) HorizontalDivider(color = Palette.track)
                }
                weights.minimos?.enem?.takeIf { it >= 1 }?.let {
                    HorizontalDivider(color = Palette.track)
                    LabeledRow("Média mínima", Format.plain(it))
                }
            }
        }

        if (modalities.isNotEmpty()) {
            Text("Todas as modalidades em $edition", style = Type.headline, color = Palette.ink, modifier = Modifier.padding(top = Space.s))
            Column(Modifier.card(0.dp).padding(horizontal = Space.l)) {
                modalities.forEachIndexed { i, row ->
                    if (i > 0) HorizontalDivider(color = Palette.track)
                    Row(Modifier.padding(vertical = Space.m), horizontalArrangement = Arrangement.spacedBy(Space.m)) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                row.shortName,
                                style = Type.subheadline.copy(fontWeight = FontWeight.SemiBold),
                                color = Palette.ink,
                            )
                            if (row.showsOfficialName) {
                                Text(
                                    row.modalityName,
                                    style = Type.footnote,
                                    color = Palette.inkSoft,
                                )
                            }
                            row.vacancies?.let {
                                Text(if (it == 1) "1 vaga" else "$it vagas", style = Type.caption, color = Palette.inkSoft)
                            }
                            if (
                                row.modalityCode != null &&
                                row.modalityCode == modality?.modalityCode
                            ) {
                                Text(
                                    "Sua modalidade",
                                    style = Type.caption,
                                    color = Palette.accentEdge,
                                )
                            }
                        }
                        Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(Space.xs)) {
                            Text(row.effectiveCut?.let(Format::score) ?: "–", style = Type.headline.copy(fontFeatureSettings = "tnum"), color = Palette.ink)
                            // Under a minimum the student is out of every modality, so no green badge.
                            val cut = row.effectiveCut
                            if (average != null && cut != null && issues.isEmpty()) DifferenceBadge(Scores.difference(average, cut))
                        }
                    }
                }
            }
        }

        if (modality != null) key(editionId, preferred) { CutHistory(modality, average) }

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
fun VerdictCard(verdict: Verdict, edition: String, average: String, cutoff: String, modality: String, complete: Boolean, pose: Pose) {
    data class Look(val mood: Mood, val title: String, val text: String, val colors: List<Color>)
    val gray = listOf(Color(0xFF525252), Palette.ink)
    val look = when (verdict) {
        is Verdict.Above -> if (verdict.points == 0.0) Look(Mood.Ok, "Na nota de corte", "Sua média igualou o corte de $modality em $edition.", gray)
        else Look(Mood.Happy, "Acima do corte!",
            "Sua média ficou ${Format.gap(verdict.points)} acima do corte de $modality em $edition.",
            listOf(Palette.greenEdge, Palette.greenDeep))
        is Verdict.Below -> Look(Mood.Sad, if (verdict.points <= 1) "Por pouco!" else "Abaixo do corte",
            "Sua média ficou ${Format.gap(verdict.points)} abaixo do corte de $modality em $edition.",
            listOf(Palette.navySoft, Palette.navy))
        is Verdict.BelowMinimum -> Look(Mood.Sad, "Abaixo da nota mínima",
            "Este curso exige uma nota mínima que você não atingiu em: ${verdict.subjects.joinToString(", ")}.",
            listOf(Palette.navySoft, Palette.navy))
        Verdict.NoCutoff -> Look(Mood.Thinking, "Sem nota de corte",
            "Não há nota de corte de $modality em $edition para comparar.", gray)
        Verdict.NoAverage -> if (!complete) Look(Mood.Thinking, "Faltam suas notas", "Preencha as cinco notas do ENEM para comparar sua média.", gray) else Look(Mood.Thinking, "Sem pesos nesta edição",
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
            Reaction(pose, Modifier.size(84.dp))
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

/** On a result: get a push whenever this course's cut score changes. */
@Composable
fun FollowCourseButton(code: Int, mode: Int, label: String) {
    val withNotifications = rememberWithNotifications()
    val shelf = LocalShelf.current
    val fx = LocalEffects.current
    var full by remember { mutableStateOf(false) }
    val following = Push.isFollowing(code) && Push.mode(code) == mode
    val switching = Push.isFollowing(code) && !following
    if (!following && mode != 41 && !Inbox.supportsModes) {
        Text("Aguardando conexão com o serviço de modalidades.", style = Type.footnote, color = Palette.inkSoft)
        return
    }
    SoftButton(
        if (following) "Parar de acompanhar" else if (switching) "Trocar modalidade do aviso" else "Avisar quando o corte mudar",
        icon = {
            Icon(if (following) Icons.Filled.Notifications else Icons.Outlined.Notifications, contentDescription = null, tint = Palette.accentEdge)
        },
    ) {
        if (following) {
            Push.toggle(code, mode)
        } else {
            withNotifications {
                if (Push.toggle(code, mode)) { shelf.unlock(Award.Follow); fx.play(Cue.Bell) } else full = true
            }
        }
    }
    Text("$label · Uma modalidade por curso na edição ativa. Ao ativar, você compartilha os códigos do curso e da modalidade com a XTRI, sem enviar suas notas.",
        style = Type.footnote, color = Palette.inkSoft)
    if (full) {
        AlertDialog(
            onDismissRequest = { full = false },
            title = { Text("Limite de cursos") },
            text = { Text("Dá para acompanhar até ${Push.MAX_COURSES} cursos. Deixe de acompanhar algum para seguir este.") },
            confirmButton = { TextButton({ full = false }) { Text("OK") } },
        )
    }
}
