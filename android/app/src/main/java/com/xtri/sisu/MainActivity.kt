package com.xtri.sisu

import android.Manifest
import android.app.Application
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument

class SisuApp : Application() {
    lateinit var scores: Scores
        private set

    override fun onCreate() {
        super.onCreate()
        scores = Scores(this)
        Push.init(this)
    }
}

/** From the home dashboard, the simulator is three questions and an answer: scores, state, course, result. */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        openFrom(intent)
        val scores = (application as SisuApp).scores
        setContent { SisuTheme { App(scores) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        openFrom(intent)
    }

    /** A tapped notification about a course carries its code (FCM data is always text). */
    private fun openFrom(intent: Intent?) {
        val code = intent?.extras?.let { it.getString(Push.EXTRA_COURSE) ?: it.getInt(Push.EXTRA_COURSE, 0).toString() }
        code?.toIntOrNull()?.takeIf { it > 0 }?.let { Push.opened = it }
        intent?.removeExtra(Push.EXTRA_COURSE)
    }
}

@Composable
private fun App(scores: Scores) {
    val nav = rememberNavController()
    val back: () -> Unit = { nav.popBackStack() }

    // Permission or token may have changed while the app was away (Settings, a restore).
    LifecycleResumeEffect(Unit) {
        Push.register()
        onPauseOrDispose {}
    }
    // A tapped notification about a course opens its result over the home.
    val opened = Push.opened
    LaunchedEffect(opened) {
        if (opened != null) {
            nav.navigate("result/$opened") { popUpTo("home") }
            Push.opened = null
        }
    }

    NavHost(nav, startDestination = "home") {
        composable("home") {
            HomeScreen(scores, onSimulate = { nav.navigate("scores") }, onOpen = { nav.navigate("result/$it") })
        }
        composable("scores") { ScoresStep(scores, onBack = back, onNext = { nav.navigate("state") }) }
        composable("state") { StateStep(scores, onBack = back, onNext = { nav.navigate("course") }) }
        composable("course") { CourseStep(scores, onBack = back, onOpen = { nav.navigate("result/$it") }) }
        composable("result/{code}", arguments = listOf(navArgument("code") { type = NavType.IntType })) { entry ->
            ResultScreen(entry.arguments?.getInt("code") ?: 0, scores, onBack = back)
        }
    }
}

/**
 * Turns on something that needs notifications: asks for the permission on Android 13 and later,
 * and points to the settings when the student refused it before.
 */
@Composable
fun rememberWithNotifications(): (() -> Unit) -> Unit {
    val context = LocalContext.current
    var pending by remember { mutableStateOf<(() -> Unit)?>(null) }
    var askSettings by remember { mutableStateOf(false) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted && Push.allowed()) pending?.invoke() else askSettings = true
        pending = null
    }
    if (askSettings) {
        AlertDialog(
            onDismissRequest = { askSettings = false },
            title = { Text("Notificações desativadas") },
            text = { Text("Para receber os avisos, permita as notificações do Passei nas configurações do Android.") },
            confirmButton = {
                TextButton({
                    askSettings = false
                    context.startActivity(
                        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                            .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName),
                    )
                }) { Text("Abrir configurações") }
            },
            dismissButton = { TextButton({ askSettings = false }) { Text("Agora não") } },
        )
    }
    return { action ->
        when {
            Push.allowed() -> action()
            Build.VERSION.SDK_INT >= 33 -> {
                pending = action
                launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
            else -> askSettings = true  // notifications turned off for the app in the settings
        }
    }
}
