package it.gestionestipendio.watch

import android.app.RemoteInput
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.speech.RecognizerIntent
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import androidx.wear.input.RemoteInputIntentHelper
import androidx.wear.input.wearableExtender
import androidx.wear.remote.interactions.RemoteActivityHelper

private const val KEY_TEXT = "testo"

class MainActivity : ComponentActivity() {
    private val viewModel: WatchViewModel by viewModels()
    private var addRequested by mutableStateOf(false)
    private var onText: ((String) -> Unit)? = null

    private val speech = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let { onText?.invoke(it) }
    }
    private val textInput = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        result.data?.let { RemoteInput.getResultsFromIntent(it)?.getCharSequence(KEY_TEXT) }?.let { onText?.invoke(it.toString()) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) addRequested = intent.getBooleanExtra(EXTRA_ADD, false)
        setContent {
            WatchTheme {
                AppScaffold { Navigation() }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.getBooleanExtra(EXTRA_ADD, false)) addRequested = true
    }

    override fun onResume() {
        super.onResume()
        viewModel.onResume()
    }

    /** Dettatura in italiano; se il riconoscimento vocale manca, si apre la tastiera dell'orologio. */
    private fun dictate(prompt: String, use: (String) -> Unit) {
        onText = use
        try {
            speech.launch(
                Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "it-IT")
                    .putExtra(RecognizerIntent.EXTRA_PROMPT, prompt),
            )
        } catch (_: ActivityNotFoundException) {
            type(prompt, use)
        }
    }

    private fun type(prompt: String, use: (String) -> Unit) {
        onText = use
        val input = RemoteInput.Builder(KEY_TEXT).setLabel(prompt)
            .wearableExtender {
                setEmojisAllowed(false)
                setInputActionType(EditorInfo.IME_ACTION_DONE)
            }
            .build()
        val intent = RemoteInputIntentHelper.createActionRemoteInputIntent()
        RemoteInputIntentHelper.putRemoteInputsExtra(intent, listOf(input))
        textInput.launch(intent)
    }

    private fun openOnPhone(url: String) {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)
        // Senza telefono vicino non succede nulla: indirizzo e codice restano sullo schermo
        RemoteActivityHelper(this).startRemoteActivity(intent)
    }

    @androidx.compose.runtime.Composable
    private fun Navigation() {
        val state by viewModel.state.collectAsStateWithLifecycle()
        val nav = rememberSwipeDismissableNavController()

        fun backHome() = nav.popBackStack("home", inclusive = false)

        LaunchedEffect(addRequested, state.snapshot != null) {
            if (addRequested && state.snapshot != null) {
                addRequested = false
                backHome()
                viewModel.newDraft()
                nav.navigate("aggiungi")
            }
        }

        SwipeDismissableNavHost(nav, startDestination = "home") {
            composable("home") {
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
                        onAdd = {
                            viewModel.newDraft()
                            nav.navigate("aggiungi")
                        },
                        onSync = viewModel::sync,
                        onLogin = viewModel::startLogin,
                    )
                }
            }
            composable("aggiungi") {
                AddScreen(
                    state,
                    onDictate = {
                        dictate("Per esempio: caffè 1 euro e 20") { text ->
                            viewModel.useSpoken(text)
                            nav.navigate(if (viewModel.state.value.draft.importo == null) "importo" else "conferma")
                        }
                    },
                    onType = {
                        viewModel.newDraft()
                        nav.navigate("importo")
                    },
                    onFrequent = {
                        viewModel.useFrequent(it)
                        nav.navigate(if (it.importo == null) "importo" else "conferma")
                    },
                )
            }
            composable("importo") {
                AmountScreen(state.draft) { amount ->
                    viewModel.setAmount(amount)
                    if (!nav.popBackStack("conferma", inclusive = false)) nav.navigate("conferma")
                }
            }
            composable("conferma") {
                ConfirmScreen(
                    state,
                    onAmount = { nav.navigate("importo") },
                    onDescription = { type("Che spesa è?") { viewModel.setDescription(it) } },
                    onCategory = { nav.navigate("categoria") },
                    onSave = {
                        viewModel.save()
                        backHome()
                    },
                )
            }
            composable("categoria") {
                CategoryScreen(state) {
                    viewModel.setCategory(it)
                    nav.popBackStack()
                }
            }
        }
    }
}
