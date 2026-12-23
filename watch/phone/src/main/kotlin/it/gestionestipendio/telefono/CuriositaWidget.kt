package it.gestionestipendio.telefono

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import it.gestionestipendio.watch.core.Curiosita
import it.gestionestipendio.watch.core.curiositaDelGiorno
import it.gestionestipendio.watch.core.formatEuro
import it.gestionestipendio.watch.core.tutteLeCuriosita
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Cosa mostra il widget in un certo momento. */
sealed interface Contenuto {
    /** [avviso] sostituisce la battuta quando i dati potrebbero non essere aggiornati. */
    data class DelGiorno(val curiosita: Curiosita, val avviso: String?, val altre: Boolean = true) : Contenuto
    data class Messaggio(val titolo: Int, val testo: Int, val apriPwa: Boolean = false) : Contenuto
}

private const val GIORNI_VECCHI = 3
private val GIORNO = DateTimeFormatter.ofPattern("d MMMM", Locale.ITALIAN)

fun contenuto(context: Context, dati: Dati, today: LocalDate): Contenuto {
    val lettoIl = dati.lettoIl
    if (lettoIl == null) {
        return when (dati.problema) {
            Problema.FILE_ASSENTE -> Contenuto.Messaggio(R.string.file_assente_titolo, R.string.tocca_per_risolvere)
            Problema.CLIENT -> Contenuto.Messaggio(R.string.client_titolo, R.string.tocca_per_risolvere)
            Problema.FILE_NON_VALIDO -> Contenuto.Messaggio(R.string.file_non_valido_titolo, R.string.tocca_per_risolvere)
            Problema.ACCESSO, null -> Contenuto.Messaggio(R.string.collega_titolo, R.string.collega_testo)
        }
    }
    val giorno = Instant.ofEpochMilli(lettoIl).atZone(ZoneId.systemDefault()).toLocalDate()
    val avviso = when {
        dati.problema == Problema.ACCESSO -> context.getString(R.string.avviso_accesso)
        dati.problema != null -> context.getString(R.string.avviso_problema)
        ChronoUnit.DAYS.between(giorno, today) >= GIORNI_VECCHI ->
            context.getString(R.string.avviso_vecchi, GIORNO.format(giorno))
        else -> null
    }
    val pool = dati.leggi()?.let { tutteLeCuriosita(it, today) }.orEmpty()
    val curiosita = curiositaDelGiorno(pool, today, dati.saltate(today))
    return when {
        curiosita != null -> Contenuto.DelGiorno(curiosita, avviso, altre = pool.size > 1)
        avviso != null -> Contenuto.Messaggio(R.string.dati_vecchi_titolo, R.string.tocca_per_risolvere)
        else -> Contenuto.Messaggio(R.string.nessuna_titolo, R.string.nessuna_testo, apriPwa = true)
    }
}

enum class Forma(val layout: Int, val minimo: SizeF) {
    QUADRATO(R.layout.widget_quadrato, SizeF(110f, 140f)),
    STRISCIA(R.layout.widget_striscia, SizeF(200f, 40f)),
    LARGO(R.layout.widget_largo, SizeF(280f, 140f)),
}

private val ICONE = mapOf(
    "cavallo" to R.drawable.ic_cavallo, "gallina" to R.drawable.ic_gallina, "uovo" to R.drawable.ic_uovo,
    "caffe" to R.drawable.ic_caffe, "pizza" to R.drawable.ic_pizza, "cinema" to R.drawable.ic_cinema,
    "pesce" to R.drawable.ic_pesce, "papera" to R.drawable.ic_papera, "pianta" to R.drawable.ic_pianta,
    "gelato" to R.drawable.ic_gelato, "formaggio" to R.drawable.ic_formaggio, "pasta" to R.drawable.ic_pasta,
    "erba" to R.drawable.ic_erba,
)
private val SFONDI = mapOf(
    "#ffd43b" to R.drawable.sfondo_giallo, "#6ee7b7" to R.drawable.sfondo_verde, "#7dd3fc" to R.drawable.sfondo_celeste,
    "#fdba74" to R.drawable.sfondo_arancio, "#fda4af" to R.drawable.sfondo_rosa,
)

