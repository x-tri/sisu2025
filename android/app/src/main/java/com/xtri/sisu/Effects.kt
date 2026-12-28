package com.xtri.sisu

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.SoundPool
import android.util.Log
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp

enum class Cue(val resource: Int) {
    Tap(R.raw.xt_tap), Select(R.raw.xt_select), Press(R.raw.xt_press), Hello(R.raw.xt_hello),
    Idea(R.raw.xt_idea), Review(R.raw.xt_review), Correct(R.raw.xt_correct), Points(R.raw.xt_points),
    Complete(R.raw.xt_complete), Level(R.raw.xt_level), Bell(R.raw.xt_bell)
}

val LocalEffects = staticCompositionLocalOf<Effects> { error("Missing activity effects") }

/** Main thread only. One short sample at a time, never take focus from other media. */
class Effects(private val view: View) {
    private val prefs = view.context.getSharedPreferences("effects", Context.MODE_PRIVATE)
    private val audio = view.context.getSystemService(AudioManager::class.java)
    private val pool = SoundPool.Builder().setMaxStreams(1).setAudioAttributes(
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
    ).build()
    private val loaded = mutableSetOf<Int>()
    private var pending: Cue? = null
    private var active = false
    private var stream = 0
    var sound by mutableStateOf(prefs.getBoolean("sound", true)); private set
    var silent by mutableStateOf(prefs.getBoolean("silent", false)); private set
    var vibration by mutableStateOf(prefs.getBoolean("vibration", true)); private set
    private val ids = mutableMapOf<Cue, Int>()
    init {
        pool.setOnLoadCompleteListener { _, id, status ->
            if (status == 0) {
                loaded += id
                pending?.takeIf { ids[it] == id }?.let { play(it, false) }
            } else Log.w("SisuAudio", "Sample $id unavailable: $status")
        }
        Cue.entries.forEach { ids[it] = pool.load(view.context, it.resource, 1) }
    }
    private fun stop() {
        pending = null
        if (stream != 0) pool.stop(stream)
        stream = 0
    }
    fun resume() { active = true }
    fun pause() { active = false; stop() }
    fun release() { pause(); pool.release() }
    fun changeSound(on: Boolean) {
        sound = on
        prefs.edit().putBoolean("sound", on).apply()
        if (on) play(Cue.Select) else stop()
    }
    fun changeSilent(on: Boolean) {
        silent = on
        prefs.edit().putBoolean("silent", on).apply()
        play(Cue.Select)
    }
    fun changeVibration(on: Boolean) {
        vibration = on
        prefs.edit().putBoolean("vibration", on).apply()
        play(Cue.Tap)
    }
    fun play(cue: Cue, tactile: Boolean = true) {
        if (!active) return
        if (tactile && vibration) view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
        stop()
        if (!sound || (!silent && audio.ringerMode != AudioManager.RINGER_MODE_NORMAL)) return
        val id = ids.getValue(cue)
        if (id !in loaded) { pending = cue; return }
        val volume = when (cue) {
            Cue.Select, Cue.Tap, Cue.Press -> 1f
            Cue.Correct, Cue.Bell, Cue.Complete -> .68f
            else -> .84f
        }
        stream = pool.play(id, volume, volume, 1, 0, 1f)
        if (BuildConfig.DEBUG) Log.d("SisuAudio", "$cue stream=$stream")
    }
}

@Composable
fun SoundControls() {
    val fx = LocalEffects.current
    var show by remember { mutableStateOf(false) }
    IconButton(onClick = { fx.play(Cue.Tap); show = true }) {
        Icon(if (fx.sound) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff,
            "Sons do app", tint = Palette.navy)
    }
    if (show) AlertDialog(onDismissRequest = { show = false }, title = { Text("Sons e vibração") }, text = {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            SoundOption("Sons do app", fx.sound, change = fx::changeSound)
            SoundOption("Tocar mesmo no modo silencioso", fx.silent, fx.sound, fx::changeSilent)
            TextButton({ fx.play(Cue.Hello) }, enabled = fx.sound) { Text("Testar som") }
            Text("Confira o volume de mídia e se há fones ou uma caixa Bluetooth conectada.", style = Type.footnote)
            SoundOption("Resposta tátil", fx.vibration, change = fx::changeVibration)
        }
    }, confirmButton = { TextButton({ fx.play(Cue.Tap); show = false }) { Text("OK") } })
}

@Composable
private fun SoundOption(label: String, value: Boolean, enabled: Boolean = true, change: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp)
        .toggleable(value = value, enabled = enabled, role = Role.Switch, onValueChange = change),
        verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f))
        Switch(value, null, enabled = enabled)
    }
}

enum class Pose(val image: Int, val cue: Cue) {
    Eyes(R.drawable.mascot_eyes, Cue.Tap), Thumb(R.drawable.mascot_thumb, Cue.Points),
    Wait(R.drawable.mascot_wait, Cue.Select), Near(R.drawable.mascot_near, Cue.Select),
    Jump(R.drawable.mascot_jump, Cue.Correct), Idea(R.drawable.mascot_idea, Cue.Idea),
    Love(R.drawable.mascot_love, Cue.Complete), Bell(R.drawable.mascot_bell, Cue.Bell),
    Cap(R.drawable.mascot_cap, Cue.Level)
}

@Composable
fun Reaction(pose: Pose, modifier: Modifier = Modifier, gaze: Int = 2, animate: Boolean = true, interactive: Boolean = true) {
    val fx = LocalEffects.current
    val sheet = ImageBitmap.imageResource(pose.image)
    val frame = remember(pose) { Animatable(0f) }
    var replay by remember { mutableIntStateOf(0) }
    val eyes = pose == Pose.Eyes
    val side = sheet.width / if (eyes) 5 else 6
    LaunchedEffect(pose, replay) {
        if (!eyes && animate) {
            frame.snapTo(0f)
            frame.animateTo(24f, tween(if (pose == Pose.Wait) 1250 else 1650, easing = LinearEasing))
            if (pose != Pose.Idea) frame.snapTo(0f)
        }
    }
    val gesture = if (eyes || !interactive) Modifier else Modifier.clickable(role = Role.Button) { fx.play(pose.cue); replay++ }
    Canvas(modifier.aspectRatio(1f).then(gesture)
        .semantics { contentDescription = if (eyes || !interactive) "Mascote" else "Repetir reação do mascote" }) {
        val index = if (eyes) gaze.coerceIn(0, 4) else frame.value.toInt().coerceIn(0, 23)
        drawImage(sheet, IntOffset(index % 6 * side, index / 6 * side), IntSize(side, side),
            dstSize = IntSize(size.width.toInt(), size.height.toInt()))
    }
}
