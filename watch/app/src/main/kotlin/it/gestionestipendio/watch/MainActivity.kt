package it.gestionestipendio.watch

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.wear.compose.material3.AppScaffold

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

    @Composable
    private fun Content() {
        val state by viewModel.state.collectAsStateWithLifecycle()
        when {
            !state.ready -> Unit
            !state.loggedIn && state.snapshot == null -> ConnectScreen()
            else -> HomeScreen(state, onSync = viewModel::sync, onAnother = viewModel::anotherCuriosity)
        }
    }
}
