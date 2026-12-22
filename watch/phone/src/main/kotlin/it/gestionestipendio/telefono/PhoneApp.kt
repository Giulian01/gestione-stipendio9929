package it.gestionestipendio.telefono

import android.app.Application
import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import it.gestionestipendio.watch.core.ClientRejected
import it.gestionestipendio.watch.core.DriveApi
import it.gestionestipendio.watch.core.HttpFailure
import it.gestionestipendio.watch.core.InvalidSyncFile
import it.gestionestipendio.watch.core.UnsupportedSyncFile
import it.gestionestipendio.watch.core.parsePayload
import it.gestionestipendio.watch.core.stateOf
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

open class PhoneApp : Application() {
    val dati by lazy { Dati(this) }
    open val accesso: Accesso by lazy { AccessoGoogle(this) }
    open val drive by lazy { DriveApi() }
    private val turno = Mutex()

    /**
     * Legge le spese da Drive, senza mai scrivere, e ridisegna il widget. I problemi che richiedono
     * un intervento finiscono in [Dati.problema]; la rete assente è un'IOException.
     */
    suspend fun aggiorna(permesso: Permesso? = null): Unit = turno.withLock {
        withContext(Dispatchers.IO) {
            try {
                val problema = when (val p = permesso ?: accesso.chiedi()) {
                    is Permesso.DaChiedere -> Problema.ACCESSO
                    is Permesso.Concesso -> try {
                        scarica(p.token)
                    } catch (e: HttpFailure) {
                        if (e.status != 401) throw e
                        // Il telefono può conservare un accesso già scaduto
                        accesso.dimentica(p.token)
                        when (val nuovo = accesso.chiedi()) {
                            is Permesso.DaChiedere -> Problema.ACCESSO
                            is Permesso.Concesso -> scarica(nuovo.token)
                        }
                    }
                }
                dati.problema = problema
            } catch (_: ClientRejected) {
                dati.problema = Problema.CLIENT
            }
        }
        CuriositaWidget.ridisegna(this)
    }

    private fun scarica(token: String): Problema? {
        val id = drive.findFile(token) ?: return Problema.FILE_ASSENTE
        return try {
            dati.salva(stateOf(parsePayload(drive.download(token, id))), System.currentTimeMillis())
            null
        } catch (_: InvalidSyncFile) {
            Problema.FILE_NON_VALIDO
        } catch (_: UnsupportedSyncFile) {
            Problema.FILE_NON_VALIDO
        }
    }
}

val Context.app: PhoneApp get() = applicationContext as PhoneApp

class AggiornaWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = try {
        // Prima del collegamento non c'è nulla da leggere: ci pensa l'app
        if (applicationContext.app.dati.lettoIl != null) applicationContext.app.aggiorna()
        Result.success()
    } catch (_: IOException) {
        Result.retry()
    }

    companion object {
        private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        private const val PERIODICO = "aggiorna"

        fun ogniTreOre(context: Context) {
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                PERIODICO,
                ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<AggiornaWorker>(3, TimeUnit.HOURS).setConstraints(online).build(),
            )
        }

        /** Il tempo di segnare una spesa nella PWA e di lasciarla sincronizzare. */
        fun traPoco(context: Context) {
            WorkManager.getInstance(context).enqueueUniqueWork(
                "aggiorna-dopo-apertura",
                ExistingWorkPolicy.REPLACE,
                OneTimeWorkRequestBuilder<AggiornaWorker>()
                    .setInitialDelay(3, TimeUnit.MINUTES).setConstraints(online).build(),
            )
        }

        fun ferma(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(PERIODICO)
        }
    }
}
