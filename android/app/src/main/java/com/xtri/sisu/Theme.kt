package com.xtri.sisu

import androidx.annotation.DrawableRes
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// The app's visual language in one place, as in ios/XTRISISU/Theme.swift: the site's navy and
// orange on cream. White cards on the cream page, and a raised edge only on what is pressed.
object Palette {
    val background = Color(0xFFFBF6F1)
    val surface = Color.White
    val ink = Color(0xFF1D1D1F)
    /** Supporting text, 4.5:1 on these surfaces. */
    val inkSoft = Color(0xFF5C544D)
    val track = Color(0xFFEFE4DA)
    val line = Color(0xFFE0D3C6)
    val navy = Color(0xFF071A52)
    val navySoft = Color(0xFF16358A)
    /** Text on `accent` is navy (5:1; white reaches only 3.2:1). */
    val accent = Color(0xFFFD5430)
    val accentEdge = Color(0xFFB83518)
    val accentSoft = Color(0xFFFDE6DD)
    // Green only ever means "above the cut score", and red "below" it.
    val green = Color(0xFF45A303)
    val greenEdge = Color(0xFF337A00)
    val greenDeep = Color(0xFF12451A)
    val red = Color(0xFFEB2B2B)
    val redEdge = Color(0xFFB81C1C)
    val redDeep = Color(0xFF7A1217)
    val medals = listOf(Color(0xFFFFCC33), Color(0xFFD1D1D1), Color(0xFFE69E66))
}

object Space {
    val xs = 4.dp
    val s = 8.dp
    val m = 12.dp
    val l = 16.dp
    val xl = 24.dp
}

object Radius {
    val control = 14.dp
    val card = 22.dp
    val hero = 28.dp
}

object Type {
    val screenTitle = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Bold, lineHeight = 28.sp)
    val display = TextStyle(fontSize = 28.sp, fontWeight = FontWeight.Black, lineHeight = 34.sp)
    val figure = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Black, fontFeatureSettings = "tnum")
    val headline = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.SemiBold, lineHeight = 22.sp)
    val body = TextStyle(fontSize = 17.sp, lineHeight = 22.sp)
    val subheadline = TextStyle(fontSize = 15.sp, lineHeight = 20.sp)
    val footnote = TextStyle(fontSize = 13.sp, lineHeight = 18.sp)
    val caption = TextStyle(fontSize = 12.sp, lineHeight = 16.sp)
    val caption2 = TextStyle(fontSize = 11.sp, lineHeight = 13.sp)
}

@Composable
fun SisuTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Palette.accent,
            onPrimary = Palette.navy,
            background = Palette.background,
            surface = Palette.surface,
            onSurface = Palette.ink,
            onBackground = Palette.ink,
        ),
        content = content,
    )
}

// MARK: Surfaces

/** A white surface for content that is read. */
fun Modifier.card(padding: Dp = Space.l): Modifier = this
    .fillMaxWidth()
    .shadow(2.dp, RoundedCornerShape(Radius.card), ambientColor = Color.Black.copy(alpha = 0.04f))
    .background(Palette.surface, RoundedCornerShape(Radius.card))
    .padding(padding)

/** A raised option the student picks among others, with a thicker bottom edge. */
fun Modifier.choice(selected: Boolean): Modifier {
    val shape = RoundedCornerShape(Radius.control)
    val edge = if (selected) Palette.accent else Palette.line
    return this
        .padding(bottom = 3.dp)
        .background(edge, shape)
        .padding(bottom = 3.dp)
        .background(if (selected) Palette.accentSoft else Palette.surface, shape)
        .border(2.dp, edge, shape)
}

/**
 * A screen of the app: the cream page, an optional top bar with the step progress, the content,
 * and the one main action pinned to the bottom.
 */
@Composable
fun Screen(
    step: Int? = null,
    onBack: (() -> Unit)? = null,
    bottom: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    val fx = LocalEffects.current
    Column(Modifier.fillMaxSize().background(Palette.background).statusBarsPadding().imePadding()) {
        if (onBack != null) {
            Box(Modifier.fillMaxWidth().height(56.dp)) {
                IconButton(onClick = { fx.play(Cue.Tap); onBack() }, modifier = Modifier.align(Alignment.CenterStart)) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Voltar", tint = Palette.accent)
                }
                if (step != null) StepProgress(step, Modifier.align(Alignment.Center))
            }
        }
        Box(Modifier.weight(1f)) { content() }
        if (bottom != null) {
            Box(Modifier.fillMaxWidth().background(Palette.background).navigationBarsPadding().padding(Space.l)) {
                bottom()
            }
        }
    }
}

