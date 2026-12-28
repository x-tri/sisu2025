package com.xtri.sisu

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import java.text.DateFormat
import java.util.Date
import kotlin.math.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun StrategySheet(title: String, close: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val fx = LocalEffects.current
    ModalBottomSheet(onDismissRequest = close, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Palette.background, contentColor = Palette.ink) {
        Row(Modifier.fillMaxWidth().padding(horizontal = Space.l), verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = Type.screenTitle, modifier = Modifier.weight(1f))
            IconButton({ fx.play(Cue.Tap); close() }) { Icon(Icons.Default.Close, "Fechar") }
        }
        Column(Modifier.fillMaxWidth().padding(Space.l), verticalArrangement = Arrangement.spacedBy(Space.m), content = content)
    }
}

@Composable
private fun Summary(item: Simulation, scores: Scores) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Space.xs)) {
        Text(item.title, style = Type.headline, color = Palette.ink)
        Text(item.school, style = Type.subheadline, color = Palette.inkSoft)
        Text("${item.option?.name ?: "Sem modalidade"} · ${item.editionName}", style = Type.footnote, color = Palette.ink)
        val average = item.average(scores)?.let(Format::score) ?: "–"
        val cut = item.option?.cut?.let(Format::score) ?: "–"
        Text("Média $average  ·  ${item.option?.kind ?: "Corte"} $cut", style = Type.subheadline, color = Palette.ink)
        Text(item.result(scores), style = Type.headline, color = Palette.navy)
        item.option?.change?.takeIf { it != 0.0 }?.let {
            Text("${if (it > 0) "Subiu" else "Caiu"} ${Format.gap(abs(it))} desde a consulta anterior", style = Type.footnote, color = Palette.ink)
        }
        val date = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT, java.util.Locale.forLanguageTag("pt-BR")).format(Date(item.consulted))
        Text("Consulta: $date", style = Type.caption, color = Palette.inkSoft)
    }
}

@Composable
fun PersonalHome(scores: Scores, open: (Int) -> Unit, simulate: () -> Unit) {
    val shelf = LocalShelf.current
    val data = shelf.data
    val fx = LocalEffects.current
    var comparing by remember { mutableStateOf(false) }
    data.recent.firstOrNull { it.id == data.lastID }?.let { last ->
        Column(Modifier.card(), verticalArrangement = Arrangement.spacedBy(Space.m)) {
            Text("Última simulação", style = Type.headline, color = Palette.accentEdge)
            Summary(last, scores)
            SoftButton("Continuar simulação") { if (scores.complete) open(last.id) else simulate() }
            if (data.recent.size > 1) SoftButton("Comparar opções") { comparing = true }
            else FootnoteText("Simule outro curso para comparar as duas opções.")
        }
    }
    if (data.favorites.isNotEmpty()) {
        Column(Modifier.card(), verticalArrangement = Arrangement.spacedBy(Space.m)) {
            Text("Meus favoritos", style = Type.headline, color = Palette.accentEdge)
            data.recent.filter { it.id in data.favorites }.forEach { item ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f).rowButton { open(item.id) }) { Summary(item, scores) }
                    IconButton({ fx.play(Cue.Tap); shelf.toggle(item.id) }) {
                        Icon(Icons.Default.Favorite, "Remover ${item.title} de ${item.school} dos favoritos", tint = Palette.accentEdge)
                    }
                }
            }
        }
    }
    if (comparing) ComparisonView(scores) { comparing = false }
}

@Composable
private fun ComparisonMenu(title: String, label: String, choices: List<String>, selected: Int,
                           course: Boolean = false, choose: (Int) -> Unit) {
    val fx = LocalEffects.current
    var expanded by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).rowButton { expanded = true }
            .semantics { contentDescription = label }, verticalAlignment = Alignment.CenterVertically) {
            Text(title, Modifier.weight(1f), color = Palette.navy, style = if (course) Type.headline else Type.subheadline)
            Icon(Icons.Default.UnfoldMore, null, tint = Palette.accentEdge)
        }
        DropdownMenu(expanded, { expanded = false }) {
            choices.forEachIndexed { i, text ->
                DropdownMenuItem(text = { Text(text) }, trailingIcon = {
                    if (i == selected) Icon(Icons.Default.Check, "Selecionado", tint = Palette.navy)
                }, onClick = { fx.play(Cue.Select); choose(i); expanded = false })
            }
        }
    }
}

