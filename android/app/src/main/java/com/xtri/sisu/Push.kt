package com.xtri.sisu

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.toArgb
import androidx.core.app.NotificationCompat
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
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * Push notifications: the courses the student follows and the general SISU alerts, as on iOS.
 * The list lives on the phone. The server gets only the FCM token, the followed course codes and
 * the general switch, never the scores.
 */
object Push {
    const val MAX_COURSES = 30  // the server refuses more (web/lib/push-validation.ts)
    const val CHANNEL = "sisu"
    const val EXTRA_COURSE = "course_code"

    private lateinit var app: Context
    private val prefs by lazy { app.getSharedPreferences("push", Context.MODE_PRIVATE) }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    val followed = mutableStateListOf<Int>()
    var general by mutableStateOf(false)
        private set
    /** The course a tapped notification asks to open; the navigation consumes it. */
    var opened by mutableStateOf<Int?>(null)

    private var token: String?
        get() = prefs.getString("token", null)
        set(value) = prefs.edit().putString("token", value).apply()

    /** The last state the server accepted, so launches without changes send nothing. */
    private var synced: String? = null

    fun init(context: Context) {
        app = context.applicationContext
        followed.addAll(prefs.getString("courses", "").orEmpty().split(',').mapNotNull(String::toIntOrNull))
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
    fun toggle(code: Int): Boolean {
        if (code in followed) {
            followed.remove(code)
        } else {
            if (followed.size >= MAX_COURSES) return false
            followed.add(code)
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
        sync()
    }

    /** Sends the whole state; the server keeps exactly that (and forgets a device that wants nothing). */
    private fun sync() {
        val token = token ?: return
        val courses = followed.toList()
        val signature = "$token|$courses|$general"
        if (signature == synced) return
        val body = buildJsonObject {
            put("token", token)
            put("platform", "android")
            put("environment", "production")
            put("courses", JsonArray(courses.map(::JsonPrimitive)))
            put("general", general)
        }
        scope.launch {
            // A failed sync is retried on the next launch or change.
            if (runCatching { Api.post("push/devices", body.toString()) }.getOrNull() == 204) synced = signature
        }
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT < 26) return
        val channel = NotificationChannel(CHANNEL, "Avisos do SISU", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Mudanças na nota de corte dos cursos que você acompanha e avisos gerais do SISU"
        }
        app.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    /** Shows a notification that arrived with the app open; in the background the system shows it. */
    fun show(context: Context, title: String, body: String, course: Int?) {
        if (!allowed()) return
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (course != null) putExtra(EXTRA_COURSE, course.toString())
        }
        val pending = PendingIntent.getActivity(
            context, course ?: 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val notification = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(Palette.accent.toArgb())
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pending)
            .build()
        @Suppress("MissingPermission")
        NotificationManagerCompat.from(context).notify(course ?: title.hashCode(), notification)
    }
}

/** Receives the FCM token and the messages that arrive while the app is open. */
class PushService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        Push.registered(token)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.notification?.title ?: message.data["title"] ?: return
        val body = message.notification?.body ?: message.data["body"].orEmpty()
        Push.show(this, title, body, message.data[Push.EXTRA_COURSE]?.toIntOrNull()?.takeIf { it > 0 })
    }
}
