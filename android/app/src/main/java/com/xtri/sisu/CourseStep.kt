package com.xtri.sisu

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay

@Composable
fun CourseStep(scores: Scores, onBack: () -> Unit, onOpen: (Int) -> Unit) {
    var text by rememberSaveable { mutableStateOf("") }
    val courses = remember { mutableStateListOf<CourseSummary>() }
    var failed by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(true) }
    var attempt by remember { mutableStateOf(0) }
    val state = scores.state

    LaunchedEffect(text, attempt) {
        loading = true
        delay(350)  // debounce typing; a newer search cancels this one
        try {
            val found = Api.search(text, state)
            courses.clear()
            courses.addAll(found)
            failed = false
        } catch (e: CancellationException) {
            throw e  // a newer search is on its way, so `loading` stays on
        } catch (e: Exception) {
            courses.clear()  // old rows would sit under the error and no longer match the search
            failed = true
        }
        loading = false
    }

    val says = when {
        failed -> "Ih, não consegui carregar os cursos. Confere a internet e tenta de novo?"
        courses.isEmpty() && !loading -> "Não achei nada com esse nome em $state. Tenta escrever de outro jeito?"
        else -> "Qual curso você quer em $state? Toca em um que eu faço a conta."
    }

    Screen(step = 3, onBack = onBack) {
        LazyColumn(contentPadding = PaddingValues(Space.l), verticalArrangement = Arrangement.spacedBy(Space.m)) {
            item {
                MascotSays(says, if (failed || (courses.isEmpty() && !loading)) Mood.Thinking else Mood.Ok)
            }
            item {
                Row(Modifier.card(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s)) {
                    Icon(Icons.Filled.Search, contentDescription = null, tint = Palette.inkSoft)
                    BasicTextField(
                        value = text,
                        onValueChange = { text = it },
                        singleLine = true,
                        textStyle = Type.body.copy(color = Palette.ink),
                        cursorBrush = SolidColor(Palette.accent),
                        keyboardOptions = KeyboardOptions(
                            capitalization = KeyboardCapitalization.None,
                            autoCorrectEnabled = false,
                            imeAction = ImeAction.Search,
                        ),
                        modifier = Modifier.weight(1f),
                        decorationBox = { field ->
                            Box {
                                if (text.isEmpty()) Text("Curso, universidade ou cidade", style = Type.body, color = Palette.inkSoft)
                                field()
                            }
                        },
                    )
                }
            }
            if (failed) {
                item { SoftButton("Tentar de novo") { attempt++ } }
            } else if (courses.isEmpty() && loading) {
                item { Loading() }
            }
            items(courses, key = { it.id }) { course ->
                Box(Modifier.rowButton { onOpen(course.code) }) {
                    CourseRow(course, verdict(scores, course), Modifier.card())
                }
            }
        }
    }
}

private fun verdict(scores: Scores, course: CourseSummary): Verdict {
    val average = scores.average(course.weights?.ordered ?: emptyList())
    return Verdict.of(
        average, course.reference?.cutoff,
        average?.let { scores.belowMinimum(course.reference?.minimums, it) } ?: emptyList(),
    )
}

@Composable
fun CourseRow(course: CourseSummary, verdict: Verdict, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(Space.m)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Space.xs)) {
            Text(course.name, style = Type.headline, color = Palette.ink)
            Text(
                listOfNotNull(course.universityAcronym ?: course.university, course.city, course.campus).joinToString(" · "),
                style = Type.subheadline,
                color = Palette.inkSoft,
                maxLines = 3,
            )
            // The shift comes first: it is what tells two offers of the same course apart.
            Tags(listOf(course.schedule, course.degree), Modifier.padding(top = 2.dp))
        }
        val reference = course.reference
        val cutoff = reference?.cutoff
        if (reference != null && cutoff != null) {
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(Space.xs)) {
                Text(Format.score(cutoff), style = Type.headline.copy(fontFeatureSettings = "tnum"), color = Palette.ink)
                Text("corte ${reference.edition}", style = Type.caption2, color = Palette.inkSoft)
                when (verdict) {
                    is Verdict.Above -> DifferenceBadge(verdict.points)
                    is Verdict.Below -> DifferenceBadge(-verdict.points)
                    is Verdict.BelowMinimum -> Text(
                        "abaixo da mínima",
                        style = Type.caption2.copy(fontWeight = FontWeight.Bold),
                        color = Palette.redEdge,
                        textAlign = TextAlign.End,
                    )
                    else -> {}
                }
            }
        }
    }
}
