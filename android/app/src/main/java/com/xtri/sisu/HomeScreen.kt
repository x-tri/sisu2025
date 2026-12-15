package com.xtri.sisu

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private fun trendDeltaLabel(delta: Int): String = when {
    delta > 0 -> "▲ $delta"
    delta < 0 -> "▼ ${-delta}"
    else -> "—"
}

private fun trendDeltaAccessibility(delta: Int): String = when {
    delta > 0 -> "subiu $delta alunos"
    delta < 0 -> "caiu ${-delta} alunos"
    else -> "estável"
}

/** The entry screen: what students are simulating, the SISU in numbers, then the way into the simulator. */
@Composable
fun HomeScreen(scores: Scores, onSimulate: () -> Unit, onOpen: (Int) -> Unit) {
    var stats by remember { mutableStateOf<DashboardStats?>(null) }
    var failed by remember { mutableStateOf(false) }
    var attempt by remember { mutableStateOf(0) }
    var list by rememberSaveable { mutableStateOf(OfficialList.Chosen) }
    var expanded by rememberSaveable { mutableStateOf(false) }
    val uri = LocalUriHandler.current

    LaunchedEffect(attempt) {
        if (stats != null) return@LaunchedEffect
        failed = false
        runCatching { Api.stats() }.onSuccess { stats = it }.onFailure { failed = true }
    }
    // Numbers count up and bars grow once the data is on screen.
    val grown by animateFloatAsState(if (stats != null) 1f else 0f, tween(900), label = "grown")

    Screen(bottom = { PrimaryButton(if (scores.complete) "Simular com minhas notas" else "Simular minha nota", onClick = onSimulate) }) {
        ScreenColumn(spacing = Space.l) {
            val trending = stats?.trending?.takeIf { it.courses.size >= 3 }
            Hero(trending, grown)
            if (trending != null) {
                trending.approval?.let { PassRate(it, trending.days, trending.verdicts, grown) }
                if (trending.courses.size > 3) AlsoTrending(trending.courses.drop(3))
            }

            SectionHeader(
                "SISU em números",
                stats?.totals?.edition?.let { "Ampla concorrência · SISU $it" } ?: "Ampla concorrência",
                Modifier.padding(top = Space.s),
            )
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(Space.s)) {
                val s = stats
                Tile(s?.totals?.applications, s?.totals?.edition?.let { "inscrições em $it" } ?: "inscrições", compact = true, grown = grown)
                Tile(s?.totals?.courses, "cursos", grown = grown)
                Tile(s?.totals?.institutions, "instituições", grown = grown)
            }
            val s = stats
            when {
                s != null -> {
                    Official(s, list, { list = it; expanded = false }, expanded, { expanded = true }, scores.complete, grown, onOpen)
                    FootnoteText("Inscrições e notas de corte da ampla concorrência. Fonte: sisu.mec.gov.br, via XTRI. Valores ainda não verificados com o MEC.")
                }
                failed -> LoadFailed("Ih, não consegui carregar os números agora. Dá para simular mesmo assim!") { attempt++ }
                else -> Loading()
            }
            GeneralAlertsCard(Modifier.padding(top = Space.s))
            // The Play data safety form asks for the policy to be reachable, as App Review does.
            Text(
                "Política de privacidade",
                style = Type.footnote.copy(fontWeight = FontWeight.SemiBold, textDecoration = TextDecoration.Underline),
                color = Palette.accentEdge,
                textAlign = TextAlign.Center,
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 44.dp)
                    .clickable(role = Role.Button) { uri.openUri(Api.PRIVACY_POLICY) }
                    .padding(top = Space.m),
            )
        }
    }
}

/** One official total; it counts up from zero when the data arrives and shows a dash until then. */
@Composable
private fun androidx.compose.foundation.layout.RowScope.Tile(value: Int?, label: String, compact: Boolean = false, grown: Float) {
    val shown by animateIntAsState(if (value != null && grown > 0f) value else 0, tween(900), label = "tile")
    Column(
        Modifier.weight(1f).fillMaxHeight().card(Space.m).semantics(mergeDescendants = true) {},
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
    ) {
        Text(
            if (value == null) "–" else if (compact) Format.compact(shown) else Format.grouped(shown),
            style = Type.figure,
            color = Palette.ink,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Visible,
        )
        Text(label, style = Type.caption, color = Palette.inkSoft, textAlign = TextAlign.Center)
    }
}

/** The official rankings, all in ampla concorrência. */
enum class OfficialList(val title: String) {
    Chosen("Mais escolhidos"), Disputed("Mais disputadas"), Cutoffs("Maiores cortes");

