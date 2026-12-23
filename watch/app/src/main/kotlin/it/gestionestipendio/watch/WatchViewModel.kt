package it.gestionestipendio.watch

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import it.gestionestipendio.watch.core.HttpFailure
import it.gestionestipendio.watch.core.LoginRequired
import it.gestionestipendio.watch.core.Snapshot
import java.io.IOException
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class UiState(
    val ready: Boolean = false,
    val loggedIn: Boolean = false,
    val snapshot: Snapshot? = null,
    val syncing: Boolean = false,
    val error: String? = null,
    val skipped: Int = 0,
    val today: LocalDate = LocalDate.now(),
)

class WatchViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = application.repository
    private val mutable = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = mutable

    /** A ogni apertura: mostra subito i dati salvati, poi cerca le novità su Drive. */
    fun onResume() {
        viewModelScope.launch {
            reload()
            sync()
        }
    }

    private suspend fun reload() {
        val today = LocalDate.now()
        val (snapshot, loggedIn) = withContext(Dispatchers.IO) {
            repository.snapshot() to repository.loggedIn
        }
        mutable.update {
            it.copy(ready = true, loggedIn = loggedIn, snapshot = snapshot, today = today, skipped = SkippedCuriosities(getApplication()).on(today))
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

    fun anotherCuriosity() {
        val today = mutable.value.today
        val skipped = mutable.value.skipped + 1
        SkippedCuriosities(getApplication()).set(today, skipped)
        mutable.update { it.copy(skipped = skipped) }
        refreshSurfaces(getApplication())
    }
}