@Composable
fun ComparisonView(scores: Scores, close: () -> Unit) {
    val shelf = LocalShelf.current
    val records = shelf.data.recent
    if (records.size < 2) return
    val fx = LocalEffects.current
    val pair = remember { mutableStateListOf(0, 1) }
    val choices = remember { mutableStateMapOf<Int, Int?>() }
    val celebrate = remember { Award.Strategy !in shelf.data.awards }
    LaunchedEffect(Unit) { if (celebrate) { shelf.unlock(Award.Strategy); fx.play(Cue.Points) } }
    StrategySheet("Comparar opções", close) {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Space.m)) {
            if (celebrate) Row(verticalAlignment = Alignment.CenterVertically) {
                Reaction(Pose.Near, Modifier.size(64.dp)); Text("Conquista: Estrategista", style = Type.headline)
            }
            SoftButton("Inverter opções") { pair.reverse() }
            if (records[pair[0]].edition != records[pair[1]].edition) {
                FootnoteText("Edições diferentes: cada média usa os pesos da edição indicada.")
            }
            for (slot in 0..1) {
                val item = records[pair[slot]]
                val option = item.options.firstOrNull { it.code == (choices[item.id] ?: item.selected) }
                Column(Modifier.card(), verticalArrangement = Arrangement.spacedBy(Space.s)) {
                    Row(Modifier.fillMaxWidth()) {
                        Text("${slot + 1}ª opção", style = Type.footnote, color = Palette.accentEdge, modifier = Modifier.weight(1f))
                        Text("SISU ${item.editionName}", style = Type.footnote, color = Palette.inkSoft)
                    }
                    val available = records.indices.filter { it != pair[1 - slot] }
                    if (available.size > 1) {
                        ComparisonMenu(item.title, "Trocar curso da ${slot + 1}ª opção", available.map { i ->
                            val row = records[i]
                            "${row.title} · ${row.school} · ${row.editionName}"
                        }, available.indexOf(pair[slot]), true) { pair[slot] = available[it] }
                    } else Text(item.title, style = Type.headline)
                    Text(item.school, style = Type.subheadline, color = Palette.inkSoft)
                    HorizontalDivider()
                    val options = item.options.filter { it.code != null }
                    if (options.size > 1) {
                        ComparisonMenu(option?.name ?: "Modalidade", "Modalidade da ${slot + 1}ª opção",
                            options.map { it.name }, options.indexOfFirst { it == option }) { choices[item.id] = options[it].code }
                    } else Text(option?.name ?: "Sem modalidade", style = Type.subheadline)
                    HorizontalDivider()
                    Row(Modifier.fillMaxWidth()) {
                        Text("Sua média", Modifier.weight(1f), style = Type.body)
                        Text(item.average(scores)?.let(Format::score) ?: "–", style = Type.body)
                    }
                    Row(Modifier.fillMaxWidth()) {
                        Text(option?.kind ?: "Corte", Modifier.weight(1f), style = Type.body)
                        Text(option?.cut?.let(Format::score) ?: "–", style = Type.body)
                    }
                    Text(item.result(scores, option), style = Type.headline, color = Palette.navy)
                }
            }
            FootnoteText("Comparação das últimas consultas. Abra cada curso novamente para atualizar o corte. Isso não altera suas inscrições no SISU.")
        }
    }
}