fun disegna(context: Context, contenuto: Contenuto, forma: Forma): RemoteViews {
    fun apri(activity: Class<*>) =
        PendingIntent.getActivity(context, 0, Intent(context, activity), PendingIntent.FLAG_IMMUTABLE)
    return when (contenuto) {
        is Contenuto.DelGiorno -> RemoteViews(context.packageName, forma.layout).apply {
            val c = contenuto.curiosita
            setInt(android.R.id.background, "setBackgroundResource", SFONDI.getValue(c.colore))
            setImageViewResource(R.id.icona, ICONE.getValue(c.icon))
            setTextViewText(R.id.spesa, "${formatEuro(c.importo)} ${c.dove}")
            setTextViewText(R.id.frase, c.frase)
            if (forma == Forma.LARGO) setTextViewText(R.id.battuta, c.battuta)
            setTextViewText(R.id.avviso, contenuto.avviso)
            // Nelle forme piccole l'avviso prende il posto della spesa, in quella larga della battuta
            val sostituito = if (forma == Forma.LARGO) R.id.battuta else R.id.spesa
            setViewVisibility(sostituito, if (contenuto.avviso == null) View.VISIBLE else View.GONE)
            setViewVisibility(R.id.avviso, if (contenuto.avviso == null) View.GONE else View.VISIBLE)
            setOnClickPendingIntent(android.R.id.background, apri(OpenPwaActivity::class.java))
            setOnClickPendingIntent(R.id.avviso, apri(MainActivity::class.java))
            setViewVisibility(R.id.altra, if (contenuto.altre) View.VISIBLE else View.GONE)
            setOnClickPendingIntent(R.id.altra, CuriositaWidget.comando(context, CuriositaWidget.ALTRA))
        }
        is Contenuto.Messaggio -> RemoteViews(context.packageName, R.layout.widget_messaggio).apply {
            setTextViewText(R.id.titolo, context.getString(contenuto.titolo))
            setTextViewText(R.id.testo, context.getString(contenuto.testo))
            setOnClickPendingIntent(
                android.R.id.background,
                apri(if (contenuto.apriPwa) OpenPwaActivity::class.java else MainActivity::class.java),
            )
        }
    }
}

/** Il widget nella schermata Home: una curiosità nuova ogni giorno, la stessa della PWA. */
class CuriositaWidget : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ALTRA -> {
                context.app.dati.salta(LocalDate.now())
                ridisegna(context)
            }
            MEZZANOTTE, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_TIME_CHANGED -> ridisegna(context)
        }
    }

    override fun onEnabled(context: Context) = AggiornaWorker.ogniTreOre(context)

    override fun onDisabled(context: Context) {
        AggiornaWorker.ferma(context)
        context.getSystemService(AlarmManager::class.java).cancel(comando(context, MEZZANOTTE))
    }

    // Chiamato anche al riavvio del telefono e dopo un aggiornamento dell'app
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        AggiornaWorker.ogniTreOre(context)
        ridisegna(context)
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
        ridisegna(context)

    companion object {
        const val MEZZANOTTE = "it.gestionestipendio.telefono.MEZZANOTTE"

        const val ALTRA = "it.gestionestipendio.telefono.ALTRA"

        fun comando(context: Context, action: String): PendingIntent = PendingIntent.getBroadcast(
            context, 0, Intent(context, CuriositaWidget::class.java).setAction(action), PendingIntent.FLAG_IMMUTABLE,
        )

        fun ridisegna(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, CuriositaWidget::class.java))
            if (ids.isEmpty()) return
            val today = LocalDate.now()
            val contenuto = contenuto(context, context.app.dati, today)
            for (id in ids) manager.updateAppWidget(id, vista(context, contenuto, manager.getAppWidgetOptions(id)))

            // Non sveglia il telefono: scatta alla prima accensione dello schermo dopo mezzanotte
            val domani = today.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
            context.getSystemService(AlarmManager::class.java).set(AlarmManager.RTC, domani, comando(context, MEZZANOTTE))
        }

        private fun vista(context: Context, contenuto: Contenuto, options: Bundle): RemoteViews {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                return RemoteViews(Forma.entries.associate { it.minimo to disegna(context, contenuto, it) })
            }
            // In verticale valgono larghezza minima e altezza massima
            val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
            val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
            val forma = Forma.entries.lastOrNull { width >= it.minimo.width && height >= it.minimo.height }
            return disegna(context, contenuto, forma ?: Forma.QUADRATO)
        }
    }
}
