package com.xtri.sisu

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

internal val Award.image: Int get() = when (this) {
    Award.First -> R.drawable.medal_first
    Award.Explore -> R.drawable.medal_explore
    Award.Dream -> R.drawable.medal_favorite
    Award.Strategy -> R.drawable.medal_strategy
    Award.Plan -> R.drawable.medal_plan
    Award.Above -> R.drawable.medal_above
    Award.Follow -> R.drawable.medal_following
}

internal val ProgressData.medalCount: String get() = "${awards.size} de ${Award.entries.size}"
internal fun ProgressData.hint(badge: Award): String {
    if (badge !in awards) return if (badge == Award.Explore) {
        "${schools.size.coerceAtMost(5)} de 5 universidades. Simule cursos em universidades diferentes."
    } else badge.detail
    return when (badge) {
        Award.First -> "Você fez sua primeira simulação com as cinco notas do ENEM."
        Award.Explore -> "Você já conheceu cinco universidades."
        Award.Dream -> "Você salvou seu primeiro curso nos favoritos."
        Award.Strategy -> "Você comparou dois caminhos para a universidade."
        Award.Plan -> "Você transformou uma simulação em meta de estudo."
        Award.Above -> "Sua média superou um corte e atendeu às notas mínimas."
        Award.Follow -> "Você ativou os avisos de um curso."
    }
}

@Composable
private fun Medal(badge: Award, earned: Boolean, modifier: Modifier) {
    val gray = remember { ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }) }
    Box(modifier.aspectRatio(1f)) {
        Image(painterResource(badge.image), null, Modifier.fillMaxSize().alpha(if (earned) 1f else .43f),
            colorFilter = if (earned) null else gray)
        if (!earned) Icon(Icons.Default.Lock, null, Modifier.align(Alignment.BottomEnd).size(18.dp)
            .background(Palette.navy, CircleShape).border(1.dp, Color.White, CircleShape).padding(3.dp), tint = Color.White)
    }
}

@Composable
fun AwardsButton(showcase: Boolean = false) {
    val data = LocalShelf.current.data
    val fx = LocalEffects.current
    var shown by remember { mutableStateOf(false) }
    val open = { fx.play(Cue.Tap); shown = true }
    if (showcase) {
        Column(Modifier.rowButton { shown = true }.card(Space.m).semantics(mergeDescendants = true) {},
            verticalArrangement = Arrangement.spacedBy(Space.s)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.xs)) {
                Text("Minhas conquistas", Modifier.weight(1f), style = Type.headline, color = Palette.navy)
                Text(data.medalCount, style = Type.subheadline, color = Palette.navy, fontWeight = FontWeight.Bold)
                Icon(Icons.Default.ChevronRight, null, Modifier.size(18.dp), tint = Palette.navy)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.xs)) {
                Award.entries.forEach { badge ->
                    Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                        Medal(badge, badge in data.awards, Modifier.widthIn(max = 56.dp).fillMaxWidth())
                    }
                }
            }
        }
    } else {
        Box(Modifier.size(48.dp).clickable(role = Role.Button, onClick = open).semantics(mergeDescendants = true) {
            contentDescription = "Conquistas"; stateDescription = "${data.medalCount} medalhas"
        }, contentAlignment = Alignment.Center) {
            Icon(Icons.Default.EmojiEvents, null, Modifier.size(25.dp), tint = Palette.navy)
            Text("${data.awards.size}", Modifier.align(Alignment.TopEnd).clearAndSetSemantics { }
                .background(Palette.medals[0], CircleShape).border(1.dp, Palette.background, CircleShape)
                .sizeIn(minWidth = 21.dp, minHeight = 21.dp).padding(horizontal = 4.dp, vertical = 2.dp),
                color = Palette.navy, fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
        }
    }
    if (shown) StrategySheet("Conquistas", { shown = false }) { MedalGallery(data) }
}

@Composable
private fun MedalGallery(data: ProgressData) {
    val fx = LocalEffects.current
    val scope = rememberCoroutineScope()
    val scroll = rememberScrollState()
    var selected by remember { mutableStateOf(Award.entries.lastOrNull { it in data.awards } ?: Award.First) }
    val scale = LocalDensity.current.fontScale
    val columns = if (scale >= 1.7f) 1 else if (scale >= 1.18f) 2 else 3
    Column(Modifier.verticalScroll(scroll), verticalArrangement = Arrangement.spacedBy(Space.l)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Minha coleção", Modifier.weight(1f), style = Type.screenTitle)
            Text(data.medalCount, style = Type.headline, color = Palette.navy)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Space.xs)) {
            repeat(Award.entries.size) { i ->
                Spacer(Modifier.weight(1f).height(7.dp).background(if (i < data.awards.size) Palette.medals[0] else Palette.track, CircleShape))
            }
        }
        val won = selected in data.awards
        Row(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(Palette.navySoft, Palette.navy)),
            RoundedCornerShape(Radius.card)).padding(Space.l).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            horizontalArrangement = Arrangement.spacedBy(Space.m), verticalAlignment = Alignment.CenterVertically) {
            if (scale < 1.7f) Crossfade(selected, animationSpec = tween(190), label = "medalha") { badge ->
                Medal(badge, badge in data.awards, Modifier.size(100.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.xs)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.xs)) {
                    Icon(if (won) Icons.Default.Verified else Icons.Default.Lock, null, Modifier.size(16.dp), tint = Palette.medals[0])
                    Text(if (won) "Conquistada" else "Como ganhar", style = Type.footnote, color = Palette.medals[0], fontWeight = FontWeight.Bold)
                }
                Text(selected.title, style = Type.headline, color = Color.White)
                Text(data.hint(selected), style = Type.subheadline, color = Color.White)
            }
        }
        Award.entries.chunked(columns).forEach { group ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Space.s)) {
                group.forEach { badge ->
                    val earned = badge in data.awards
                    val active = badge == selected
                    val shape = RoundedCornerShape(Radius.control)
                    Column(Modifier.weight(1f).background(if (active) Palette.surface else Color.Transparent, shape)
                        .border(2.dp, if (active) Palette.navy else Color.Transparent, shape)
                        .clickable(role = Role.Button) {
                            fx.play(if (earned) Cue.Points else Cue.Select); selected = badge
                            scope.launch { scroll.animateScrollTo(0) }
                        }.semantics(mergeDescendants = true) {
                            this.selected = active
                            stateDescription = if (earned) "Conquistada" else "Bloqueada"
                        }.padding(vertical = Space.s), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(Space.s)) {
                        Medal(badge, earned, Modifier.widthIn(max = 100.dp).fillMaxWidth())
                        Text(badge.title, style = Type.footnote, color = if (earned) Palette.ink else Palette.inkSoft,
                            fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                        if (!earned && badge == Award.Explore) Text("${data.schools.size} de 5", style = Type.caption, color = Palette.inkSoft)
                    }
                }
                repeat(columns - group.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}
