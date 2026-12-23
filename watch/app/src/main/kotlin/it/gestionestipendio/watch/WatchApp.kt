package it.gestionestipendio.watch

import android.app.Application
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import androidx.wear.tiles.TileService
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import it.gestionestipendio.watch.core.DriveApi
import it.gestionestipendio.watch.core.GoogleAuth
import it.gestionestipendio.watch.core.OAuthClient
import it.gestionestipendio.watch.core.WatchRepository
import java.io.File
import java.io.IOException
import java.time.LocalDate
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

open class WatchApp : Application() {
    val repository by lazy { createRepository() }

    protected open fun createRepository() =
        WatchRepository(File(filesDir, "dati"), GoogleAuth(BuildConfig.GOOGLE_AUTH_URL), DriveApi(BuildConfig.GOOGLE_API_URL))

    override fun onCreate() {
        super.onCreate()
        SyncWorker.schedulePeriodic(this)
    }
}

val Context.repository: WatchRepository get() = (applicationContext as WatchApp).repository

/** Quante volte oggi è stata chiesta un'altra curiosità; da domani si riparte, come sul telefono. */
class SkippedCuriosities(context: Context) {
    private val prefs = context.getSharedPreferences("curiosita", Context.MODE_PRIVATE)

    fun on(day: LocalDate): Int = if (prefs.getString("giorno", null) == day.toString()) prefs.getInt("saltate", 0) else 0

    fun set(day: LocalDate, count: Int) = prefs.edit().putString("giorno", day.toString()).putInt("saltate", count).apply()
}

fun Context.summary(today: LocalDate = LocalDate.now()): Summary? =
    repository.snapshot()?.let { Summary(it, today, SkippedCuriosities(this).on(today)) }

/** Ridisegna riquadri e quadrante dopo ogni cambiamento dei dati. */
fun refreshSurfaces(context: Context) {
    val updater = TileService.getUpdater(context)
    for (tile in TILES) updater.requestUpdate(tile)
    ComplicationDataSourceUpdateRequester
        .create(context, ComponentName(context, BudgetComplicationService::class.java))
        .requestUpdateAll()
}

/** Sincronizza appena c'è rete, anche ad app chiusa. */
class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val repository = applicationContext.repository
        if (!repository.loggedIn) return@withContext Result.success()
        try {
            repository.sync()
            refreshSurfaces(applicationContext)
            Result.success()
        } catch (_: IOException) {
            Result.retry()
        } catch (_: Exception) {
            // Serve un intervento: l'app lo spiega alla prossima apertura
            Result.failure()
        }
    }

    companion object {
        private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        fun runSoon(context: Context) {
            WorkManager.getInstance(context).enqueueUniqueWork(
                "sincronizza",
                ExistingWorkPolicy.KEEP,
                OneTimeWorkRequestBuilder<SyncWorker>().setConstraints(online).build(),
            )
        }

        fun schedulePeriodic(context: Context) {
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "sincronizza-periodico",
                ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<SyncWorker>(3, TimeUnit.HOURS).setConstraints(online).build(),
            )
        }
    }
}

/** Riceve dal computer l'accesso a Google: vedi installazione/collega-google.ps1. */
class ClientReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("id")?.trim().orEmpty()
        val secret = intent.getStringExtra("secret")?.trim().orEmpty()
        val token = intent.getStringExtra("token")?.trim().orEmpty()
        if (!id.endsWith(".apps.googleusercontent.com") || secret.isEmpty() || token.isEmpty()) {
            setResult(1, "DATI NON VALIDI", null)
            return
        }
        context.repository.connect(OAuthClient(id, secret), token)
        SyncWorker.runSoon(context)
        setResult(0, "COLLEGATO", null)
    }
}
