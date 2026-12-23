package it.gestionestipendio.watch

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import it.gestionestipendio.watch.core.DeviceCode
import it.gestionestipendio.watch.core.HttpFailure
import it.gestionestipendio.watch.core.LoginRequired
import it.gestionestipendio.watch.core.PollResult
import it.gestionestipendio.watch.core.Snapshot
import java.io.IOException
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

sealed interface Login {
    data object Idle : Login
    data object Starting : Login
    data class Waiting(val code: DeviceCode) : Login
    data class Failed(val message: String) : Login
}

data class UiState(
    val ready: Boolean = false,
    val configured: Boolean = false,
    val loggedIn: Boolean = false,
    val snapshot: Snapshot? = null,
    val syncing: Boolean = false,
    val error: String? = null,
    val login: Login = Login.Idle,
    val skipped: Int = 0,
    val today: LocalDate = LocalDate.now(),
)

class WatchViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = application.repository
    private val mutable = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = mutable
    private var loginJob: Job? = null

    /** A ogni apertura: mostra subito i dati salvati, poi cerca le novità su Drive. */
    fun onResume() {
        viewModelScope.launch {
            reload()
            sync()
        }
    }

    private suspend fun reload() {
        val today = LocalDate.now()
        val (snapshot, configured, loggedIn) = withContext(Dispatchers.IO) {
            Triple(repository.snapshot(), repository.client != null, repository.loggedIn)
        }
        mutable.update {
            it.copy(ready = true, configured = configured, loggedIn = loggedIn, snapshot = snapshot, today = today, skipped = SkippedCuriosities(getApplication()).on(today))
        }
    }

    fun sync() {
        if (mutable.value.syncing || !mutable.value.loggedIn) return
        mutable.update { it.copy(syncing = true, error = null) }
        viewModelScope.launch {
            val error = try {
                withContext(Dispatchers.IO) { repository.sync() }
                refreshSurfaces(getApplication())
                null
            } catch (_: LoginRequired) {
                null
            } catch (e: Exception) {
                describe(e)
            }
            reload()
            mutable.update { it.copy(syncing = false, error = error) }
        }
    }

    private fun describe(e: Exception): String =
        if (e is IOException && e !is HttpFailure) "Senza connessione" else e.message ?: "Errore imprevisto"

    fun startLogin() {
        loginJob?.cancel()
        mutable.update { it.copy(login = Login.Starting) }
        loginJob = viewModelScope.launch {
            try {
                val code = withContext(Dispatchers.IO) { repository.startLogin() }
                mutable.update { it.copy(login = Login.Waiting(code)) }
                waitForConfirmation(code)
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                mutable.update { it.copy(login = Login.Failed(describe(e))) }
            }
        }
    }

    private suspend fun waitForConfirmation(code: DeviceCode) {
        var interval = code.intervalSeconds
        val deadline = System.currentTimeMillis() + code.expiresInSeconds * 1000
        while (System.currentTimeMillis() < deadline) {
            delay(interval * 1000)
            val result = try {
                withContext(Dispatchers.IO) { repository.pollLogin(code) }
            } catch (_: IOException) {
                // Un'interruzione della rete non annulla il codice già mostrato
                continue
            }
            when (result) {
                is PollResult.Granted -> {
                    mutable.update { it.copy(login = Login.Idle) }
                    reload()
                    sync()
                    return
                }
                PollResult.Pending -> Unit
                PollResult.SlowDown -> interval += 5
                PollResult.Denied -> return failLogin("Accesso rifiutato")
                PollResult.Expired -> return failLogin("Codice scaduto")
            }
        }
        failLogin("Codice scaduto")
    }

    private fun failLogin(message: String) = mutable.update { it.copy(login = Login.Failed(message)) }

    fun anotherCuriosity() {
        val today = mutable.value.today
        val skipped = mutable.value.skipped + 1
        SkippedCuriosities(getApplication()).set(today, skipped)
        mutable.update { it.copy(skipped = skipped) }
        refreshSurfaces(getApplication())
    }
}