@Composable
fun PlannerView(item: Simulation, scores: Scores, weights: WeightSet, cutoff: Double, close: () -> Unit) {
    val shelf = LocalShelf.current
    val fx = LocalEffects.current
    val limits = scores.values.map { floor((1000 - it) * 10 + 1e-8) / 10 }
    val gains = remember(item.key) {
        limits.indices.map { min(limits[it], shelf.data.goals[item.key]?.getOrNull(it) ?: 0.0) }.toMutableStateList()
    }
    var saved by remember { mutableStateOf(false) }
    val updated = scores.values.indices.map { min(1000.0, scores.values[it] + gains[it]) }
    val projected = Scores.weightedAverage(updated, weights.pesos.ordered) ?: return
    val issues = Scores.belowMinimum(updated, weights.minimos, projected).filter { it != "média" }
    val gap = Scores.difference(max(cutoff, weights.minimos?.enem ?: 0.0), projected)
    StrategySheet("Planejar meus pontos", close) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                FootnoteText("${item.title} · ${item.editionName} · ${item.option?.name.orEmpty()}")
                Text("Média ${Format.score(projected)} · Corte ${Format.score(cutoff)}", style = Type.headline)
                Text(when {
                    saved -> "Meta salva neste aparelho"
                    issues.isNotEmpty() -> "Confira as mínimas de ${issues.joinToString(", ")}."
                    gap > 0 -> "Faltam ${Format.gap(gap)} na média"
                    else -> "Meta alcançada nesta simulação"
                }, style = Type.subheadline)
            }
            if (saved) Reaction(Pose.Idea, Modifier.size(66.dp))
        }
        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Space.m)) {
            Scores.subjects.forEachIndexed { i, subject ->
                Column(Modifier.card(Space.m)) {
                    Text("$subject · ${Format.score(scores.values[i])} → ${Format.score(updated[i])}", style = Type.headline)
                    if (limits[i] >= .1) Slider(gains[i].toFloat(), {
                        gains[i] = (it * 10).roundToInt() / 10.0; saved = false
                    }, Modifier.semantics { contentDescription = subject; stateDescription = "Mais ${Format.score(gains[i])}" },
                        valueRange = 0f..limits[i].toFloat(), onValueChangeFinished = { fx.play(Cue.Select) })
                    PointPlan.gain(i, scores.values, weights, cutoff)?.let { gain ->
                        TextButton({
                            gains.indices.forEach { gains[it] = if (it == i) gain else 0.0 }
                            saved = false; fx.play(Cue.Select)
                        }) { Text("Só em $subject: +${Format.score(gain)}") }
                    }
                }
            }
            FootnoteText("As sugestões por área consideram só aquela mudança e respeitam os pesos e as mínimas. A projeção não altera suas notas nem garante vaga.")
            SoftButton("Zerar ajustes") { gains.indices.forEach { gains[it] = 0.0 }; saved = false }
        }
        PrimaryButton(if (saved) "Concluir" else "Salvar meta", enabled = gains.any { it > 0 }) {
            if (saved) close() else { shelf.saveGoal(item.key, gains.toList()); saved = true; fx.play(Cue.Complete) }
        }
    }
}

@Composable
fun CutHistory(modality: Modality, average: Double?) {
    val points = modality.partials.map { "Dia ${it.day}" to it.score }.toMutableList()
    val final = modality.cut ?: modality.reference?.cutoff?.takeIf { it > 0 }
    if (final != null && modality.reference?.referenceType != "partial") {
        points.add((if (modality.reference?.referenceType == "final") "Final" else "Corte") to final)
    }
    if (points.size < 2) return
    var index by remember(points) { mutableIntStateOf(points.lastIndex) }
    val current = points[index]
    val description = points.joinToString("; ") { "${it.first}: ${Format.score(it.second)}" }
    val fx = LocalEffects.current
    fun select(x: Float, width: Int) {
        val next = (x / width * points.lastIndex).roundToInt().coerceIn(0, points.lastIndex)
        if (index != next) { index = next; fx.play(Cue.Tap) }
    }
    Column(Modifier.card(), verticalArrangement = Arrangement.spacedBy(Space.s)) {
        Text("Evolução do corte · ${modality.shortName}", style = Type.headline, color = Palette.ink)
        Text("${current.first} · ${Format.score(current.second)}", style = Type.figure, color = Palette.navy)
        if (index > 0) {
            val d = Scores.rounded2(current.second - points[index - 1].second)
            FootnoteText(if (d == 0.0) "Sem variação" else "${if (d > 0) "Subiu" else "Caiu"} ${Format.gap(abs(d))} desde o ponto anterior")
        }
        Canvas(Modifier.fillMaxWidth().height(165.dp).padding(10.dp).semantics { contentDescription = description }
            .pointerInput(points) { detectTapGestures { select(it.x, size.width) } }
            .pointerInput(points) { detectHorizontalDragGestures { change, _ -> select(change.position.x, size.width) } }) {
            val values = points.map { it.second } + listOfNotNull(average)
            val low = values.min(); val span = values.max() - low
            fun y(v: Double) = if (span == 0.0) size.height / 2 else (size.height * (1 - (v - low) / span)).toFloat()
            val dots = points.mapIndexed { i, p -> Offset(size.width * i / points.lastIndex, y(p.second)) }
            if (average != null) drawLine(Palette.accentEdge, Offset(0f, y(average)), Offset(size.width, y(average)),
                2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(7.dp.toPx(), 4.dp.toPx())))
            dots.zipWithNext().forEach { (a, b) -> drawLine(Palette.navySoft, a, b, 2.dp.toPx()) }
            dots.forEachIndexed { i, p -> drawCircle(Palette.navy, if (index == i) 7.dp.toPx() else 4.dp.toPx(), p) }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            FootnoteText(points.first().first); FootnoteText(points.last().first)
        }
        if (average != null) Text("Linha tracejada · Sua média ${Format.score(average)}", style = Type.footnote, color = Palette.accentEdge)
    }
}