/** Progress bar in the top bar for one of the three questions. */
@Composable
private fun StepProgress(step: Int, modifier: Modifier) {
    Box(
        modifier
            .width(180.dp)
            .height(10.dp)
            .clip(CircleShape)
            .background(Palette.line)
            .semantics { contentDescription = "Passo $step de 3" },
    ) {
        Box(Modifier.width(60.dp * step).height(10.dp).clip(CircleShape).background(Palette.accent))
    }
}

// MARK: Buttons

/** The one main action of a screen: a fill on a darker edge that it sinks into when pressed. */
@Composable
fun PrimaryButton(text: String, enabled: Boolean = true, onClick: () -> Unit) {
    val fx = LocalEffects.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val shape = RoundedCornerShape(Radius.control)
    Box(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .background(if (enabled) Palette.accentEdge else Palette.line, shape)
            .padding(bottom = if (pressed) 0.dp else 4.dp)
            .offset(y = if (pressed) 2.dp else 0.dp)
            .background(if (enabled) Palette.accent else Palette.track, shape)
            .clickable(interaction, indication = null, enabled = enabled, role = Role.Button, onClick = { fx.play(Cue.Press); onClick() })
            .heightIn(min = 52.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            style = Type.headline.copy(fontWeight = FontWeight.Bold),
            color = if (enabled) Palette.navy else Palette.inkSoft,
        )
    }
}

/** A supporting action, such as trying again or showing more. */
@Composable
fun SoftButton(text: String, modifier: Modifier = Modifier, icon: @Composable (() -> Unit)? = null, onClick: () -> Unit) {
    val fx = LocalEffects.current
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 44.dp)
            .clip(RoundedCornerShape(Radius.control))
            .background(Palette.accentSoft)
            .clickable(role = Role.Button, onClick = { fx.play(Cue.Press); onClick() })
            .padding(horizontal = Space.m, vertical = Space.s),
        horizontalArrangement = Arrangement.spacedBy(Space.s, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        icon?.invoke()
        Text(text, style = Type.subheadline.copy(fontWeight = FontWeight.Bold), color = Palette.accentEdge)
    }
}

/** A whole card that opens something: it gives a little under the finger. */
@Composable
fun Modifier.rowButton(onClick: () -> Unit): Modifier {
    val fx = LocalEffects.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    return this
        .scale(if (pressed) 0.98f else 1f)
        .clickable(interaction, indication = null, role = Role.Button, onClick = { fx.play(Cue.Press); onClick() })
}

// MARK: Pieces

@Composable
fun Loading(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().padding(top = Space.xl), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = Palette.accent)
    }
}

/** A title over a group of cards, with an optional line saying where the numbers come from. */
@Composable
fun SectionHeader(title: String, caption: String? = null, modifier: Modifier = Modifier) {
    Column(modifier.semantics(mergeDescendants = true) { heading() }, verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(title, style = Type.screenTitle, color = Palette.ink)
        if (caption != null) Text(caption, style = Type.subheadline, color = Palette.inkSoft)
    }
}

/** A small label for a fact about a course, such as its shift. */
@Composable
fun Tag(text: String) {
    Text(
        text,
        style = Type.caption.copy(fontWeight = FontWeight.Medium),
        color = Palette.inkSoft,
        modifier = Modifier
            .background(Palette.track, RoundedCornerShape(10.dp))
            .padding(horizontal = Space.s, vertical = 3.dp),
    )
}

