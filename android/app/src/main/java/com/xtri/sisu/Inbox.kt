package com.xtri.sisu

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.*
import kotlinx.coroutines.*
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
data class AlertTarget(val id: Int, val mode: Int? = null, val edition: Int? = null) {
    companion object {
        fun parse(raw: String?, code: Int?) = raw.orEmpty().split(',').take(30).mapNotNull { part ->
            val fields = part.split(':')
            if (fields.size != 3) return@mapNotNull null
            val id = fields[0].toIntOrNull() ?: return@mapNotNull null
            val mode = fields[1].toIntOrNull() ?: return@mapNotNull null
            val edition = fields[2].toIntOrNull() ?: return@mapNotNull null
            AlertTarget(id, mode, edition).takeIf { id > 0 && mode > 0 && edition % 10 in 1..2 }
        }.distinctBy { it.id }.ifEmpty { listOfNotNull(code?.takeIf { it > 0 }?.let { AlertTarget(it) }) }
    }
}

enum class Topic(val label: String) { Course("Cursos"), Sisu("SISU"), News("Novidades"), Medal("Conquistas") }

@Serializable
data class Bulletin(
    val id: String, val title: String, val body: String, val group: Topic,
    val date: Long = System.currentTimeMillis(), val targets: List<AlertTarget> = emptyList(),
    val direction: String? = null, val medal: Award? = null, val read: Boolean = false,
) {
    val pose get() = medal?.pose ?: when (direction) {
        "down" -> Pose.Thumb
        "up" -> Pose.Idea
        else -> Pose.Bell
    }
    companion object {
        const val RELEASE = "news:inbox-1"
        fun release(count: Int) = Bulletin(RELEASE, "Agora o sino guarda seus avisos",
            if (count == 0) "Encontre as novidades do SISU e suas conquistas num só lugar. Toque no sino para voltar quando quiser."
            else "Você já ganhou ${if (count == 1) "1 medalha" else "$count medalhas"}. As próximas conquistas e novidades ficam aqui, mesmo se você dispensar o aviso.", Topic.News)
        fun from(data: Map<String, String>): Bulletin? {
            val id = data["event_id"]?.takeIf { it.length in 1..100 } ?: return null
            val targets = AlertTarget.parse(data["targets"], data["course_code"]?.toIntOrNull())
            val group = if (targets.isEmpty() || data["category"] == "sisu") Topic.Sisu else Topic.Course
            return Bulletin(id, data["title"]?.take(120) ?: return null, data["body"].orEmpty().take(450),
                group, targets = targets, direction = data["direction"])
        }
    }
}

@Serializable
data class Feed(val version: Int, val items: List<Post>) {
    @Serializable data class Post(val id: String, val title: String, val body: String, val timestamp: Long, val courseCode: Int? = null)
}

internal fun List<Bulletin>.receiving(item: Bulletin): List<Bulletin> =
    if (any { it.id == item.id }) this else (listOf(item) + this).sortedByDescending { it.date }.take(100)

internal fun shouldInvite(firstLaunch: Boolean, available: Boolean, wantsPush: Boolean, openingAlert: Boolean) =
    firstLaunch && available && !wantsPush && !openingAlert

object Inbox {
    private lateinit var prefs: SharedPreferences
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    var items by mutableStateOf(emptyList<Bulletin>())
        private set
    val unread get() = items.count { !it.read }
    var supportsModes by mutableStateOf(false)
    var banners by mutableStateOf(true)
        private set
    var news by mutableStateOf(true)
        private set
    var featured by mutableStateOf<Bulletin?>(null)
    var inviting by mutableStateOf(false)
    var presenting by mutableStateOf(false)
    var banner by mutableStateOf<Bulletin?>(null)
    var selected by mutableStateOf<Bulletin?>(null)
    private var lastRefresh = 0L
    private var returning = false
    private var started = false

    fun init(context: Context) {
        prefs = context.getSharedPreferences("inbox", Context.MODE_PRIVATE)
        items = runCatching { Api.json.decodeFromString<List<Bulletin>>(prefs.getString("items", "[]")!!) }.getOrDefault(emptyList())
        banners = prefs.getBoolean("banners", true)
        news = prefs.getBoolean("news", true)
        returning = context.getSharedPreferences("progress", Context.MODE_PRIVATE).contains("v1")
    }

    fun start(awards: Set<Award>) {
        if (started) return
        started = true
        // No prompt over an update, a push deep link or the return from the permission dialog.
        val seenRelease = prefs.getBoolean(Bulletin.RELEASE, false)
        val firstLaunch = !returning && !seenRelease && !prefs.getBoolean("opened", false)
        prefs.edit().putBoolean("opened", true).apply()
        inviting = shouldInvite(firstLaunch, BuildConfig.HAS_FIREBASE, Push.wantsPush, Push.opened != null || presenting)
        if (seenRelease) return
        val item = Bulletin.release(awards.size)
        receive(item, false)
        if (returning && Push.opened == null && !presenting && news) featured = item
        else prefs.edit().putBoolean(Bulletin.RELEASE, true).apply()
    }
    fun seenRelease() {
        prefs.edit().putBoolean(Bulletin.RELEASE, true).apply()
        mark(Bulletin.RELEASE)
    }
    fun updatePreferences(showBanners: Boolean = banners, showNews: Boolean = news) {
        banners = showBanners
        news = showNews
        prefs.edit().putBoolean("banners", banners).putBoolean("news", news).apply()
    }
    private fun store(rows: List<Bulletin>) {
        items = rows
        prefs.edit().putString("items", Api.json.encodeToString(rows)).apply()
    }
    fun receive(item: Bulletin, animate: Boolean) {
        val merged = items.receiving(item)
        if (merged === items) return
        store(merged)
        if (animate && banners && featured == null && !presenting && !inviting) banner = item
    }
    fun mark(id: String? = null) = store(items.map { if (id == null || it.id == id) it.copy(read = true) else it })
    fun show(item: Bulletin, direct: Boolean = false) {
        inviting = false
        featured = null
        banner = null
        receive(item, false)
        mark(item.id)
        if (direct && item.targets.size == 1) go(item.targets.first())
        else { selected = item; presenting = true }
    }
    fun go(target: AlertTarget) {
        inviting = false
        presenting = false
        selected = null
        featured = null
        Push.opened = target
    }
    fun preview() {
        presenting = false
        banner = Bulletin("example", "Assim chegam seus avisos", "Este é um teste. Deslize para cima para fechar ou toque para abrir a central.", Topic.News)
    }
    fun refresh() {
        val now = System.currentTimeMillis()
        if (now - lastRefresh < 60_000) return
        lastRefresh = now
        scope.launch {
            val feed = runCatching { Api.inbox() }.getOrNull() ?: return@launch
            supportsModes = feed.version >= 2
            val last = prefs.getLong("cursor", 0L)
            feed.items.asReversed().filter { it.timestamp > last }.forEach { post ->
                receive(Bulletin(post.id, post.title, post.body, Topic.Sisu, post.timestamp,
                    AlertTarget.parse(null, post.courseCode)), post == feed.items.first() && now - post.timestamp < 86_400_000)
            }
            val timestamp = feed.items.firstOrNull()?.timestamp ?: return@launch
            prefs.edit().putLong("cursor", maxOf(last, timestamp)).apply()
        }
    }
}