    data class Row(
        val id: String,
        val rank: Int,
        val title: String,
        val detail: String,
        val value: String,
        /** Share of the bar to fill, from 0 to 1; null when a bar would say nothing. */
        val fraction: Double?,
        /** The offer to simulate, when the row is one offer. */
        val code: Int?,
    )

    fun caption(stats: DashboardStats): String {
        val (text, edition) = when (this) {
            Chosen -> "Cursos com mais inscrições em todo o país" to stats.mostChosen.edition
            Disputed -> "Ofertas com mais inscritos" to stats.mostDisputed.edition
            Cutoffs -> "Ofertas mais difíceis de entrar" to stats.highestCutoffs.edition
        }
        return text + (edition?.let { " · SISU $it" } ?: "")
    }

    fun rows(stats: DashboardStats): List<Row> = when (this) {
        Chosen -> {
            val courses = stats.mostChosen.courses
            val top = maxOf(courses.firstOrNull()?.applicants ?: 1, 1).toDouble()
            courses.mapIndexed { i, c ->
                Row(c.name, i + 1, c.name, if (c.offers == 1) "1 oferta" else "${c.offers} ofertas",
                    Format.grouped(c.applicants), c.applicants / top, null)
            }
        }
        Disputed -> {
            val offers = stats.mostDisputed.offers
            val top = maxOf(offers.firstOrNull()?.applicants ?: 1, 1).toDouble()
            offers.mapIndexed { i, o ->
                val applicants = o.applicants ?: 0
                val perSeat = o.vacancies?.takeIf { it > 0 }?.let { "${Math.round(applicants.toDouble() / it)} por vaga" }
                Row("d${o.code}", i + 1, o.name, listOfNotNull(o.universityAcronym, o.state, perSeat).joinToString(" · "),
                    Format.grouped(applicants), applicants / top, o.code)
            }
        }
        Cutoffs -> stats.highestCutoffs.offers.mapIndexed { i, o ->
            val seats = o.vacancies?.let { if (it == 1) "1 vaga" else "$it vagas" }
            // The top cut scores are a few points apart, so bars would all look the same.
            Row("c${o.code}", i + 1, o.name, listOfNotNull(o.universityAcronym, o.state, seats).joinToString(" · "),
                Format.score(o.cutoff ?: 0.0), null, o.code)
        }
    }
}

/** The three official rankings share one card; a chip picks which one is on screen. */
@Composable
private fun Official(
    stats: DashboardStats,
    list: OfficialList,
    onList: (OfficialList) -> Unit,
    expanded: Boolean,
    onExpand: () -> Unit,
    canOpen: Boolean,
    grown: Float,
    onOpen: (Int) -> Unit,
) {
    val rows = list.rows(stats)
    val shown = if (expanded) rows else rows.take(5)
    Column(Modifier.card(), verticalArrangement = Arrangement.spacedBy(Space.l)) {
        ChipPicker("Ranking", OfficialList.entries.map { it to it.title }, list, onList)
        Text(list.caption(stats), style = Type.subheadline, color = Palette.inkSoft)
        shown.forEach { row ->
            val code = row.code
            // An offer opens its simulation only when there are scores to compare.
            if (code != null && canOpen) {
                Box(Modifier.rowButton { onOpen(code) }) { RankRow(row, opens = true, grown = grown) }
            } else {
                RankRow(row, opens = false, grown = grown)
            }
        }
        if (rows.size > shown.size) SoftButton("Ver os ${rows.size}", onClick = onExpand)
    }
}

@Composable
private fun RankRow(row: OfficialList.Row, opens: Boolean, grown: Float) {
    Column(
        Modifier.semantics(mergeDescendants = true) {
            contentDescription = "${row.rank}º lugar: ${row.title}, ${row.detail}, ${row.value}"
        },
        verticalArrangement = Arrangement.spacedBy(Space.s),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.m)) {
            Box(
                Modifier.size(28.dp).background(if (row.rank <= 3) Palette.medals[row.rank - 1] else Palette.track, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Text("${row.rank}", style = Type.subheadline.copy(fontWeight = FontWeight.Bold), color = if (row.rank <= 3) Palette.ink else Palette.inkSoft)
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(row.title, style = Type.headline, color = Palette.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (row.detail.isNotEmpty()) Text(row.detail, style = Type.caption, color = Palette.inkSoft)
            }
            Text(row.value, style = Type.headline.copy(fontWeight = FontWeight.Black, fontFeatureSettings = "tnum"), color = Palette.ink)
            if (opens) Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = Palette.line)
        }
        row.fraction?.let { fraction ->
            Box(Modifier.fillMaxWidth().height(8.dp).clip(CircleShape).background(Palette.track)) {
                Box(Modifier.fillMaxWidth((fraction.coerceIn(0.0, 1.0) * grown).toFloat()).height(8.dp).clip(CircleShape).background(Palette.accent))
            }
        }
    }
}

