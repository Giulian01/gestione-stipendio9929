package it.gestionestipendio.watch

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.remote.interactions.RemoteActivityHelper

class MainActivity : ComponentActivity() {
    private val viewModel: WatchViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            WatchTheme {
                AppScaffold { Content() }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        viewModel.onResume()
    }

    private fun openOnPhone(url: String) {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)
        // Senza telefono vicino non succede nulla: indirizzo e codice restano sullo schermo
        RemoteActivityHelper(this).startRemoteActivity(intent)
    }

    @Composable
    private fun Content() {
        val state by viewModel.state.collectAsStateWithLifecycle()
        when {
            !state.ready -> Unit
            !state.loggedIn && (state.snapshot == null || state.login != Login.Idle) -> {
                DisposableEffect(Unit) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    onDispose { window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
                }
                LoginScreen(state, onStart = viewModel::startLogin, onOpenPhone = ::openOnPhone)
            }
            else -> HomeScreen(
                state,
                onSync = viewModel::sync,
                onLogin = viewModel::startLogin,
                onAnother = viewModel::anotherCuriosity,
            )
        }
    }
}
