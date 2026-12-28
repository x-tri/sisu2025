package com.xtri.sisu

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalAccessibilityManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import java.text.DateFormat
import java.util.Date
import kotlin.math.roundToInt

@Composable
fun InboxBell() {
    val fx = LocalEffects.current
    IconButton(onClick = { fx.play(Cue.Tap); Inbox.banner = null; Inbox.presenting = true }) {
        BadgedBox(badge = {
            if (Inbox.unread > 0) Badge(containerColor = Palette.accent, contentColor = Palette.navy) {
                Text(Inbox.unread.toString(), fontWeight = FontWeight.Bold)
            }
        }) { Icon(Icons.Default.Notifications, "Seus avisos", tint = Palette.navy) }
    }
}

@Composable
fun InboxHost(editing: Boolean) {
    val fx = LocalEffects.current
    val data = LocalShelf.current.data
    var previous by remember { mutableStateOf(data.awards) }
    LaunchedEffect(data.awards) {
        for (award in data.awards - previous) {
            Inbox.receive(Bulletin("medal:${award.name}", award.title, data.hint(award), Topic.Medal, medal = award), false)
        }
        previous = data.awards
    }
    NotificationInvitation()
    Inbox.featured?.let { item ->
        StrategySheet("Novidade no Passei", { Inbox.featured = null }) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp)) {
                var arrive by remember { mutableStateOf(false) }
                LaunchedEffect(Unit) { Inbox.seenRelease(); fx.play(Cue.Hello); arrive = true }
                Box(Modifier.fillMaxWidth().height(178.dp).clip(RoundedCornerShape(26.dp))
                    .background(Brush.linearGradient(listOf(Palette.navySoft, Palette.navy))), contentAlignment = Alignment.Center) {
                    Box(Modifier.size(115.dp).background(Palette.medals[0], CircleShape))
                    androidx.compose.animation.AnimatedVisibility(arrive, enter = slideInVertically(spring(dampingRatio = 0.73f, stiffness = 420f)) { -it }) {
                        Reaction(Pose.Bell, Modifier.size(156.dp))
                    }
                }
                Text(item.title, style = Type.display, color = Palette.navy, textAlign = TextAlign.Center)
                Text(item.body, style = Type.body, color = Palette.inkSoft, textAlign = TextAlign.Center)
                PrimaryButton("Ver meus avisos") { Inbox.featured = null; Inbox.presenting = true }
                TextButton({ Inbox.featured = null }) { Text("Agora não", color = Palette.navy) }
            }
        }
    }
    if (Inbox.presenting) InboxSheet()
    val current = Inbox.banner
    LaunchedEffect(editing, current) { if (editing) Inbox.banner = null }
    AnimatedContent(targetState = current?.takeUnless { editing || Inbox.presenting },
        transitionSpec = {
            (slideInVertically(spring(dampingRatio = 0.83f, stiffness = 460f)) { -it } + fadeIn()) togetherWith
                (slideOutVertically(tween(160)) { -it } + fadeOut(tween(150))) using SizeTransform(clip = false)
        }, label = "aviso") { item ->
        if (item != null) Incoming(item) else Spacer(Modifier.fillMaxWidth())
    }
}

@Composable
private fun NotificationInvitation() {
    // Keep the launcher registered while the system owns the screen, also across rotation.
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted && Push.allowed()) Push.updateGeneral(true)
    }
    if (!Inbox.inviting) return
    StrategySheet("Avisos do SISU", { Inbox.inviting = false }) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Box(Modifier.fillMaxWidth().height(132.dp).clip(RoundedCornerShape(24.dp))
                .background(Brush.linearGradient(listOf(Palette.navySoft, Palette.navy))), contentAlignment = Alignment.Center) {
                Box(Modifier.size(96.dp).background(Palette.medals[0], CircleShape))
                Reaction(Pose.Bell, Modifier.size(132.dp))
            }
            Text("Quer receber avisos do SISU?", style = Type.display, color = Palette.navy,
                textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
            Text("A gente te avisa quando as inscrições abrirem e quando saírem as parciais e o resultado, mesmo com o Passei fechado.",
                style = Type.body, color = Palette.inkSoft, textAlign = TextAlign.Center)
            PrimaryButton("Ativar notificações") {
                Inbox.inviting = false
                if (Push.allowed()) Push.updateGeneral(true)
                else if (Build.VERSION.SDK_INT >= 33) launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
            TextButton({ Inbox.inviting = false }, modifier = Modifier.fillMaxWidth()) {
                Text("Agora não", color = Palette.navy)
            }
        }
    }
}

@Composable
private fun Incoming(item: Bulletin) {
    val fx = LocalEffects.current
    val accessibility = LocalAccessibilityManager.current
    var drag by remember { mutableFloatStateOf(0f) }
    val offset by animateFloatAsState(drag, label = "arraste")
    LaunchedEffect(item.id) {
        fx.play(item.pose.cue)
        delay(accessibility?.calculateRecommendedTimeoutMillis(7000L, containsText = true, containsIcons = true, containsControls = true) ?: 7000L)
        if (Inbox.banner?.id == item.id) Inbox.banner = null
    }
    Surface(Modifier.statusBarsPadding().padding(horizontal = 12.dp, vertical = 6.dp).fillMaxWidth()
        .offset { IntOffset(0, offset.roundToInt()) }
        .semantics { liveRegion = LiveRegionMode.Polite }
        .pointerInput(item.id) {
            detectVerticalDragGestures(onDragCancel = { drag = 0f }, onDragEnd = {
                if (drag < -38.dp.toPx()) Inbox.banner = null else drag = 0f
            }) { change, dy -> change.consume(); drag = minOf(0f, drag + dy) }
        }, shape = RoundedCornerShape(22.dp), color = Palette.surface, shadowElevation = 10.dp) {
        Row(Modifier.padding(start = 8.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).clickable {
                if (item.id == "example") { Inbox.banner = null; Inbox.presenting = true }
                else Inbox.show(item, direct = true)
            }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Space.s)) {
                Reaction(item.pose, Modifier.size(64.dp), interactive = false)
                Column {
                    Text(item.title, style = Type.headline, color = Palette.navy, maxLines = 2)
                    Text(item.body, style = Type.subheadline, color = Palette.ink, maxLines = 3)
                }
            }
            IconButton({ Inbox.banner = null }) { Icon(Icons.Default.Close, "Dispensar aviso", tint = Palette.inkSoft) }
        }
    }
}

