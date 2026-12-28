package com.xtri.sisu

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.compose.ui.graphics.toArgb
import kotlinx.coroutines.runBlocking
import android.content.pm.PackageManager
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Push notifications: the courses the student follows and the general SISU alerts, as on iOS.
 * The list lives on the phone. The server gets only the FCM token, the followed course and modality codes and
 * the general switch, never the scores.
 */
object Push {
    const val MAX_COURSES = 30  // the server refuses more (web/lib/push-validation.ts)
    const val CHANNEL = "sisu"
    const val EXTRA_COURSE = "course_code"

    private lateinit var app: Context
    private val prefs by lazy { app.getSharedPreferences("push", Context.MODE_PRIVATE) }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val sendLock = Mutex()
    private val modes = androidx.compose.runtime.mutableStateMapOf<Int, Int>()
    fun mode(code: Int) = modes[code] ?: 41
    val followed = mutableStateListOf<Int>()
    var general by mutableStateOf(false)
        private set
    /** The course a tapped notification asks to open; the navigation consumes it. */
    var opened by mutableStateOf<AlertTarget?>(null)

    private var token: String?
        get() = prefs.getString("token", null)
        set(value) = prefs.edit().putString("token", value).apply()

    /** The last state the server accepted, so launches without changes send nothing. */
    private var synced: String? = null

    fun init(context: Context) {
        app = context.applicationContext
        followed.addAll(prefs.getString("courses", "").orEmpty().split(',').mapNotNull(String::toIntOrNull))
        followed.forEach { modes[it] = prefs.getInt("mode.$it", 41) }
        general = prefs.getBoolean("general", false)
        createChannel()
    }

    val wantsPush get() = general || followed.isNotEmpty()

    fun isFollowing(code: Int) = code in followed

    /** Android 13 and later ask before showing notifications; older versions allow them by default. */
    fun allowed(): Boolean =
        (Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            NotificationManagerCompat.from(app).areNotificationsEnabled()

    /** Unfollows, or follows once notifications are allowed. Returns false when the list is full. */
    fun toggle(code: Int, modality: Int): Boolean {
        if (code in followed && mode(code) == modality) {
            modes.remove(code)
            prefs.edit().remove("mode.$code").apply()
            followed.remove(code)
        } else {
            if (code !in followed && followed.size >= MAX_COURSES) return false
            modes[code] = modality
            prefs.edit().putInt("mode.$code", modality).apply()
            if (code !in followed) followed.add(code)
        }
        save()
        register()
        return true
    }

    fun updateGeneral(on: Boolean) {
        general = on
        save()
        register()
    }

    private fun save() {
        prefs.edit().putString("courses", followed.joinToString(",")).putBoolean("general", general).apply()
    }

    /** On launch and after a change: the token can rotate, so a device that wants pushes registers again. */
    fun register() {
        if (!BuildConfig.HAS_FIREBASE || FirebaseApp.getApps(app).isEmpty()) return
        if (!wantsPush && token == null) return
        FirebaseMessaging.getInstance().token.addOnSuccessListener { registered(it) }
    }

    fun registered(newToken: String) {
        token = newToken
        scope.launch { sendLock.withLock { sync() } }
    }

    /** Sends the whole state; the server keeps exactly that (and forgets a device that wants nothing). */
    private suspend fun sync() {
        val token = token ?: return
        val courses = followed.toList()
        val signature = "$token|$courses|${courses.map(::mode)}|$general"
        if (signature == synced) return
        val body = buildJsonObject {
            put("token", token)
            put("platform", "android")
            put("environment", "production")
            put("courses", JsonArray(courses.map(::JsonPrimitive)))
            put("modalities", buildJsonObject { courses.forEach { put(it.toString(), mode(it)) } })
            put("general", general)
        }
        if (runCatching { Api.post("push/devices", body.toString()) }.getOrNull() == 204) synced = signature
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT < 26) return
        val channel = NotificationChannel(CHANNEL, "Avisos do SISU", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Avisos gerais do SISU"
        }
        val manager = app.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(channel)
        manager.createNotificationChannel(NotificationChannel("sisu_cuts", "Cortes dos meus cursos", NotificationManager.IMPORTANCE_HIGH))
    }

    var foreground = false

    // FCM calls the service on a worker. Finish persisting and posting before the
    // service returns; do not leave an untracked job in a background process.
    @Suppress("MissingPermission")
    fun receive(item: Bulletin) = runBlocking(Dispatchers.Main.immediate) {
        if (Inbox.items.any { it.id == item.id }) return@runBlocking
        Inbox.receive(item, foreground)
        if (foreground || !allowed()) return@runBlocking
        val channel = if (item.group == Topic.Course) "sisu_cuts" else CHANNEL
        val requestId = item.id.hashCode()
        val intent = Intent(app, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("event_id", item.id)
            item.targets.singleOrNull()?.let { putExtra(EXTRA_COURSE, it.id.toString()) }
        }
        val pending = PendingIntent.getActivity(app, requestId, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val alert = NotificationCompat.Builder(app, channel)
            .setSmallIcon(R.drawable.ic_notification).setColor(Palette.accent.toArgb())
            .setContentTitle(item.title).setContentText(item.body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(item.body))
            .setAutoCancel(true).setContentIntent(pending).build()
        NotificationManagerCompat.from(app).notify(item.targets.singleOrNull()?.id ?: requestId, alert)
    }
}

/** Receives the FCM token and data messages for the local inbox. */
class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        Push.registered(token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // New messages use data-only FCM. Handle older foreground payloads as well.
        val data = message.data.toMutableMap()
        data.putIfAbsent("event_id", message.messageId ?: java.util.UUID.randomUUID().toString())
        data.putIfAbsent("title", message.notification?.title ?: "Passei no SISU")
        data.putIfAbsent("body", message.notification?.body.orEmpty())
        Bulletin.from(data)?.let(Push::receive)
    }
}