/** The dark card at the top: a podium of the most simulated courses, or the app's pitch while there is none. */
@Composable
private fun Hero(trending: DashboardStats.Trending?, grown: Float) {
    val shape = RoundedCornerShape(Radius.hero)
    Box(
        Modifier
            .fillMaxWidth()
            .clip(shape)  // keeps the mascot's light inside the card
            .background(Brush.linearGradient(listOf(Palette.navySoft, Palette.navy)), shape),
    ) {
        if (trending != null) {
            Column(Modifier.padding(Space.xl), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(Space.l)) {
                Column(
                    Modifier.semantics(mergeDescendants = true) { heading() },
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(Space.xs),
                ) {
                    Text(
                        if (trending.hasComparison) "EM ALTA · ${trending.days} DIAS VS. ${trending.comparisonDays} ANTERIORES"
                        else "EM ALTA · ÚLTIMOS ${trending.days} DIAS",
                        style = Type.caption.copy(fontWeight = FontWeight.Bold),
                        color = Color.White.copy(alpha = 0.75f),
                    )
                    Text("O que a galera está simulando", style = Type.display, color = Color.White, textAlign = TextAlign.Center)
                }
                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(Space.s)) {
                    PodiumColumn(2, trending.courses[1], 72.dp, grown)
                    PodiumColumn(1, trending.courses[0], 104.dp, grown)
                    PodiumColumn(3, trending.courses[2], 48.dp, grown)
                }
                Text(
                    "${Format.grouped(trending.students)} alunos fizeram ${Format.grouped(trending.simulations)} simulações. A porcentagem é a parte deles que simulou cada curso." +
                        (if (trending.hasComparison) " A ordem usa a variação contra os ${trending.comparisonDays} dias anteriores." else ""),
                    style = Type.caption,
                    color = Color.White.copy(alpha = 0.8f),
                    textAlign = TextAlign.Center,
                )
            }
        } else {
            Row(Modifier.padding(start = Space.xl, end = Space.xl, top = Space.xl), verticalAlignment = Alignment.Bottom) {
                Column(
                    Modifier.weight(1f).padding(bottom = Space.xl).semantics(mergeDescendants = true) { heading() },
                    verticalArrangement = Arrangement.spacedBy(Space.xs),
                ) {
                    Text("PASSEI NO SISU", style = Type.caption.copy(fontWeight = FontWeight.Bold), color = Color.White.copy(alpha = 0.75f))
                    Text("Descubra onde a sua nota passa", style = Type.display, color = Color.White)
                    Text("Compare suas notas do ENEM com a nota de corte de cada curso.", style = Type.subheadline, color = Color.White)
                }
                // The bust stands on the card's bottom edge.
                HeroMascot(Modifier.width(112.dp))
            }
        }
    }
}

/** The celebrating mascot on the navy card, with a soft light behind its dark cap. */
@Composable
private fun HeroMascot(modifier: Modifier) {
    Box(modifier, contentAlignment = Alignment.Center) {
        Box(Modifier.matchParentSize().blur(22.dp).background(Color.White.copy(alpha = 0.35f), CircleShape))
        Image(painterResource(R.drawable.mascot_happy), contentDescription = null, contentScale = ContentScale.Fit)
    }
}