@Composable
private fun InboxSheet() {
    val fx = LocalEffects.current
    var filter by remember { mutableStateOf<Topic?>(null) }
    var settings by remember { mutableStateOf(false) }
    val detail = Inbox.selected
    val close = {
        when {
            detail != null -> Inbox.selected = null
            settings -> settings = false
            else -> Inbox.presenting = false
        }
    }
    StrategySheet(if (settings) "Preferências" else detail?.group?.label ?: "Seus avisos", close) {
        Column(Modifier.fillMaxWidth().weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Space.m)) {
            if (settings) {
                Setting("Avisos animados", Inbox.banners) { Inbox.updatePreferences(showBanners = it) }
                Setting("Mostrar novidades ao atualizar", Inbox.news) { Inbox.updatePreferences(showNews = it) }
                GeneralAlertsCard()
                Text("Para acompanhar um curso, escolha a modalidade na tela do resultado e ative o aviso. O acompanhamento vale para a edição ativa.", style = Type.footnote)
            } else if (detail != null) {
                Illustration(detail, Modifier.size(138.dp).align(Alignment.CenterHorizontally))
                Text(detail.title, style = Type.screenTitle, color = Palette.navy)
                Text(detail.body, style = Type.body)
                Text(DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT, java.util.Locale.forLanguageTag("pt-BR")).format(Date(detail.date)), style = Type.footnote, color = Palette.inkSoft)
                detail.targets.forEach { target ->
                    val course = LocalShelf.current.data.recent.firstOrNull { it.id == target.id }?.title ?: "Curso ${target.id}"
                    PrimaryButton("Abrir $course") { Inbox.go(target) }
                }
                if (detail.id == Bulletin.RELEASE) PrimaryButton("Rever novidade") {
                    Inbox.presenting = false
                    Inbox.selected = null
                    Inbox.featured = detail
                }
            } else {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(if (Inbox.unread == 0) "Tudo em dia" else "${Inbox.unread} por ler", Modifier.weight(1f), style = Type.headline, color = Palette.navy)
                    if (Inbox.unread > 0) TextButton({ fx.play(Cue.Select); Inbox.mark() }) { Text("Marcar tudo como lido", color = Palette.accentEdge) }
                    IconButton({ settings = true }) { Icon(Icons.Default.Settings, "Preferências dos avisos", tint = Palette.navy) }
                }
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    (listOf(null) + Topic.entries).forEach { category ->
                        val active = category == filter
                        Text(category?.label ?: "Todos", Modifier.heightIn(min = 44.dp).clip(CircleShape)
                            .background(if (active) Palette.navy else Palette.track).semantics { selected = active }
                            .clickable { fx.play(Cue.Tap); filter = category }.padding(horizontal = 14.dp, vertical = 12.dp),
                            style = Type.subheadline, color = if (active) Palette.surface else Palette.inkSoft, fontWeight = FontWeight.Bold)
                    }
                }
                val rows = Inbox.items.filter { filter == null || it.group == filter }
                if (rows.isEmpty()) Text("Nada por aqui ainda. Os próximos avisos desta categoria vão aparecer aqui.", color = Palette.inkSoft)
                rows.forEach { item ->
                    Row(Modifier.fillMaxWidth().rowButton { Inbox.show(item) }.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Illustration(item, Modifier.size(52.dp), true)
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                if (!item.read) Box(Modifier.size(9.dp).background(Palette.accent, CircleShape).semantics { contentDescription = "Não lido" })
                                Text(item.group.label, Modifier.padding(start = 4.dp).weight(1f), style = Type.caption, color = Palette.accentEdge, fontWeight = FontWeight.Bold)
                                Text(DateFormat.getDateInstance(DateFormat.SHORT, java.util.Locale.forLanguageTag("pt-BR")).format(Date(item.date)), style = Type.caption, color = Palette.inkSoft)
                            }
                            Text(item.title, style = Type.headline, color = Palette.navy)
                            Text(item.body, style = Type.subheadline, color = Palette.inkSoft)
                        }
                    }
                    HorizontalDivider(color = Palette.line)
                }
            }
        }
        if (!settings && detail == null) SoftButton("Testar aviso animado") { Inbox.preview() }
    }
}

@Composable
private fun Illustration(item: Bulletin, modifier: Modifier, still: Boolean = false) {
    if (item.medal != null) Image(painterResource(item.medal.image), null, modifier)
    else Reaction(item.pose, modifier, animate = !still, interactive = !still)
}

@Composable
private fun Setting(text: String, value: Boolean, change: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(text, Modifier.weight(1f), style = Type.headline, color = Palette.navy)
        Switch(checked = value, onCheckedChange = change, modifier = Modifier.semantics { contentDescription = text })
    }
}