/** A course's tags, wrapping onto a new line when they do not fit. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Tags(texts: List<String?>, modifier: Modifier = Modifier) {
    val shown = texts.filterNotNull()
    if (shown.isEmpty()) return
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(Space.xs), verticalArrangement = Arrangement.spacedBy(Space.xs)) {
        shown.forEach { Tag(it) }
    }
}

/** A row of chips where one is chosen; it wraps or scrolls sideways when they do not fit. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun <T> ChipPicker(
    label: String,
    options: List<Pair<T, String>>,
    selection: T,
    wrap: Boolean = false,
    onSelect: (T) -> Unit,
) {
    val fx = LocalEffects.current
    val chip: @Composable (Pair<T, String>) -> Unit = { option ->
        val (value, title) = option
        val selected = value == selection
        Box(
            Modifier
                .heightIn(min = 48.dp)
                .clip(RoundedCornerShape(22.dp))
                .background(if (selected) Palette.navy else Palette.track)
                .clickable(role = Role.Tab) {
                    if (!selected) {
                        fx.play(Cue.Select)
                        onSelect(value)
                    }
                }
                .semantics { this.selected = selected }
                .padding(horizontal = Space.l, vertical = Space.s),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                title,
                style = Type.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = if (selected) Color.White else Palette.ink,
                textAlign = TextAlign.Center,
                softWrap = true,
            )
        }
    }
    if (wrap) {
        FlowRow(
            modifier = Modifier
                .fillMaxWidth()
                .semantics { contentDescription = label },
            horizontalArrangement = Arrangement.spacedBy(Space.s),
            verticalArrangement = Arrangement.spacedBy(Space.s),
        ) {
            options.forEach { chip(it) }
        }
    } else {
        LazyRow(
            Modifier.semantics { contentDescription = label },
            horizontalArrangement = Arrangement.spacedBy(Space.s),
        ) {
            items(options) { chip(it) }
        }
    }
}

/** The mascot's poses. */
enum class Mood(@DrawableRes val image: Int) {
    Ok(R.drawable.mascot), Happy(R.drawable.mascot_happy), Sad(R.drawable.mascot_sad), Thinking(R.drawable.mascot_thinking)
}

/** The mascot asks each question and reacts to the answers, in a speech bubble. */
@Composable
fun MascotSays(text: String, mood: Mood = Mood.Ok, pose: Pose? = null, gaze: Int = 2) {
    Row(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) { heading() },
        verticalAlignment = Alignment.Bottom,
        horizontalArrangement = Arrangement.spacedBy(Space.s),
    ) {
        if (pose == null) MascotFace(64.dp, mood) else Reaction(pose, Modifier.size(72.dp), gaze)
        Text(
            text,
            style = Type.headline,
            color = Palette.ink,
            modifier = Modifier
                .weight(1f)
                .animateContentSize()
                // The small corner points at the mascot.
                .background(Palette.surface, RoundedCornerShape(Radius.card, Radius.card, Radius.card, 6.dp))
                .padding(Space.l),
        )
    }
}

/** The mascot in a round frame. The drawing is a bust cut at the bottom, so it needs an edge to stand on. */
@Composable
fun MascotFace(size: Dp, mood: Mood = Mood.Ok, fill: Color = Palette.track) {
    Box(Modifier.size(size).clip(CircleShape).background(fill)) {
        Image(
            painterResource(mood.image),
            contentDescription = null,
            contentScale = ContentScale.Fit,
            // Zoomed on the face; the circle crops the shoulders.
            modifier = Modifier.fillMaxSize().padding(top = size * 0.08f).scale(1.12f),
        )
    }
}

/** Something did not load: the mascot says what, with a way to try again. */
@Composable
fun LoadFailed(text: String, retry: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(Space.m)) {
        MascotSays(text, Mood.Thinking)
        SoftButton("Tentar de novo", onClick = retry)
    }
}

/** How far the student is from a cut score, in green above it and red below it. */
@Composable
fun DifferenceBadge(difference: Double) {
    val above = difference >= 0
    val label = if (above) "Sua nota está ${Format.score(difference)} pontos acima do corte"
    else "Sua nota está ${Format.score(-difference)} pontos abaixo do corte"
    Text(
        (if (above) "+" else "") + Format.score(difference),
        style = Type.caption.copy(fontWeight = FontWeight.Bold, fontFeatureSettings = "tnum"),
        color = if (above) Palette.greenEdge else Palette.redEdge,
        modifier = Modifier
            .background((if (above) Palette.green else Palette.red).copy(alpha = 0.15f), CircleShape)
            .padding(horizontal = Space.s, vertical = 3.dp)
            .semantics { contentDescription = label },
    )
}

/** A scrolling column with the screens' standard padding. */
@Composable
fun ScreenColumn(
    modifier: Modifier = Modifier,
    spacing: Dp = Space.m,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(PaddingValues(Space.l)),
        verticalArrangement = Arrangement.spacedBy(spacing),
        content = content,
    )
}

@Composable
fun FootnoteText(text: String) {
    Text(text, style = Type.footnote, color = Palette.inkSoft)
}

@Composable
fun Centered(text: String, style: TextStyle, color: Color) {
    Text(text, style = style, color = color, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
}