/** One step of the podium; the mascot celebrates on the first. */
@Composable
private fun androidx.compose.foundation.layout.RowScope.PodiumColumn(rank: Int, course: DashboardStats.Trending.Course, height: Dp, grown: Float) {
    Column(
        Modifier.weight(1f).semantics(mergeDescendants = true) {
            contentDescription = "${rank}º lugar: ${course.name}, simulado por ${Format.percent(course.share)} dos alunos" +
                (course.delta?.let { ", ${trendDeltaAccessibility(it)}" } ?: "")
        },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (rank == 1) HeroMascot(Modifier.height(84.dp))
        Box(
            Modifier
                .fillMaxWidth()
                .height(6.dp + (height - 6.dp) * grown)
                .background(
                    if (rank == 1) Palette.medals[0] else Color.White.copy(alpha = if (rank == 2) 0.30f else 0.18f),
                    RoundedCornerShape(topStart = Radius.control, topEnd = Radius.control),
                ),
            contentAlignment = Alignment.Center,
        ) {
            if (grown > 0.5f) Text("$rank", style = Type.figure, color = if (rank == 1) Palette.ink else Color.White)
        }
        Text(Format.percent(course.share), style = Type.headline.copy(fontWeight = FontWeight.Black), color = Color.White, modifier = Modifier.padding(top = Space.s))
        course.delta?.let {
            Text(trendDeltaLabel(it), style = Type.caption.copy(fontWeight = FontWeight.Bold), color = Color.White.copy(alpha = 0.85f))
        }
        Text(
            course.name,
            style = Type.caption.copy(fontWeight = FontWeight.SemiBold),
            color = Color.White,
            textAlign = TextAlign.Center,
            minLines = 2,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** How the simulations are going: a ring with the part that would pass. */
@Composable
private fun PassRate(rate: Double, days: Int, verdicts: Int?, grown: Float) {
    Row(
        Modifier.card().semantics(mergeDescendants = true) {},
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.l),
    ) {
        Box(Modifier.size(96.dp).padding(6.dp), contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(84.dp)) {
                val stroke = 12.dp.toPx()
                drawCircle(Palette.track, style = Stroke(stroke))
                // Green: it is the part that passes.
                drawArc(Palette.green, -90f, 360f * rate.coerceIn(0.0, 1.0).toFloat() * grown, false, style = Stroke(stroke, cap = StrokeCap.Round))
            }
            Text(Format.percent(rate), style = Type.headline.copy(fontWeight = FontWeight.Black), color = Palette.ink)
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.xs)) {
            Text("Probabilidade de aprovação", style = Type.headline, color = Palette.ink)
            Text(
                verdicts?.let { "Com base em ${Format.grouped(it)} resultados com veredito nos últimos $days dias." }
                    ?: "Com base nos resultados com veredito dos últimos $days dias.",
                style = Type.subheadline,
                color = Palette.inkSoft,
            )
        }
    }
}

/** The courses right after the podium. */
@Composable
private fun AlsoTrending(courses: List<DashboardStats.Trending.Course>) {
    Column(Modifier.card()) {
        Text("Também em alta", style = Type.headline, color = Palette.ink, modifier = Modifier.padding(bottom = Space.s).semantics { heading() })
        courses.forEachIndexed { i, course ->
            if (i > 0) HorizontalDivider(color = Palette.track)
            Row(
                Modifier.padding(vertical = Space.m).semantics(mergeDescendants = true) {
                    contentDescription = "${i + 4}º lugar: ${course.name}, simulado por ${Format.percent(course.share)} dos alunos" +
                        (course.delta?.let { ", ${trendDeltaAccessibility(it)}" } ?: "")
                },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(Space.m),
            ) {
                Text("${i + 4}", style = Type.subheadline.copy(fontWeight = FontWeight.Bold), color = Palette.inkSoft, modifier = Modifier.widthIn(min = 24.dp))
                Text(course.name, style = Type.subheadline.copy(fontWeight = FontWeight.Medium), color = Palette.ink, modifier = Modifier.weight(1f))
                course.delta?.let {
                    Text(trendDeltaLabel(it), style = Type.caption.copy(fontWeight = FontWeight.Bold), color = if (it >= 0) Palette.green else Palette.inkSoft)
                }
                Text(Format.percent(course.share), style = Type.subheadline.copy(fontWeight = FontWeight.Black), color = Palette.ink)
            }
        }
    }
}

/** On the home: the general SISU alerts, off until the student turns them on. */
@Composable
fun GeneralAlertsCard(modifier: Modifier = Modifier) {
    val withNotifications = rememberWithNotifications()
    Column(modifier.card(), verticalArrangement = Arrangement.spacedBy(Space.s)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s)) {
            Icon(Icons.Filled.NotificationsActive, contentDescription = null, tint = Palette.accent)
            Text("Avisos do SISU", style = Type.headline, color = Palette.ink, modifier = Modifier.weight(1f))
            Switch(
                checked = Push.general,
                onCheckedChange = { on -> if (on) withNotifications { Push.updateGeneral(true) } else Push.updateGeneral(false) },
                colors = SwitchDefaults.colors(checkedTrackColor = Palette.accent, checkedThumbColor = Color.White),
            )
        }
        Text(
            "Datas das inscrições, saída das parciais e resultados. Para saber quando o corte de um curso muda, toque no sino na tela do curso.",
            style = Type.footnote,
            color = Palette.inkSoft,
        )
        val count = Push.followed.size
        if (count > 0) {
            Text(
                if (count == 1) "Você acompanha 1 curso." else "Você acompanha $count cursos.",
                style = Type.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = Palette.ink,
            )
        }
    }
}
