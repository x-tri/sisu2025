package com.xtri.sisu

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.ChatBubble
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Eco
import androidx.compose.material.icons.filled.Public
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

private val subjectIcons = listOf(Icons.Filled.Edit, Icons.Filled.ChatBubble, Icons.Filled.Public, Icons.Filled.Eco, Icons.Filled.Calculate)

@Composable
fun ScoresStep(scores: Scores, onBack: () -> Unit, onNext: () -> Unit) {
    var gaze by remember { mutableStateOf(2) }
    Screen(step = 1, onBack = onBack, bottom = { PrimaryButton("Continuar", enabled = scores.complete, onClick = onNext) }) {
        ScreenColumn {
            MascotSays(
                if (scores.complete) "Anotado! Sua média simples é ${Format.score(scores.values.sum() / 5)}. Bora ver onde dá para passar?"
                else "Oi! Me conta: quais foram suas notas no ENEM?",
                pose = if (scores.complete) Pose.Thumb else Pose.Eyes, gaze = gaze,
            )
            Text("Digite as cinco notas, de 0 a 1000. Elas ficam salvas só neste aparelho.", style = Type.subheadline, color = Palette.inkSoft)
            Scores.subjects.forEachIndexed { index, subject -> ScoreField(scores, index, subject) { gaze = index } }
        }
    }
}

@Composable
private fun ScoreField(scores: Scores, index: Int, subject: String, onFocus: () -> Unit) {
    val fx = LocalEffects.current
    var text by remember { mutableStateOf(scores.values[index].takeIf { scores.filled[index] }?.let { it.toBigDecimal().stripTrailingZeros().toPlainString().replace('.', ',') }.orEmpty()) }
    var focused by remember { mutableStateOf(false) }
    val focus = remember { FocusRequester() }
    Row(
        Modifier
            .card(Space.m)
            .border(if (focused) 2.dp else 0.dp, if (focused) Palette.accent else Palette.surface, RoundedCornerShape(Radius.card))
            .clickable { focus.requestFocus() },  // the whole card is the tap target
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Space.m),
    ) {
        Box(Modifier.size(36.dp).background(Palette.track, CircleShape), contentAlignment = Alignment.Center) {
            Icon(subjectIcons[index], contentDescription = null, tint = Palette.navy, modifier = Modifier.size(18.dp))
        }
        Text(subject, style = Type.headline, color = Palette.ink, modifier = Modifier.weight(1f))
        BasicTextField(
            value = text,
            onValueChange = { typed ->
                text = typed.replace('.', ',')
                val complete = scores.complete
                scores.set(index, Scores.input(text))
                if (!complete && scores.complete) fx.play(Cue.Points)
            },
            textStyle = Type.figure.copy(color = Palette.ink, textAlign = TextAlign.End),
            singleLine = true,
            cursorBrush = SolidColor(Palette.accent),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = if (index < 4) ImeAction.Next else ImeAction.Done),
            modifier = Modifier
                .weight(1f)
                .focusRequester(focus)
                .onFocusChanged { if (it.isFocused && !focused) { onFocus(); fx.play(Cue.Tap) }; focused = it.isFocused }
                .semantics { contentDescription = subject },
            decorationBox = { field ->
                Box(contentAlignment = Alignment.CenterEnd) {
                    if (text.isEmpty()) Text("0", style = Type.figure.copy(textAlign = TextAlign.End), color = Palette.line, modifier = Modifier.fillMaxWidth())
                    field()
                }
            },
        )
    }
    if (text.isNotEmpty() && !scores.filled[index]) {
        Text("$subject: digite uma nota de 0 a 1000.", style = Type.footnote, color = Palette.redEdge)
    }
}

private val stateNames = mapOf(
    "AC" to "Acre", "AL" to "Alagoas", "AP" to "Amapá", "AM" to "Amazonas", "BA" to "Bahia", "CE" to "Ceará",
    "DF" to "Distrito Federal", "ES" to "Espírito Santo", "GO" to "Goiás", "MA" to "Maranhão", "MT" to "Mato Grosso",
    "MS" to "Mato Grosso do Sul", "MG" to "Minas Gerais", "PA" to "Pará", "PB" to "Paraíba", "PR" to "Paraná",
    "PE" to "Pernambuco", "PI" to "Piauí", "RJ" to "Rio de Janeiro", "RN" to "Rio Grande do Norte",
    "RS" to "Rio Grande do Sul", "RO" to "Rondônia", "RR" to "Roraima", "SC" to "Santa Catarina",
    "SP" to "São Paulo", "SE" to "Sergipe", "TO" to "Tocantins",
)

@Composable
fun StateStep(scores: Scores, onBack: () -> Unit, onNext: () -> Unit) {
    val states = remember { mutableStateListOf<String>() }
    val fx = LocalEffects.current
    // The server lists only states that have courses; offline, every state is offered.
    LaunchedEffect(Unit) {
        if (states.isEmpty()) states.addAll(runCatching { Api.states() }.getOrNull() ?: stateNames.keys.sorted())
    }
    val state = scores.state
    Screen(step = 2, onBack = onBack, bottom = { PrimaryButton("Continuar", enabled = state.isNotEmpty(), onClick = onNext) }) {
        LazyVerticalGrid(
            columns = GridCells.Fixed(3),
            contentPadding = PaddingValues(Space.l),
            horizontalArrangement = Arrangement.spacedBy(Space.s),
            verticalArrangement = Arrangement.spacedBy(Space.s),
        ) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column(Modifier.padding(bottom = Space.s)) {
                    MascotSays(
                        if (state.isEmpty()) "Em qual estado você quer estudar?"
                        else "${stateNames[state] ?: state}, boa! Se for isso mesmo, é só continuar.",
                    )
                    if (states.isEmpty()) Loading()
                }
            }
            items(states, key = { it }) { uf ->
                val name = stateNames[uf] ?: uf
                val selected = state == uf
                Column(
                    Modifier
                        .choice(selected)
                        .clickable {
                            scores.choose(uf)
                            fx.play(Cue.Select)
                        }
                        .semantics(mergeDescendants = true) {
                            contentDescription = name
                            this.selected = selected
                        }
                        .padding(vertical = Space.m, horizontal = Space.xs)
                        .fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(uf, style = Type.headline.copy(fontWeight = FontWeight.Bold), color = Palette.ink)
                    Text(name, style = Type.caption2, color = Palette.inkSoft, textAlign = TextAlign.Center, minLines = 2, maxLines = 2)
                }
            }
        }
    }
}
